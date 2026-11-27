import { Bell, Languages, Radio } from "lucide-react";
import type { DashboardData } from "@/lib/dashboard-types";

// Placeholder content shown before sign-in. Shaped exactly like real
// DashboardData so the page has one render path instead of two — signing
// in swaps this object for the live one without changing any JSX.
export const DEMO_DASHBOARD_DATA: DashboardData = {
  displayName: null,
  lastSync: null,
  topArtistName: "Tame Impala",
  topTracks: [
    { id: "demo-1", name: "Borderline", album: "The Slow Rush", albumImageUrl: null, durationMs: 248_000, artistName: "Tame Impala" },
    { id: "demo-2", name: "The Less I Know The Better", album: "Currents", albumImageUrl: null, durationMs: 216_000, artistName: "Tame Impala" },
    { id: "demo-3", name: "Let It Happen", album: "Currents", albumImageUrl: null, durationMs: 467_000, artistName: "Tame Impala" },
    { id: "demo-4", name: "Feels Like We Only Go Backwards", album: "Lonerism", albumImageUrl: null, durationMs: 192_000, artistName: "Tame Impala" },
  ],
  stats: { likedSongs: 1842, playlists: 34, activeRules: 12, unreadNotifications: 3 },
  topArtists: [
    { id: "demo-artist-1", name: "Tame Impala", genres: ["psychedelic pop"], languageTag: null, likedCount: 128 },
    { id: "demo-artist-2", name: "Balam", genres: [], languageTag: "bangla", likedCount: 97 },
    { id: "demo-artist-3", name: "Arijit Singh", genres: [], languageTag: "hindi", likedCount: 84 },
    { id: "demo-artist-4", name: "Kendrick Lamar", genres: ["rap"], languageTag: null, likedCount: 63 },
    { id: "demo-artist-5", name: "Aurthohin", genres: ["bangla rock"], languageTag: "bangla", likedCount: 58 },
  ],
  languageBreakdown: [
    { language: "english", count: 940 },
    { language: "bangla", count: 412 },
    { language: "hindi", count: 298 },
  ],
  playlists: [
    { id: "demo-pl-1", name: "Bangla Bangers", isAppManaged: true, trackCount: 86 },
    { id: "demo-pl-2", name: "Rap Cave", isAppManaged: true, trackCount: 51 },
    { id: "demo-pl-3", name: "Old favorites", isAppManaged: false, trackCount: 144 },
    { id: "demo-pl-4", name: "Chill Drive", isAppManaged: true, trackCount: 58 },
  ],
  rules: [
    { id: "demo-rule-1", tagType: "language", tagValue: "bangla", targetPlaylist: { id: "demo-pl-1", name: "Bangla Bangers" }, trackCount: 86 },
    { id: "demo-rule-2", tagType: "genre", tagValue: "rap", targetPlaylist: { id: "demo-pl-2", name: "Rap Cave" }, trackCount: 51 },
  ],
  notifications: [
    { id: "demo-notif-1", trackName: "Borderline", matchedRuleIds: [], playlistsAdded: ["Chill Drive"], createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString() },
    { id: "demo-notif-2", trackName: "Ami Tomakei Bole Debo", matchedRuleIds: [], playlistsAdded: ["Bangla Bangers"], createdAt: new Date(Date.now() - 6 * 3_600_000).toISOString() },
    { id: "demo-notif-3", trackName: "DNA.", matchedRuleIds: [], playlistsAdded: ["Rap Cave"], createdAt: new Date(Date.now() - 26 * 3_600_000).toISOString() },
  ],
};

export const workflowCards = [
  {
    title: "Search Spotify",
    body: "Quick-add catalog tracks without leaving the organizer.",
    icon: Radio,
  },
  {
    title: "Tag once",
    body: "Language and genre live on the artist, so the catalog follows.",
    icon: Languages,
  },
  {
    title: "Review changes",
    body: "Automation writes an undoable notification before it fades away.",
    icon: Bell,
  },
];