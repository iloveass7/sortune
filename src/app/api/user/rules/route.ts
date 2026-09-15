import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { ruleSchema } from "@/lib/validators";
import { backfillRuleForUser } from "@/lib/sync";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rules = await prisma.rule.findMany({
    where: { userId: session.spotifyUserId },
    include: {
      targetPlaylist: { select: { id: true, name: true } },
      _count: { select: { playlistTracks: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ rules });
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = ruleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid rule" },
      { status: 400 },
    );
  }
  const { tagType, tagValue, targetPlaylistId } = parsed.data;

  const targetPlaylist = await prisma.playlist.findFirst({
    where: { id: targetPlaylistId, userId: session.spotifyUserId },
    select: { id: true },
  });
  if (!targetPlaylist) {
    return NextResponse.json({ error: "Target playlist not found" }, { status: 404 });
  }

  const rule = await prisma.rule.create({
    data: {
      userId: session.spotifyUserId,
      tagType,
      tagValue,
      targetPlaylistId,
    },
    include: { targetPlaylist: { select: { id: true, name: true } } },
  });

  // Apply the new rule against songs the user already liked, not just
  // future ones — this is the step that previously never happened.
  const backfill = await backfillRuleForUser(session.spotifyUserId, rule);

  return NextResponse.json(
    { rule, backfilled: backfill.added, backfillError: backfill.error },
    { status: 201 },
  );
}