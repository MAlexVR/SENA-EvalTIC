/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findUnique: vi.fn(), findMany: vi.fn(async () => []) },
  evaluacion: { findUnique: vi.fn() },
  sesionEvaluacion: { count: vi.fn(), findUnique: vi.fn(), deleteMany: vi.fn(), create: vi.fn(), upsert: vi.fn() },
  incidenciaAntiplagio: { findMany: vi.fn(), create: vi.fn() },
  resultado: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), count: vi.fn() },
  aprendiz: { findUnique: vi.fn() },
  instructor: { findUnique: vi.fn() },
}));
const resolver = vi.hoisted(() => vi.fn());
const siguiente = vi.hoisted(() => vi.fn(async () => new Response("ok")));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/email", () => ({ enviarCorreoResultado: async () => ({ success: true }) }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true, passingScorePercentage: 65 } }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
  getInstructorSession: async () => null,
}));
vi.mock("@/lib/asignaciones-db", () => ({ resolverParaAprendiz: resolver }));
vi.mock("next-auth", () => ({ default: () => siguiente }));

const GRANDE = "x".repeat(300 * 1024);
const pedir = (body: BodyInit, headers: Record<string, string> = {}) =>
  new NextRequest("http://test/x", { method: "POST", body, headers });
/** Chunked: no Content-Length to look at */
const enTrozos = (texto: string) =>
  new NextRequest("http://test/x", {
    method: "POST",
    body: new Blob([texto]).stream(),
    duplex: "half",
  } as any);

const parametros = { params: Promise.resolve({ id: "r1" }) };
const rutas: [string, () => Promise<(r: NextRequest) => Promise<Response>>][] = [
  ["finalizar", async () => (await import("@/app/api/evaluacion/finalizar/route")).POST],
  ["iniciar", async () => (await import("@/app/api/evaluacion/iniciar/route")).POST],
  ["heartbeat", async () => (await import("@/app/api/evaluacion/heartbeat/route")).POST],
  ["validar-aprendiz", async () => (await import("@/app/api/evaluacion/validar-aprendiz/route")).POST],
  ["pdf-resultado", async () => {
    const { POST } = await import("@/app/api/evaluacion/pdf-resultado/[id]/route");
    return (r) => POST(r, parametros);
  }],
  ["sign-in", async () => {
    const { POST } = await import("@/app/api/auth/[...nextauth]/route");
    return (r) => POST(r, { params: Promise.resolve({ nextauth: ["callback", "credentials"] }) });
  }],
];

beforeEach(() => vi.clearAllMocks());

describe("oversized bodies are refused before parsing", () => {
  it.each(rutas)("%s", async (_nombre, cargar) => {
    const POST = await cargar();
    const cuerpo = JSON.stringify({ cedula: "1234", relleno: GRANDE });
    expect((await POST(pedir(cuerpo, { "content-length": String(cuerpo.length) }))).status).toBe(413);
    expect((await POST(enTrozos(cuerpo))).status).toBe(413);
    expect(siguiente).not.toHaveBeenCalled();
  });

  it("image upload", async () => {
    db.instructor.findUnique.mockResolvedValue({ destinoImagenes: "local", cuotaImagenesMB: null });
    vi.stubEnv("UPLOAD_DIR", "/nonexistent-dir");
    const { POST } = await import("@/app/api/instructor/upload-image/route");
    const grande = new Uint8Array(6 * 1024 * 1024);
    const tipo = { "content-type": "multipart/form-data; boundary=x" };
    const res = await POST(pedir(grande, tipo));
    expect(res.status).toBe(413);
    vi.unstubAllEnvs();
  });
});

describe("submitted answers", () => {
  const enviar = async (respuestasUsuario: unknown) => {
    const { POST } = await import("@/app/api/evaluacion/finalizar/route");
    return POST(pedir(JSON.stringify({ cedula: "1234", evaluacionId: "ev", fichaId: "fi", respuestasUsuario, intentoIniciadoEn: "2026-01-01T00:00:00.000Z" })));
  };
  beforeEach(() => {
    db.evaluacion.findUnique.mockResolvedValue({
      id: "ev", maxIntentos: 1, config: {}, codigoRA: "1", resultadoAprendizaje: "R",
      resultadosAprendizaje: [], competencia: "C", codigoCompetencia: "1",
      preguntas: [{ id: "a", tipo: "verdadero_falso", enunciado: "a", respuestaCorrecta: ["verdadero"] }],
    });
    db.sesionEvaluacion.findUnique.mockResolvedValue({
      iniciadoEn: new Date("2026-01-01T00:00:00.000Z"), expiradoEn: new Date("2999-01-01"),
      preguntasPresentadas: [{ id: "a", codigoRA: null }],
    });
    db.sesionEvaluacion.deleteMany.mockResolvedValue({ count: 1 });
    db.incidenciaAntiplagio.findMany.mockResolvedValue([]);
    db.resultado.findMany.mockResolvedValue([]);
    db.resultado.create.mockResolvedValue({ id: "r" });
    db.aprendiz.findUnique.mockResolvedValue(null);
  });

  it("stores only known fields of the questions of this attempt", async () => {
    const res = await enviar({
      a: { preguntaId: "a", respuestaIds: ["verdadero"], basura: { x: [1] } },
      inventada: { preguntaId: "inventada", respuestaIds: ["verdadero"] },
    });
    expect(res.status).toBe(200);
    expect(db.resultado.create.mock.calls[0][0].data.respuestas).toEqual({
      a: { preguntaId: "a", respuestaIds: ["verdadero"] },
    });
  });

  it.each([
    ["a bare string", { a: "verdadero" }],
    ["the wrong type", { a: { respuestaIds: "verdadero" } }],
    ["nested objects", { a: { clasificacion: { c: { d: 1 } } } }],
    ["too many selections", { a: { respuestaIds: Array(101).fill("v") } }],
    ["too many answers", Object.fromEntries(Array.from({ length: 501 }, (_, i) => [`p${i}`, {}]))],
  ])("rejects %s without consuming the attempt", async (_caso, respuestas) => {
    expect((await enviar(respuestas)).status).toBe(400);
    expect(db.sesionEvaluacion.deleteMany).not.toHaveBeenCalled();
  });

  it("accepts every answer shape the exam screen sends", async () => {
    const res = await enviar({
      a: {
        preguntaId: "a", respuestaIds: ["verdadero", 2], emparejamientos: { Uno: "1" },
        espacios: { e1: "x" }, ordenamiento: ["1"], clasificacion: { c: ["e"] },
        valorNumerico: null, hotspotClick: { x: 1.5, y: 2 },
      },
    });
    expect(res.status).toBe(200);
  });
});

describe("start requests", () => {
  it("refuses values that are not short text", async () => {
    const { POST } = await import("@/app/api/evaluacion/iniciar/route");
    for (const cuerpo of [{ cedula: { not: null }, ficha: "1" }, { cedula: "1".repeat(50), ficha: "1" }]) {
      expect((await POST(pedir(JSON.stringify(cuerpo)))).status).toBe(400);
    }
    expect(resolver).not.toHaveBeenCalled();
  });
});
