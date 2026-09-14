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
  ChevronRight,
  Loader2,
  ListMusic,
  Music2,
  Plus,
  Play,
  Search,
  Sparkles,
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
  albumName: string | null;
  durationMs: number | null;
  artistNames: string;
};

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

function trackToInput(track: SearchTrack) {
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
  onClose,
}: {
  notifications: DashboardData["notifications"];
  isAuthed: boolean;
  onAcknowledge: (id: string) => void;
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
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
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
  error,
  tracks,
  onClose,
}: {
  title: string;
  subtitle: string;
  loading: boolean;
  error: string | null;
  tracks: TrackListItem[];
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--surface-glass)] shadow-[0_20px_70px_rgba(0,0,0,0.3)] backdrop-blur-2xl"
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
                className="grid grid-cols-[28px_1fr_auto] items-center gap-3 border-t border-[var(--line)]/50 px-5 py-3 first:border-t-0"
              >
                <span className="font-mono text-xs text-[var(--muted)]">
                  {(index + 1).toString().padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{track.name}</p>
                  <p className="truncate text-xs text-[var(--muted)]">
                    {track.artistNames}
                    {track.albumName ? ` · ${track.albumName}` : ""}
                  </p>
                </div>
                <span className="font-mono text-xs text-[var(--muted)]">
                  {track.durationMs ? formatDuration(track.durationMs) : ""}
                </span>
              </div>
            ))}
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
  const [form, setForm] = useState({
    tagType: "language",
    tagValue: "",
    targetPlaylistId: defaultTargetPlaylistId ?? "",
  });
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.tagValue.trim() || !form.targetPlaylistId) return;
    setBusy(true);
    try {
      await onSubmit(form);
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
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Tag type</label>
            <select
              value={form.tagType}
              onChange={(e) => setForm({ ...form, tagType: e.target.value })}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
            >
              <option value="language">Language</option>
              <option value="genre">Genre</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Tag value</label>
            <input
              value={form.tagValue}
              onChange={(e) => setForm({ ...form, tagValue: e.target.value })}
              placeholder="e.g. bangla, rap, hindi"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-[var(--muted)]">Target playlist</label>
            <select
              value={form.targetPlaylistId}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  onRequestNewPlaylist();
                  return;
                }
                setForm({ ...form, targetPlaylistId: e.target.value });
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
            <Button type="submit" disabled={busy || !form.tagValue.trim() || !form.targetPlaylistId}>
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

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchTrack[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [expandedResultId, setExpandedResultId] = useState<string | null>(null);
  const [busyTrackId, setBusyTrackId] = useState<string | null>(null);
  const [addedTrackIds, setAddedTrackIds] = useState<Set<string>>(new Set());

  const [optimisticPlaylists, setOptimisticPlaylists] = useState<DashboardData["playlists"]>([]);
  const playlists = [
    ...data.playlists,
    ...optimisticPlaylists.filter((op) => !data.playlists.some((p) => p.id === op.id)),
  ];
  const [showCreatePlaylist, setShowCreatePlaylist] = useState(false);
  const [pendingTrackForNewPlaylist, setPendingTrackForNewPlaylist] = useState<SearchTrack | null>(null);

  const [showRuleForm, setShowRuleForm] = useState(false);
  const [ruleNeedsPlaylist, setRuleNeedsPlaylist] = useState(false);
  const [pendingRuleTargetPlaylistId, setPendingRuleTargetPlaylistId] = useState<string | undefined>(undefined);

  const [trackListModal, setTrackListModal] = useState<{
    title: string;
    subtitle: string;
    loading: boolean;
    error: string | null;
    tracks: TrackListItem[];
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
    router.refresh();
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (requireAuth()) return;
    if (query.trim().length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/spotify/search?q=${encodeURIComponent(query.trim())}`);
      const body = await res.json();
      if (res.ok) {
        setSearchResults(body);
      } else {
        setSearchError(body.error ?? "Search failed.");
      }
    } catch {
      setSearchError("Search failed — check your connection.");
    } finally {
      setSearching(false);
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

  const handleCreatePlaylist = async (name: string) => {
    const created = await createPlaylist(name);
    if (pendingTrackForNewPlaylist) {
      await handleAddToPlaylist(pendingTrackForNewPlaylist, created.id);
      setPendingTrackForNewPlaylist(null);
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
        body.backfilled > 0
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

  const openArtistTracks = async (artist: DashboardData["topArtists"][number]) => {
    if (requireAuth()) return;
    setTrackListModal({ title: artist.name, subtitle: "Liked songs", loading: true, error: null, tracks: [] });
    try {
      const res = await fetch(`/api/user/liked-tracks?artistId=${encodeURIComponent(artist.id)}&limit=200`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Failed to load songs");
      type LikedTrackRow = {
        id: string;
        name: string;
        albumName: string | null;
        durationMs: number | null;
        artists: { name: string }[];
      };
      const tracks: TrackListItem[] = (body.tracks as LikedTrackRow[]).map((t) => ({
        id: t.id,
        name: t.name,
        albumName: t.albumName,
        durationMs: t.durationMs,
        artistNames: t.artists.map((a) => a.name).join(", "),
      }));
      setTrackListModal((prev) => (prev ? { ...prev, loading: false, tracks } : prev));
    } catch {
      setTrackListModal((prev) => (prev ? { ...prev, loading: false, error: "Couldn't load songs." } : prev));
    }
  };

  const openPlaylistTracks = async (playlist: DashboardData["playlists"][number]) => {
    if (requireAuth()) return;
    setTrackListModal({ title: playlist.name, subtitle: "Playlist tracks", loading: true, error: null, tracks: [] });
    try {
      const res = await fetch(`/api/user/playlists/${playlist.id}/tracks`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Failed to load tracks");
      type PlaylistTrackRow = {
        id: string;
        name: string;
        albumName: string | null;
        durationMs: number | null;
        artists: string[];
      };
      const tracks: TrackListItem[] = (body.tracks as PlaylistTrackRow[]).map((t) => ({
        id: t.id,
        name: t.name,
        albumName: t.albumName,
        durationMs: t.durationMs,
        artistNames: t.artists.join(", "),
      }));
      setTrackListModal((prev) => (prev ? { ...prev, loading: false, tracks } : prev));
    } catch {
      setTrackListModal((prev) => (prev ? { ...prev, loading: false, error: "Couldn't load tracks." } : prev));
    }
  };

  const statCards = [
    { label: "Liked songs", value: data.stats.likedSongs, detail: isAuthed ? "in your library" : "+38 this month", icon: Music2 },
    { label: "Playlists", value: data.stats.playlists, detail: isAuthed ? "synced from Spotify" : "auto + manual", icon: ListMusic },
    { label: "Active rules", value: data.stats.activeRules, detail: isAuthed ? "auto-sorting new likes" : "3 multi-match", icon: Zap },
    { label: "Auto-sorted", value: data.stats.unreadNotifications, detail: isAuthed ? "unread" : "since last setup", icon: Sparkles },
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
    : [{ id: "empty", name: "Sync to see your top tracks", album: "", durationMs: 0, artistName: "" }];

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[var(--canvas)] text-[var(--ink)]">
      <div className="fixed inset-0 z-0 opacity-80">
        <ShaderBackground className="h-full w-full" />
      </div>
      <div className="pointer-events-none fixed inset-0 z-0 bg-[radial-gradient(circle_at_50%_0%,transparent,var(--vignette)_65%)]" />

      <Nav
        isAuthed={isAuthed}
        unread={data.stats.unreadNotifications}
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
                  <div className="size-9 rounded-md bg-[linear-gradient(135deg,var(--accent),transparent)]" />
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
                <GlassCard className="p-5" key={card.label}>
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
                      {data.stats.unreadNotifications > 0
                        ? `${data.stats.unreadNotifications} new song${data.stats.unreadNotifications === 1 ? "" : "s"} sorted while you were away.`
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
              <div className="mt-4 max-h-96 space-y-2 overflow-y-auto">
                {searchResults.length === 0 && (
                  <p className="py-4 text-center text-sm text-[var(--muted)]">No results.</p>
                )}
                {searchResults.map((track) => (
                  <div key={track.id} className="rounded-md border border-[var(--line)] bg-[var(--surface-glass)] p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{track.name}</p>
                        <p className="truncate text-xs text-[var(--muted)]">
                          {track.artists.map((a) => a.name).join(", ")} · {track.album?.name}
                        </p>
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
                      {rule.tagType} = &quot;{rule.tagValue}&quot; {"->"} {rule.targetPlaylist.name}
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
                  No rules yet — create one to auto-sort new liked songs by language or genre.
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
        {trackListModal && (
          <TrackListModal
            title={trackListModal.title}
            subtitle={trackListModal.subtitle}
            loading={trackListModal.loading}
            error={trackListModal.error}
            tracks={trackListModal.tracks}
            onClose={() => setTrackListModal(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}