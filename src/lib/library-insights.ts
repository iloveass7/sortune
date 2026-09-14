import { Clock3, Disc3, Repeat2, ShieldCheck } from "lucide-react";

// Logged-out placeholder insight cards. When signed in, sortune-app.tsx
// swaps these for real, honestly-computed values (tagged artists, rules
// configured, last sync, playlists indexed) rather than showing fabricated
// numbers like "duplicate groups" or "dead tracks" that aren't implemented
// yet — showing made-up stats for a real account would be misleading.
export const libraryInsights = [
  { label: "Duplicate groups", value: "18", detail: "ISRC matched", icon: Repeat2 },
  { label: "Dead tracks", value: "7", detail: "Need cleanup", icon: ShieldCheck },
  { label: "Last sync", value: "2h", detail: "GitHub Actions", icon: Clock3 },
  { label: "Playlists indexed", value: "34", detail: "Instant lookup", icon: Disc3 },
];
