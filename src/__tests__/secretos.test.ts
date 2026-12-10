import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const db = vi.hoisted(() => ({ instructor: { update: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/auth-utils", () => ({
  requireInstructor: async () => ({ user: { instructorId: "inst-1" } }),
}));

const guardar = async (body: unknown) => {
  const { PUT } = await import("@/app/api/instructor/perfil/route");
  return PUT(new NextRequest("http://test/x", { method: "PUT", body: JSON.stringify(body) }));
};

beforeEach(() => {
  vi.resetAllMocks();
  db.instructor.update.mockResolvedValue({ emailNotificaciones: false });
});
afterEach(() => vi.unstubAllEnvs());

describe("integration secrets are never stored in plain text", () => {
  it.each([
    ["resendApiKey", undefined],
    ["cloudinaryApiSecret", undefined],
    ["resendApiKey", "corta"],
  ])("refuses to save %s with ENCRYPTION_KEY %j", async (campo, clave) => {
    vi.stubEnv("ENCRYPTION_KEY", clave);
    const res = await guardar({ [campo]: "secreto-123" });
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("ENCRYPTION_KEY");
    expect(db.instructor.update).not.toHaveBeenCalled();
  });

  it("still saves other settings and clears secrets without a key", async () => {
    vi.stubEnv("ENCRYPTION_KEY", undefined);
    expect((await guardar({ emailNotificaciones: true, resendApiKey: "", cloudinaryApiSecret: "****" })).status).toBe(200);
  });

  it("stores them encrypted with a key", async () => {
    vi.stubEnv("ENCRYPTION_KEY", "ab".repeat(32));
    expect((await guardar({ cloudinaryApiSecret: "secreto-123" })).status).toBe(200);
    expect(db.instructor.update.mock.calls[0][0].data.cloudinaryApiSecret).not.toContain("secreto");
  });
});
