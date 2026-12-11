import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findUnique: vi.fn(), findMany: vi.fn(async () => []) },
  evaluacion: { findUnique: vi.fn() },
  resultado: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn() },
  aprendiz: { findUnique: vi.fn() },
}));
const correo = vi.hoisted(() => vi.fn());
const getInstructorSession = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/email", () => ({ enviarCorreoResultado: correo }));
vi.mock("@/lib/config", () => ({
  APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 },
}));
vi.mock("next-auth/jwt", () => ({ getToken: async () => null }));
vi.mock("@/lib/auth-utils", () => ({
  getInstructorSession,
  requireInstructor: async () => ({ user: { instructorId: "inst-1", isAdmin: true } }),
}));

import { anularNota, aplicarRevision, estadoRevision, filtroRevision } from "@/lib/revision";

const iniciadoEn = new Date("2026-01-01T00:00:00Z");
const evento = (segundo: number) => ({
  evento: "blur",
  registradoEn: new Date(iniciadoEn.getTime() + segundo * 1000),
});

beforeEach(() => {
  vi.resetAllMocks();
  correo.mockResolvedValue({ success: true });
  db.evaluacion.findUnique.mockResolvedValue({
    id: "ev-1",
    instructorId: "inst-1",
    competencia: "C",
    codigoCompetencia: "1",
    codigoRA: "RA1",
    resultadoAprendizaje: "R",
    resultadosAprendizaje: [],
    maxIntentos: 1,
    config: { passingScorePercentage: 65, umbralAntiplagio: { medio: 2, alto: 3 } },
    preguntas: [{ id: "a", tipo: "verdadero_falso", enunciado: "a", respuestaCorrecta: ["verdadero"] }],
  });
  db.sesionEvaluacion.findUnique.mockResolvedValue({
    id: "s",
    iniciadoEn,
    expiradoEn: new Date("2999-01-01"),
    preguntasPresentadas: [{ id: "a", codigoRA: null }],
  });
  db.sesionEvaluacion.deleteMany.mockResolvedValue({ count: 1 });
  db.resultado.findMany.mockResolvedValue([]);
  db.resultado.create.mockResolvedValue({ id: "r1" });
  db.aprendiz.findUnique.mockResolvedValue(null);
  db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
});

const finalizar = async (extra: Record<string, unknown> = {}) => {
  const { POST } = await import("@/app/api/evaluacion/finalizar/route");
  const res = await POST(
    new NextRequest("http://test/x", {
      method: "POST",
      body: JSON.stringify({
        cedula: "1234",
        evaluacionId: "ev-1",
        fichaId: "fi",
        respuestasUsuario: { a: { preguntaId: "a", respuestaIds: ["verdadero"] } },
        intentoIniciadoEn: "2026-01-01T00:00:00.000Z",
        ...extra,
      }),
    }),
  );
  return res.json();
};

