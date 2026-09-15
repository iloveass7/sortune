import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Companion to /api/notifications/[id]/acknowledge — dismissing a big
// backlog one at a time (the only option before this) is exactly how the
// unread count stays stuck for a while even once someone's actively
// clearing it. This does the same acknowledge in one query for everything
// currently unread.
export async function POST() {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await prisma.automationLog.updateMany({
    where: { userId: session.spotifyUserId, acknowledged: false },
    data: { acknowledged: true },
  });

  return NextResponse.json({ acknowledged: result.count });
}