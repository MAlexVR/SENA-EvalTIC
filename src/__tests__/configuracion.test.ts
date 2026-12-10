import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("next-auth/jwt", () => ({ getToken: async () => null }));

const pedir = async (flag: string | undefined, entorno = "production", ruta = "iniciar") => {
  vi.stubEnv("NODE_ENV", entorno);
  vi.stubEnv("NEXT_PUBLIC_USE_DB_BACKEND", flag);
  const { proxy } = await import("@/proxy");
  return proxy(new NextRequest(`http://test/api/evaluacion/${ruta}`, { method: "POST" }));
};

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllEnvs());

describe("the legacy JSON mode is never reached by omission", () => {
  it.each([undefined, "", "TRUE", "1"])("stops the learner API with the flag %j", async (flag) => {
    for (const ruta of ["iniciar", "finalizar", "validar-ficha", "validar-aprendiz"]) {
      const res = await pedir(flag, "production", ruta);
      expect(res.status).toBe(503);
      expect((await res.json()).error).toContain("NEXT_PUBLIC_USE_DB_BACKEND");
    }
  });

  it.each([
    ["true", "production"],
    ["false", "production"],
    [undefined, "development"],
    [undefined, "test"],
  ])("lets %j through in %s", async (flag, entorno) => {
    expect((await pedir(flag, entorno)).status).toBe(200);
  });
});
