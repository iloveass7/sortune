import { getServerSession } from "next-auth";
import { NextRequest, NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { getValidAccessToken, searchTracks } from "@/lib/spotify";
import { searchQuerySchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  const parsed = searchQuerySchema.safeParse({
    q: request.nextUrl.searchParams.get("q"),
    limit: request.nextUrl.searchParams.get("limit") ?? undefined,
    offset: request.nextUrl.searchParams.get("offset") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json({ error: "Search query is invalid" }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Spotify sign-in required" }, { status: 401 });
  }

  // The session JWT's own accessToken is never refreshed after sign-in and
  // goes stale after about an hour — go through the DB-backed, auto-refreshing
  // token instead (same helper the sync job uses).
  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const { q, limit = 20, offset = 0 } = parsed.data;
  const results = await searchTracks(accessToken, q, { limit, offset });
  return NextResponse.json({
    items: results.tracks.items,
    total: results.tracks.total,
    limit,
    offset,
  });
}