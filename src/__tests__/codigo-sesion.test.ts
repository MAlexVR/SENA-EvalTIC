/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  ficha: { findFirst: vi.fn(), create: vi.fn() },
  evaluacion: { findFirst: vi.fn(), findUnique: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  incidenciaAntiplagio: { count: vi.fn() },
}));
const sesionInstructor = vi.hoisted(() => ({ id: "inst-1" }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 } }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: sesionInstructor.id } }),
  getInstructorSession: async () => null,
}));

import { generarCodigo, coincideCodigo } from "@/lib/codigo-acceso";

const CODIGO = "ABC234";
const asignacion = (codigoAcceso: string | null, cedulas = ["1234"], id = "a") => (args?: any) => ({
  id,
  fechaInicio: null,
  fechaFin: null,
  activa: true,
  codigoAcceso,
  fichaId: "fi",
  evaluacionId: `ev-${id}`,
  ficha: {
    id: "fi",
    numero: "2501234",
    programa: "P",
    aprendices: cedulas.includes(args?.include?.ficha.select.aprendices.where.cedula)
      ? [{ id: "ap", nombres: "Ana", apellidos: "Ruiz", tipoDocumento: "CC", email: null }]
      : [],
  },
  evaluacion: {
    id: `ev-${id}`, nombre: "Eval", competencia: "C", codigoCompetencia: "1", codigoRA: "1",
    resultadoAprendizaje: "R", resultadosAprendizaje: [], maxIntentos: 1,
    config: { timeLimitMinutes: 10, distribucionPreguntas: { verdadero_falso: 1 }, aleatorizarOpciones: false },
    preguntas: [{ id: "q", tipo: "verdadero_falso", texto: "t", respuestaCorrecta: ["verdadero"] }],
    fechaInicio: null, fechaFin: null,
  },
});
const conAsignaciones = (...filas: ReturnType<typeof asignacion>[]) =>
  db.asignacion.findMany.mockImplementation(async (args) => filas.map((f) => f(args)));

const post = (body: unknown, ip = "10.0.0.1") =>
  new NextRequest("http://test/x", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } });
const validar = async (body: Record<string, unknown> = {}, ip?: string) => {
  const { POST } = await import("@/app/api/evaluacion/validar-aprendiz/route");
  const res = await POST(post({ cedula: "1234", ficha: "2501234", ...body }, ip));
  return { status: res.status, ...(await res.json()) };
};
const iniciar = async (body: Record<string, unknown> = {}) => {
  const { POST } = await import("@/app/api/evaluacion/iniciar/route");
  const res = await POST(post({ cedula: "1234", ficha: "2501234", ...body }));
  return { status: res.status, ...(await res.json()) };
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  sesionInstructor.id = "inst-1";
  conAsignaciones(asignacion(CODIGO));
  db.resultado.count.mockResolvedValue(0);
  db.resultado.findFirst.mockResolvedValue(null);
});
afterEach(() => vi.useRealTimers());

describe("the code itself", () => {
  it("is six characters that cannot be confused, matched without case or spaces", () => {
    for (let i = 0; i < 200; i++) expect(generarCodigo()).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(coincideCodigo(CODIGO, " abc-234 ")).toBe(true);
    expect(coincideCodigo(CODIGO, "ABC235")).toBe(false);
    expect(coincideCodigo(null, "")).toBe(false);
  });
});

