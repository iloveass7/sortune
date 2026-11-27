import "server-only";
import { prisma } from "@/lib/db";
import { mapWithConcurrency } from "@/lib/concurrency";
import { resolveArtistTags } from "@/lib/language-tagging";
import { getArtistsBulk } from "@/lib/spotify";
import type { z } from "zod";
import type { trackInputSchema } from "@/lib/validators";

type TrackInput = z.infer<typeof trackInputSchema>;

/**
 * Shared by the search -> "add to playlist"/"add to Liked Songs" flows: a
 * track picked from Spotify's full catalog (not just the user's own liked
 * songs) may never have passed through sync before, so it and its artists
 * might not exist in our cache yet. Upserts them in bulk (same pattern as
 * the sync job) so playlist_tracks/liked_tracks foreign keys always have
 * something to point at, and best-effort tags any brand-new artist's
 * language/genre so it shows up correctly in the dashboard right away.
 */
export async function cacheTracks(tracks: TrackInput[], accessToken?: string) {
  if (tracks.length === 0) return;

  await prisma.track.createMany({
    data: tracks.map((t) => ({
      id: t.id,
      name: t.name,
      isrc: t.isrc ?? null,
      albumName: t.albumName ?? null,
      releaseDate: t.releaseDate ? new Date(t.releaseDate) : null,
      durationMs: t.durationMs ?? null,
      explicit: t.explicit ?? false,
    })),
    skipDuplicates: true,
  });

  const artistNameById = new Map<string, string>();
  const trackArtistRows: { trackId: string; artistId: string; role: string }[] = [];
  for (const t of tracks) {
    t.artists.forEach((artist, index) => {
      artistNameById.set(artist.id, artist.name);
      trackArtistRows.push({
        trackId: t.id,
        artistId: artist.id,
        role: index === 0 ? "primary" : "featured",
      });
    });
  }

  const allArtistIds = [...artistNameById.keys()];
  const existing = await prisma.artist.findMany({
    where: { id: { in: allArtistIds } },
    select: { id: true },
  });
  const existingIds = new Set(existing.map((a) => a.id));
  const newArtistIds = allArtistIds.filter((id) => !existingIds.has(id));

  await prisma.artist.createMany({
    data: newArtistIds.map((id) => ({ id, name: artistNameById.get(id)! })),
    skipDuplicates: true,
  });
  await prisma.trackArtist.createMany({ data: trackArtistRows, skipDuplicates: true });

  if (accessToken && newArtistIds.length > 0) {
    const fullArtists = await getArtistsBulk(accessToken, newArtistIds);
    // Was calling suggestLanguageFromGenres directly on artist.genres, which
    // is realistically empty post-Feb-2026 (see spotify.ts's getArtistsBulk
    // comment) — this is the one artist-tagging path that skipped the
    // Last.fm fallback resolveArtistTags exists for, so any artist first
    // seen via search-add or rule backfill (rather than regular sync)
    // silently never got a language tag or lastfmTags, which in turn starved
    // genre-rule matching (rule-matching.ts reads artist.lastfmTags too).
    await mapWithConcurrency(fullArtists, 5, async (artist) => {
      const resolved = await resolveArtistTags(artist.name, artist.genres);
      await prisma.artist.update({
        where: { id: artist.id },
        data: {
          genres: resolved.genres,
          languageTag: resolved.languageTag ?? undefined,
          languageSource: resolved.languageSource ?? undefined,
          lastfmTags: resolved.lastfmTags.length ? resolved.lastfmTags : undefined,
          catalogSyncedAt: new Date(),
        },
      });
    });
  }
}