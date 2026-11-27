import "server-only";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { mapWithConcurrency } from "@/lib/concurrency";

export const SPOTIFY_SCOPES = [
  "user-library-read",
  "user-library-modify",
  "user-top-read",
  "user-follow-read",
  "playlist-read-private",
  "playlist-read-collaborative",
  "playlist-modify-private",
  "playlist-modify-public",
].join(" ");

const spotifyErrorSchema = z.object({
  error: z
    .object({
      status: z.number().optional(),
      message: z.string().optional(),
    })
    .optional(),
});

export class SpotifyApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function spotifyFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
) {
  const response = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...init.headers,
    },
  });

  if (!response.ok) {
    const parsed = spotifyErrorSchema.safeParse(await response.json().catch(() => ({})));
    throw new SpotifyApiError(
      parsed.data?.error?.message ?? "Spotify request failed",
      parsed.data?.error?.status ?? response.status,
    );
  }

  if (response.status === 204) {
    return null as T;
  }

  return (await response.json()) as T;
}

/**
 * Every route that needs to call Spotify on a user's behalf should go
 * through this rather than the raw NextAuth session token. The session JWT
 * only carries whatever access token existed at sign-in time and is never
 * refreshed by the `jwt()` callback on later requests, so it silently goes
 * stale about an hour after login. This helper is the single source of
 * truth: it reads the encrypted token from the database, refreshes it with
 * Spotify when expired, and persists the new one — the same pattern the
 * sync job already relied on, now shared by search/playlists/liking too.
 */
export async function getValidAccessToken(userId: string): Promise<string | null> {
  const user = await prisma.appUser.findUnique({ where: { id: userId } });
  if (!user) return null;

  if (user.tokenExpiresAt > new Date(Date.now() + 60_000)) {
    return decryptSecret(user.accessToken);
  }

  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: decryptSecret(user.refreshToken),
    client_id: process.env.SPOTIFY_CLIENT_ID!,
    client_secret: process.env.SPOTIFY_CLIENT_SECRET!,
  });

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params,
  });

  if (!response.ok) return null;

  const data = await response.json();
  const newAccessToken: string = data.access_token;
  const expiresAt = new Date(Date.now() + (data.expires_in ?? 3600) * 1000);

  await prisma.appUser.update({
    where: { id: userId },
    data: {
      accessToken: encryptSecret(newAccessToken),
      // Spotify only rotates the refresh token sometimes; keep the old one
      // unless a new one was actually issued.
      ...(data.refresh_token ? { refreshToken: encryptSecret(data.refresh_token) } : {}),
      tokenExpiresAt: expiresAt,
    },
  });

  return newAccessToken;
}

export type SpotifySearchTrack = {
  id: string;
  name: string;
  uri: string;
  duration_ms: number;
  album: {
    name: string;
    release_date: string;
    images: { url: string; width: number; height: number }[];
  };
  artists: { id: string; name: string }[];
  external_ids?: { isrc?: string };
};

export async function searchTracks(
  accessToken: string,
  query: string,
  options?: { limit?: number; offset?: number },
) {
  // Spotify's February 2026 migration cut /search's max `limit` from 50 to
  // 10 (confirmed by multiple third-party trackers of that migration) —
  // anything above 10 gets rejected outright with a 400 "Invalid limit".
  const limit = Math.min(options?.limit ?? 10, 10);
  const params = new URLSearchParams({
    q: query,
    type: "track",
    limit: String(limit),
    offset: String(options?.offset ?? 0),
  });

  return spotifyFetch<{ tracks: { items: SpotifySearchTrack[]; total: number; limit: number; offset: number } }>(
    accessToken,
    `/search?${params}`,
  );
}

export type SpotifyArtistFull = {
  id: string;
  name: string;
  genres?: string[];
};

/**
 * Spotify's February 2026 Dev Mode migration removed the batch
 * `GET /artists?ids=...` endpoint outright for Development Mode apps —
 * https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide
 * — so this now fetches artists individually with bounded concurrency
 * instead. Slower than one batched call, but it's what's available now;
 * the function's signature/output is unchanged so callers don't need to
 * know the difference.
 *
 * That same migration also stopped reliably returning `genres` on the
 * artist object (several third-party trackers of the migration confirm
 * it), so `genres` is normalized to `[]` here rather than left `undefined`
 * — every caller can keep assuming it's always an array.
 */
export async function getArtistsBulk(accessToken: string, ids: string[]) {
  const results = await mapWithConcurrency(ids, 5, async (id) => {
    try {
      return await spotifyFetch<SpotifyArtistFull>(accessToken, `/artists/${id}`);
    } catch {
      return null;
    }
  });
  return results
    .filter((a): a is SpotifyArtistFull => a !== null)
    .map((a) => ({ ...a, genres: Array.isArray(a.genres) ? a.genres : [] }));
}

export async function getMe(accessToken: string) {
  return spotifyFetch<{ id: string; display_name: string }>(accessToken, "/me");
}

export type SpotifyTopArtist = {
  id: string;
  name: string;
  genres: string[];
  images: { url: string; width: number; height: number }[];
};

export type SpotifyTopTrack = {
  id: string;
  name: string;
  duration_ms: number;
  album: { name: string; images: { url: string }[] };
  artists: { id: string; name: string }[];
};