describe("finishing an attempt", () => {
  it("annuls the attempt at the default threshold and saves the original score privately", async () => {
    const evaluacion = await db.evaluacion.findUnique();
    db.evaluacion.findUnique.mockResolvedValue({ ...evaluacion, config: {} });
    db.incidenciaAntiplagio.findMany.mockResolvedValue([evento(1), evento(20), evento(40)]);
    const data = await finalizar();
    expect(data.resultado).toMatchObject({ puntajeTotal: 0, aprobado: false, revision: "anulada" });
    expect(data).toMatchObject({ anulada: true, paraRevision: true, revision: "anulada", incidenciasAntiplagio: 3 });
    expect(data).not.toHaveProperty("antesDeAnular");
    expect(data.resultado).not.toHaveProperty("antesDeAnular");
    expect(db.resultado.create.mock.calls[0][0].data).toMatchObject({
      puntaje: 0,
      aprobado: false,
      anulada: true,
      paraRevision: true,
      revision: "anulada",
      antesDeAnular: { puntaje: 100, aprobado: true, resultadosRA: null },
      incidenciasAntiplagio: 3,
      eventosAntiplagio: [
        { evento: "blur", registradoEn: "2026-01-01T00:00:01.000Z" },
        { evento: "blur", registradoEn: "2026-01-01T00:00:20.000Z" },
        { evento: "blur", registradoEn: "2026-01-01T00:00:40.000Z" },
      ],
    });
    expect(correo.mock.calls[0][0]).toMatchObject({
      anulada: true, incidencias: 3, resultado: { puntajeTotal: 0, aprobado: false },
    });
  });

  it("ignores the browser count and does not flag below the threshold", async () => {
    db.incidenciaAntiplagio.findMany.mockResolvedValue([evento(1), evento(20)]);
    const data = await finalizar({ incidenciasAntiplagio: 50 });
    expect(data).toMatchObject({
      anulada: false, paraRevision: false, incidenciasAntiplagio: 2,
      resultado: { puntajeTotal: 100, aprobado: true },
    });
    expect(db.resultado.create.mock.calls[0][0].data).toMatchObject({ puntaje: 100, anulada: false });
  });

  it.each([false, true])("zeroes all RA scores at a configured threshold (test mode: %s)", async (esPrueba) => {
    const evaluacion = await db.evaluacion.findUnique();
    db.evaluacion.findUnique.mockResolvedValue({
      ...evaluacion,
      config: { ...evaluacion.config, umbralAntiplagio: { medio: 1, alto: 2 } },
      resultadosAprendizaje: [{ codigo: "RA2", nombre: "Dos" }],
      preguntas: [{ ...evaluacion.preguntas[0], codigoRA: "RA1" }, { ...evaluacion.preguntas[0], id: "b", codigoRA: "RA2" }],
    });
    const sesion = await db.sesionEvaluacion.findUnique();
    db.sesionEvaluacion.findUnique.mockResolvedValue({
      ...sesion,
      preguntasPresentadas: [{ id: "a", codigoRA: "RA1" }, { id: "b", codigoRA: "RA2" }],
    });
    db.incidenciaAntiplagio.findMany.mockResolvedValue([evento(1), evento(20)]);
    if (esPrueba) getInstructorSession.mockResolvedValue({ user: { instructorId: "inst-1" } });

    const data = await finalizar({
      ...(esPrueba && { esPrueba, fichaId: undefined, incidenciasAntiplagio: 2 }),
      respuestasUsuario: Object.fromEntries(
        ["a", "b"].map((id) => [id, { preguntaId: id, respuestaIds: ["verdadero"] }]),
      ),
    });
    const original = ["RA1", "RA2"].map((codigo) => ({ codigo, puntaje: 100, aprobado: true }));
    const zeroed = original.map((ra) => ({ ...ra, puntaje: 0, aprobado: false }));
    expect(data).toMatchObject({
      anulada: true, paraRevision: true, revision: "anulada", incidenciasAntiplagio: 2,
      resultado: { puntajeTotal: 0, aprobado: false, resultadosRA: zeroed, puntajePorRA: { RA1: 0, RA2: 0 } },
    });
    if (esPrueba) {
      expect(data.esPrueba).toBe(true);
      expect(db.resultado.create).not.toHaveBeenCalled();
      expect(correo).not.toHaveBeenCalled();
    } else {
      const guardado = db.resultado.create.mock.calls[0][0].data;
      expect(guardado.resultadosRA).toMatchObject(zeroed);
      expect(correo.mock.calls[0][0].resultado.resultadosRA).toMatchObject(zeroed);
      for (const accion of ["descartar", "reabrir"] as const) {
        expect(aplicarRevision(guardado, accion)).toMatchObject({
          puntaje: 100, aprobado: true, anulada: false, antesDeAnular: null, resultadosRA: original,
        });
      }
    }
  });
});

it("restores the original decimal grade after automatic annulment", () => {
  const original = {
    puntaje: 72.5,
    aprobado: true,
    resultadosRA: [{ codigo: "RA1", puntaje: 72.5, aprobado: true }],
  };
  const snapshot = structuredClone(original);
  const anulada = { ...anularNota(original), paraRevision: true };
  expect(anulada.resultadosRA).toMatchObject([{ puntaje: 0, aprobado: false }]);
  expect(original).toEqual(snapshot);
  for (const accion of ["descartar", "reabrir"] as const) {
    expect(aplicarRevision(anulada, accion)).toMatchObject({
      ...snapshot, anulada: false, antesDeAnular: null,
    });
  }
});

