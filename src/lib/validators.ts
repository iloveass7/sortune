import { z } from "zod";

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(80),
});

export const ruleSchema = z.object({
  tagType: z.enum(["language", "genre"]),
  tagValue: z.string().trim().min(1).max(64),
  targetPlaylistId: z.string().trim().min(1).max(128),
});

export const notificationActionSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["acknowledge", "undo"]),
});

export const createPlaylistSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(300).optional(),
});

export const trackArtistInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

export const trackInputSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isrc: z.string().nullable().optional(),
  albumName: z.string().nullable().optional(),
  releaseDate: z.string().nullable().optional(),
  durationMs: z.number().nullable().optional(),
  explicit: z.boolean().optional(),
  artists: z.array(trackArtistInputSchema).min(1),
});

export const addTracksSchema = z.object({
  tracks: z.array(trackInputSchema).min(1).max(100),
});

export const removeTracksSchema = z.object({
  trackIds: z.array(z.string().min(1)).min(1).max(100),
});

export const likeTracksSchema = z.object({
  tracks: z.array(trackInputSchema).min(1).max(50),
});

export const likedTrackFilterSchema = z.object({
  artistId: z.string().optional(),
  language: z.string().optional(),
  genre: z.string().optional(),
  yearFrom: z.coerce.number().int().optional(),
  yearTo: z.coerce.number().int().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});
