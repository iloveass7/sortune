import "server-only";
import type { NextAuthOptions } from "next-auth";
import SpotifyProvider from "next-auth/providers/spotify";
import { encryptSecret } from "@/lib/crypto";
import { allowedSpotifyUsers, hasDatabaseConfig } from "@/lib/env";
import { prisma } from "@/lib/db";
import { SPOTIFY_SCOPES } from "@/lib/spotify";

type SpotifyProfile = {
  id?: string;
  display_name?: string;
  name?: string;
};

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
  },
  providers: [
    SpotifyProvider({
      clientId: process.env.SPOTIFY_CLIENT_ID ?? "",
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET ?? "",
      authorization: {
        params: {
          scope: SPOTIFY_SCOPES,
          // Spotify can silently reuse a previous authorization grant for
          // this app+account without re-showing the consent screen — which
          // means if the account ever approved this app before the code
          // requested playlist-modify-*/user-library-modify (or approved a
          // narrower scope set for any other reason), the resulting token
          // keeps that old, narrower grant forever, causing 403s on writes
          // that never surface as an auth/login error. Forcing the dialog
          // every time guarantees the token always reflects the full
          // current scope list.
          show_dialog: "true",
        },
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      const spotifyProfile = profile as SpotifyProfile | undefined;
      const spotifyUserId = spotifyProfile?.id;

      if (!spotifyUserId) {
        return false;
      }

      if (allowedSpotifyUsers.size > 0 && !allowedSpotifyUsers.has(spotifyUserId)) {
        return false;
      }

      if (
        hasDatabaseConfig() &&
        process.env.TOKEN_ENCRYPTION_KEY &&
        account?.access_token &&
        account?.refresh_token
      ) {
        await prisma.appUser.upsert({
          where: { id: spotifyUserId },
          update: {
            displayName: spotifyProfile.display_name ?? spotifyProfile.name,
            accessToken: encryptSecret(account.access_token),
            refreshToken: encryptSecret(account.refresh_token),
            tokenExpiresAt: new Date((account.expires_at ?? 0) * 1000),
          },
          create: {
            id: spotifyUserId,
            displayName: spotifyProfile.display_name ?? spotifyProfile.name,
            accessToken: encryptSecret(account.access_token),
            refreshToken: encryptSecret(account.refresh_token),
            tokenExpiresAt: new Date((account.expires_at ?? 0) * 1000),
          },
        });
      }

      return true;
    },
    async jwt({ token, account, profile }) {
      const spotifyProfile = profile as SpotifyProfile | undefined;

      if (spotifyProfile?.id) {
        token.spotifyUserId = spotifyProfile.id;
        token.name = spotifyProfile.display_name ?? spotifyProfile.name ?? token.name;
      }

      if (account?.access_token) {
        token.accessToken = account.access_token;
      }

      return token;
    },
    async session({ session, token }) {
      session.spotifyUserId = token.spotifyUserId as string | undefined;
      session.accessToken = token.accessToken as string | undefined;
      return session;
    },
  },
};
