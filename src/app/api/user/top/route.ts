import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getTopArtists, getTopTracks, getValidAccessToken } from "@/lib/spotify";

// Powers the hero's "your top artist / top tracks" — previously hardcoded
// demo content with no live-data path at all.
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const accessToken = await getValidAccessToken(session.spotifyUserId);
  if (!accessToken) {
    return NextResponse.json({ error: "Could not get a valid Spotify access token" }, { status: 400 });
  }

  const [topArtists, topTracks] = await Promise.all([
    getTopArtists(accessToken, 5),
    getTopTracks(accessToken, 5),
  ]);

  return NextResponse.json({ topArtists, topTracks });
}
