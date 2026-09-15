import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addTracksSchema, removeTracksSchema } from "@/lib/validators";
import { addTracksToPlaylist, getValidAccessToken, removeTracksFromPlaylist } from "@/lib/spotify";
import { cacheTracks } from "@/lib/track-cache";

// This route previously only exported POST/DELETE — there was no GET here
// at all, so clicking a playlist to view its tracks had nowhere to land
// (a 405). Mirrors the liked-tracks GET's response shape so the frontend
// can render both with the same track-list component.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: playlistId } = await params;
  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: session.spotifyUserId },
  });
  if (!playlist) {
    return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
  }

  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 100, 1), 500);
  const offset = Math.max(Number(request.nextUrl.searchParams.get("offset")) || 0, 0);

  const [rows, total] = await Promise.all([
    prisma.playlistTrack.findMany({
      where: { playlistId },
      include: {
        track: {
          include: { trackArtists: { include: { artist: true }, orderBy: { role: "asc" } } },
        },
      },
      orderBy: { addedAt: "desc" },
      take: limit,
      skip: offset,
    }),
    prisma.playlistTrack.count({ where: { playlistId } }),
  ]);

  const formatted = rows.map((pt) => ({
    id: pt.track.id,
    name: pt.track.name,
    isrc: pt.track.isrc,
    albumName: pt.track.albumName,
    releaseDate: pt.track.releaseDate,
    durationMs: pt.track.durationMs,
    explicit: pt.track.explicit,
    addedAt: pt.addedAt,
    source: pt.source,
    artists: pt.track.trackArtists.map((ta) => ({
      id: ta.artist.id,
      name: ta.artist.name,
      role: ta.role,
      languageTag: ta.artist.languageTag,
      genres: ta.artist.genres,
    })),
    primaryArtist:
      pt.track.trackArtists.find((ta) => ta.role === "primary")?.artist ??
      pt.track.trackArtists[0]?.artist,
  }));

  return NextResponse.json({ tracks: formatted, total });
}

// how_it_works.md §5/§6: adding a real song to a real playlist — whether
// picked from the filter builder (already-liked songs) or from full-catalog
// search — previously had nowhere to land. This is that endpoint.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: playlistId } = await params;
  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: session.spotifyUserId },
  });
  if (!playlist) {
    return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
  }

  const parsed = addTracksSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Track payload is invalid" }, { status: 400 });
  }

  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const { tracks } = parsed.data;

  // Tracks from full-catalog search may not exist in our cache yet — make
  // sure they (and their artists) do before recording playlist_tracks rows.
  await cacheTracks(tracks, accessToken);

  await addTracksToPlaylist(
    accessToken,
    playlistId,
    tracks.map((t) => `spotify:track:${t.id}`),
  );

  await prisma.$transaction([
    prisma.playlistTrack.createMany({
      data: tracks.map((t) => ({ playlistId, trackId: t.id, source: "manual" })),
      skipDuplicates: true,
    }),
    // Manually adding a track back is the mirror image of an undo — clear
    // any exclusion so future auto-sort runs aren't blocked from it either.
    prisma.exclusion.deleteMany({
      where: { userId: session.spotifyUserId, playlistId, trackId: { in: tracks.map((t) => t.id) } },
    }),
    prisma.playlist.update({ where: { id: playlistId }, data: { updatedAt: new Date() } }),
  ]);

  return NextResponse.json({ added: tracks.length });
}

// how_it_works.md §12: removing an automated add should write an exclusion
// so the same rule doesn't silently re-add it on the next sync.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: playlistId } = await params;
  const playlist = await prisma.playlist.findFirst({
    where: { id: playlistId, userId: session.spotifyUserId },
  });
  if (!playlist) {
    return NextResponse.json({ error: "Playlist not found" }, { status: 404 });
  }

  const parsed = removeTracksSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Track payload is invalid" }, { status: 400 });
  }

  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const { trackIds } = parsed.data;

  const existingRows = await prisma.playlistTrack.findMany({
    where: { playlistId, trackId: { in: trackIds } },
  });

  await removeTracksFromPlaylist(
    accessToken,
    playlistId,
    trackIds.map((id) => `spotify:track:${id}`),
  );

  const automatedTrackIds = existingRows.filter((r) => r.source === "automation").map((r) => r.trackId);

  await prisma.$transaction([
    prisma.playlistTrack.deleteMany({ where: { playlistId, trackId: { in: trackIds } } }),
    ...(automatedTrackIds.length > 0
      ? [
          prisma.exclusion.createMany({
            data: automatedTrackIds.map((trackId) => ({
              userId: session.spotifyUserId!,
              trackId,
              playlistId,
            })),
            skipDuplicates: true,
          }),
        ]
      : []),
  ]);

  return NextResponse.json({ removed: trackIds.length });
}