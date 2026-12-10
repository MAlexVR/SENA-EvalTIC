import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import bcrypt from "bcryptjs";

const db = vi.hoisted(() => ({ instructor: { findUnique: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("next-auth/jwt", () => ({ getToken: async () => null }));

import { Contador } from "@/lib/contador";
import { ipCliente } from "@/lib/ip-cliente";

const CLAVE = "Correcta1!";
const instructor = { id: "i1", email: "a@sena.edu.co", nombre: "A", isAdmin: false, password: bcrypt.hashSync(CLAVE, 4) };

// Fresh modules: every test starts with empty counters
const cargarLogin = async () => {
  const { authOptions } = await import("@/lib/auth");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { authorize } = (authOptions.providers[0] as any).options;
  return (email: string, password: string, ip = "10.0.0.1") =>
    authorize({ email, password }, { headers: { "x-forwarded-for": ip } });
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  db.instructor.findUnique.mockImplementation(async ({ where }) =>
    where.email === instructor.email ? instructor : null,
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("client address", () => {
  const headers = (h: Record<string, string>) => new Headers(h);

  it("takes the hop added by our own proxy, not what the client wrote", () => {
    expect(ipCliente(headers({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" }))).toBe("9.9.9.9");
  });

  it("can skip more trusted hops or read another header", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    expect(ipCliente(headers({ "x-forwarded-for": "1.1.1.1, 9.9.9.9, 172.16.0.1" }))).toBe("9.9.9.9");
    vi.stubEnv("CLIENT_IP_HEADER", "cf-connecting-ip");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "");
    expect(ipCliente(headers({ "cf-connecting-ip": "8.8.8.8", "x-forwarded-for": "1.1.1.1" }))).toBe("8.8.8.8");
  });

  it("groups requests without the header together", () => {
    expect(ipCliente(headers({}))).toBe("desconocida");
  });
});

describe("bounded counter", () => {
  it("never keeps more keys than its maximum and forgets after the window", () => {
    const contador = new Contador(100);
    for (let i = 0; i < 500; i++) contador.sumar(`k${i}`, 1000);
    expect(contador.claves).toBeLessThanOrEqual(100);
    expect(contador.total("k499")).toBe(1);
    vi.advanceTimersByTime(1001);
    expect(contador.total("k499")).toBe(0);
  });
});

describe("instructor login throttling", () => {
  const fallar = async (login: Awaited<ReturnType<typeof cargarLogin>>, veces: number, email: string, ip?: string) => {
    for (let i = 0; i < veces; i++) await login(email, "mala", ip).catch(() => {});
  };

  it("blocks one account from one address, whatever its spelling, for a while", async () => {
    const login = await cargarLogin();
    await fallar(login, 8, instructor.email);
    await expect(login(` ${instructor.email.toUpperCase()}`, "mala")).rejects.toThrow("DemasiadosIntentos");
    await expect(login(instructor.email, CLAVE)).rejects.toThrow("DemasiadosIntentos");
    // The owner elsewhere is not affected, and the block ends on its own
    await expect(login(instructor.email, CLAVE, "10.0.0.2")).resolves.toMatchObject({ id: "i1" });
    vi.advanceTimersByTime(15 * 60_000 + 1);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject({ id: "i1" });
  });

  it("answers the same for an account that does not exist", async () => {
    const login = await cargarLogin();
    await expect(login("nadie@sena.edu.co", "mala")).resolves.toBeNull();
    await fallar(login, 7, "nadie@sena.edu.co");
    await expect(login("nadie@sena.edu.co", "mala")).rejects.toThrow("DemasiadosIntentos");
  });

  it("forgets the failures after a successful sign in", async () => {
    const login = await cargarLogin();
    await fallar(login, 7, instructor.email);
    await login(instructor.email, CLAVE);
    await fallar(login, 7, instructor.email);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject({ id: "i1" });
  });

  it("caps one account attacked from many addresses", async () => {
    const login = await cargarLogin();
    for (let i = 0; i < 50; i++) await login(instructor.email, "mala", `10.1.0.${i}`);
    await expect(login(instructor.email, "mala", "10.2.0.1")).rejects.toThrow("DemasiadosIntentos");
  });

  it("caps one address trying many accounts", async () => {
    const login = await cargarLogin();
    for (let i = 0; i < 40; i++) await login(`u${i}@sena.edu.co`, "mala");
    await expect(login("otro@sena.edu.co", "mala")).rejects.toThrow("DemasiadosIntentos");
  }, 60_000);
});

describe("learner request limits", () => {
  const pedir = async (ruta: string, headers: Record<string, string> = {}) => {
    const { proxy } = await import("@/proxy");
    const res = await proxy(
      new NextRequest(`http://test${ruta}`, {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.1", ...headers },
      }),
    );
    return res.status;
  };

  it("lets a classroom of 40 behind one address start and finish together", async () => {
    const estados = [];
    for (let i = 0; i < 40; i++) {
      for (const ruta of ["validar-ficha", "validar-aprendiz", "iniciar", "heartbeat", "heartbeat", "finalizar"]) {
        estados.push(await pedir(`/api/evaluacion/${ruta}`));
      }
    }
    expect(estados.filter((e) => e === 429)).toEqual([]);
  });

  it("limits a flood, ignoring forged earlier hops, without blocking submissions", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "5");
    for (let i = 0; i < 5; i++) await pedir("/api/evaluacion/iniciar");
    expect(await pedir("/api/evaluacion/iniciar", { "x-forwarded-for": "6.6.6.6, 10.0.0.1" })).toBe(429);
    expect(await pedir("/api/evaluacion/finalizar")).not.toBe(429);
  });

  it("runs on API requests that claim to be prefetches", async () => {
    const { config } = await import("@/proxy");
    for (const headers of [{ purpose: "prefetch" }, { "next-router-prefetch": "1" }]) {
      expect(
        unstable_doesMiddlewareMatch({ config, url: "/api/evaluacion/iniciar", headers }),
      ).toBe(true);
    }
    expect(unstable_doesMiddlewareMatch({ config, url: "/_next/static/a.js" })).toBe(false);
  });
});
