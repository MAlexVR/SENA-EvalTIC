import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  sesionEvaluacion: { count: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  incidenciaAntiplagio: { create: vi.fn(), findFirst: vi.fn(), delete: vi.fn(), count: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn() },
}));
const resolver = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true } }));
vi.mock("@/lib/asignaciones-db", () => ({
  resolverParaAprendiz: resolver,
  describirOpciones: vi.fn(),
  getIntentosExtra: async () => 0,
  MENSAJE_NO_INSCRITO: "",
  MENSAJE_SIN_ASIGNACION: "",
  MENSAJE_NO_DISPONIBLE: "",
}));

import { enmascararDocumento } from "@/lib/integridad";
import { useEvaluacionStore } from "@/stores/evaluacion-store";

const AHORA = new Date("2026-03-01T10:00:00Z");
const clave = { cedula: "1234567890", evaluacionId: "ev-1", fichaId: "fi" };

const post = (url: string, body: unknown) =>
  new NextRequest(`http://test${url}`, { method: "POST", body: JSON.stringify(body) });

/** `intentoIniciadoEn` is what the browser that started the attempt was told */
const heartbeat = async (evento = "blur", intento: Record<string, unknown> = { intentoIniciadoEn: sesion(5).iniciadoEn.toISOString() }) => {
  const { POST } = await import("@/app/api/evaluacion/heartbeat/route");
  return POST(post("/api/evaluacion/heartbeat", { ...clave, evento, ...intento }));
};

const iniciar = async () => {
  const { POST } = await import("@/app/api/evaluacion/iniciar/route");
  const res = await POST(post("/api/evaluacion/iniciar", { cedula: clave.cedula, ficha: "1" }));
  return res.json();
};

const sesion = (minutosDesdeInicio: number, limiteMinutos = 30) => {
  const iniciadoEn = new Date(AHORA.getTime() - minutosDesdeInicio * 60_000);
  return {
    ...clave,
    iniciadoEn,
    expiradoEn: new Date(iniciadoEn.getTime() + (limiteMinutos * 60 + 30) * 1000),
    preguntasPresentadas: [{ id: "b", codigoRA: null }],
  };
};

const banco = ["a", "b", "c"].map((id) => ({
  id,
  tipo: "verdadero_falso",
  enunciado: id,
  respuestaCorrecta: ["verdadero"],
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AHORA);
  db.resultado.count.mockResolvedValue(0);
  db.incidenciaAntiplagio.count.mockResolvedValue(0);
  db.incidenciaAntiplagio.create.mockResolvedValue({ id: "i2", registradoEn: AHORA });
  db.incidenciaAntiplagio.findFirst.mockResolvedValue({ id: "i2" });
  resolver.mockResolvedValue({
    tipo: "ok",
    asignacion: {
      evaluacion: {
        id: "ev-1",
        maxIntentos: 1,
        competencia: "C",
        codigoCompetencia: "1",
        codigoRA: "RA1",
        resultadoAprendizaje: "R",
        resultadosAprendizaje: [],
        preguntas: banco,
        config: {
          timeLimitMinutes: 30,
          passingScorePercentage: 65,
          distribucionPreguntas: { verdadero_falso: 1 },
          aleatorizarOpciones: false,
        },
      },
      aprendiz: { id: "ap", nombres: "Ana", apellidos: "P", tipoDocumento: "CC", email: null },
      ficha: { id: "fi", programa: "P" },
    },
  });
});

afterEach(() => vi.useRealTimers());

describe("heartbeat", () => {
  it.each([
    ["there is no started attempt", null],
    ["the attempt expired", sesion(40)],
  ])("rejects events when %s", async (_, guardada) => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(guardada);
    expect((await heartbeat()).status).toBe(409);
    expect(db.incidenciaAntiplagio.create).not.toHaveBeenCalled();
  });

  it.each(["blur", "visibilitychange", "fullscreen_exit", "printscreen"])(
    "records %s for an active attempt",
    async (evento) => {
      db.sesionEvaluacion.findUnique.mockResolvedValue(sesion(5));
      expect((await heartbeat(evento)).status).toBe(200);
      expect(db.incidenciaAntiplagio.create).toHaveBeenCalledWith({ data: { ...clave, evento } });
      expect(db.incidenciaAntiplagio.delete).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["without naming the attempt", {}],
    ["naming another one", { intentoIniciadoEn: "2020-01-01T00:00:00.000Z" }],
  ])("refuses a report %s, so a classmate cannot add to it", async (_, intento) => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion(5));
    expect((await heartbeat("blur", intento)).status).toBe(409);
    expect(db.incidenciaAntiplagio.create).not.toHaveBeenCalled();
  });

  it("keeps a single record for the events of one interruption", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion(5));
    db.incidenciaAntiplagio.findFirst.mockResolvedValue({ id: "i1" });
    expect((await heartbeat("visibilitychange")).status).toBe(200);
    expect(db.incidenciaAntiplagio.delete).toHaveBeenCalledWith({ where: { id: "i2" } });
    expect(db.incidenciaAntiplagio.findFirst.mock.calls[0][0].where.registradoEn).toEqual({
      gte: new Date(AHORA.getTime() - 1000),
      lte: AHORA,
    });
  });
});

describe("starting an attempt again", () => {
  it("resumes an unexpired attempt without resetting it", async () => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion(10));
    db.incidenciaAntiplagio.count.mockResolvedValue(2);
    const data = await iniciar();
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
    expect(data.preguntas.map((p: { id: string }) => p.id)).toEqual(["b"]);
    expect(data.preguntas[0]).not.toHaveProperty("respuestaCorrecta");
    expect(data.tiempoLimite).toBe(20 * 60);
    expect(data).toMatchObject({ reanudado: true, incidencias: 2, intentoNumero: 1 });
    expect(db.incidenciaAntiplagio.count).toHaveBeenCalledWith({
      where: { ...clave, registradoEn: { gte: sesion(10).iniciadoEn } },
    });
  });

  it.each([
    ["there is no previous attempt", null],
    ["the previous one expired", sesion(40)],
  ])("starts a new one when %s", async (_, guardada) => {
    db.sesionEvaluacion.findUnique.mockResolvedValue(guardada);
    const data = await iniciar();
    expect(db.sesionEvaluacion.upsert.mock.calls[0][0].update.iniciadoEn).toEqual(AHORA);
    expect(data).toMatchObject({ reanudado: false, incidencias: 0, tiempoLimite: 30 * 60 });
  });
});

describe("watermark identity", () => {
  it("shows only the last four digits of the document", () => {
    expect(enmascararDocumento("CC", "1020304050")).toBe("CC ••••4050");
    expect(enmascararDocumento("TI", "987")).toBe("TI ••••87");
  });
});

describe("exam clock", () => {
  it("follows real time even when the browser delays the ticks", () => {
    const store = useEvaluacionStore.getState();
    store.iniciarEvaluacion([{ id: "a" }], 600);
    vi.setSystemTime(new Date(AHORA.getTime() + 90_000));
    useEvaluacionStore.getState().tickTiempo();
    expect(useEvaluacionStore.getState()).toMatchObject({
      tiempoRestante: 510,
      tiempoTranscurrido: 90,
    });
  });

  it("keeps the incidents of a resumed attempt", () => {
    useEvaluacionStore
      .getState()
      .iniciarEvaluacion([{ id: "a" }], 600, "fi", "ev-1", 1, null, false, null, {
        incidencias: 2,
        reanudado: true,
      });
    expect(useEvaluacionStore.getState().reanudacion).toEqual({ incidencias: 2, reanudado: true });
  });
});
