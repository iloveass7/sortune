import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createPrismaClient() {
  const adapter = process.env.DATABASE_URL
    ? new PrismaPg({ connectionString: process.env.DATABASE_URL })
    : undefined;

  return new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });
}

function createUnavailablePrismaClient() {
  const unavailable = () => {
    throw new Error("Prisma is unavailable because DATABASE_URL is not configured.");
  };

  return new Proxy(
    {},
    {
      get() {
        return new Proxy(unavailable, {
          apply: () => unavailable(),
          get: () => unavailable,
        });
      },
      apply: () => unavailable(),
    },
  ) as PrismaClient;
}

export const prisma =
  globalForPrisma.prisma ??
  (process.env.DATABASE_URL ? createPrismaClient() : createUnavailablePrismaClient());

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
