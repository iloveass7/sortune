import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { hasDatabaseConfig } from "@/lib/env";
import { getTopArtists, getTopTracks, getValidAccessToken } from "@/lib/spotify";
import { SortuneApp } from "@/components/sortune-app";
import type { DashboardData } from "@/lib/dashboard-types";

// This used to render two entirely different things depending on where you
// landed: a fully-static marketing page at "/" (sortune-app.tsx, always
// demo data, no login awareness) and a completely separate real dashboard
// at "/dashboard". Signing in used to bounce you between them. Now there's
// one page: signed-out visitors see the exact same layout filled with
// placeholder data, and signing in swaps it for the real thing in place.
export default async function Home() {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId || !hasDatabaseConfig()) {
    return <SortuneApp initialData={null} />;
  }

  const data = await loadDashboardData(session.spotifyUserId);
  return <SortuneApp initialData={data} />;
}

async function loadDashboardData(userId: string): Promise<DashboardData> {
  const [user, likedCount, playlists, rules, notifications] = await Promise.all([
    prisma.appUser.findUnique({
      where: { id: userId },
      select: { displayName: true, lastLikedSyncAt: true },
    }),
    prisma.likedTrack.count({ where: { userId } }),
    prisma.playlist.findMany({
      where: { userId },
      select: { id: true, name: true, isAppManaged: true, _count: { select: { playlistTracks: true } } },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.rule.findMany({
      where: { userId, active: true },
      include: { targetPlaylist: { select: { id: true, name: true } }, _count: { select: { playlistTracks: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.automationLog.findMany({
      where: { userId, acknowledged: false },
      include: { track: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  const topArtistsRaw = await prisma.$queryRaw<
    Array<{ id: string; name: string; genres: unknown; languageTag: string | null; likedCount: bigint }>
  >`
    SELECT
      a.id,
      a.name,
      a.genres,
      a.language_tag as "languageTag",
      COUNT(DISTINCT lt.track_id) as "likedCount"
    FROM artists a
    JOIN track_artists ta ON ta.artist_id = a.id
    JOIN liked_tracks lt ON lt.track_id = ta.track_id
    WHERE lt.user_id = ${userId}
      AND ta.role = 'primary'
    GROUP BY a.id, a.name, a.genres, a.language_tag
    ORDER BY "likedCount" DESC
    LIMIT 10
  `;

  const languageBreakdownRaw = await prisma.$queryRaw<
    Array<{ languageTag: string; count: bigint }>
  >`
    SELECT
      a.language_tag as "languageTag",
      COUNT(DISTINCT lt.track_id) as "count"
    FROM artists a
    JOIN track_artists ta ON ta.artist_id = a.id
    JOIN liked_tracks lt ON lt.track_id = ta.track_id
    WHERE lt.user_id = ${userId}
      AND ta.role = 'primary'
      AND a.language_tag IS NOT NULL
    GROUP BY a.language_tag
    ORDER BY "count" DESC
  `;

  // Live "your top artist" hero content comes straight from Spotify rather
  // than our own cache, since it reflects actual play counts Spotify tracks
  // for you, not just what's been liked/synced. Best-effort: if the token
  // can't be refreshed right now, the hero just falls back gracefully.
  let topArtistName: string | null = null;
  let topTracks: DashboardData["topTracks"] = [];
  try {
    const accessToken = await getValidAccessToken(userId);
    if (accessToken) {
      const [artists, tracks] = await Promise.all([getTopArtists(accessToken, 1), getTopTracks(accessToken, 4)]);
      topArtistName = artists[0]?.name ?? null;
      topTracks = tracks.map((t) => ({
        id: t.id,
        name: t.name,
        album: t.album?.name ?? "",
        durationMs: t.duration_ms,
        artistName: t.artists[0]?.name ?? "",
      }));
    }
  } catch {
    // Fall back to placeholder hero copy below rather than failing the page.
  }

  return {
    displayName: user?.displayName ?? null,
    lastSync: user?.lastLikedSyncAt?.toISOString() ?? null,
    topArtistName,
    topTracks,
    stats: {
      likedSongs: likedCount,
      playlists: playlists.length,
      activeRules: rules.length,
      unreadNotifications: notifications.length,
    },
    topArtists: topArtistsRaw.map((a) => ({
      id: a.id,
      name: a.name,
      genres: a.genres,
      languageTag: a.languageTag,
      likedCount: Number(a.likedCount),
    })),
    languageBreakdown: languageBreakdownRaw.map((l) => ({ language: l.languageTag, count: Number(l.count) })),
    playlists: playlists.map((p) => ({
      id: p.id,
      name: p.name,
      isAppManaged: p.isAppManaged,
      trackCount: p._count.playlistTracks,
    })),
    rules: rules.map((r) => ({
      id: r.id,
      tagType: r.tagType,
      tagValue: r.tagValue,
      targetPlaylist: r.targetPlaylist,
      trackCount: r._count.playlistTracks,
    })),
    notifications: notifications.map((n) => ({
      id: n.id,
      trackName: n.track.name,
      matchedRuleIds: n.matchedRuleIds,
      playlistsAdded: n.playlistsAdded,
      createdAt: n.createdAt.toISOString(),
    })),
  };
}
