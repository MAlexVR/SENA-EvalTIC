import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), delete: vi.fn() },
  ficha: { findFirst: vi.fn(), delete: vi.fn() },
  aprendiz: { findUnique: vi.fn() },
  evaluacion: { findFirst: vi.fn(), delete: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), upsert: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true } }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

const asignacion = (id: string, inscrito = true) => ({
  id,
  fechaInicio: null,
  fechaFin: null,
  evaluacionId: `ev-${id}`,
  fichaId: `fi-${id}`,
  ficha: {
    id: `fi-${id}`,
    numero: "2501234",
    programa: "Programa",
    aprendices: inscrito
      ? [{ id: `ap-${id}`, nombres: "Ana", apellidos: "Ruiz", tipoDocumento: "CC", email: null }]
      : [],
  },
  evaluacion: {
    id: `ev-${id}`,
    nombre: `Evaluación ${id}`,
    competencia: "C",
    resultadoAprendizaje: "R",
    resultadosAprendizaje: [],
    maxIntentos: 1,
    config: { timeLimitMinutes: 10, distribucionPreguntas: {}, aleatorizarOpciones: false },
    preguntas: [],
    fechaInicio: null,
    fechaFin: null,
  },
});

const validar = async (extra: Record<string, string> = {}) => {
  const { POST } = await import("@/app/api/evaluacion/validar-aprendiz/route");
  const res = await POST(
    new NextRequest("http://test/api/evaluacion/validar-aprendiz", {
      method: "POST",
      body: JSON.stringify({ cedula: "1234", ficha: "2501234", ...extra }),
    }),
  );
  return res.json();
};

beforeEach(() => {
  vi.resetAllMocks();
  db.resultado.count.mockResolvedValue(0);
  db.intentoExtra.findUnique.mockResolvedValue(null);
});

describe("student flow with shared fichas", () => {
  it("starts directly when one evaluation is available", async () => {
    db.asignacion.findMany.mockResolvedValue([asignacion("a")]);
    const data = await validar();
    expect(data).toMatchObject({ encontrado: true, asignacionId: "a", puedeIniciar: true });
  });

  it("returns the options when several evaluations are available", async () => {
    db.asignacion.findMany.mockResolvedValue([asignacion("a"), asignacion("b")]);
    const data = await validar();
    expect(data.encontrado).toBe(false);
    expect(data.opciones.map((o: { asignacionId: string }) => o.asignacionId)).toEqual(["a", "b"]);
  });

  it("adds the extra attempts of the chosen evaluation only", async () => {
    db.asignacion.findMany.mockResolvedValue([asignacion("a"), asignacion("b")]);
    db.intentoExtra.findUnique.mockResolvedValue({ cantidad: 2 });
    const data = await validar({ asignacion: "b" });
    expect(data).toMatchObject({ asignacionId: "b", intentosPermitidos: 3 });
    expect(db.intentoExtra.findUnique).toHaveBeenCalledWith({
      where: { aprendizId_evaluacionId: { aprendizId: "ap-b", evaluacionId: "ev-b" } },
    });
  });

  it("refuses to start without a choice when several are available", async () => {
    db.asignacion.findMany.mockResolvedValue([asignacion("a"), asignacion("b")]);
    const { POST } = await import("@/app/api/evaluacion/iniciar/route");
    const res = await POST(
      new Request("http://test", { method: "POST", body: JSON.stringify({ cedula: "1234", ficha: "2501234" }) }),
    );
    expect(res.status).toBe(409);
    expect((await res.json()).opciones).toHaveLength(2);
    expect(db.sesionEvaluacion.upsert).not.toHaveBeenCalled();
  });
});

describe("instructor deletions", () => {
  const params = { params: Promise.resolve({ id: "ev-1", evaluacionId: "ev-1" }) };
  const req = () => new NextRequest("http://test", { method: "DELETE" });

  it("does not delete an evaluation that has results", async () => {
    db.evaluacion.findFirst.mockResolvedValue({ id: "ev-1" });
    db.resultado.count.mockResolvedValue(3);
    const { DELETE } = await import("@/app/api/instructor/evaluaciones/[id]/route");
    const res = await DELETE(req(), params);
    expect(res.status).toBe(409);
    expect(db.evaluacion.delete).not.toHaveBeenCalled();
  });

  it("unassigning deletes only the assignment", async () => {
    db.ficha.findFirst.mockResolvedValue({ id: "fi-1" });
    db.asignacion.findUnique.mockResolvedValue({ id: "as-1" });
    const { DELETE } = await import(
      "@/app/api/instructor/fichas/[id]/asignaciones/[evaluacionId]/route"
    );
    const res = await DELETE(req(), params);
    expect(res.status).toBe(200);
    expect(db.asignacion.delete).toHaveBeenCalledWith({ where: { id: "as-1" } });
    expect(db.ficha.delete).not.toHaveBeenCalled();
  });
});
