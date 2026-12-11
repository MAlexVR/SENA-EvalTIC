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
  return (email: string, password: string, ip = "10.0.0.1", cookie = "") =>
    authorize({ email, password }, { headers: { "x-forwarded-for": ip, cookie } });
};
/** A sign-in that has to wait out the pause of an over-limit attempt. */
const trasLaPausa = async <T>(intento: Promise<T>) => {
  let listo = false;
  void intento.then(() => (listo = true), () => (listo = true));
  await vi.advanceTimersByTimeAsync(2900);
  expect(listo).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  return intento;
};

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date", "setTimeout"] });
  vi.stubEnv("NEXTAUTH_SECRET", "secreto-de-prueba");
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
    for (let i = 0; i < veces; i++) await login(email, "mala", ip);
  };
  const dentro = { id: "i1" };

  it("slows one account from one address after repeated failures, and the right password still gets in", async () => {
    const login = await cargarLogin();
    await fallar(login, 8, instructor.email);
    await expect(trasLaPausa(login(` ${instructor.email.toUpperCase()}`, "mala"))).resolves.toBeNull();
    await expect(trasLaPausa(login(instructor.email, CLAVE))).resolves.toMatchObject(dentro);
  });

  it("allows one guess at a time once over the limit", async () => {
    const login = await cargarLogin();
    await fallar(login, 8, instructor.email);
    const primero = login(instructor.email, "mala");
    await expect(login(instructor.email, "mala")).rejects.toThrow("DemasiadosIntentos");
    await expect(login(instructor.email, CLAVE)).rejects.toThrow("DemasiadosIntentos");
    await expect(trasLaPausa(primero)).resolves.toBeNull();
    // Elsewhere nothing changed
    await expect(login(instructor.email, CLAVE, "10.0.0.2")).resolves.toMatchObject(dentro);
  });

  it("holds the limit for requests sent together", async () => {
    const login = await cargarLogin();
    const todos = Array.from({ length: 30 }, () => login(instructor.email, "mala"));
    const fin = Promise.allSettled(todos);
    await vi.advanceTimersByTimeAsync(3100);
    const rechazados = (await fin).filter((r) => r.status === "rejected");
    expect(rechazados).toHaveLength(21);
  });

  it("answers the same for an account that does not exist", async () => {
    const login = await cargarLogin();
    await fallar(login, 8, "nadie@sena.edu.co");
    const primero = login("nadie@sena.edu.co", "mala");
    await expect(login("nadie@sena.edu.co", "mala")).rejects.toThrow("DemasiadosIntentos");
    await expect(trasLaPausa(primero)).resolves.toBeNull();
  });

  it("forgets the failures after a successful sign in", async () => {
    const login = await cargarLogin();
    await fallar(login, 7, instructor.email);
    await login(instructor.email, CLAVE);
    await fallar(login, 7, instructor.email);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject(dentro);
  });

  it("does not let an attack from many addresses lock the owner out", async () => {
    const login = await cargarLogin();
    for (let i = 0; i < 50; i++) await login(instructor.email, "mala", `10.1.0.${i}`);
    // Guessing together is bounded for the account as a whole
    const juntos = Array.from({ length: 12 }, (_, i) => login(instructor.email, "mala", `10.3.0.${i}`));
    const fin = Promise.allSettled(juntos);
    await vi.advanceTimersByTimeAsync(3100);
    expect((await fin).filter((r) => r.status === "rejected")).toHaveLength(7);
    await expect(trasLaPausa(login(instructor.email, CLAVE, "10.2.0.1"))).resolves.toMatchObject(dentro);
  });

  it("slows one address trying many accounts, without blocking the right password", async () => {
    const login = await cargarLogin();
    for (let i = 0; i < 40; i++) await login(`u${i}@sena.edu.co`, "mala");
    await expect(trasLaPausa(login(instructor.email, CLAVE))).resolves.toMatchObject(dentro);
  }, 60_000);

  it("never slows a browser that already signed in to that account", async () => {
    const { marcaEquipo } = await import("@/lib/limite-login");
    const login = await cargarLogin();
    await fallar(login, 8, instructor.email);
    const atacante = login(instructor.email, "mala");
    const cookie = `otra=1; evaltic-equipo=${marcaEquipo(instructor.email)}`;
    await expect(login(instructor.email, CLAVE, "10.0.0.1", cookie)).resolves.toMatchObject(dentro);
    // Not a mark for another account, nor a forged one
    for (const mala of [marcaEquipo("otro@sena.edu.co"), "abc.def"]) {
      await expect(login(instructor.email, CLAVE, "10.0.0.1", `evaltic-equipo=${mala}`)).rejects.toThrow();
    }
    await trasLaPausa(atacante);
  });

  it("gives a known browser a limited number of guesses too", async () => {
    const { marcaEquipo } = await import("@/lib/limite-login");
    const login = await cargarLogin();
    const cookie = `evaltic-equipo=${marcaEquipo(instructor.email)}`;
    for (let i = 0; i < 16; i++) await login(instructor.email, "mala", "10.0.0.1", cookie);
    await expect(trasLaPausa(login(instructor.email, "mala", "10.0.0.1", cookie))).resolves.toBeNull();
  });
});

describe("the sign-in marks the browser", () => {
  const entrar = async (conSesion: boolean) => {
    vi.resetModules();
    vi.doMock("next-auth", () => ({
      default: () => async () =>
        new Response("{}", {
          headers: conSesion ? { "set-cookie": "next-auth.session-token=x; Path=/" } : {},
        }),
    }));
    const { POST } = await import("@/app/api/auth/[...nextauth]/route");
    const res = await POST(
      new Request("http://test/api/auth/callback/credentials", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ email: instructor.email, password: "x" }).toString(),
      }),
      {},
    );
    vi.doUnmock("next-auth");
    return res.headers.getSetCookie().find((c) => c.startsWith("evaltic-equipo="));
  };

  it("only after a successful one", async () => {
    expect(await entrar(false)).toBeUndefined();
    const cookie = await entrar(true);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).not.toContain("sena.edu.co");
  });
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
