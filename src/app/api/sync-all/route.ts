import { NextRequest, NextResponse } from "next/server";
import { syncAllUsers } from "@/lib/sync";

export async function POST(request: NextRequest) {
  const expected = process.env.SYNC_ALL_SECRET;
  const received = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  if (!expected || received !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await syncAllUsers();
  return NextResponse.json(summary);
}
