/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  asignacion: { findMany: vi.fn() },
  resultado: { count: vi.fn(), findFirst: vi.fn() },
  intentoExtra: { findUnique: vi.fn() },
  sesionEvaluacion: { findUnique: vi.fn(), upsert: vi.fn() },
  incidenciaAntiplagio: { count: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true }, backendSinDefinir: () => false }));
vi.mock("next-auth/jwt", () => ({ getToken: async () => null }));

const CODIGO = "ABC234";
const ROSTER = ["1234", "5678"];
const asignacion = (codigoAcceso: string | null) => async (args: any) => [{
  id: "a", activa: true, fechaInicio: null, fechaFin: null, codigoAcceso,
  ficha: {
    id: "fi", numero: "2501234", programa: "P",
    aprendices: ROSTER.includes(args.include.ficha.select.aprendices.where.cedula)
      ? [{ id: "ap", nombres: "Ana", apellidos: "Ruiz", tipoDocumento: "CC", email: null }]
      : [],
  },
  evaluacion: {
    id: "ev", nombre: "Eval", competencia: "C", codigoCompetencia: "1", codigoRA: "1",
    resultadoAprendizaje: "R", resultadosAprendizaje: [], maxIntentos: 1, fechaInicio: null, fechaFin: null,
    config: { timeLimitMinutes: 10, distribucionPreguntas: { verdadero_falso: 1 }, aleatorizarOpciones: false },
    preguntas: [{ id: "q", tipo: "verdadero_falso", texto: "t", respuestaCorrecta: ["verdadero"] }],
  },
}];

const pedir = (ruta: string, body: unknown, cookie = "") =>
  new NextRequest(`http://test/api/evaluacion/${ruta}`, {
    method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "10.0.0.1", cookie },
  });
const entrar = async (ruta: "validar-aprendiz" | "iniciar", body: Record<string, unknown> = {}) => {
  const { POST } =
    ruta === "iniciar"
      ? await import("@/app/api/evaluacion/iniciar/route")
      : await import("@/app/api/evaluacion/validar-aprendiz/route");
  const res: Response = await POST(pedir(ruta, { cedula: "1234", ficha: "2501234", codigo: CODIGO, ...body }));
  return res.headers.get("set-cookie") ?? "";
};
const marca = async (cedula = "1234") => (await entrar("validar-aprendiz", { cedula })).split(";")[0];
const pasa = async (cookie = "", ruta = "heartbeat") => {
  const { proxy } = await import("@/proxy");
  return (await proxy(pedir(ruta, {}, cookie))).status !== 429;
};
/** Requests that get through, out of `veces`. */
const cuantas = async (veces: number, cookie = "", ruta = "heartbeat") => {
  let n = 0;
  for (let i = 0; i < veces; i++) if (await pasa(cookie, ruta)) n++;
  return n;
};
/** One machine uses up the shared address. */
const inundar = (ruta = "heartbeat") => cuantas(20, "", ruta);

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("NEXTAUTH_SECRET", "secreto-de-prueba");
  vi.stubEnv("RATE_LIMIT_PER_MINUTE", "10");
  db.asignacion.findMany.mockImplementation(asignacion(CODIGO));
  db.resultado.count.mockResolvedValue(0);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("a browser that proved the session code", () => {
  it.each(["validar-aprendiz", "iniciar"] as const)("is marked by %s", async (ruta) => {
    const cabecera = await entrar(ruta);
    expect(cabecera).toMatch(/^evaltic-aula=/);
    expect(cabecera).toContain("HttpOnly");
    expect(cabecera).toContain("SameSite=Lax");
    expect(cabecera).toContain("Path=/api/evaluacion");
    expect(cabecera).toMatch(/Max-Age=\d+/);
    expect(cabecera).not.toContain("1234");
  });

  it("keeps working while one machine floods the shared address", async () => {
    const cookie = await marca();
    expect(await inundar()).toBe(10);
    expect(await pasa()).toBe(false);
    expect(await pasa(cookie)).toBe(true);
    expect(await inundar("finalizar")).toBe(10);
    expect(await pasa(cookie, "finalizar")).toBe(true);
  });

  it("has a bounded bucket", async () => {
    const cookie = await marca();
    await inundar();
    expect(await cuantas(200, cookie)).toBe(60);
    vi.advanceTimersByTime(60_001);
    expect(await pasa(cookie)).toBe(true);
  });

  it("is never worse off than without the mark", async () => {
    expect(await cuantas(200, await marca())).toBe(70);
  });

  it("gets no extra capacity by proving the code again", async () => {
    const primera = await marca();
    vi.advanceTimersByTime(1000);
    const segunda = await marca();
    expect(segunda).not.toBe(primera);
    await inundar();
    await cuantas(60, primera);
    expect(await pasa(segunda)).toBe(false);
    expect(await pasa(await marca("5678"))).toBe(true);
  });
});

describe("no mark", () => {
  it.each([
    ["the code is wrong", { codigo: "ZZZZZZ" }],
    ["the document is not in the ficha", { cedula: "9999" }],
  ])("when %s", async (_caso, body) => {
    expect(await entrar("validar-aprendiz", body)).toBe("");
    expect(await entrar("iniciar", body)).toBe("");
  });

  it("when the instructor turned the code off", async () => {
    db.asignacion.findMany.mockImplementation(asignacion(null));
    expect(await entrar("validar-aprendiz")).toBe("");
    expect(await entrar("iniciar")).toBe("");
  });

  it("without a server secret", async () => {
    vi.stubEnv("NEXTAUTH_SECRET", "");
    expect(await entrar("validar-aprendiz")).toBe("");
  });

  it.each([
    ["forged", async (c: string) => c.slice(0, -2) + (c.endsWith("AA") ? "BB" : "AA")],
    ["moved to another identity", async (c: string) => c.replace(/=[^.]+/, "=otro")],
    ["given a later expiry", async (c: string) => c.replace(/\.(\d+)\./, (_, v) => `.${Number(v) + 1}.`)],
    ["expired", async (c: string) => (vi.advanceTimersByTime(8 * 3_600_000 + 1), c)],
    ["signed with another secret", async (c: string) => (vi.stubEnv("NEXTAUTH_SECRET", "otro"), c)],
  ])("is honoured once %s", async (_caso, alterar) => {
    const cookie = await alterar(await marca());
    await inundar();
    expect(await pasa(cookie)).toBe(false);
  });
});
