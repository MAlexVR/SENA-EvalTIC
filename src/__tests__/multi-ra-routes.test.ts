import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findMany: vi.fn(async (): Promise<unknown[]> => []), findUnique: vi.fn() },
  evaluacion: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), upsert: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn(), count: vi.fn() },
  aprendiz: { findUnique: vi.fn(), findFirst: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({
  APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 },
}));
vi.mock("@/lib/email", () => ({
  enviarCorreoResultado: vi.fn(),
}));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

const pregunta = (id: string, codigoRA?: string) => ({
  id,
  tipo: "verdadero_falso",
  enunciado: id,
  respuestaCorrecta: ["verdadero"],
  ...(codigoRA ? { codigoRA } : {}),
});

const evaluacion = (preguntas: unknown[], extra = [{ codigo: "RA2", nombre: "Segundo" }]) => ({
  id: "ev-1",
  instructorId: "inst-1",
  nombre: "Ev",
  competencia: "Competencia",
  codigoCompetencia: "1",
  codigoRA: "RA1",
  resultadoAprendizaje: "Primero",
  resultadosAprendizaje: extra,
  maxIntentos: 1,
  config: {
    timeLimitMinutes: 10,
    passingScorePercentage: 65,
    distribucionPreguntas: { verdadero_falso: 4 },
    aleatorizarOpciones: false,
  },
  preguntas,
  fechaInicio: null,
  fechaFin: null,
});

const json = (url: string, body: unknown, method = "POST") =>
  new NextRequest(`http://test${url}`, { method, body: JSON.stringify(body) });

const iniciar = async (ev: ReturnType<typeof evaluacion>) => {
  db.asignacion.findMany.mockResolvedValue([
    {
      id: "a",
      fechaInicio: null,
      fechaFin: null,
      ficha: { id: "fi", numero: "1", programa: "P", aprendices: [{ id: "ap", nombres: "A", apellidos: "B" }] },
      evaluacion: ev,
    },
  ]);
  const { POST } = await import("@/app/api/evaluacion/iniciar/route");
  return POST(json("/api/evaluacion/iniciar", { cedula: "1234", ficha: "1" }));
};

const finalizar = async (respondidas: string[]) => {
  const { POST } = await import("@/app/api/evaluacion/finalizar/route");
  const res = await POST(
    json("/api/evaluacion/finalizar", {
      cedula: "1234",
      fichaId: "fi",
      intentoIniciadoEn: "2026-01-01T00:00:00.000Z",
      evaluacionId: "ev-1",
      respuestasUsuario: Object.fromEntries(
        respondidas.map((id) => [id, { preguntaId: id, respuestaIds: ["verdadero"] }]),
      ),
    }),
  );
  return { status: res.status, data: await res.json() };
};

const banco = [pregunta("a", "RA1"), pregunta("b", "RA1"), pregunta("c", "RA2"), pregunta("d", "RA2")];
const sesion = {
  iniciadoEn: new Date("2026-01-01T00:00:00.000Z"),
  expiradoEn: new Date("2999-01-01"),
  preguntasPresentadas: banco.map((p) => ({ id: p.id, codigoRA: p.codigoRA })),
};

beforeEach(() => {
  vi.resetAllMocks();
  db.sesionEvaluacion.deleteMany.mockResolvedValue({ count: 1 });
  db.resultado.count.mockResolvedValue(0);
  db.resultado.findMany.mockResolvedValue([]);
  db.resultado.findFirst.mockResolvedValue(null);
  db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
});

describe("starting a multi-RA evaluation", () => {
  it("records the presented questions on the session", async () => {
    const res = await iniciar(evaluacion(banco));
    expect(res.status).toBe(200);
    const { create, update } = db.sesionEvaluacion.upsert.mock.calls[0][0];
    expect(create.preguntasPresentadas).toHaveLength(4);
    expect(update.preguntasPresentadas).toEqual(create.preguntasPresentadas);
  });

  it("refuses when the bank cannot cover every RA", async () => {
    const res = await iniciar(evaluacion([pregunta("a", "RA1")]));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toContain("RA2");
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
  });
});

describe("finishing a multi-RA evaluation", () => {
  it("counts unanswered presented questions in their RA and stores the per-RA scores", async () => {
    db.evaluacion.findUnique.mockResolvedValue(evaluacion(banco));
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion);
    const { data } = await finalizar(["a", "b", "c"]);
    expect(data.resultado.puntajePorRA).toEqual({ RA1: 100, RA2: 50 });
    expect(data.resultado).toMatchObject({ puntajeTotal: 75, aprobado: false, totalPreguntas: 4 });
    expect(db.resultado.create.mock.calls[0][0].data.resultadosRA).toEqual([
      { codigo: "RA1", nombre: "Primero", puntaje: 100, aprobado: true },
      { codigo: "RA2", nombre: "Segundo", puntaje: 50, aprobado: false },
    ]);
  });

  it("asks to restart when the session does not cover the current RA list", async () => {
    db.evaluacion.findUnique.mockResolvedValue(evaluacion(banco));
    db.sesionEvaluacion.findUnique.mockResolvedValue({ iniciadoEn: new Date("2026-01-01T00:00:00.000Z"), expiradoEn: new Date("2999-01-01"), preguntasPresentadas: [] });
    const { status } = await finalizar(["a"]);
    expect(status).toBe(409);
    expect(db.resultado.create).not.toHaveBeenCalled();
  });

  it("keeps single-RA scoring unchanged", async () => {
    db.evaluacion.findUnique.mockResolvedValue(evaluacion(banco, []));
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion);
    const { data } = await finalizar(["a", "b", "c"]);
    expect(data.resultado).toMatchObject({ puntajeTotal: 75, aprobado: true });
    expect(data.resultado.puntajePorRA).toBeUndefined();
    expect(db.resultado.create.mock.calls[0][0].data).not.toHaveProperty("resultadosRA");
  });
});

