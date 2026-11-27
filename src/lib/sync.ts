import "server-only";
import { prisma } from "@/lib/db";
import { hasDatabaseConfig } from "@/lib/env";
import { mapWithConcurrency } from "@/lib/concurrency";
import { resolveArtistTags } from "@/lib/language-tagging";
import { ruleMatchesTrack, releaseYearFromDate } from "@/lib/rule-matching";
import {
  getValidAccessToken,
  fetchLikedTracksSince,
  getArtistsBulk,
  addTracksToPlaylist,
  type SpotifyLikedItem,
} from "@/lib/spotify";

export type SyncSummary = {
  usersScanned: number;
  tracksAdded: number;
  notificationsCreated: number;
};

export type UserSyncResult = {
  tracksAdded: number;
  notificationsCreated: number;
  syncedAt: string;
  error?: string;
};

/**
 * Runs a full sync for one user: pull new liked songs, cache tracks/artists,
 * tag artist language/genre, evaluate auto-sort rules, and write playlist
 * additions + notifications. Everything after the Spotify fetch is done in
 * a handful of bulk queries rather than one round-trip per track — that
 * per-track loop was the actual reason syncing used to take a long time,
 * not Spotify's API itself.
 */
export async function syncUser(userId: string): Promise<UserSyncResult> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { tracksAdded: 0, notificationsCreated: 0, syncedAt: new Date().toISOString(), error: "Could not get a valid Spotify access token." };
  }

  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  const lastSync = user?.lastLikedSyncAt ?? new Date(0);

  const likedItems = await fetchLikedTracksSince(accessToken, lastSync);
  const validItems = likedItems.filter((item): item is SpotifyLikedItem => Boolean(item?.track?.id));

  if (validItems.length === 0) {
    await prisma.appUser.update({ where: { id: userId }, data: { lastLikedSyncAt: new Date() } });
    return { tracksAdded: 0, notificationsCreated: 0, syncedAt: new Date().toISOString() };
  }

  // --- 1. Flatten into bulk rows -------------------------------------------------
  const trackRows = new Map<string, ReturnType<typeof toTrackRow>>();
  const artistNameById = new Map<string, string>();
  const trackArtistRows = new Map<string, { trackId: string; artistId: string; role: string }>();
  const primaryArtistByTrack = new Map<string, string>();

  for (const item of validItems) {
    const track = item.track;
    trackRows.set(track.id, toTrackRow(track));

    track.artists.forEach((artist, index) => {
      artistNameById.set(artist.id, artist.name);
      const role = index === 0 ? "primary" : "featured";
      trackArtistRows.set(`${track.id}:${artist.id}`, { trackId: track.id, artistId: artist.id, role });
      if (role === "primary") primaryArtistByTrack.set(track.id, artist.id);
    });
  }

  const likedTrackRows = validItems.map((item) => ({
    userId,
    trackId: item.track.id,
    addedAt: new Date(item.added_at),
  }));

  // --- 2. Bulk-write tracks / artists / links / liked_tracks ----------------------
  const allArtistIds = [...artistNameById.keys()];
  const existingArtists = await prisma.artist.findMany({
    where: { id: { in: allArtistIds } },
    select: { id: true, catalogSyncedAt: true },
  });
  const existingArtistIds = new Set(existingArtists.map((a) => a.id));
  const newArtistIds = allArtistIds.filter((id) => !existingArtistIds.has(id));
  // Artists we've seen before but never successfully tagged (e.g. the first
  // attempt hit a rate limit, or they were cached before tagging existed at
  // all) — worth retrying on every sync they show up in, otherwise they'd
  // stay untagged forever and silently fail every language/genre rule.
  const untaggedExistingArtistIds = existingArtists.filter((a) => !a.catalogSyncedAt).map((a) => a.id);

  await prisma.$transaction([
    prisma.track.createMany({ data: [...trackRows.values()], skipDuplicates: true }),
    prisma.artist.createMany({
      data: newArtistIds.map((id) => ({ id, name: artistNameById.get(id)! })),
      skipDuplicates: true,
    }),
  ]);

  await prisma.trackArtist.createMany({
    data: [...trackArtistRows.values()],
    skipDuplicates: true,
  });
  await prisma.likedTrack.createMany({ data: likedTrackRows, skipDuplicates: true });

  // --- 3. Genre fetch + language tagging for new AND previously-untagged artists --
  const artistsNeedingTags = [...new Set([...newArtistIds, ...untaggedExistingArtistIds])];
  if (artistsNeedingTags.length > 0) {
    const fullArtists = await getArtistsBulk(accessToken, artistsNeedingTags);
    await mapWithConcurrency(fullArtists, 5, async (artist) => {
      try {
        const tags = await resolveArtistTags(artist.name, artist.genres);
        await prisma.artist.update({
          where: { id: artist.id },
          data: {
            genres: tags.genres,
            languageTag: tags.languageTag ?? undefined,
            languageSource: tags.languageSource ?? undefined,
            lastfmTags: tags.lastfmTags.length ? tags.lastfmTags : undefined,
            catalogSyncedAt: new Date(),
          },
        });
      } catch {
        // Leave catalogSyncedAt unset so this artist gets retried on the
        // next sync/backfill rather than silently failing the whole batch.
      }
    });
  }

  // --- 4. Evaluate auto-sort rules against the newly-liked tracks -----------------
  const notificationsCreated = await runAutoSortRules({
    userId,
    accessToken,
    trackIds: [...trackRows.keys()],
    primaryArtistByTrack,
  });

  await prisma.appUser.update({ where: { id: userId }, data: { lastLikedSyncAt: new Date() } });

  return {
    tracksAdded: trackRows.size,
    notificationsCreated,
    syncedAt: new Date().toISOString(),
  };
}

