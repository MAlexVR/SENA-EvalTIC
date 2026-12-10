/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from "vitest";

const db = vi.hoisted(() => ({ instructor: { findUnique: vi.fn() } }));
vi.mock("@/lib/prisma", () => ({ prisma: db }));

import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";

const callbacks = authOptions.callbacks as any;
const cuenta = { id: "i1", email: "a@sena.edu.co", nombre: "A", isAdmin: true, password: bcrypt.hashSync("Correcta1!", 4) };

const entrar = async () => {
  db.instructor.findUnique.mockResolvedValue(cuenta);
  const user = await (authOptions.providers[0] as any).options.authorize(
    { email: cuenta.email, password: "Correcta1!" },
    { headers: {} },
  );
  return callbacks.jwt({ token: {}, user });
};
/** The next request made with that cookie */
const sesion = async (token: any) =>
  callbacks.session({
    session: { user: { email: cuenta.email }, expires: "" },
    token: await callbacks.jwt({ token }),
  });

beforeEach(() => vi.resetAllMocks());

describe("a signed-in instructor is checked on every request", () => {
  it("keeps the session while the account is unchanged", async () => {
    const token = await entrar();
    expect((await sesion(token)).user).toMatchObject({ instructorId: "i1", isAdmin: true });
  });

  it.each([
    ["the account was deleted", null],
    ["the password changed", { ...cuenta, password: bcrypt.hashSync("Otra1234!", 4) }],
  ])("ends it when %s", async (_caso, actual) => {
    const token = await entrar();
    db.instructor.findUnique.mockResolvedValue(actual);
    // next-auth reads an empty session as signed out
    expect(await sesion(token)).toEqual({});
    db.instructor.findUnique.mockResolvedValue(cuenta);
    expect(await sesion(token)).toEqual({});
  });

  it("drops the admin role as soon as it is removed", async () => {
    const token = await entrar();
    db.instructor.findUnique.mockResolvedValue({ ...cuenta, isAdmin: false });
    expect((await sesion(token)).user).toMatchObject({ instructorId: "i1", isAdmin: false });
  });

  it("ends sessions issued before this check existed", async () => {
    db.instructor.findUnique.mockResolvedValue(cuenta);
    expect(await sesion({ instructorId: "i1", isAdmin: true })).toEqual({});
  });
});
