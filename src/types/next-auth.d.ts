import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    spotifyUserId?: string;
    accessToken?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    spotifyUserId?: string;
    accessToken?: string;
  }
}