function toTrackRow(track: SpotifyLikedItem["track"]) {
  return {
    id: track.id,
    name: track.name,
    isrc: track.external_ids?.isrc ?? null,
    albumName: track.album?.name ?? null,
    releaseDate: track.album?.release_date ? new Date(track.album.release_date) : null,
    durationMs: track.duration_ms ?? null,
    explicit: track.explicit ?? false,
  };
}

async function runAutoSortRules(args: {
  userId: string;
  accessToken: string;
  trackIds: string[];
  primaryArtistByTrack: Map<string, string>;
}): Promise<number> {
  const { userId, accessToken, trackIds, primaryArtistByTrack } = args;

  const rules = await prisma.rule.findMany({ where: { userId, active: true } });
  if (rules.length === 0) return 0;

  const primaryArtistIds = [...new Set(primaryArtistByTrack.values())];
  const artistTags = await prisma.artist.findMany({
    where: { id: { in: primaryArtistIds } },
    select: { id: true, languageTag: true, genres: true, lastfmTags: true },
  });
  const artistById = new Map(artistTags.map((a) => [a.id, a]));

  // Year rules need each track's release year, which live entirely on the
  // track row (not the artist), so it's fetched alongside artist tags here.
  const trackRows = await prisma.track.findMany({
    where: { id: { in: trackIds } },
    select: { id: true, releaseDate: true },
  });
  const releaseYearByTrack = new Map(trackRows.map((t) => [t.id, releaseYearFromDate(t.releaseDate)]));

  const exclusions = await prisma.exclusion.findMany({
    where: { userId, trackId: { in: trackIds } },
  });
  const excludedPairs = new Set(exclusions.map((e) => `${e.trackId}:${e.playlistId}`));

  // trackId -> { ruleIds: Set, playlistIds: Set }
  const matchesByTrack = new Map<string, { ruleIds: Set<string>; playlistIds: Set<string> }>();

  for (const trackId of trackIds) {
    const artistId = primaryArtistByTrack.get(trackId);
    const artist = artistId ? artistById.get(artistId) ?? null : null;
    const releaseYear = releaseYearByTrack.get(trackId) ?? null;

    for (const rule of rules) {
      if (!ruleMatchesTrack(rule, artist, releaseYear)) continue;
      if (excludedPairs.has(`${trackId}:${rule.targetPlaylistId}`)) continue;

      const entry = matchesByTrack.get(trackId) ?? { ruleIds: new Set(), playlistIds: new Set() };
      entry.ruleIds.add(rule.id);
      entry.playlistIds.add(rule.targetPlaylistId);
      matchesByTrack.set(trackId, entry);
    }
  }

  if (matchesByTrack.size === 0) return 0;

  // Group by target playlist so we call Spotify once per playlist, not once per track.
  const tracksByPlaylist = new Map<string, string[]>();
  for (const [trackId, { playlistIds }] of matchesByTrack) {
    for (const playlistId of playlistIds) {
      const list = tracksByPlaylist.get(playlistId) ?? [];
      list.push(trackId);
      tracksByPlaylist.set(playlistId, list);
    }
  }

  const playlistTrackRows: { playlistId: string; trackId: string; source: string; ruleId: string }[] = [];

  await mapWithConcurrency([...tracksByPlaylist.entries()], 3, async ([playlistId, tIds]) => {
    try {
      await addTracksToPlaylist(
        accessToken,
        playlistId,
        tIds.map((id) => `spotify:track:${id}`),
      );
      for (const trackId of tIds) {
        const ruleId = [...matchesByTrack.get(trackId)!.ruleIds].find((rid) => {
          const r = rules.find((ru) => ru.id === rid);
          return r?.targetPlaylistId === playlistId;
        });
        if (ruleId) {
          playlistTrackRows.push({ playlistId, trackId, source: "automation", ruleId });
        }
      }
    } catch {
      // One playlist failing (e.g. deleted on Spotify) shouldn't sink the rest
      // of the sync — it'll simply be retried on the next pass.
    }
  });

  if (playlistTrackRows.length === 0) return 0;

  await prisma.playlistTrack.createMany({ data: playlistTrackRows, skipDuplicates: true });

  const successfulPlaylistIds = new Set(playlistTrackRows.map((r) => r.playlistId));
  const automationLogRows = [...matchesByTrack.entries()]
    .map(([trackId, { ruleIds, playlistIds }]) => ({
      userId,
      trackId,
      matchedRuleIds: [...ruleIds],
      playlistsAdded: [...playlistIds].filter((pid) => successfulPlaylistIds.has(pid)),
    }))
    .filter((row) => row.playlistsAdded.length > 0);

  if (automationLogRows.length > 0) {
    await prisma.automationLog.createMany({ data: automationLogRows });
  }

  return automationLogRows.length;
}

