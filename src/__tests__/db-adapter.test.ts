import { describe, it, expect } from "vitest";
import { resolveDatabaseDriver } from "../lib/db-adapter";

describe("resolveDatabaseDriver", () => {
  it("keeps the Neon driver for Neon hosts", () => {
    expect(resolveDatabaseDriver("postgresql://u:p@ep-x-pooler.us-east-1.aws.neon.tech/db")).toBe("neon");
  });
  it("uses the standard driver for any other host", () => {
    expect(resolveDatabaseDriver("postgresql://u:p@postgres:5432/db")).toBe("pg");
    expect(resolveDatabaseDriver("postgresql://u:p@neon.tech.example.com/db")).toBe("pg");
  });
  it("honours an explicit DATABASE_DRIVER", () => {
    expect(resolveDatabaseDriver("postgresql://u:p@postgres/db", "neon")).toBe("neon");
  });
  it("rejects an unknown DATABASE_DRIVER", () => {
    expect(() => resolveDatabaseDriver("postgresql://u:p@postgres/db", "mysql")).toThrow(/DATABASE_DRIVER/);
  });
});
