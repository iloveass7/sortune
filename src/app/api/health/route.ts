import { NextResponse } from "next/server";
import { hasDatabaseConfig } from "@/lib/env";
import { prisma } from "@/lib/db";

export async function GET() {
  const checks = {
    app: true,
    database: false,
  };

  if (hasDatabaseConfig()) {
    try {
      await prisma.$queryRaw`select 1`;
      checks.database = true;
    } catch {
      checks.database = false;
    }
  }

  return NextResponse.json(
    {
      status: checks.database || !hasDatabaseConfig() ? "ok" : "degraded",
      checks,
    },
    { status: checks.database || !hasDatabaseConfig() ? 200 : 503 },
  );
}
