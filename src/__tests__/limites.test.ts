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
  type Login = Awaited<ReturnType<typeof cargarLogin>>;
  const fallar = async (login: Login, veces: number, email: string, ip?: string) => {
    for (let i = 0; i < veces; i++) await login(email, "mala", ip).catch(() => {});
  };
  const dentro = { id: "i1" };
  const marca = async (email = instructor.email, password = instructor.password) => {
    const { marcaEquipo, huella } = await import("@/lib/limite-login");
    return `evaltic-equipo=${marcaEquipo(email, huella(password))}`;
  };

  it("blocks one account after 50 failures from anywhere, for 15 minutes", async () => {
    const login = await cargarLogin();
    await fallar(login, 49, instructor.email);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject(dentro);
    // The success above did not use up the ceiling
    await fallar(login, 1, instructor.email);
    await expect(login(` ${instructor.email.toUpperCase()}`, CLAVE)).rejects.toThrow("DemasiadosIntentos");
    await expect(login(instructor.email, CLAVE, "10.0.0.2")).rejects.toThrow("DemasiadosIntentos");
    vi.advanceTimersByTime(15 * 60_000 + 1);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject(dentro);
  });

  it("does not block an account for what others on the shared address failed", async () => {
    const login = await cargarLogin();
    for (let i = 0; i < 10; i++) await fallar(login, 5, `otro${i}@sena.edu.co`);
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject(dentro);
  }, 60_000);

  it("holds the limit for requests sent together", async () => {
    const login = await cargarLogin();
    const fin = await Promise.allSettled(Array.from({ length: 60 }, () => login(instructor.email, "mala")));
    // One running and three waiting; the rest are turned away without being checked
    expect(fin.filter((r) => r.status === "fulfilled")).toHaveLength(4);
    // Those do not count as failures
    await expect(login(instructor.email, CLAVE)).resolves.toMatchObject(dentro);
  }, 60_000);

  it("answers the same for an account that does not exist", async () => {
    const login = await cargarLogin();
    await fallar(login, 50, "nadie@sena.edu.co");
    await expect(login("nadie@sena.edu.co", "mala")).rejects.toThrow("DemasiadosIntentos");
  }, 60_000);

  it("keeps an account blocked however many other emails are tried", async () => {
    const { reservarIntento } = await import("@/lib/limite-login");
    for (let i = 0; i < 50; i++) reservarIntento(instructor.email, undefined, "huella");
    for (let i = 0; i < 10_001; i++) reservarIntento(`inventado${i}@x.co`);
    expect(reservarIntento(instructor.email, undefined, "huella")).toBeNull();
  });

  it("lets a known browser in while others are blocked, within its own limit", async () => {
    const login = await cargarLogin();
    await fallar(login, 50, instructor.email);
    const cookie = await marca();
    await expect(login(instructor.email, CLAVE, "10.0.0.1", cookie)).resolves.toMatchObject(dentro);
    for (let i = 0; i < 8; i++) await login(instructor.email, "mala", "10.0.0.1", cookie);
    await expect(login(instructor.email, CLAVE, "10.0.0.1", cookie)).rejects.toThrow("DemasiadosIntentos");
  });

  it("ignores marks that are forged, for another account, from an old password or expired", async () => {
    const login = await cargarLogin();
    const vieja = await marca();
    vi.advanceTimersByTime(91 * 24 * 60 * 60_000);
    await fallar(login, 50, instructor.email);
    for (const cookie of [vieja, await marca("otro@sena.edu.co"), await marca(instructor.email, "anterior"), "evaltic-equipo=a.1.b"]) {
      await expect(login(instructor.email, CLAVE, "10.0.0.1", cookie)).rejects.toThrow("DemasiadosIntentos");
    }
  });
});

describe("the sign-in marks the browser", () => {
  const entrar = async (conSesion: boolean, cuerpo: string) => {
    vi.resetModules();
    vi.doMock("next-auth", () => ({
      default: () => async () =>
        new Response("{}", {
          headers: conSesion ? { "set-cookie": "next-auth.session-token=x; Path=/" } : {},
        }),
    }));
    vi.doMock("next-auth/jwt", () => ({ decode: async () => ({ instructorId: instructor.id }) }));
    db.instructor.findUnique.mockImplementation(async ({ where }) =>
      where.id === instructor.id ? instructor : null,
    );
    const { POST } = await import("@/app/api/auth/[...nextauth]/route");
    const res = await POST(
      new Request("http://test/api/auth/callback/credentials", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: cuerpo,
      }),
      {},
    );
    vi.doUnmock("next-auth");
    vi.doUnmock("next-auth/jwt");
    return res.headers.getSetCookie().find((c) => c.startsWith("evaltic-equipo="));
  };

  it("only after a successful one, for the account that signed in and not the one named in the body", async () => {
    expect(await entrar(false, "email=x")).toBeUndefined();
    const cookie = await entrar(true, "email=admin%40x.co&email=otro%40x.co&password=x");
    expect(cookie).toMatch(/HttpOnly/);
    const { marcaEquipo, huella, equipoConocido } = await import("@/lib/limite-login");
    void marcaEquipo;
    const valor = cookie!.split(";")[0];
    expect(equipoConocido(instructor.email, huella(instructor.password), valor)).toBeTruthy();
    expect(equipoConocido("admin@x.co", huella(instructor.password), valor)).toBeNull();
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

  it("allows 3000 requests a minute from one address unless told otherwise", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "");
    const estados = [];
    for (let i = 0; i < 3000; i++) estados.push(await pedir("/api/evaluacion/iniciar"));
    expect(estados.filter((e) => e === 429)).toEqual([]);
    expect(await pedir("/api/evaluacion/iniciar")).toBe(429);
  });

  it("limits a flood, ignoring forged earlier hops, without blocking submissions", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "5");
    for (let i = 0; i < 5; i++) await pedir("/api/evaluacion/iniciar");
    expect(await pedir("/api/evaluacion/iniciar", { "x-forwarded-for": "6.6.6.6, 10.0.0.1" })).toBe(429);
    expect(await pedir("/api/evaluacion/finalizar")).not.toBe(429);
  });

  it("gives no new budget for a forged X-Forwarded-For", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "5");
    for (let i = 0; i < 5; i++) await pedir("/api/evaluacion/iniciar");
    expect(await pedir("/api/evaluacion/iniciar", { "x-forwarded-for": "203.0.113.9" })).toBe(429);
  });

  it.each(["TRUSTED_PROXY_HOPS", "CLIENT_IP_HEADER"])("counts per address once %s declares a proxy", async (variable) => {
    vi.stubEnv("RATE_LIMIT_PER_MINUTE", "5");
    vi.stubEnv(variable, variable === "CLIENT_IP_HEADER" ? "x-forwarded-for" : "1");
    for (let i = 0; i < 5; i++) await pedir("/api/evaluacion/iniciar");
    expect(await pedir("/api/evaluacion/iniciar")).toBe(429);
    expect(await pedir("/api/evaluacion/iniciar", { "x-forwarded-for": "203.0.113.9" })).not.toBe(429);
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
