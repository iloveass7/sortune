"use client";

import type { ComponentProps, FormEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession, signIn, signOut } from "next-auth/react";
import {
  ArrowRightLeft,
  Bell,
  Check,
  CheckSquare,
  ChevronRight,
  Loader2,
  ListMusic,
  Music2,
  Plus,
  Play,
  Search,
  Sparkles,
  Square,
  SunMoon,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  animate,
  motion,
  AnimatePresence,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
} from "framer-motion";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { LiquidVinyl } from "@/components/liquid-vinyl";
import { ShaderBackground } from "@/components/ui/shader-b3e94fd7";
import { DEMO_DASHBOARD_DATA, workflowCards } from "@/lib/demo-data";
import { libraryInsights } from "@/lib/library-insights";
import type { DashboardData, DashboardRule } from "@/lib/dashboard-types";
import { cn } from "@/lib/utils";
import {
  describeYearRule,
  formatYearTagValue,
  type YearRuleOp,
} from "@/lib/rule-matching";

const rise = {
  hidden: { opacity: 0, y: 34, filter: "blur(10px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)" },
};

type SearchTrack = {
  id: string;
  name: string;
  uri: string;
  duration_ms: number;
  album: { name: string; release_date: string };
  artists: { id: string; name: string }[];
  external_ids?: { isrc?: string };
};

type TrackListItem = {
  id: string;
  name: string;
  isrc: string | null;
  albumName: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
  durationMs: number | null;
  artists: { id: string; name: string }[];
  artistNames: string;
  genreLabel: string | null;
};

type ApiTrackRow = {
  id: string;
  name: string;
  isrc?: string | null;
  albumName: string | null;
  releaseDate?: string | null;
  durationMs: number | null;
  artists: { id: string; name: string }[];
  primaryArtist?: { languageTag: string | null; genres: unknown } | null;
};

const TRACK_PAGE_SIZE = 50;

function releaseYearFromDate(date: string | null | undefined): number | null {
  if (!date) return null;
  const year = new Date(date).getFullYear();
  return Number.isNaN(year) ? null : year;
}

function genreLabelFromArtist(artist: ApiTrackRow["primaryArtist"]): string | null {
  if (!artist) return null;
  if (artist.languageTag) return artist.languageTag;
  if (Array.isArray(artist.genres) && artist.genres.length > 0) return String(artist.genres[0]);
  return null;
}

function mapApiTrackRow(t: ApiTrackRow): TrackListItem {
  return {
    id: t.id,
    name: t.name,
    isrc: t.isrc ?? null,
    albumName: t.albumName,
    releaseDate: t.releaseDate ?? null,
    releaseYear: releaseYearFromDate(t.releaseDate),
    durationMs: t.durationMs,
    artists: t.artists.map((a) => ({ id: a.id, name: a.name })),
    artistNames: t.artists.map((a) => a.name).join(", "),
    genreLabel: genreLabelFromArtist(t.primaryArtist),
  };
}

function trackListItemToInput(t: TrackListItem): TrackInputPayload {
  return {
    id: t.id,
    name: t.name,
    isrc: t.isrc,
    albumName: t.albumName,
    releaseDate: t.releaseDate,
    durationMs: t.durationMs,
    artists: t.artists,
  };
}

function formatDuration(ms: number) {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

function timeAgo(iso: string | null) {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

type TrackInputPayload = {
  id: string;
  name: string;
  isrc: string | null;
  albumName: string | null;
  releaseDate: string | null;
  durationMs: number | null;
  artists: { id: string; name: string }[];
};

function trackToInput(track: SearchTrack): TrackInputPayload {
  return {
    id: track.id,
    name: track.name,
    isrc: track.external_ids?.isrc ?? null,
    albumName: track.album?.name ?? null,
    releaseDate: track.album?.release_date || null,
    durationMs: track.duration_ms,
    artists: track.artists.map((a) => ({ id: a.id, name: a.name })),
  };
}

function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (!inView || reduceMotion) return;
    const controls = animate(0, value, {
      duration: 1.1,
      ease: "easeOut",
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, reduceMotion, value]);

  return <span ref={ref}>{(reduceMotion && inView ? value : display).toLocaleString()}</span>;
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label="Toggle theme"
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      <SunMoon className="size-4" />
    </Button>
  );
}

function GlassCard({
  children,
  className,
  ...props
}: ComponentProps<typeof motion.article> & { children: ReactNode }) {
  return (
    <motion.article
      variants={rise}
      whileHover={{ y: -4, transition: { duration: 0.18 } }}
      className={cn(
        "rounded-lg border border-[var(--line)] bg-[var(--surface-glass)] shadow-[0_20px_70px_rgba(0,0,0,0.12)] backdrop-blur-2xl",
        className,
      )}
      {...props}
    >
      {children}
    </motion.article>
  );
}

function Nav({
  isAuthed,
  unread,
  syncing,
  onSync,
  onToggleNotifications,
}: {
  isAuthed: boolean;
  unread: number;
  syncing: boolean;
  onSync: () => void;
  onToggleNotifications: () => void;
}) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -22 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
      className="fixed left-0 right-0 top-0 z-50 px-4 py-4"
    >
      <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between rounded-full border border-[var(--line)] bg-[var(--surface-glass)] px-4 shadow-[0_18px_60px_rgba(0,0,0,0.16)] backdrop-blur-2xl">
        <a className="text-lg font-extrabold lowercase tracking-normal" href="#">
          sortune
        </a>
        <div className="hidden items-center gap-2 text-sm text-[var(--muted)] md:flex">
          {[
            { label: "Library", id: "library" },
            { label: "Playlists", id: "playlists" },
            { label: "Rules", id: "rules" },
            { label: "Features", id: "features" },
          ].map((item) => (
            <a
              className="rounded-full px-3 py-2 transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--ink)]"
              href={`#${item.id}`}
              key={item.id}
            >
              {item.label}
            </a>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {isAuthed && (
            <Button
              variant="ghost"
              size="icon"
              aria-label="Sync library"
              onClick={onSync}
              disabled={syncing}
            >
              <ArrowRightLeft className={cn("size-4", syncing && "animate-spin")} />
            </Button>
          )}
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Notifications"
              onClick={onToggleNotifications}
            >
              <Bell className="size-4" />
            </Button>
            {isAuthed && unread > 0 && (
              <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-[var(--accent)] text-[10px] font-bold text-[#06100a]">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </div>
          <ThemeToggle />
          {isAuthed ? (
            <Button size="sm" variant="outline" onClick={() => signOut({ callbackUrl: "/" })}>
              Sign out
            </Button>
          ) : (
            <Button asChild size="sm">
              <Link href="/api/auth/signin">
                <Play className="size-3.5 fill-current" />
                Sign in
              </Link>
            </Button>
          )}
        </div>
      </nav>
    </motion.header>
  );
}

function NotificationsPanel({
  notifications,
  isAuthed,
  onAcknowledge,
  onAcknowledgeAll,
  onClose,
}: {
  notifications: DashboardData["notifications"];
  isAuthed: boolean;
  onAcknowledge: (id: string) => void;
  onAcknowledgeAll: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed bottom-4 right-4 z-50 w-full max-w-sm md:bottom-6 md:right-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 20 }}
        className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <h3 className="font-semibold">Notifications</h3>
          <div className="flex items-center gap-1">
            {isAuthed && notifications.length > 0 && (
              <Button variant="ghost" size="sm" onClick={onAcknowledgeAll}>
                Mark all read
              </Button>
            )}
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <div className="max-h-96 overflow-y-auto">
          {notifications.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--muted)]">
              No unread notifications
            </p>
          ) : (
            notifications.map((n) => (
              <div key={n.id} className="border-t border-[var(--line)]/50 px-4 py-3 first:border-t-0">
                <p className="text-sm">
                  <span className="font-medium">{n.trackName}</span> added to{" "}
                  {Array.isArray(n.playlistsAdded) ? n.playlistsAdded.join(", ") : "a playlist"}
                </p>
                <p className="text-xs text-[var(--muted)]">{new Date(n.createdAt).toLocaleString()}</p>
                {isAuthed && (
                  <Button size="sm" className="mt-2" onClick={() => onAcknowledge(n.id)}>
                    Dismiss
                  </Button>
                )}
              </div>
            ))
          )}
        </div>
      </motion.div>
    </div>
  );
}

