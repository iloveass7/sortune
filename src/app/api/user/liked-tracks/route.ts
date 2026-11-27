import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { likeTracksSchema, likedTrackFilterSchema } from "@/lib/validators";
import { getValidAccessToken, likeTracks } from "@/lib/spotify";
import { cacheTracks } from "@/lib/track-cache";
import { Prisma } from "@/generated/prisma";

// how_it_works.md §5: the filter builder needs to query liked songs by
// artist/genre/language/era. Previously this endpoint only supported plain
// pagination with no filters, so there was no way to preview matches before
// creating a playlist from them.
export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = likedTrackFilterSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid filter parameters" }, { status: 400 });
  }

  const { artistId, language, genre, yearFrom, yearTo, limit = 50, offset = 0 } = parsed.data;

  const where: Prisma.LikedTrackWhereInput = {
    userId: session.spotifyUserId,
    ...(yearFrom || yearTo
      ? {
          track: {
            releaseDate: {
              ...(yearFrom ? { gte: new Date(`${yearFrom}-01-01`) } : {}),
              ...(yearTo ? { lte: new Date(`${yearTo}-12-31`) } : {}),
            },
          },
        }
      : {}),
    ...(artistId || language
      ? {
          track: {
            trackArtists: {
              some: {
                role: "primary",
                ...(artistId ? { artistId } : {}),
                ...(language ? { artist: { languageTag: language } } : {}),
              },
            },
          },
        }
      : {}),
  };

  // Genre lives in a jsonb array per-artist; filtering that in SQL needs a
  // JSON containment operator that's easy to get subtly wrong without a
  // live Postgres to verify against, so it's applied in memory instead —
  // fine at this app's scale (a handful of personal libraries).
  const fetchLimit = genre ? Math.max(limit * 5, 300) : limit;
  const fetchOffset = genre ? 0 : offset;

  const [tracksRaw, totalRaw] = await Promise.all([
    prisma.likedTrack.findMany({
      where,
      include: {
        track: {
          include: {
            trackArtists: { include: { artist: true }, orderBy: { role: "asc" } },
          },
        },
      },
      orderBy: { addedAt: "desc" },
      take: fetchLimit,
      skip: fetchOffset,
    }),
    prisma.likedTrack.count({ where }),
  ]);

  let tracks = tracksRaw;
  let total = totalRaw;

  if (genre) {
    const needle = genre.toLowerCase();
    const matchesGenre = (lt: (typeof tracksRaw)[number]) => {
      const primary = lt.track.trackArtists.find((ta) => ta.role === "primary") ?? lt.track.trackArtists[0];
      const genres = Array.isArray(primary?.artist.genres) ? (primary.artist.genres as string[]) : [];
      const lastfmTags = Array.isArray(primary?.artist.lastfmTags) ? (primary.artist.lastfmTags as string[]) : [];
      return [...genres, ...lastfmTags].some((g) => g.toLowerCase().includes(needle));
    };
    const filtered = tracksRaw.filter(matchesGenre);
    total = filtered.length;
    tracks = filtered.slice(offset, offset + limit);
  }

  const formatted = tracks.map((lt) => ({
    id: lt.track.id,
    name: lt.track.name,
    isrc: lt.track.isrc,
    albumName: lt.track.albumName,
    releaseDate: lt.track.releaseDate,
    durationMs: lt.track.durationMs,
    explicit: lt.track.explicit,
    addedAt: lt.addedAt,
    artists: lt.track.trackArtists.map((ta) => ({
      id: ta.artist.id,
      name: ta.artist.name,
      role: ta.role,
      languageTag: ta.artist.languageTag,
      genres: ta.artist.genres,
    })),
    primaryArtist:
      lt.track.trackArtists.find((ta) => ta.role === "primary")?.artist ??
      lt.track.trackArtists[0]?.artist,
  }));

  return NextResponse.json({ tracks: formatted, total });
}

// how_it_works.md §6: "add to Liked Songs" quick action from catalog search.
export async function POST(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = likeTracksSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Track payload is invalid" }, { status: 400 });
  }

  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const { tracks } = parsed.data;

  await likeTracks(accessToken, tracks.map((t) => t.id));
  await cacheTracks(tracks, accessToken);
  await prisma.likedTrack.createMany({
    data: tracks.map((t) => ({ userId: session.spotifyUserId!, trackId: t.id, addedAt: new Date() })),
    skipDuplicates: true,
  });

  return NextResponse.json({ liked: tracks.length });
}