const marcado = {
  id: "r1",
  puntaje: 80,
  aprobado: true,
  anulada: false,
  paraRevision: true,
  revision: null as string | null,
  resultadosRA: [{ codigo: "RA1", nombre: "Uno", puntaje: 80, aprobado: true }],
  antesDeAnular: null as unknown,
};

describe("review actions", () => {
  const ahora = new Date("2026-01-02T00:00:00Z");
  const anulado = { ...marcado, ...aplicarRevision(marcado, "anular", ahora) };

  it("annuls with score 0 and not approved, keeping what the learner had", () => {
    expect(anulado).toMatchObject({
      revision: "anulada",
      anulada: true,
      puntaje: 0,
      aprobado: false,
      revisadaEn: ahora,
      resultadosRA: [{ codigo: "RA1", nombre: "Uno", puntaje: 0, aprobado: false }],
    });
    expect(estadoRevision(anulado)).toBe("anulada");
  });

  it.each([
    ["reabrir", null, "pendiente"],
    ["descartar", "descartada", "descartada"],
  ] as const)("%s restores the original grade", (accion, revision, estado) => {
    const restaurado = { ...anulado, ...aplicarRevision(anulado, accion, ahora) };
    expect(restaurado).toMatchObject({
      revision,
      anulada: false,
      puntaje: 80,
      aprobado: true,
      resultadosRA: marcado.resultadosRA,
      antesDeAnular: null,
    });
    expect(estadoRevision(restaurado)).toBe(estado);
  });

  it("refuses actions that do not apply", () => {
    expect(aplicarRevision({ ...marcado, paraRevision: false }, "anular", ahora)).toBeNull();
    expect(aplicarRevision(anulado, "anular", ahora)).toBeNull();
    expect(aplicarRevision(marcado, "reabrir", ahora)).toBeNull();
  });

  it("leaves results annulled by the previous rule as they are", () => {
    const antiguo = { ...marcado, paraRevision: false, anulada: true, puntaje: 0 };
    expect(estadoRevision(antiguo)).toBe("anulada_automatica");
    for (const accion of ["anular", "descartar", "reabrir"] as const) {
      expect(aplicarRevision(antiguo, accion, ahora)).toBeNull();
    }
  });

  it("filters results by review state", () => {
    expect(filtroRevision("pendiente")).toEqual({ paraRevision: true, revision: null });
    expect(filtroRevision("anulada")).toEqual({ anulada: true });
    expect(filtroRevision("descartada")).toEqual({ revision: "descartada" });
    expect(filtroRevision("otra")).toEqual({});
  });
});

describe("review endpoint", () => {
  const revisar = async (accion: string) => {
    const { PATCH } = await import("@/app/api/instructor/resultados/[id]/route");
    return PATCH(
      new NextRequest("http://test/x", { method: "PATCH", body: JSON.stringify({ accion }) }),
      { params: Promise.resolve({ id: "r1" }) },
    );
  };

  it("only finds results of the instructor's own evaluations, admin included", async () => {
    db.resultado.findFirst.mockResolvedValue(null);
    expect((await revisar("anular")).status).toBe(404);
    expect(db.resultado.findFirst.mock.calls[0][0].where).toEqual({
      id: "r1",
      esPrueba: false,
      evaluacion: { instructorId: "inst-1" },
    });
    expect(db.resultado.updateMany).not.toHaveBeenCalled();
  });

  it("applies the action over the state it read", async () => {
    db.resultado.findFirst.mockResolvedValue(marcado);
    db.resultado.updateMany.mockResolvedValue({ count: 1 });
    expect((await revisar("anular")).status).toBe(200);
    expect(db.resultado.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "r1", revision: null },
      data: { puntaje: 0, aprobado: false, anulada: true },
    });
  });

  it.each([
    ["the action is unknown", "borrar", 400],
    ["the result is not flagged", "anular", 409],
  ])("answers an error when %s", async (_, accion, status) => {
    db.resultado.findFirst.mockResolvedValue({ ...marcado, paraRevision: false });
    expect((await revisar(accion)).status).toBe(status);
    expect(db.resultado.updateMany).not.toHaveBeenCalled();
  });

  it("answers 409 when someone else changed it meanwhile", async () => {
    db.resultado.findFirst.mockResolvedValue(marcado);
    db.resultado.updateMany.mockResolvedValue({ count: 0 });
    expect((await revisar("descartar")).status).toBe(409);
  });
});