describe("lookup and start ask for the session code", () => {
  it("lets the learner in with it, in any case", async () => {
    expect(await validar({ codigo: "abc234" })).toMatchObject({ encontrado: true, nombres: "Ana" });
  });

  it("answers a wrong code and an unknown document identically, with no personal data", async () => {
    const mala = await validar({ codigo: "ZZZZZZ" });
    const sin = await validar();
    const desconocido = await validar({ cedula: "9999", codigo: CODIGO });
    expect(mala).toEqual(desconocido);
    expect(sin).toEqual(desconocido);
    expect(mala.encontrado).toBe(false);
    expect(JSON.stringify(mala)).not.toContain("Ana");
  });

  it("does not tell dates to someone without the code", async () => {
    const cerrada = asignacion(CODIGO);
    conAsignaciones((args) => ({ ...cerrada(args), fechaFin: new Date("2000-01-01") as any }));
    expect(await validar({ codigo: "ZZZZZZ" })).toEqual(await validar({ cedula: "9999", codigo: CODIGO }));
    expect((await validar({ codigo: CODIGO })).error).toContain("finalizó");
  });

  it("refuses to start without it and creates no attempt", async () => {
    for (const codigo of [undefined, "ZZZZZZ"]) {
      expect((await iniciar({ codigo })).status).toBe(403);
    }
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
    expect((await iniciar({ codigo: CODIGO })).status).toBe(200);
  });

  it("asks nothing when the instructor turned it off", async () => {
    conAsignaciones(asignacion(null));
    expect((await validar()).encontrado).toBe(true);
    expect((await iniciar()).status).toBe(200);
  });

  it("picks the assignment the code belongs to", async () => {
    conAsignaciones(asignacion(CODIGO), asignacion("XYZ789", ["1234"], "b"));
    expect(await validar({ codigo: "XYZ789" })).toMatchObject({ encontrado: true, asignacionId: "b" });
  });
});

describe("wrong codes block nobody", () => {
  it("lets 40 learners behind one address in, typos included", async () => {
    const cedulas = Array.from({ length: 40 }, (_, i) => `10${i}0000`);
    conAsignaciones(asignacion(CODIGO, cedulas));
    for (const cedula of cedulas) {
      await validar({ cedula, codigo: "ZZZZZZ" });
      await validar({ cedula, codigo: "ZZZZZY" });
      expect((await validar({ cedula, codigo: CODIGO })).encontrado).toBe(true);
    }
  });

  it("never blocks a learner, however many wrong codes were typed", async () => {
    db.resultado.findMany.mockResolvedValue([]);
    db.resultado.findFirst.mockResolvedValue(null);
    const informes = (await import("@/app/api/evaluacion/mis-informes/route")).POST;
    const pdf = (await import("@/app/api/evaluacion/pdf-resultado/[id]/route")).POST;
    const cuerpo = { cedula: "1234", ficha: "2501234", codigo: "ZZZZZZ" };
    for (let i = 0; i < 30; i++) {
      expect((await validar({ codigo: "ZZZZZZ" })).status).toBe(200);
      expect((await iniciar({ codigo: "ZZZZZZ" })).status).toBe(403);
      expect((await informes(post(cuerpo))).status).toBe(200);
      expect((await pdf(post(cuerpo), { params: Promise.resolve({ id: "r" }) })).status).toBe(404);
    }
    expect((await validar({ codigo: CODIGO })).encontrado).toBe(true);
    expect((await iniciar({ codigo: CODIGO })).status).toBe(200);
  });

  it("never refuses the right code because of what others on the address failed", async () => {
    for (let i = 0; i < 400; i++) await validar({ cedula: `55${i}`, codigo: "ZZZZZZ" });
    expect((await validar({ codigo: CODIGO })).encontrado).toBe(true);
    expect((await iniciar({ codigo: CODIGO })).status).toBe(200);
  });
});