function TrackListModal({
  title,
  subtitle,
  loading,
  loadingMore,
  error,
  tracks,
  total,
  onLoadMore,
  onClose,
  playlists,
  onAddToPlaylist,
  onRequestNewPlaylistForSelection,
  onRemove,
}: {
  title: string;
  subtitle: string;
  loading: boolean;
  loadingMore: boolean;
  error: string | null;
  tracks: TrackListItem[];
  total: number;
  onLoadMore: () => void;
  onClose: () => void;
  playlists: DashboardData["playlists"];
  onAddToPlaylist: (tracks: TrackListItem[], playlistId: string) => Promise<boolean>;
  onRequestNewPlaylistForSelection: (tracks: TrackListItem[]) => void;
  // Only passed when this modal is showing a real playlist's tracks — the
  // artist/era views are filtered slices of Liked Songs, not something you
  // can "remove from", so those callers simply don't pass this.
  onRemove?: (tracks: TrackListItem[]) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const selectedTracks = tracks.filter((t) => selected.has(t.id));
  const allVisibleSelected = tracks.length > 0 && tracks.every((t) => selected.has(t.id));

  const toggleOne = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelected((prev) => {
      if (allVisibleSelected) {
        const next = new Set(prev);
        for (const t of tracks) next.delete(t.id);
        return next;
      }
      const next = new Set(prev);
      for (const t of tracks) next.add(t.id);
      return next;
    });
  };

  const addSelectedTo = async (playlistId: string, playlistName: string) => {
    setBusy(true);
    setActionMessage(null);
    try {
      const ok = await onAddToPlaylist(selectedTracks, playlistId);
      setActionMessage(
        ok ? `Added ${selectedTracks.length} song${selectedTracks.length === 1 ? "" : "s"} to ${playlistName}.` : "Couldn't add those songs. Try again.",
      );
      if (ok) {
        setSelected(new Set());
        setPickerOpen(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const removeSelected = async () => {
    if (!onRemove) return;
    setBusy(true);
    setActionMessage(null);
    try {
      const count = selectedTracks.length;
      const ok = await onRemove(selectedTracks);
      setActionMessage(ok ? `Removed ${count} song${count === 1 ? "" : "s"} from this playlist.` : "Couldn't remove those songs. Try again.");
      if (ok) setSelected(new Set());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase text-[var(--muted)]">{subtitle}</p>
            <h3 className="truncate text-lg font-bold">{title}</h3>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>

        {!loading && !error && tracks.length > 0 && (
          <div className="flex items-center gap-2 border-b border-[var(--line)]/60 px-5 py-2">
            <button
              type="button"
              onClick={toggleAllVisible}
              className="flex items-center gap-2 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
            >
              {allVisibleSelected ? (
                <CheckSquare className="size-3.5 text-[var(--accent)]" />
              ) : (
                <Square className="size-3.5" />
              )}
              {allVisibleSelected ? "Deselect all" : "Select all"}
            </button>
            {total > tracks.length && (
              <span className="text-xs text-[var(--muted)]">
                · showing {tracks.length} of {total}
              </span>
            )}
          </div>
        )}

        <div className="overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--muted)]">
              <Loader2 className="size-4 animate-spin" />
              Loading…
            </div>
          )}
          {!loading && error && <p className="px-5 py-8 text-center text-sm text-red-500">{error}</p>}
          {!loading && !error && tracks.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-[var(--muted)]">Nothing here yet.</p>
          )}
          {!loading &&
            !error &&
            tracks.map((track, index) => (
              <div
                key={track.id}
                className="grid grid-cols-[20px_28px_1fr_auto] items-center gap-3 border-t border-[var(--line)]/50 px-5 py-3 first:border-t-0"
              >
                <button
                  type="button"
                  aria-label={selected.has(track.id) ? "Deselect song" : "Select song"}
                  onClick={() => toggleOne(track.id)}
                  className="flex items-center justify-center text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                >
                  {selected.has(track.id) ? (
                    <CheckSquare className="size-4 text-[var(--accent)]" />
                  ) : (
                    <Square className="size-4" />
                  )}
                </button>
                <span className="font-mono text-xs text-[var(--muted)]">
                  {(index + 1).toString().padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{track.name}</p>
                  <p className="truncate text-xs text-[var(--muted)]">
                    {track.artistNames}
                    {track.albumName ? ` · ${track.albumName}` : ""}
                  </p>
                  {(track.genreLabel || track.releaseYear) && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--muted)]">
                      {track.genreLabel && (
                        <span className="rounded-full border border-[var(--line)] px-1.5 py-0.5 capitalize">
                          {track.genreLabel}
                        </span>
                      )}
                      {track.releaseYear && <span>{track.releaseYear}</span>}
                    </p>
                  )}
                </div>
                <span className="font-mono text-xs text-[var(--muted)]">
                  {track.durationMs ? formatDuration(track.durationMs) : ""}
                </span>
              </div>
            ))}
          {!loading && !error && tracks.length > 0 && tracks.length < total && (
            <div className="border-t border-[var(--line)]/50 p-3 text-center">
              <Button size="sm" variant="outline" onClick={onLoadMore} disabled={loadingMore}>
                {loadingMore ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  `Load ${Math.min(total - tracks.length, TRACK_PAGE_SIZE)} more`
                )}
              </Button>
            </div>
          )}
        </div>

        {selected.size > 0 && (
          <div className="border-t border-[var(--line)] bg-[var(--surface-glass)] px-5 py-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium">
                {selected.size} song{selected.size === 1 ? "" : "s"} selected
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={busy}>
                  Clear
                </Button>
                {onRemove && (
                  <Button size="sm" variant="outline" onClick={removeSelected} disabled={busy}>
                    {busy && <Loader2 className="size-3.5 animate-spin" />}
                    <Trash2 className="size-3.5 text-red-500" />
                    Remove from playlist
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setPickerOpen((v) => !v)} disabled={busy}>
                  {busy && <Loader2 className="size-3.5 animate-spin" />}
                  Add to playlist
                </Button>
              </div>
            </div>
            {pickerOpen && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                {playlists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    disabled={busy}
                    onClick={() => addSelectedTo(pl.id, pl.name)}
                    className="rounded-full border border-[var(--line)] bg-[var(--surface-hover)] px-3 py-1 text-xs font-medium transition-colors hover:bg-[var(--accent)] hover:text-[#06100a] disabled:opacity-50"
                  >
                    {pl.name}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRequestNewPlaylistForSelection(selectedTracks)}
                  className="rounded-full border border-dashed border-[var(--line)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] disabled:opacity-50"
                >
                  + New playlist
                </button>
              </div>
            )}
            {actionMessage && <p className="mt-2 text-xs text-[var(--muted)]">{actionMessage}</p>}
          </div>
        )}
      </motion.div>
    </div>
  );
}

type AllArtistsRow = {
  id: string;
  name: string;
  likedCount: number;
  languageTag: string | null;
  genres: unknown;
};

