import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findUnique: vi.fn(), findMany: vi.fn(async () => []) },
  evaluacion: { findUnique: vi.fn(), findFirst: vi.fn() },
  ficha: { findUnique: vi.fn() },
  instructor: { findUnique: vi.fn() },
  appConfig: { findUnique: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), upsert: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn() },
  aprendiz: { findUnique: vi.fn(), findFirst: vi.fn() },
}));
const send = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send };
  },
}));
vi.mock("@/lib/crypto", () => ({ safeDecrypt: (v: string) => v }));
vi.mock("@/lib/config", () => ({
  APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 },
}));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1", name: "I" } }),
  getInstructorSession: async () => ({ user: { instructorId: "inst-1", name: "I" } }),
}));

const evaluacion = {
  id: "ev-1",
  instructorId: "inst-1",
  nombre: "Ev",
  competencia: "C",
  codigoCompetencia: "1",
  codigoRA: "RA1",
  resultadoAprendizaje: "Primero",
  resultadosAprendizaje: [],
  maxIntentos: 1,
  config: {
    timeLimitMinutes: 10,
    passingScorePercentage: 65,
    distribucionPreguntas: { verdadero_falso: 1 },
    aleatorizarOpciones: false,
  },
  preguntas: [{ id: "a", tipo: "verdadero_falso", enunciado: "a", respuestaCorrecta: ["verdadero"] }],
  instructor: { email: "instructor@example.com", resendApiKey: "k", emailNotificaciones: true },
};

const clave = { cedula: "1234", evaluacionId: "ev-1", fichaId: "fi" };
const sesion = {
  id: "s-1",
  ...clave,
  iniciadoEn: new Date("2026-01-01T00:00:00Z"),
  expiradoEn: new Date("2999-01-01T00:00:00Z"),
  preguntasPresentadas: [{ id: "a", codigoRA: null }],
};

const post = (url: string, body: unknown) =>
  new NextRequest(`http://test${url}`, { method: "POST", body: JSON.stringify(body) });

const finalizar = async (extra: Record<string, unknown> = {}) => {
  const { POST } = await import("@/app/api/evaluacion/finalizar/route");
  return POST(
    post("/api/evaluacion/finalizar", {
      ...clave,
      nombres: "Ana",
      apellidos: "P",
      email: "aprendiz@example.com",
      respuestasUsuario: { a: { preguntaId: "a", respuestaIds: ["verdadero"] } },
      intentoIniciadoEn: "2026-01-01T00:00:00.000Z",
      ...extra,
    }),
  );
};

const prueba = { esPrueba: true, cedula: "PRUEBA", fichaId: undefined };

let guardada: typeof sesion | null;

beforeEach(() => {
  vi.resetAllMocks();
  guardada = sesion;
  db.evaluacion.findUnique.mockResolvedValue(evaluacion);
  db.evaluacion.findFirst.mockResolvedValue(evaluacion);
  db.ficha.findUnique.mockResolvedValue({ numero: "1", programa: "P" });
  db.instructor.findUnique.mockResolvedValue(evaluacion.instructor);
  db.aprendiz.findFirst.mockResolvedValue({ emailPersonal: "personal@example.com" });
  db.resultado.count.mockResolvedValue(0);
  db.resultado.findMany.mockResolvedValue([]);
  db.resultado.findFirst.mockResolvedValue(null);
  db.resultado.create.mockResolvedValue({ id: "r1" });
  db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
  db.sesionEvaluacion.findUnique.mockImplementation(async () => guardada);
  db.sesionEvaluacion.deleteMany.mockImplementation(async () => {
    const count = guardada ? 1 : 0;
    guardada = null;
    return { count };
  });
  db.sesionEvaluacion.create.mockResolvedValue(sesion);
  send.mockResolvedValue({ error: null });
});

