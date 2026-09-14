import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createPlaylistSchema } from "@/lib/validators";
import { createPlaylist, getValidAccessToken } from "@/lib/spotify";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const playlists = await prisma.playlist.findMany({
    where: { userId: session.spotifyUserId },
    include: {
      _count: { select: { playlistTracks: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ playlists });
}

// how_it_works.md §5/§9: there was previously no way to create a playlist
// at all in the app — the filter builder and rule targets both assumed one
// already existed. This is the missing piece that made both dead on arrival.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = createPlaylistSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Playlist payload is invalid" }, { status: 400 });
  }

  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const created = await createPlaylist(accessToken, parsed.data.name, parsed.data.description);

  const playlist = await prisma.playlist.create({
    data: {
      id: created.id,
      userId: session.spotifyUserId,
      name: created.name,
      isAppManaged: true,
    },
  });

  return NextResponse.json({ playlist }, { status: 201 });
}