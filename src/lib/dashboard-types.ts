// Shared shape between the server-rendered page (real data, when signed in)
// and the client component (which falls back to demo data when signed out
// so the same single page works as both marketing preview and real app).

export type DashboardArtist = {
  id: string;
  name: string;
  genres: unknown;
  languageTag: string | null;
  likedCount: number;
};

export type DashboardPlaylist = {
  id: string;
  name: string;
  isAppManaged: boolean;
  trackCount: number;
};

export type DashboardRule = {
  id: string;
  tagType: string;
  tagValue: string;
  targetPlaylist: { id: string; name: string };
  trackCount: number;
};

export type DashboardNotification = {
  id: string;
  trackName: string;
  matchedRuleIds: unknown;
  playlistsAdded: unknown;
  createdAt: string;
};

export type DashboardTopTrack = {
  id: string;
  name: string;
  album: string;
  albumImageUrl: string | null;
  durationMs: number;
  artistName: string;
};

export type DashboardData = {
  displayName: string | null;
  lastSync: string | null;
  topArtistName: string | null;
  topTracks: DashboardTopTrack[];
  stats: { likedSongs: number; playlists: number; activeRules: number; unreadNotifications: number };
  topArtists: DashboardArtist[];
  languageBreakdown: Array<{ language: string; count: number }>;
  playlists: DashboardPlaylist[];
  rules: DashboardRule[];
  notifications: DashboardNotification[];
};