import { PrismaClient } from "@/generated/prisma/client";
import { createDatabaseAdapter } from "@/lib/db-adapter";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    // Prisma 7 requires adapter — cannot instantiate without one.
    // Return a proxy that defers the error to actual usage (safe for module evaluation at build time).
    return new Proxy({} as PrismaClient, {
      get() {
        throw new Error("DATABASE_URL is not set — PrismaClient is unavailable");
      },
    });
  }

  // Neon (HTTP) o PostgreSQL estándar según DATABASE_URL / DATABASE_DRIVER
  const adapter = createDatabaseAdapter(connectionString);

  return new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
