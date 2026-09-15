import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { artistsQuerySchema } from "@/lib/validators";

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);

  if (!session?.spotifyUserId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = artistsQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams.entries()),
  );
  const limit = parsed.success && parsed.data.limit ? parsed.data.limit : 100;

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
    LIMIT ${limit}
  `;

  const safeArtists = (artists as Record<string, unknown>[]).map((a) => ({
    ...a,
    likedCount: typeof a.likedCount === "bigint" ? Number(a.likedCount) : a.likedCount,
  }));

  return NextResponse.json({ artists: safeArtists });
}