import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({ instructor: { findUnique: vi.fn() }, asignacion: { findMany: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/config", () => ({ APP_CONFIG: { useDatabaseBackend: true } }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

import { registrarError } from "@/lib/registro";
import nextConfig from "../../next.config";
import { proxy } from "@/proxy";

const SECRETO = "ana@example.com 1020304050";
const registrado = () => vi.mocked(console.error).mock.calls.flat().map(String).join("\n");

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("errors keep their details to themselves", () => {
  it("logs the kind, code and place, never the message", () => {
    const error = Object.assign(new TypeError(`Invalid\nvalue ${SECRETO}`), { code: "P2023" });
    registrarError("Al guardar", error);
    expect(registrado()).toContain("TypeError");
    expect(registrado()).toContain("P2023");
    expect(registrado()).toContain("errores.test");
    expect(registrado()).not.toContain(SECRETO);
    registrarError("Otro", SECRETO);
    expect(registrado()).not.toContain(SECRETO);
  });

  it("answers a failed upload with a reference, not the exception", async () => {
    db.instructor.findUnique.mockRejectedValue(new Error(`cloudinary said ${SECRETO}`));
    const { POST } = await import("@/app/api/instructor/upload-image/route");
    const res = await POST(new NextRequest("http://test/x", { method: "POST" }));
    const { error } = await res.json();
    expect(res.status).toBe(500);
    expect(error).not.toContain("cloudinary");
    const [, referencia] = error.match(/Referencia: (\w+)/)!;
    expect(registrado()).toContain(referencia);
    expect(registrado()).not.toContain(SECRETO);
  });

  it("does not log what the database was asked for", async () => {
    db.asignacion.findMany.mockRejectedValue(new Error(`where cedula ${SECRETO}`));
    const { GET } = await import("@/app/api/evaluacion/validar-ficha/route");
    expect((await GET(new NextRequest("http://test/x?numero=1"))).status).toBe(500);
    expect(registrado()).not.toContain(SECRETO);
  });
});

describe("response headers", () => {
  it("do not advertise the framework and restrict what a page may do", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const [{ headers }] = await nextConfig.headers!();
    expect(headers).toContainEqual({ key: "Cross-Origin-Opener-Policy", value: "same-origin" });
    const csp = (await proxy(new NextRequest("http://test/"))).headers.get("content-security-policy")!;
    for (const regla of ["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"]) {
      expect(csp).toContain(regla);
    }
  });
});