export async function getTopArtists(accessToken: string, limit = 10) {
  const data = await spotifyFetch<{ items: SpotifyTopArtist[] }>(
    accessToken,
    `/me/top/artists?limit=${limit}&time_range=medium_term`,
  );
  return data?.items ?? [];
}

export async function getTopTracks(accessToken: string, limit = 10) {
  const data = await spotifyFetch<{ items: SpotifyTopTrack[] }>(
    accessToken,
    `/me/top/tracks?limit=${limit}&time_range=medium_term`,
  );
  return data?.items ?? [];
}

// Spotify's February 2026 Dev Mode migration removed
// `POST /users/{user_id}/playlists` outright — it now 403s unconditionally
// for Development Mode apps, regardless of scopes or whether the id
// matches the current user. The replacement, POST /me/playlists, needs no
// user id at all since it always targets the current authenticated user.
export async function createPlaylist(accessToken: string, name: string, description?: string) {
  return spotifyFetch<{ id: string; name: string }>(accessToken, `/me/playlists`, {
    method: "POST",
    body: JSON.stringify({
      name,
      description: description ?? "Created with Sortune",
      public: false,
    }),
  });
}

// Spotify's February 2026 Dev Mode migration renamed the playlist track
// endpoints from /tracks to /items (the old paths now 403 for Development
// Mode apps): https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide#playlist-endpoint-renames

/** Spotify caps additions at 100 URIs per request — chunk automatically. */
export async function addTracksToPlaylist(
  accessToken: string,
  playlistId: string,
  trackUris: string[],
) {
  for (let i = 0; i < trackUris.length; i += 100) {
    const chunk = trackUris.slice(i, i + 100);
    await spotifyFetch(accessToken, `/playlists/${playlistId}/items`, {
      method: "POST",
      body: JSON.stringify({ uris: chunk }),
    });
  }
}

export async function removeTracksFromPlaylist(
  accessToken: string,
  playlistId: string,
  trackUris: string[],
) {
  for (let i = 0; i < trackUris.length; i += 100) {
    const chunk = trackUris.slice(i, i + 100);
    await spotifyFetch(accessToken, `/playlists/${playlistId}/items`, {
      method: "DELETE",
      // Migration also renamed this body param from "tracks" to "items".
      body: JSON.stringify({ items: chunk.map((uri) => ({ uri })) }),
    });
  }
}

// Spotify's February 2026 migration replaced all the entity-specific save
// endpoints (PUT /me/tracks, /me/albums, etc.) with one generic library
// endpoint that takes URIs instead of ids.
export async function likeTracks(accessToken: string, trackIds: string[]) {
  for (let i = 0; i < trackIds.length; i += 50) {
    const chunk = trackIds.slice(i, i + 50);
    await spotifyFetch(accessToken, `/me/library`, {
      method: "PUT",
      body: JSON.stringify({ uris: chunk.map((id) => `spotify:track:${id}`) }),
    });
  }
}

export type SpotifyLikedItem = {
  added_at: string;
  track: {
    id: string;
    name: string;
    duration_ms: number;
    explicit: boolean;
    external_ids?: { isrc?: string };
    album: { name: string; release_date: string };
    artists: { id: string; name: string }[];
  };
};

/**
 * Fetches liked-song pages newer than `since`. For an incremental sync
 * (the common case — a handful of new songs since last visit) this walks
 * pages sequentially and stops as soon as it crosses the cursor, which is
 * cheap. For a first-ever sync (since = epoch, potentially thousands of
 * tracks) it switches to fetching pages in parallel batches once it knows
 * the total, which is the main lever for making large syncs fast without
 * any paid infrastructure.
 */
export async function fetchLikedTracksSince(
  accessToken: string,
  since: Date,
  concurrency = 5,
) {
  const pageSize = 50;
  const all: SpotifyLikedItem[] = [];

  const first = await spotifyFetch<{ items: SpotifyLikedItem[]; total: number }>(
    accessToken,
    `/me/tracks?limit=${pageSize}&offset=0`,
  );
  if (!first?.items?.length) return all;

  const firstNew = first.items.filter((item) => new Date(item.added_at) > since);
  all.push(...firstNew);

  // Whole first page is newer than the cursor and there's more library left
  // to check — this is either a first-ever sync or a big backlog. Fetch the
  // rest of the pages in parallel batches instead of one at a time.
  const crossedCursorAlready = firstNew.length < first.items.length;
  const total = first.total ?? first.items.length;
  const totalPages = Math.ceil(total / pageSize);

  if (!crossedCursorAlready && totalPages > 1) {
    let page = 1;
    let stop = false;
    while (page < totalPages && !stop) {
      const batchPages = Array.from(
        { length: Math.min(concurrency, totalPages - page) },
        (_, i) => page + i,
      );
      const results = await Promise.all(
        batchPages.map((p) =>
          spotifyFetch<{ items: SpotifyLikedItem[] }>(
            accessToken,
            `/me/tracks?limit=${pageSize}&offset=${p * pageSize}`,
          ),
        ),
      );

      for (const data of results) {
        const items = data?.items ?? [];
        const newItems = items.filter((item) => new Date(item.added_at) > since);
        all.push(...newItems);
        if (newItems.length < items.length) stop = true;
      }

      page += batchPages.length;
    }
  }

  return all;
}