function AllArtistsModal({
  onClose,
  onSelectArtist,
}: {
  onClose: () => void;
  onSelectArtist: (artist: { id: string; name: string }) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [artists, setArtists] = useState<AllArtistsRow[]>([]);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/user/artists?limit=500");
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Failed to load artists");
        if (!cancelled) setArtists(body.artists ?? []);
      } catch {
        if (!cancelled) setError("Couldn't load your artists.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const needle = filter.trim().toLowerCase();
  const filtered = needle ? artists.filter((a) => a.name.toLowerCase().includes(needle)) : artists;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4">
          <div className="min-w-0">
            <p className="font-mono text-xs uppercase text-[var(--muted)]">Liked artists</p>
            <h3 className="truncate text-lg font-bold">All artists{!loading && ` (${artists.length})`}</h3>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>
        <div className="border-b border-[var(--line)] px-5 py-3">
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter artists…"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
        </div>
        <div className="overflow-y-auto">
          {loading && (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-[var(--muted)]">
              <Loader2 className="size-4 animate-spin" />
              Loading…
            </div>
          )}
          {!loading && error && <p className="px-5 py-8 text-center text-sm text-red-500">{error}</p>}
          {!loading && !error && filtered.length === 0 && (
            <p className="px-5 py-8 text-center text-sm text-[var(--muted)]">No artists match.</p>
          )}
          {!loading &&
            !error &&
            filtered.map((artist) => {
              const tagLabel =
                artist.languageTag ??
                (Array.isArray(artist.genres) && artist.genres.length > 0 ? String(artist.genres[0]) : "untagged");
              return (
                <button
                  type="button"
                  key={artist.id}
                  onClick={() => onSelectArtist(artist)}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-3 border-t border-[var(--line)]/50 px-5 py-3 text-left transition-colors first:border-t-0 hover:bg-[var(--surface-hover)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{artist.name}</p>
                    <p className="truncate text-xs capitalize text-[var(--muted)]">{tagLabel}</p>
                  </div>
                  <span className="font-mono text-xs text-[var(--muted)]">{artist.likedCount} songs</span>
                </button>
              );
            })}
        </div>
      </motion.div>
    </div>
  );
}

function CreatePlaylistModal({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onCreate(name.trim());
      onClose();
    } catch {
      setError("Couldn't create that playlist on Spotify. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] p-6 shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
      >
        <h3 className="text-lg font-bold">New playlist</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">Creates a real (private) playlist on your Spotify account.</p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Playlist name"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex justify-end gap-3 pt-1">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              Create
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function RuleFormModal({
  onClose,
  onSubmit,
  playlists,
  onRequestNewPlaylist,
  defaultTargetPlaylistId,
}: {
  onClose: () => void;
  onSubmit: (form: { tagType: string; tagValue: string; targetPlaylistId: string }) => Promise<void>;
  playlists: DashboardData["playlists"];
  onRequestNewPlaylist: () => void;
  defaultTargetPlaylistId?: string;
}) {
  const [tagType, setTagType] = useState<"language" | "year">("language");
  const [tagValue, setTagValue] = useState("");
  const [targetPlaylistId, setTargetPlaylistId] = useState(defaultTargetPlaylistId ?? "");
  const [yearOp, setYearOp] = useState<YearRuleOp>("before");
  const [year, setYear] = useState("2000");
  const [yearTo, setYearTo] = useState("2009");
  const [busy, setBusy] = useState(false);

  const currentYear = new Date().getFullYear();
  const yearNum = Number(year);
  const yearToNum = Number(yearTo);
  const yearValid =
    Number.isInteger(yearNum) &&
    yearNum >= 1900 &&
    yearNum <= currentYear + 1 &&
    (yearOp !== "between" || (Number.isInteger(yearToNum) && yearToNum >= yearNum));

  const effectiveTagValue =
    tagType === "year"
      ? yearValid
        ? formatYearTagValue(
            yearOp === "between" ? { op: "between", year: yearNum, yearTo: yearToNum } : { op: yearOp, year: yearNum },
          )
        : ""
      : tagValue;

  const canSubmit = effectiveTagValue.trim().length > 0 && targetPlaylistId;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    try {
      await onSubmit({ tagType, tagValue: effectiveTagValue, targetPlaylistId });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-md rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] p-6 shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
      >
        <h3 className="text-lg font-bold">Create rule</h3>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Applies to songs you&apos;ve already liked too, not just new ones.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Tag type</label>
            <select
              value={tagType}
              onChange={(e) => setTagType(e.target.value as "language" | "year")}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="language">Language</option>
              <option value="year">Release year</option>
            </select>
          </div>

          {tagType === "year" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-sm text-[var(--muted)]">Condition</label>
                <select
                  value={yearOp}
                  onChange={(e) => setYearOp(e.target.value as YearRuleOp)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                >
                  <option value="before">Before year</option>
                  <option value="after">After year</option>
                  <option value="decade">In the decade of</option>
                  <option value="between">Between years</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm text-[var(--muted)]">
                  {yearOp === "decade" ? "Decade start" : "Year"}
                </label>
                <input
                  type="number"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  placeholder="2000"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  required
                />
              </div>
              {yearOp === "between" && (
                <div>
                  <label className="mb-1 block text-sm text-[var(--muted)]">To year</label>
                  <input
                    type="number"
                    value={yearTo}
                    onChange={(e) => setYearTo(e.target.value)}
                    placeholder="2009"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    required
                  />
                </div>
              )}
              {!yearValid && (
                <p className="col-span-2 text-xs text-red-500">Enter a valid year (and range, if applicable).</p>
              )}
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-sm text-[var(--muted)]">Tag value</label>
              <input
                value={tagValue}
                onChange={(e) => setTagValue(e.target.value)}
                placeholder="e.g. bangla, rap, hindi"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                required
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Target playlist</label>
            <select
              value={targetPlaylistId}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  onRequestNewPlaylist();
                  return;
                }
                setTargetPlaylistId(e.target.value);
              }}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              required
            >
              <option value="">Select playlist</option>
              {playlists.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.isAppManaged && "(auto)"}
                </option>
              ))}
              <option value="__new__">+ Create new playlist…</option>
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !canSubmit}>
              {busy && <Loader2 className="size-4 animate-spin" />}
              Create
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export function SortuneApp({ initialData }: { initialData: DashboardData | null }) {
  const router = useRouter();
  const { data: session } = useSession();
  const isAuthed = Boolean(session?.spotifyUserId) && initialData !== null;
  const data = initialData ?? DEMO_DASHBOARD_DATA;

  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const heroOpacity = useTransform(scrollYProgress, [0, 0.72], [1, 0.08]);
  const heroScale = useTransform(scrollYProgress, [0, 0.72], [1, 0.9]);
  const vinylX = useTransform(scrollYProgress, [0, 0.72], ["0%", "-18%"]);

  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(data.stats.unreadNotifications);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchTrack[] | null>(null);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchLoadingMore, setSearchLoadingMore] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedResultId, setExpandedResultId] = useState<string | null>(null);
  const [busyTrackId, setBusyTrackId] = useState<string | null>(null);
  const [addedTrackIds, setAddedTrackIds] = useState<Set<string>>(new Set());
  const [selectedSearchIds, setSelectedSearchIds] = useState<Set<string>>(new Set());
  const [bulkSearchBusy, setBulkSearchBusy] = useState(false);
  const [bulkSearchPickerOpen, setBulkSearchPickerOpen] = useState(false);
  const [bulkSearchMessage, setBulkSearchMessage] = useState<string | null>(null);

  const [optimisticPlaylists, setOptimisticPlaylists] = useState<DashboardData["playlists"]>([]);
  const playlists = [
    ...data.playlists,
    ...optimisticPlaylists.filter((op) => !data.playlists.some((p) => p.id === op.id)),
  ];
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [pendingTrackForNewPlaylist, setPendingTrackForNewPlaylist] = useState<SearchTrack | null>(null);
  const [pendingBulkSearchTracksForNewPlaylist, setPendingBulkSearchTracksForNewPlaylist] = useState<
    SearchTrack[] | null
  >(null);
  const [pendingBulkTracksForNewPlaylist, setPendingBulkTracksForNewPlaylist] = useState<TrackListItem[] | null>(
    null,
  );

  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleNeedsPlaylist, setRuleNeedsPlaylist] = useState(false);
  const [pendingRuleTargetPlaylistId, setPendingRuleTargetPlaylistId] = useState<string | undefined>(undefined);

  const [showAllArtists, setShowAllArtists] = useState(false);

  const [trackListModal, setTrackListModal] = useState<{
    title: string;
    subtitle: string;
    loading: boolean;
    loadingMore: boolean;
    error: string | null;
    tracks: TrackListItem[];
    total: number;
    offset: number;
    buildUrl: (offset: number) => string;
    // Set only when this modal is a real playlist's tracks — lets the
    // "Remove from playlist" action know which playlist to call DELETE on.
    removePlaylistId?: string;
  } | null>(null);

  const requireAuth = () => {
    if (!isAuthed) {
      void signIn("spotify");
      return true;
    }
    return false;
  };

  const handleSync = async () => {
    if (requireAuth()) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      const body = await res.json();
      if (res.ok) {
        setSyncMessage(
          body.tracksAdded > 0
            ? `Synced — ${body.tracksAdded} new song${body.tracksAdded === 1 ? "" : "s"}, ${body.notificationsCreated} auto-sorted.`
            : "Already up to date.",
        );
        router.refresh();
      } else {
        setSyncMessage(body.error ?? "Sync failed.");
      }
    } catch {
      setSyncMessage("Sync failed — check your connection.");
    } finally {
      setSyncing(false);
    }
  };

  const handleAcknowledge = async (id: string) => {
    if (!isAuthed) return;
    await fetch(`/api/notifications/${id}/acknowledge`, { method: "POST" });
    setUnreadCount((prev) => Math.max(0, prev - 1));
    router.refresh();
  };

  const handleAcknowledgeAll = async () => {
    if (!isAuthed) return;
    await fetch("/api/notifications/acknowledge-all", { method: "POST" });
    setUnreadCount(0);
    router.refresh();
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (requireAuth()) return;
    if (query.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    setSelectedSearchIds(new Set());
    setBulkSearchPickerOpen(false);
    setBulkSearchMessage(null);
    try {
      const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(query.trim())}&limit=10&offset=0`);
      const body = await res.json();
      if (res.ok) {
        setSearchResults(body.items ?? []);
        setSearchTotal(body.total ?? 0);
      } else {
        setSearchError(body.error ?? "Search failed.");
        setSearchResults(null);
        setSearchTotal(0);
      }
    } catch {
      setSearchError("Search failed — check your connection.");
    } finally {
      setSearching(false);
    }
  };

  const handleLoadMoreSearch = async () => {
    if (query.trim().length < 2) return;
    setSearchLoadingMore(true);
    try {
      const offset = searchResults?.length ?? 0;
      const res = await fetch(
        `/api/spotify/search?q=${encodeURIComponent(query.trim())}&limit=10&offset=${offset}`,
      );
      const body = await res.json();
      if (res.ok) {
        setSearchResults((prev) => [...(prev ?? []), ...(body.items ?? [])]);
        setSearchTotal(body.total ?? 0);
      } else {
        setSearchError(body.error ?? "Search failed.");
      }
    } catch {
      setSearchError("Search failed — check your connection.");
    } finally {
      setSearchLoadingMore(false);
    }
  };

  const handleLike = async (track: SearchTrack) => {
    setBusyTrackId(track.id);
    try {
      const res = await fetch("/api/user/liked-tracks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracks: [trackToInput(track)] }),
      });
      if (res.ok) {
        setAddedTrackIds((prev) => new Set(prev).add(`liked:${track.id}`));
        router.refresh();
      }
    } finally {
      setBusyTrackId(null);
    }
  };

  const handleAddToPlaylist = async (track: SearchTrack, playlistId: string) => {
    setBusyTrackId(track.id);
    try {
      const res = await fetch(`/api/user/playlists/${playlistId}/tracks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracks: [trackToInput(track)] }),
      });
      if (res.ok) {
        setAddedTrackIds((prev) => new Set(prev).add(`${playlistId}:${track.id}`));
        setExpandedResultId(null);
        router.refresh();
      }
    } finally {
      setBusyTrackId(null);
    }
  };

  // Bulk versions of the two handlers above, for the "N selected" action bar
  // under search results — chunked to respect each endpoint's per-request cap.
  const postTracksInChunks = async (
    url: string,
    tracks: TrackInputPayload[],
    chunkSize: number,
  ): Promise<boolean> => {
    for (let i = 0; i < tracks.length; i += chunkSize) {
      const chunk = tracks.slice(i, i + chunkSize);
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracks: chunk }),
      });
      if (!res.ok) return false;
    }
    return true;
  };

  const handleBulkLikeSearch = async () => {
    const selected = (searchResults ?? []).filter((t) => selectedSearchIds.has(t.id));
    if (selected.length === 0) return;
    setBulkSearchBusy(true);
    setBulkSearchMessage(null);
    try {
      // Not using postTracksInChunks here (unlike the other bulk actions)
      // because /api/user/liked-tracks now reports how many of the batch
      // were already liked, and that's what turns a blanket "couldn't add"
      // failure into an accurate "already in your Liked Songs" message.
      let liked = 0;
      let alreadyLiked = 0;
      let ok = true;
      for (let i = 0; i < selected.length; i += 50) {
        const chunk = selected.slice(i, i + 50).map(trackToInput);
        const res = await fetch("/api/user/liked-tracks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tracks: chunk }),
        });
        if (!res.ok) {
          ok = false;
          break;
        }
        const body = await res.json();
        liked += body.liked ?? 0;
        alreadyLiked += body.alreadyLiked ?? 0;
      }
      if (ok) {
        setAddedTrackIds((prev) => {
          const next = new Set(prev);
          for (const t of selected) next.add(`liked:${t.id}`);
          return next;
        });
        setSelectedSearchIds(new Set());
        router.refresh();
      }
      setBulkSearchMessage(
        !ok
          ? "Couldn't add those songs. Try again."
          : liked === 0
            ? "Already in your Liked Songs."
            : alreadyLiked > 0
              ? `Added ${liked} song${liked === 1 ? "" : "s"} to Liked Songs (${alreadyLiked} already there).`
              : `Added ${liked} song${liked === 1 ? "" : "s"} to Liked Songs.`,
      );
    } finally {
      setBulkSearchBusy(false);
    }
  };

  const handleBulkAddSearchToPlaylist = async (playlistId: string, playlistName: string) => {
    const selected = (searchResults ?? []).filter((t) => selectedSearchIds.has(t.id));
    if (selected.length === 0) return;
    setBulkSearchBusy(true);
    setBulkSearchMessage(null);
    try {
      const ok = await postTracksInChunks(
        `/api/user/playlists/${playlistId}/tracks`,
        selected.map(trackToInput),
        100,
      );
      if (ok) {
        setAddedTrackIds((prev) => {
          const next = new Set(prev);
          for (const t of selected) next.add(`${playlistId}:${t.id}`);
          return next;
        });
        setSelectedSearchIds(new Set());
        setBulkSearchPickerOpen(false);
        router.refresh();
      }
      setBulkSearchMessage(
        ok
          ? `Added ${selected.length} song${selected.length === 1 ? "" : "s"} to ${playlistName}.`
          : "Couldn't add those songs. Try again.",
      );
    } finally {
      setBulkSearchBusy(false);
    }
  };

  const toggleSearchSelect = (id: string) => {
    setSelectedSearchIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const createPlaylist = async (name: string): Promise<{ id: string; name: string }> => {
    const res = await fetch("/api/user/playlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    if (!res.ok) throw new Error("Failed to create playlist");
    const body = await res.json();
    const created = { id: body.playlist.id, name: body.playlist.name };
    setOptimisticPlaylists((prev) => [...prev, { id: created.id, name: created.name, isAppManaged: true, trackCount: 0 }]);
    return created;
  };

  // Shared by every "add selected tracks to this playlist" call site (the
  // TrackListModal's bulk picker), sending real track objects (not just
  // ids) since the playlist-tracks endpoint needs full metadata to cache
  // tracks it hasn't seen before.
  const handleModalAddToPlaylist = async (tracks: TrackListItem[], playlistId: string): Promise<boolean> => {
    if (tracks.length === 0) return false;
    const ok = await postTracksInChunks(
      `/api/user/playlists/${playlistId}/tracks`,
      tracks.map(trackListItemToInput),
      100,
    );
    if (ok) router.refresh();
    return ok;
  };

  // Item 3: the DELETE /api/user/playlists/[id]/tracks endpoint already
  // existed and already writes an exclusion so automation won't silently
  // re-add the song — it just had no frontend caller. This is that caller,
  // used only by the playlist-view TrackListModal (see removePlaylistId).
  const handleRemoveFromPlaylist = async (playlistId: string, tracks: TrackListItem[]): Promise<boolean> => {
    if (tracks.length === 0) return false;
    const res = await fetch(`/api/user/playlists/${playlistId}/tracks`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackIds: tracks.map((t) => t.id) }),
    });
    if (res.ok) {
      setTrackListModal((prev) =>
        prev
          ? {
              ...prev,
              tracks: prev.tracks.filter((t) => !tracks.some((removed) => removed.id === t.id)),
              total: Math.max(0, prev.total - tracks.length),
            }
          : prev,
      );
      router.refresh();
    }
    return res.ok;
  };

  const handleModalRequestNewPlaylist = (tracks: TrackListItem[]) => {
    setPendingBulkTracksForNewPlaylist(tracks);
    setShowCreatePlaylist(true);
  };

  const handleCreatePlaylist = async (name: string) => {
    const created = await createPlaylist(name);
    if (pendingTrackForNewPlaylist) {
      await handleAddToPlaylist(pendingTrackForNewPlaylist, created.id);
      setPendingTrackForNewPlaylist(null);
    } else if (pendingBulkSearchTracksForNewPlaylist) {
      await postTracksInChunks(
        `/api/user/playlists/${created.id}/tracks`,
        pendingBulkSearchTracksForNewPlaylist.map(trackToInput),
        100,
      );
      setPendingBulkSearchTracksForNewPlaylist(null);
      setSelectedSearchIds(new Set());
      router.refresh();
    } else if (pendingBulkTracksForNewPlaylist) {
      await handleModalAddToPlaylist(pendingBulkTracksForNewPlaylist, created.id);
      setPendingBulkTracksForNewPlaylist(null);
    } else if (ruleNeedsPlaylist) {
      setRuleNeedsPlaylist(false);
      setPendingRuleTargetPlaylistId(created.id);
      setShowRuleForm(true);
    } else {
      router.refresh();
    }
  };

  const handleCreateRule = async (form: { tagType: string; tagValue: string; targetPlaylistId: string }) => {
    const res = await fetch("/api/user/rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      const body = await res.json();
      setSyncMessage(
        body.backfillError
          ? `Rule created, but couldn't sort existing songs: ${body.backfillError}`
          : body.backfilled > 0
            ? `Rule created — added ${body.backfilled} existing song${body.backfilled === 1 ? "" : "s"} to the playlist.`
            : "Rule created.",
      );
    }
    router.refresh();
  };

  const handleDeleteRule = async (id: string) => {
    if (!isAuthed) return;
    await fetch(`/api/user/rules/${id}`, { method: "DELETE" });
    router.refresh();
  };

  // Generic paginated loader backing every use of TrackListModal — an
  // artist's songs, a playlist's tracks, or a year-filtered browse. All
  // three backend endpoints now return the same { tracks, total } shape,
  // so one loader (and one "load more") covers all of them.
  const openTrackListModal = async (
    title: string,
    subtitle: string,
    buildUrl: (offset: number) => string,
    removePlaylistId?: string,
  ) => {
    if (requireAuth()) return;
    setTrackListModal({
      title,
      subtitle,
      loading: true,
      loadingMore: false,
      error: null,
      tracks: [],
      total: 0,
      offset: 0,
      buildUrl,
      removePlaylistId,
    });
    try {
      const res = await fetch(buildUrl(0));
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Failed to load songs");
      const tracks = (body.tracks as ApiTrackRow[]).map(mapApiTrackRow);
      setTrackListModal((prev) =>
        prev ? { ...prev, loading: false, tracks, total: body.total ?? tracks.length, offset: tracks.length } : prev,
      );
    } catch {
      setTrackListModal((prev) => (prev ? { ...prev, loading: false, error: "Couldn't load songs." } : prev));
    }
  };

  const handleLoadMoreTrackList = async () => {
    if (!trackListModal) return;
    setTrackListModal((prev) => (prev ? { ...prev, loadingMore: true } : prev));
    try {
      const res = await fetch(trackListModal.buildUrl(trackListModal.offset));
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Failed to load songs");
      const newTracks = (body.tracks as ApiTrackRow[]).map(mapApiTrackRow);
      setTrackListModal((prev) =>
        prev
          ? {
              ...prev,
              loadingMore: false,
              tracks: [...prev.tracks, ...newTracks],
              total: body.total ?? prev.total,
              offset: prev.offset + newTracks.length,
            }
          : prev,
      );
    } catch {
      setTrackListModal((prev) => (prev ? { ...prev, loadingMore: false, error: "Couldn't load more songs." } : prev));
    }
  };

  const openArtistTracks = (artist: { id: string; name: string }) =>
    openTrackListModal(
      artist.name,
      "Liked songs",
      (offset) =>
        `/api/user/liked-tracks?artistId=${encodeURIComponent(artist.id)}&limit=${TRACK_PAGE_SIZE}&offset=${offset}`,
    );

  const openPlaylistTracks = (playlist: DashboardData["playlists"][number]) =>
    openTrackListModal(
      playlist.name,
      "Playlist tracks",
      (offset) => `/api/user/playlists/${playlist.id}/tracks?limit=${TRACK_PAGE_SIZE}&offset=${offset}`,
      playlist.id,
    );

  // Item 2: browse the full Liked Songs library, not just an artist/era
  // slice of it — same modal, same loader, just no filters on the request.
  const openLikedSongs = () =>
    openTrackListModal(
      "Liked Songs",
      "Your library",
      (offset) => `/api/user/liked-tracks?limit=${TRACK_PAGE_SIZE}&offset=${offset}`,
    );

  // Powers the "browse by era" picker — e.g. everything liked before 2000.
  const openYearBrowse = (label: string, yearFrom?: number, yearTo?: number) =>
    openTrackListModal(label, "Liked songs", (offset) => {
      const params = new URLSearchParams({ limit: String(TRACK_PAGE_SIZE), offset: String(offset) });
      if (yearFrom) params.set("yearFrom", String(yearFrom));
      if (yearTo) params.set("yearTo", String(yearTo));
      return `/api/user/liked-tracks?${params}`;
    });

  const statCards = [
    {
      label: "Liked songs",
      value: data.stats.likedSongs,
      detail: isAuthed ? "in your library" : "+38 this month",
      icon: Music2,
      onClick: (isAuthed ? openLikedSongs : undefined) as (() => void | Promise<void>) | undefined,
    },
    {
      label: "Playlists",
      value: data.stats.playlists,
      detail: isAuthed ? "synced from Spotify" : "auto + manual",
      icon: ListMusic,
      onClick: undefined as (() => void | Promise<void>) | undefined,
    },
    {
      label: "Active rules",
      value: data.stats.activeRules,
      detail: isAuthed ? "auto-sorting new likes" : "3 multi-match",
      icon: Zap,
      onClick: undefined as (() => void | Promise<void>) | undefined,
    },
    {
      label: "Auto-sorted",
      value: unreadCount,
      detail: isAuthed ? "unread" : "since last setup",
      icon: Sparkles,
      onClick: undefined as (() => void | Promise<void>) | undefined,
    },
  ];

  const languageCardsDisplay = data.languageBreakdown.slice(0, 3).map((l, i) => ({
    label: l.language.charAt(0).toUpperCase() + l.language.slice(1),
    value: l.count,
    tint: ["var(--card-a)", "var(--card-b)", "var(--card-c)"][i % 3],
  }));

  const insightCards = isAuthed
    ? [
        {
          label: "Tagged artists",
          value: `${data.topArtists.filter((a) => a.languageTag).length}/${data.topArtists.length}`,
          detail: "of your top artists",
          icon: libraryInsights[0].icon,
        },
        { label: "Rules configured", value: String(data.rules.length), detail: data.rules.length ? "auto-sorting" : "none yet", icon: libraryInsights[1].icon },
        { label: "Last sync", value: timeAgo(data.lastSync), detail: "tap the sync icon to refresh", icon: libraryInsights[2].icon },
        { label: "Playlists indexed", value: String(data.stats.playlists), detail: "instant lookup", icon: libraryInsights[3].icon },
      ]
    : libraryInsights;

  const heroTitle = data.topArtistName ?? "Connect Spotify";
  const heroTracks = data.topTracks.length
    ? data.topTracks
    : [{ id: "empty", name: "Sync to see your top tracks", album: "", albumImageUrl: null, durationMs: 0, artistName: "" }];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--canvas)] text-[var(--ink)]">
      <div className="fixed inset-0 z-0 opacity-80">
        <ShaderBackground className="h-full w-full" />
      </div>
      <div className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_50%_0%,transparent,var(--vignette)_65%)]" />

      <Nav
        isAuthed={isAuthed}
        unread={unreadCount}
        syncing={syncing}
        onSync={handleSync}
        onToggleNotifications={() => setShowNotifications((v) => !v)}
      />

      <motion.section
        ref={heroRef}
        style={{ opacity: heroOpacity, scale: heroScale }}
        className="relative z-10 min-h-screen overflow-hidden px-5 pb-14 pt-28 sm:px-8 lg:px-12"
      >
        <div className="mx-auto grid min-h-[calc(100svh-9rem)] max-w-6xl items-center gap-8 lg:grid-cols-[0.86fr_1.14fr]">
          <motion.div
            style={{ x: vinylX }}
            initial={{ opacity: 0, x: -220, rotate: -16 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            className="relative h-[48svh] min-h-[310px] lg:h-[660px]"
          >
            <div className="absolute left-[-48vw] top-1/2 w-[92vw] max-w-[760px] -translate-y-1/2 sm:left-[-36vw] lg:left-[-420px] lg:w-[760px]">
              <LiquidVinyl clipped />
            </div>
            {heroTracks[0] && (
              <motion.div
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.8, duration: 0.45 }}
                className="absolute left-[42%] top-1/2 hidden -translate-y-1/2 rounded-full border border-[var(--line)] bg-[var(--surface-glass)] px-4 py-2 text-sm font-semibold backdrop-blur-xl lg:block"
              >
                {heroTracks[0].name}
              </motion.div>
            )}
          </motion.div>

          <motion.div
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.18 } } }}
            className="space-y-8"
          >
            <motion.div variants={rise} className="space-y-4">
              <p className="font-mono text-xs uppercase text-[var(--accent)]">Your top artist</p>
              <h1 className="max-w-3xl text-[clamp(4.4rem,12vw,8.9rem)] font-black uppercase leading-[0.78] tracking-normal">
                {heroTitle}
              </h1>
              <p className="max-w-2xl text-base leading-7 text-[var(--muted)] sm:text-xl">
                Personal Spotify sorting with artist language tags, true duplicate
                detection, quick-add search, undoable automation, and playlists that
                stay clean.
              </p>
              {!isAuthed && (
                <Button asChild size="sm" className="mt-2">
                  <Link href="/api/auth/signin">
                    <Play className="size-3.5 fill-current" />
                    Sign in with Spotify
                  </Link>
                </Button>
              )}
            </motion.div>

            <motion.div variants={rise} className="space-y-2">
              <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                <p className="font-mono text-xs uppercase text-[var(--muted)]">Popular from your library</p>
                <a href="#library">
                  <Button variant="ghost" size="sm">
                    View all
                    <ChevronRight className="size-4" />
                  </Button>
                </a>
              </div>
              {heroTracks.map((track, index) => (
                <motion.div
                  key={track.id}
                  variants={rise}
                  whileHover={{ x: 8 }}
                  className="grid grid-cols-[36px_44px_1fr_auto] items-center gap-3 border-b border-[var(--line)] py-3"
                >
                  <span className="font-mono text-xs text-[var(--muted)]">
                    {(index + 1).toString().padStart(2, "0")}
                  </span>
                  {track.albumImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- external Spotify CDN URL, not a local asset
                    <img
                      src={track.albumImageUrl}
                      alt=""
                      className="size-9 rounded-md object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="size-9 rounded-md bg-[linear-gradient(135deg,var(--accent),transparent)]" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{track.name}</p>
                    <p className="truncate text-xs text-[var(--muted)]">{track.album}</p>
                  </div>
                  <span className="font-mono text-xs text-[var(--muted)]">
                    {track.durationMs ? formatDuration(track.durationMs) : ""}
                  </span>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </motion.section>

      <main className="relative z-10 space-y-24 px-5 pb-24 sm:px-8 lg:px-12">
        <motion.section
          id="library"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-120px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
          className="mx-auto max-w-6xl space-y-5"
        >
          <motion.div variants={rise} className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase text-[var(--accent)]">Dashboard</p>
              <h2 className="mt-2 text-4xl font-black tracking-normal md:text-6xl">Library control room</h2>
            </div>
            <p className="max-w-xl text-sm leading-6 text-[var(--muted)]">
              {isAuthed
                ? syncMessage ?? "A dense working surface for liked songs, language mix, rules, playlist coverage, and cleanup."
                : "A dense working surface for liked songs, language mix, rules, playlist coverage, sync status, and cleanup."}
            </p>
          </motion.div>

          <div className="grid gap-4 md:grid-cols-4">
            {statCards.map((card) => {
              const Icon = card.icon;
              return (
                <GlassCard
                  className={cn("p-5", card.onClick && "cursor-pointer transition-colors hover:bg-[var(--surface-hover)]")}
                  key={card.label}
                  onClick={card.onClick}
                >
                  <div className="mb-8 flex items-center justify-between">
                    <p className="text-sm text-[var(--muted)]">{card.label}</p>
                    <Icon className="size-4 text-[var(--accent)]" />
                  </div>
                  <p className="font-mono text-4xl font-semibold">
                    <CountUp value={card.value} />
                  </p>
                  <p className="mt-2 text-sm text-[var(--muted)]">{card.detail}</p>
                </GlassCard>
              );
            })}
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
            <GlassCard className="p-5">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-xs uppercase text-[var(--muted)]">Liked artists</p>
                  <h3 className="mt-1 text-2xl font-bold">Top primary artists</h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const preset = e.target.value;
                      e.target.value = "";
                      if (!preset || requireAuth()) return;
                      if (preset === "before2000") openYearBrowse("Before 2000", undefined, 1999);
                      else if (preset === "2000s") openYearBrowse("The 2000s", 2000, 2009);
                      else if (preset === "2010s") openYearBrowse("The 2010s", 2010, 2019);
                      else if (preset === "2020s") openYearBrowse("The 2020s", 2020, undefined);
                    }}
                    className="rounded-full border border-[var(--line)] bg-[var(--surface-hover)] px-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                    aria-label="Browse liked songs by era"
                  >
                    <option value="" disabled>
                      Browse by era…
                    </option>
                    <option value="before2000">Before 2000</option>
                    <option value="2000s">2000s</option>
                    <option value="2010s">2010s</option>
                    <option value="2020s">2020s+</option>
                  </select>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => (requireAuth() ? undefined : setShowAllArtists(true))}
                  >
                    View all artists
                    <ChevronRight className="size-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={openLikedSongs}
                  >
                    View all liked songs
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-1">
                {data.topArtists.length === 0 && (
                  <p className="py-6 text-center text-sm text-[var(--muted)]">
                    No artists yet — hit sync to fetch your liked songs.
                  </p>
                )}
                {data.topArtists.map((artist, index) => {
                  const tagLabel =
                    artist.languageTag ??
                    (Array.isArray(artist.genres) && artist.genres.length > 0
                      ? String(artist.genres[0])
                      : "untagged");
                  return (
                    <motion.button
                      type="button"
                      onClick={() => openArtistTracks(artist)}
                      className="grid w-full grid-cols-[34px_1fr_auto] items-center gap-3 rounded-md px-2 py-3 text-left transition-colors hover:bg-[var(--surface-hover)]"
                      whileHover={{ x: 8 }}
                      key={artist.id}
                    >
                      <span className="font-mono text-xs text-[var(--muted)]">
                        {(index + 1).toString().padStart(2, "0")}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{artist.name}</p>
                        <p className="truncate text-xs capitalize text-[var(--muted)]">{tagLabel}</p>
                      </div>
                      <p className="font-mono text-sm text-[var(--muted)]">{artist.likedCount} songs</p>
                    </motion.button>
                  );
                })}
              </div>
            </GlassCard>

            <div className="space-y-5">
              <div className="grid grid-cols-3 gap-3">
                {languageCardsDisplay.length === 0 ? (
                  <GlassCard className="col-span-3 p-4 text-center text-sm text-[var(--muted)]">
                    Tag artists to see a language breakdown.
                  </GlassCard>
                ) : (
                  languageCardsDisplay.map((card) => (
                    <GlassCard className="p-4" style={{ "--card-bg": card.tint } as React.CSSProperties} key={card.label}>
                      <div className="rounded-md bg-[var(--card-bg)] p-3">
                        <p className="text-sm font-semibold">{card.label}</p>
                        <p className="mt-6 font-mono text-2xl">
                          <CountUp value={card.value} />
                        </p>
                      </div>
                    </GlassCard>
                  ))
                )}
              </div>

              <GlassCard className="p-5">
                <div className="mb-8 flex items-start justify-between gap-4">
                  <div>
                    <p className="font-mono text-xs uppercase text-[var(--muted)]">Automation</p>
                    <h3 className="mt-2 max-w-sm text-2xl font-bold">
                      {unreadCount > 0
                        ? `${unreadCount} new song${unreadCount === 1 ? "" : "s"} sorted while you were away.`
                        : "Nothing new since your last visit."}
                    </h3>
                  </div>
                  <Zap className="size-5 text-[var(--accent)]" />
                </div>
                <div className="space-y-2">
                  {data.notifications.slice(0, 3).map((n) => (
                    <p
                      className="rounded-md border border-[var(--line)] bg-[var(--surface-glass)] px-3 py-2 text-xs text-[var(--muted)]"
                      key={n.id}
                    >
                      {n.trackName} added to {Array.isArray(n.playlistsAdded) ? n.playlistsAdded.join(", ") : "a playlist"}
                    </p>
                  ))}
                  {data.notifications.length === 0 && (
                    <p className="rounded-md border border-[var(--line)] bg-[var(--surface-glass)] px-3 py-2 text-xs text-[var(--muted)]">
                      Auto-sort activity will show up here.
                    </p>
                  )}
                </div>
                <Button className="mt-5" size="sm" onClick={() => setShowNotifications(true)}>
                  Review
                  <ChevronRight className="size-4" />
                </Button>
              </GlassCard>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            {insightCards.map((item) => {
              const Icon = item.icon;
              return (
                <GlassCard className="p-5" key={item.label}>
                  <Icon className="mb-8 size-5 text-[var(--accent)]" />
                  <p className="text-sm text-[var(--muted)]">{item.label}</p>
                  <p className="mt-2 font-mono text-3xl font-semibold">{item.value}</p>
                  <p className="mt-2 text-sm text-[var(--muted)]">{item.detail}</p>
                </GlassCard>
              );
            })}
          </div>
        </motion.section>

        <motion.section
          id="playlists"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-120px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
          className="mx-auto max-w-6xl space-y-5"
        >
          <motion.div variants={rise} className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase text-[var(--accent)]">Playlists</p>
              <h2 className="mt-2 text-4xl font-black tracking-normal md:text-6xl">Build & manage</h2>
            </div>
            <Button
              size="sm"
              onClick={() => (requireAuth() ? undefined : setShowCreatePlaylist(true))}
            >
              <Plus className="size-4" />
              New playlist
            </Button>
          </motion.div>

          <GlassCard className="p-5">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[var(--line)] text-left text-[var(--muted)]">
                    <th className="p-3">Playlist</th>
                    <th className="p-3">Type</th>
                    <th className="p-3 font-mono">Tracks</th>
                  </tr>
                </thead>
                <tbody>
                  {playlists.map((pl) => (
                    <tr
                      key={pl.id}
                      onClick={() => openPlaylistTracks(pl)}
                      className="cursor-pointer border-b border-[var(--line)]/50 hover:bg-[var(--surface-hover)]"
                    >
                      <td className="p-3 font-medium">{pl.name}</td>
                      <td className="p-3">
                        {pl.isAppManaged ? (
                          <span className="inline-flex items-center rounded-full bg-[var(--accent)]/10 px-2 py-0.5 text-xs font-medium text-[var(--accent)]">
                            Auto-managed
                          </span>
                        ) : (
                          <span className="text-[var(--muted)]">Manual</span>
                        )}
                      </td>
                      <td className="p-3 font-mono">{pl.trackCount}</td>
                    </tr>
                  ))}
                  {playlists.length === 0 && (
                    <tr>
                      <td colSpan={3} className="py-8 text-center text-[var(--muted)]">
                        No playlists yet — create one to get started.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </motion.section>

        <motion.section
          id="rules"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-120px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
          className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[0.9fr_1.1fr]"
        >
          <GlassCard className="p-5">
            <p className="font-mono text-xs uppercase text-[var(--muted)]">Quick add</p>
            <h2 className="mt-1 text-3xl font-black">Search Spotify</h2>
            <form
              onSubmit={handleSearch}
              className="mt-6 grid gap-3 rounded-3xl border border-[var(--line)] bg-[var(--surface-glass)] p-3 backdrop-blur-xl sm:grid-cols-[1fr_auto] sm:rounded-full sm:pl-4"
            >
              <label className="flex min-h-9 min-w-0 items-center gap-3">
                <Search className="size-4 shrink-0 text-[var(--muted)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
                  placeholder="Song or artist"
                />
              </label>
              <Button type="submit" size="sm" className="w-full sm:w-auto" disabled={searching}>
                {searching ? <Loader2 className="size-4 animate-spin" /> : "Search"}
              </Button>
            </form>

            {searchError && <p className="mt-3 text-sm text-red-500">{searchError}</p>}

            {searchResults && (
              <div className="mt-4 space-y-2">
                {searchResults.length === 0 && (
                  <p className="py-4 text-center text-sm text-[var(--muted)]">No results.</p>
                )}

                {searchResults.length > 0 && (
                  <div className="flex items-center justify-between gap-2 pb-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSearchIds((prev) =>
                          prev.size === searchResults.length ? new Set() : new Set(searchResults.map((t) => t.id)),
                        )
                      }
                      className="flex items-center gap-2 text-xs text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                    >
                      {selectedSearchIds.size === searchResults.length ? (
                        <CheckSquare className="size-3.5 text-[var(--accent)]" />
                      ) : (
                        <Square className="size-3.5" />
                      )}
                      {selectedSearchIds.size === searchResults.length ? "Deselect all" : "Select all"}
                    </button>
                    {searchTotal > searchResults.length && (
                      <span className="text-xs text-[var(--muted)]">
                        {searchResults.length} of {searchTotal.toLocaleString()}
                      </span>
                    )}
                  </div>
                )}

                {selectedSearchIds.size > 0 && (
                  <div className="rounded-md border border-[var(--line)] bg-[var(--surface-hover)] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium">
                        {selectedSearchIds.size} song{selectedSearchIds.size === 1 ? "" : "s"} selected
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button size="sm" variant="ghost" onClick={() => setSelectedSearchIds(new Set())} disabled={bulkSearchBusy}>
                          Clear
                        </Button>
                        <Button size="sm" variant="outline" onClick={handleBulkLikeSearch} disabled={bulkSearchBusy}>
                          {bulkSearchBusy && <Loader2 className="size-3.5 animate-spin" />}
                          Add to Liked Songs
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setBulkSearchPickerOpen((v) => !v)}
                          disabled={bulkSearchBusy}
                        >
                          Add to playlist
                        </Button>
                      </div>
                    </div>
                    {bulkSearchPickerOpen && (
                      <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                        {playlists.map((pl) => (
                          <button
                            key={pl.id}
                            type="button"
                            disabled={bulkSearchBusy}
                            onClick={() => handleBulkAddSearchToPlaylist(pl.id, pl.name)}
                            className="rounded-full border border-[var(--line)] bg-[var(--surface-glass)] px-3 py-1 text-xs font-medium transition-colors hover:bg-[var(--accent)] hover:text-[#06100a] disabled:opacity-50"
                          >
                            {pl.name}
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={bulkSearchBusy}
                          onClick={() => {
                            setPendingBulkSearchTracksForNewPlaylist(
                              searchResults.filter((t) => selectedSearchIds.has(t.id)),
                            );
                            setShowCreatePlaylist(true);
                          }}
                          className="rounded-full border border-dashed border-[var(--line)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)] disabled:opacity-50"
                        >
                          + New playlist
                        </button>
                      </div>
                    )}
                    {bulkSearchMessage && <p className="mt-2 text-xs text-[var(--muted)]">{bulkSearchMessage}</p>}
                  </div>
                )}

                <div className="max-h-96 space-y-2 overflow-y-auto">
                  {searchResults.map((track) => (
                    <div key={track.id} className="rounded-md border border-[var(--line)] bg-[var(--surface-glass)] p-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <button
                            type="button"
                            aria-label={selectedSearchIds.has(track.id) ? "Deselect song" : "Select song"}
                            onClick={() => toggleSearchSelect(track.id)}
                            className="shrink-0 text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                          >
                            {selectedSearchIds.has(track.id) ? (
                              <CheckSquare className="size-4 text-[var(--accent)]" />
                            ) : (
                              <Square className="size-4" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{track.name}</p>
                            <p className="truncate text-xs text-[var(--muted)]">
                              {track.artists.map((a) => a.name).join(", ")} · {track.album?.name}
                              {track.album?.release_date ? ` · ${track.album.release_date.slice(0, 4)}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="icon"
                            variant={addedTrackIds.has(`liked:${track.id}`) ? "outline" : "ghost"}
                            aria-label="Add to liked songs"
                            disabled={busyTrackId === track.id}
                            onClick={() => handleLike(track)}
                          >
                            {addedTrackIds.has(`liked:${track.id}`) ? (
                              <Check className="size-4 text-[var(--accent)]" />
                            ) : (
                              <Plus className="size-4" />
                            )}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setExpandedResultId(expandedResultId === track.id ? null : track.id)}
                          >
                            Add to playlist
                          </Button>
                        </div>
                      </div>
                      {expandedResultId === track.id && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--line)] pt-3">
                          {playlists.map((pl) => (
                            <button
                              key={pl.id}
                              type="button"
                              disabled={busyTrackId === track.id}
                              onClick={() => handleAddToPlaylist(track, pl.id)}
                              className="rounded-full border border-[var(--line)] bg-[var(--surface-hover)] px-3 py-1 text-xs font-medium transition-colors hover:bg-[var(--accent)] hover:text-[#06100a]"
                            >
                              {addedTrackIds.has(`${pl.id}:${track.id}`) ? "✓ " : ""}
                              {pl.name}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => {
                              setPendingTrackForNewPlaylist(track);
                              setShowCreatePlaylist(true);
                            }}
                            className="rounded-full border border-dashed border-[var(--line)] px-3 py-1 text-xs font-medium text-[var(--muted)] transition-colors hover:text-[var(--ink)]"
                          >
                            + New playlist
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {searchResults.length > 0 && searchResults.length < Math.min(searchTotal, 970) && (
                  <div className="pt-1 text-center">
                    <Button size="sm" variant="outline" onClick={handleLoadMoreSearch} disabled={searchLoadingMore}>
                      {searchLoadingMore ? <Loader2 className="size-4 animate-spin" /> : "View more"}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </GlassCard>

          <GlassCard className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-mono text-xs uppercase text-[var(--muted)]">Rules</p>
                <h2 className="mt-1 text-3xl font-black">Auto-sort map</h2>
              </div>
              <Button size="sm" variant="outline" onClick={() => (requireAuth() ? undefined : setShowRuleForm(true))}>
                <Plus className="size-4" />
                New rule
              </Button>
            </div>
            <div className="mt-5 space-y-3">
              {data.rules.map((rule: DashboardRule) => (
                <motion.div
                  whileHover={{ x: 8 }}
                  className="grid grid-cols-[1fr_auto] gap-3 rounded-md border border-[var(--line)] bg-[var(--surface-glass)] p-3"
                  key={rule.id}
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {rule.tagType} = &quot;
                      {rule.tagType === "year" ? describeYearRule(rule.tagValue) : rule.tagValue}
                      &quot; {"->"} {rule.targetPlaylist.name}
                    </p>
                    <p className="text-xs text-[var(--muted)]">{rule.trackCount} matching liked songs</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-[var(--accent)]">active</span>
                    {isAuthed && (
                      <Button variant="ghost" size="icon" onClick={() => handleDeleteRule(rule.id)}>
                        <Trash2 className="size-4 text-red-500" />
                      </Button>
                    )}
                  </div>
                </motion.div>
              ))}
              {data.rules.length === 0 && (
                <p className="py-6 text-center text-sm text-[var(--muted)]">
                  No rules yet — create one to auto-sort new liked songs by language or year.
                </p>
              )}
            </div>
          </GlassCard>
        </motion.section>

        <motion.section
          id="features"
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, margin: "-120px" }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.08 } } }}
          className="mx-auto max-w-6xl space-y-5"
        >
          <motion.div variants={rise}>
            <p className="font-mono text-xs uppercase text-[var(--accent)]">Features</p>
            <h2 className="mt-2 text-4xl font-black tracking-normal md:text-6xl">Built for repeated library work</h2>
          </motion.div>
          <div className="grid gap-4 md:grid-cols-3">
            {workflowCards.map((card) => {
              const Icon = card.icon;
              return (
                <GlassCard className="min-h-56 p-6" key={card.title}>
                  <Icon className="mb-12 size-5 text-[var(--accent)]" />
                  <h3 className="text-xl font-bold">{card.title}</h3>
                  <p className="mt-4 text-sm leading-6 text-[var(--muted)]">{card.body}</p>
                </GlassCard>
              );
            })}
          </div>
        </motion.section>
      </main>

      <AnimatePresence>
        {showNotifications && (
          <NotificationsPanel
            notifications={data.notifications}
            isAuthed={isAuthed}
            onAcknowledge={handleAcknowledge}
            onAcknowledgeAll={handleAcknowledgeAll}
            onClose={() => setShowNotifications(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showCreatePlaylist && (
          <CreatePlaylistModal
            onClose={() => {
              setShowCreatePlaylist(false);
              setPendingTrackForNewPlaylist(null);
              setPendingBulkTracksForNewPlaylist(null);
              setPendingBulkSearchTracksForNewPlaylist(null);
              setRuleNeedsPlaylist(false);
            }}
            onCreate={handleCreatePlaylist}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showRuleForm && (
          <RuleFormModal
            onClose={() => {
              setShowRuleForm(false);
              setPendingRuleTargetPlaylistId(undefined);
            }}
            onSubmit={handleCreateRule}
            playlists={playlists}
            defaultTargetPlaylistId={pendingRuleTargetPlaylistId}
            onRequestNewPlaylist={() => {
              setRuleNeedsPlaylist(true);
              setShowRuleForm(false);
              setShowCreatePlaylist(true);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAllArtists && (
          <AllArtistsModal
            onClose={() => setShowAllArtists(false)}
            onSelectArtist={(artist) => {
              setShowAllArtists(false);
              openArtistTracks(artist);
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {trackListModal && (
          <TrackListModal
            title={trackListModal.title}
            subtitle={trackListModal.subtitle}
            loading={trackListModal.loading}
            loadingMore={trackListModal.loadingMore}
            error={trackListModal.error}
            tracks={trackListModal.tracks}
            total={trackListModal.total}
            onLoadMore={handleLoadMoreTrackList}
            onClose={() => setTrackListModal(null)}
            playlists={playlists}
            onAddToPlaylist={handleModalAddToPlaylist}
            onRequestNewPlaylistForSelection={handleModalRequestNewPlaylist}
            onRemove={
              trackListModal.removePlaylistId
                ? (tracks) => handleRemoveFromPlaylist(trackListModal.removePlaylistId!, tracks)
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}