describe("the public report asks for it too", () => {
  const pedir = async (codigo?: string, guardado: string | null = null) => {
    db.resultado.findFirst.mockResolvedValue({
      id: "r", cedula: "1234", fichaId: "fi", evaluacionId: "ev-a", codigoAcceso: guardado,
      respuestas: {}, presentadoEn: new Date(), ficha: { numero: "2501234", programa: "P" },
      evaluacion: { ...asignacion(CODIGO)().evaluacion, activa: true },
    });
    const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    return POST(post({ cedula: "1234", codigo }), { params: Promise.resolve({ id: "r" }) });
  };
  beforeEach(() => {
    db.asignacion.findUnique.mockResolvedValue({ codigoAcceso: "NEW234", activa: true, fechaInicio: null, fechaFin: null });
  });

  it("answers a wrong code like a report that does not exist", async () => {
    const sin = await pedir();
    expect(sin.status).toBe(404);
    db.resultado.findFirst.mockResolvedValue(null);
    const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    const inexistente = await POST(post({ cedula: "1234" }), { params: Promise.resolve({ id: "x" }) });
    expect(await sin.json()).toEqual(await inexistente.json());
  });

  it("opens with the current code only, not the one the learner used", async () => {
    expect((await pedir("new234", CODIGO)).status).toBe(200);
    expect((await pedir(CODIGO, CODIGO)).status).toBe(404);
    expect((await pedir("ZZZZZZ", CODIGO)).status).toBe(404);
    expect((await pedir(undefined, CODIGO)).status).toBe(404);
  });

  it("needs none once the instructor turned it off", async () => {
    db.asignacion.findUnique.mockResolvedValue({ codigoAcceso: null });
    expect((await pedir(undefined, CODIGO)).status).toBe(200);
  });

  it("stays closed without an assignment: there is no current code", async () => {
    db.asignacion.findUnique.mockResolvedValue(null);
    for (const guardado of [CODIGO, null]) {
      expect((await pedir(CODIGO, guardado)).status).toBe(404);
      expect((await pedir(undefined, guardado)).status).toBe(404);
    }
  });
});

describe("the owning instructor manages it", () => {
  const params = { params: Promise.resolve({ id: "fi", evaluacionId: "ev-1" }) };
  const cambiar = async (codigo: string) => {
    const { PATCH } = await import("@/app/api/instructor/fichas/[id]/asignaciones/[evaluacionId]/route");
    return PATCH(post({ codigo }), params);
  };
  beforeEach(() => {
    db.ficha.findFirst.mockImplementation(async ({ where }) => (where.instructorId === "inst-1" ? { id: "fi" } : null));
    db.asignacion.findUnique.mockResolvedValue({ id: "a", codigoAcceso: CODIGO, fechaInicio: null, fechaFin: null });
    db.asignacion.update.mockImplementation(async ({ data }) => data);
  });

  it("regenerates it and turns it off", async () => {
    await cambiar("regenerar");
    const nuevo = db.asignacion.update.mock.calls[0][0].data.codigoAcceso;
    expect(nuevo).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    expect(nuevo).not.toBe(CODIGO);
    await cambiar("quitar");
    expect(db.asignacion.update.mock.calls[1][0].data.codigoAcceso).toBeNull();
  });

  it("is refused to anyone else", async () => {
    sesionInstructor.id = "inst-2";
    expect((await cambiar("quitar")).status).toBe(404);
    expect(db.asignacion.update).not.toHaveBeenCalled();
  });

  it("generates one for every new assignment", async () => {
    db.ficha.findFirst.mockResolvedValue({ id: "fi" });
    db.evaluacion.findFirst.mockResolvedValue({ id: "ev-1" });
    db.asignacion.findUnique.mockResolvedValue(null);
    db.asignacion.create.mockResolvedValue({ id: "a" });
    db.ficha.create.mockResolvedValue({ id: "fi" });
    const { POST } = await import("@/app/api/instructor/fichas/[id]/asignaciones/route");
    await POST(post({ evaluacionId: "ev-1" }), { params: Promise.resolve({ id: "fi" }) });
    const crear = await import("@/app/api/instructor/fichas/route");
    await crear.POST(post({ numero: "1", programa: "Programa", evaluacionId: "ev-1" }));
    expect(db.asignacion.create).toHaveBeenCalledTimes(2);
    for (const [{ data }] of db.asignacion.create.mock.calls) {
      expect(data.codigoAcceso).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
    }
  });
});