describe("saving evaluations", () => {
  const base = {
    nombre: "Evaluación",
    competencia: "Competencia",
    codigoCompetencia: "1",
    codigoRA: "RA1",
    resultadoAprendizaje: "Primero",
  };

  it("stores additional RA and rejects repeated codes", async () => {
    const { POST } = await import("@/app/api/instructor/evaluaciones/route");
    db.evaluacion.create.mockResolvedValue({});
    const extra = [{ codigo: "RA2", nombre: "Segundo" }];
    await POST(json("/api", { ...base, resultadosAprendizaje: extra }));
    expect(db.evaluacion.create.mock.calls[0][0].data.resultadosAprendizaje).toEqual(extra);

    const res = await POST(json("/api", { ...base, resultadosAprendizaje: [{ codigo: "RA1", nombre: "Otro" }] }));
    expect(res.status).toBe(400);
    expect(db.evaluacion.create).toHaveBeenCalledTimes(1);
  });

  it("validates question codes against the stored RA list and keeps untouched fields", async () => {
    const { PUT } = await import("@/app/api/instructor/evaluaciones/[id]/route");
    db.evaluacion.findFirst.mockResolvedValue(evaluacion(banco));
    db.evaluacion.update.mockResolvedValue({});
    const params = { params: Promise.resolve({ id: "ev-1" }) };

    const bad = await PUT(json("/api", { preguntas: [pregunta("z", "RA9")] }, "PUT"), params);
    expect(bad.status).toBe(400);

    const ok = await PUT(json("/api", { preguntas: banco }, "PUT"), params);
    expect(ok.status).toBe(200);
    const { data } = db.evaluacion.update.mock.calls[0][0];
    expect(Object.keys(data)).toEqual(["preguntas"]);
  });
});

describe("only presented questions are graded", () => {
  const preparar = () => {
    db.evaluacion.findUnique.mockResolvedValue(evaluacion(["1", "2", "3", "4"].map((id) => pregunta(id)), []));
    db.sesionEvaluacion.findUnique.mockResolvedValue({
      iniciadoEn: new Date("2026-01-01T00:00:00.000Z"),
      expiradoEn: new Date("2999-01-01"),
      preguntasPresentadas: [{ id: "1", codigoRA: null }, { id: "2", codigoRA: null }],
    });
    db.resultado.count.mockResolvedValue(0);
    db.resultado.findMany.mockResolvedValue([]);
    db.resultado.findFirst.mockResolvedValue(null);
    db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
    db.resultado.create.mockResolvedValue({ id: "r1" });
  };
  const enviar = async () => {
    const { POST } = await import("@/app/api/evaluacion/finalizar/route");
    const respuestasUsuario = Object.fromEntries(
      ["1", "2", "3", "4"].map((id) => [id, { preguntaId: id, respuestaIds: ["verdadero"] }]),
    );
    return POST(json("/api/evaluacion/finalizar", {
      cedula: "1234", evaluacionId: "ev-1", fichaId: "fi", respuestasUsuario, intentoIniciadoEn: "2026-01-01T00:00:00.000Z",
    }));
  };

  it("ignores single-RA answers that were never shown and consumes the session", async () => {
    preparar();
    const body = await (await enviar()).json();
    expect(body.resultado.puntajeTotal).toBe(100);
    expect(body.preguntasCompletas).toHaveLength(2);
    expect(db.sesionEvaluacion.deleteMany).toHaveBeenCalledOnce();
  });
});

describe("real competencia and RA reach the client", () => {
  const curriculo = {
    competencia: { codigo: "1", nombre: "Competencia" },
    aprendizajes: [{ codigo: "RA1", nombre: "Primero" }],
  };

  it("on start", async () => {
    const data = await (await iniciar(evaluacion(banco, []))).json();
    expect(data.aprendizInfo.curriculo).toEqual(curriculo);
  });

  it("on finish of a single-RA evaluation", async () => {
    db.evaluacion.findUnique.mockResolvedValue(evaluacion(banco, []));
    db.sesionEvaluacion.findUnique.mockResolvedValue(sesion);
    const { data } = await finalizar(["a"]);
    expect(data.resultado).toMatchObject(curriculo);
    expect(data.resultado.resultadosRA).toBeUndefined();
  });
});
