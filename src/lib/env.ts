import "server-only";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().optional(),
  NEXTAUTH_SECRET: z.string().optional(),
  SPOTIFY_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_SECRET: z.string().optional(),
  SPOTIFY_ALLOWED_USER_IDS: z.string().optional(),
  LASTFM_API_KEY: z.string().optional(),
  UPSTASH_REDIS_REST_URL: z.string().optional(),
  UPSTASH_REDIS_REST_TOKEN: z.string().optional(),
  TOKEN_ENCRYPTION_KEY: z.string().optional(),
  SYNC_ALL_SECRET: z.string().optional(),
});

function isConfiguredValue(value?: string) {
  if (!value) {
    return false;
  }

  const normalized = value.trim();
  if (!normalized) {
    return false;
  }

  const placeholders = [
    "replace-with",
    "user",
    "password",
    "host",
    "example",
    "localhost",
  ];

  return !placeholders.some((placeholder) => normalized.toLowerCase().includes(placeholder));
}

export const env = envSchema.parse(process.env);

export const allowedSpotifyUsers = new Set(
  env.SPOTIFY_ALLOWED_USER_IDS?.split(",")
    .map((value) => value.trim())
    .filter(Boolean) ?? [],
);

export function hasDatabaseConfig() {
  return isConfiguredValue(env.DATABASE_URL);
}
