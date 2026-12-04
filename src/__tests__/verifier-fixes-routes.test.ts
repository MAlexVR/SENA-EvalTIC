import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  evaluacion: { findUnique: vi.fn(), findFirst: vi.fn() },
  ficha: { create: vi.fn(), findFirst: vi.fn() },
  asignacion: { create: vi.fn(), findUnique: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 } }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));
vi.mock("next-auth/jwt", () => ({ getToken: async () => ({ instructorId: "inst-2" }) }));

const post = (url: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, { method: "POST", body: JSON.stringify(body) });

beforeEach(() => vi.clearAllMocks());

describe("test mode ownership", () => {
  it("does not reveal another instructor's answers", async () => {
    db.evaluacion.findUnique.mockResolvedValue({
      id: "ev-1", instructorId: "inst-1", preguntas: [], config: {},
    });
    const { POST } = await import("@/app/api/evaluacion/finalizar/route");
    const res = await POST(post("/api/evaluacion/finalizar", {
      cedula: "123456", evaluacionId: "ev-1", esPrueba: true, respuestasUsuario: {},
    }));
    expect(res.status).toBe(404);
  });
});

describe("invalid dates", () => {
  const ficha = { numero: "2501234", programa: "Programa", evaluacionId: "ev-1", fechaInicio: "abc" };

  it("rejects the ficha before creating it", async () => {
    db.evaluacion.findFirst.mockResolvedValue({ id: "ev-1" });
    const { POST } = await import("@/app/api/instructor/fichas/route");
    const res = await POST(post("/api/instructor/fichas", ficha));
    expect(res.status).toBe(400);
    expect(db.ficha.create).not.toHaveBeenCalled();
  });

  it("rejects the assignment", async () => {
    const { POST } = await import("@/app/api/instructor/fichas/[id]/asignaciones/route");
    const res = await POST(
      post("/api/instructor/fichas/fi-1/asignaciones", { evaluacionId: "ev-1", fechaInicio: "abc" }),
      { params: Promise.resolve({ id: "fi-1" }) },
    );
    expect(res.status).toBe(400);
    expect(db.asignacion.create).not.toHaveBeenCalled();
  });
});