export type BackfillResult = {
  added: number;
  error?: string;
};

/**
 * Applies a single rule against tracks the user already had liked *before*
 * the rule existed. This is the piece that was missing entirely: creating a
 * rule only ever affected future syncs, so "make a rule, nothing happens to
 * my existing library" was working exactly as (badly) coded. Called once,
 * right after a rule is created.
 */
export async function backfillRuleForUser(
  userId: string,
  rule: { id: string; tagType: string; tagValue: string; targetPlaylistId: string },
): Promise<BackfillResult> {
  const accessToken = await getValidAccessToken(userId);
  if (!accessToken) {
    return { added: 0, error: "Could not get a valid Spotify access token." };
  }

  const likedTracks = await prisma.likedTrack.findMany({
    where: { userId },
    select: {
      trackId: true,
      track: {
        select: {
          id: true,
          releaseDate: true,
          trackArtists: {
            where: { role: "primary" },
            take: 1,
            select: {
              artist: {
                select: { id: true, name: true, languageTag: true, genres: true, lastfmTags: true, catalogSyncedAt: true },
              },
            },
          },
        },
      },
    },
  });

  if (likedTracks.length === 0) return { added: 0 };

  // Language/genre rules can only match artists that have actually been
  // tagged. Rather than let a rule silently match nothing just because an
  // artist's tagging attempt failed or predates the feature, retag anyone
  // untagged among the user's own liked-track artists before evaluating —
  // same tagging logic sync uses, just scoped to what this rule needs.
  if (rule.tagType !== "year") {
    const untaggedArtistIds = [
      ...new Set(
        likedTracks
          .map((lt) => lt.track.trackArtists[0]?.artist)
          .filter((a): a is NonNullable<typeof a> => Boolean(a) && !a!.catalogSyncedAt)
          .map((a) => a.id),
      ),
    ];

    if (untaggedArtistIds.length > 0) {
      const fullArtists = await getArtistsBulk(accessToken, untaggedArtistIds);
      await mapWithConcurrency(fullArtists, 5, async (artist) => {
        try {
          const tags = await resolveArtistTags(artist.name, artist.genres);
          await prisma.artist.update({
            where: { id: artist.id },
            data: {
              genres: tags.genres,
              languageTag: tags.languageTag ?? undefined,
              languageSource: tags.languageSource ?? undefined,
              lastfmTags: tags.lastfmTags.length ? tags.lastfmTags : undefined,
              catalogSyncedAt: new Date(),
            },
          });
        } catch {
          // Same reasoning as sync's tagging pass: leave it untagged so it
          // gets retried later instead of failing rule creation outright.
        }
      });

      // Re-read the (now-tagged) artists rather than trying to patch the
      // in-memory rows by hand — a handful of extra reads, at this app's
      // scale, beats a second place where tagging results could drift.
      const refreshed = await prisma.artist.findMany({
        where: { id: { in: untaggedArtistIds } },
        select: { id: true, languageTag: true, genres: true, lastfmTags: true },
      });
      const refreshedById = new Map(refreshed.map((a) => [a.id, a]));
      for (const lt of likedTracks) {
        const artist = lt.track.trackArtists[0]?.artist;
        if (artist && refreshedById.has(artist.id)) {
          Object.assign(artist, refreshedById.get(artist.id));
        }
      }
    }
  }

  const [exclusions, alreadyInPlaylist] = await Promise.all([
    prisma.exclusion.findMany({ where: { userId, playlistId: rule.targetPlaylistId } }),
    prisma.playlistTrack.findMany({
      where: { playlistId: rule.targetPlaylistId },
      select: { trackId: true },
    }),
  ]);
  const excludedTrackIds = new Set(exclusions.map((e) => e.trackId));
  const alreadyAddedTrackIds = new Set(alreadyInPlaylist.map((p) => p.trackId));

  const matchedTrackIds: string[] = [];
  for (const lt of likedTracks) {
    const trackId = lt.trackId;
    if (excludedTrackIds.has(trackId) || alreadyAddedTrackIds.has(trackId)) continue;

    const artist = lt.track.trackArtists[0]?.artist ?? null;
    const releaseYear = releaseYearFromDate(lt.track.releaseDate);
    if (ruleMatchesTrack(rule, artist, releaseYear)) {
      matchedTrackIds.push(trackId);
    }
  }

  if (matchedTrackIds.length === 0) return { added: 0 };

  try {
    await addTracksToPlaylist(
      accessToken,
      rule.targetPlaylistId,
      matchedTrackIds.map((id) => `spotify:track:${id}`),
    );
  } catch {
    return { added: 0, error: "Couldn't add matching songs to the playlist on Spotify." };
  }

  await prisma.$transaction([
    prisma.playlistTrack.createMany({
      data: matchedTrackIds.map((trackId) => ({
        playlistId: rule.targetPlaylistId,
        trackId,
        source: "automation",
        ruleId: rule.id,
      })),
      skipDuplicates: true,
    }),
    prisma.automationLog.createMany({
      data: matchedTrackIds.map((trackId) => ({
        userId,
        trackId,
        matchedRuleIds: [rule.id],
        playlistsAdded: [rule.targetPlaylistId],
      })),
    }),
    prisma.playlist.update({ where: { id: rule.targetPlaylistId }, data: { updatedAt: new Date() } }),
  ]);

  return { added: matchedTrackIds.length };
}

export async function syncAllUsers(): Promise<SyncSummary> {
  if (!hasDatabaseConfig()) {
    return { usersScanned: 0, tracksAdded: 0, notificationsCreated: 0 };
  }

  const users = await prisma.appUser.findMany({ select: { id: true } });

  let tracksAdded = 0;
  let notificationsCreated = 0;

  // Users are independent Spotify accounts — sync them in parallel (small,
  // bounded fan-out; this is a 5-user hobby app, not a multi-tenant service).
  await mapWithConcurrency(users, 3, async (user) => {
    try {
      const result = await syncUser(user.id);
      tracksAdded += result.tracksAdded;
      notificationsCreated += result.notificationsCreated;
    } catch {
      // Isolate failures per user so one broken token doesn't block everyone else's sync.
    }
  });

  return { usersScanned: users.length, tracksAdded, notificationsCreated };
}