describe("only instructors receive email", () => {
  it("finishing an attempt emails the instructor and nobody else", async () => {
    expect((await finalizar()).status).toBe(200);
    await vi.waitFor(() => expect(send).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(send).toHaveBeenCalledTimes(1);
    const [mensaje] = send.mock.calls[0];
    expect(mensaje.to).toEqual(["instructor@example.com"]);
    expect(mensaje).not.toHaveProperty("cc");
    expect(mensaje).not.toHaveProperty("bcc");
  });

  it("test mode sends no email", async () => {
    expect((await finalizar(prueba)).status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(send).not.toHaveBeenCalled();
  });
});

describe("one result per started attempt", () => {
  it("stores a single result for parallel submits; the rest get 409", async () => {
    // Hold every request after it read the session, then release them together.
    // Starting them one by one avoids vitest unmocking concurrent dynamic imports.
    let liberar!: () => void;
    const barrera = new Promise<void>((resolve) => (liberar = resolve));
    db.sesionEvaluacion.findUnique.mockImplementation(async () => {
      const leida = guardada;
      await barrera;
      return leida;
    });
    const envios: Promise<Response>[] = [];
    for (let i = 1; i <= 8; i++) {
      envios.push(finalizar());
      await vi.waitFor(() => expect(db.sesionEvaluacion.findUnique).toHaveBeenCalledTimes(i));
    }
    liberar();
    const respuestas = await Promise.all(envios);
    expect(respuestas.map((r) => r.status).sort()).toEqual([200, ...Array(7).fill(409)]);
    expect(db.resultado.create).toHaveBeenCalledTimes(1);
  });

  it("answers 409 when the session was already consumed", async () => {
    guardada = null;
    const res = await finalizar();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toContain("ya fue enviada");
    expect(db.resultado.create).not.toHaveBeenCalled();
  });

  it.each([
    ["a database failure", new Error("down"), 500],
    ["a duplicate attempt number", Object.assign(new Error("dup"), { code: "P2002" }), 409],
  ])("restores the session after %s", async (_, error, status) => {
    db.resultado.create.mockRejectedValue(error);
    expect((await finalizar()).status).toBe(status);
    expect(db.sesionEvaluacion.create).toHaveBeenCalledWith({ data: sesion });
    await new Promise((r) => setTimeout(r, 20));
    expect(send).not.toHaveBeenCalled();
  });

  it("takes the limit and the attempt number from a single read", async () => {
    await finalizar();
    expect(db.resultado.findMany).toHaveBeenCalledOnce();
    expect(db.resultado.count).not.toHaveBeenCalled();
    expect(db.resultado.create.mock.calls[0][0].data.intento).toBe(1);
  });

  it("keeps the session when no attempts are left", async () => {
    db.resultado.findMany.mockResolvedValue([{ intento: 1, esPrueba: false }]);
    expect((await finalizar()).status).toBe(403);
    expect(db.sesionEvaluacion.create).toHaveBeenCalledWith({ data: sesion });
    expect(db.resultado.create).not.toHaveBeenCalled();
  });
});

describe("instructor test-mode session", () => {
  it("is overwritten on every test start, also with a single RA", async () => {
    const { POST } = await import("@/app/api/instructor/evaluaciones/[id]/prueba/route");
    await POST(post("/x", {}), { params: Promise.resolve({ id: "ev-1" }) });
    const { create, update } = db.sesionEvaluacion.upsert.mock.calls[0][0];
    expect(create).toMatchObject({ cedula: "prueba:inst-1", fichaId: "prueba" });
    expect(update.preguntasPresentadas).toEqual([{ id: "a", codigoRA: null }]);
  });

  it("is consumed on finish and a second finish gets 409", async () => {
    expect((await finalizar(prueba)).status).toBe(200);
    expect(db.sesionEvaluacion.deleteMany).toHaveBeenCalledWith({
      where: { cedula: "prueba:inst-1", evaluacionId: "ev-1", fichaId: "prueba" },
    });
    expect((await finalizar(prueba)).status).toBe(409);
    expect(db.resultado.create).not.toHaveBeenCalled();
  });
});
