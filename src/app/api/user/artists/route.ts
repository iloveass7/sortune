import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const artists = await prisma.$queryRaw`
    SELECT
      a.id,
      a.name,
      a.genres,
      a.language_tag as "languageTag",
      a.language_source as "languageSource",
      COUNT(DISTINCT lt.track_id) as "likedCount"
    FROM artists a
    JOIN track_artists ta ON ta.artist_id = a.id
    JOIN liked_tracks lt ON lt.track_id = ta.track_id
    WHERE lt.user_id = ${session.spotifyUserId}
      AND ta.role = 'primary'
    GROUP BY a.id, a.name, a.genres, a.language_tag, a.language_source
    ORDER BY "likedCount" DESC
    LIMIT 100
  `;

  return NextResponse.json({ artists });
}