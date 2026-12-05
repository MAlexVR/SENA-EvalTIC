import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  evaluacion: { findUnique: vi.fn(), findFirst: vi.fn() },
  ficha: { findUnique: vi.fn() },
  instructor: { findUnique: vi.fn() },
  appConfig: { findUnique: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { upsert: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn(), create: vi.fn(), delete: vi.fn() },
  incidenciaAntiplagio: { count: vi.fn() },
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
vi.mock("next-auth/jwt", () => ({ getToken: async () => ({ instructorId: "inst-1" }) }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1", name: "I" } }),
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
  expiradoEn: new Date("2026-01-01T00:10:00Z"),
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
  db.resultado.findFirst.mockResolvedValue(null);
  db.resultado.create.mockResolvedValue({ id: "r1" });
  db.incidenciaAntiplagio.count.mockResolvedValue(0);
  db.sesionEvaluacion.findUnique.mockImplementation(async () => guardada);
  db.sesionEvaluacion.deleteMany.mockImplementation(async () => {
    const count = guardada ? 1 : 0;
    guardada = null;
    return { count };
  });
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
