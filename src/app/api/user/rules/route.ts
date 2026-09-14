import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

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

  const body = await request.json();
  const { tagType, tagValue, targetPlaylistId } = body;

  if (!tagType || !tagValue || !targetPlaylistId) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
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

  return NextResponse.json({ rule }, { status: 201 });
}