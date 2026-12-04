import { PrismaNeonHttp } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";

export type DatabaseDriver = "neon" | "pg";

// Neon hosts use the HTTP driver; any other PostgreSQL uses node-postgres.
export function resolveDatabaseDriver(url: string, override?: string): DatabaseDriver {
  if (override) {
    if (override !== "neon" && override !== "pg") {
      throw new Error(`DATABASE_DRIVER must be "neon" or "pg", got "${override}"`);
    }
    return override;
  }
  return new URL(url).hostname.endsWith(".neon.tech") ? "neon" : "pg";
}

export function createDatabaseAdapter(url: string) {
  return resolveDatabaseDriver(url, process.env.DATABASE_DRIVER) === "neon"
    ? new PrismaNeonHttp(url, {})
    : new PrismaPg({ connectionString: url });
}
