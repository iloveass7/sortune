# Sortune

A personal Spotify playlist organizer that automatically sorts your liked songs into playlists by artist language, genre, and era — with true duplicate detection, quick-add catalog search, undoable automation, and an in-app notification bell. Built for you + up to 4 other people (Spotify Developer Mode limit), deployed free on Vercel + Neon + Upstash.

## Features

- **Auto-sort rules**: Define rules like "language = bangla → 'Bangla Bangers'" or "genre = rap → 'Rap Cave'". New liked songs matching rules are automatically added to target playlists on sync.
- **Multi-match support**: A song can match multiple rules and land in multiple playlists — surfaced in notifications, never silent.
- **Artist-level language tagging**: Tag an artist once (e.g., "Balam → Bangla") and their entire catalog inherits it. Auto-suggested from Spotify genres + Last.fm fallback; manual override always available.
- **True duplicate detection**: Matches by ISRC (recording identifier), not title/artist text — catches the same recording across regular/deluxe releases.
- **Dead track cleanup**: Flags unavailable/region-locked songs for bulk removal.
- **Quick-add catalog search**: Search all of Spotify, add to Liked Songs or any playlist in one click. Results appear in your dashboard on next sync.
- **Library search**: Instant "which playlists is this song in?" answered from local cache — no API call.
- **Similar artists/tracks**: Powered by Last.fm (free), cross-checked against your library.
- **Notifications bell**: In-app feed of what automation did. Each entry: undo (creates exclusion), move to different playlist, or dismiss.
- **Exclusions**: Manual removals create permanent exclusions so automation won't re-add the same song.
- **Dashboard**: Top artists/tracks, language breakdown, liked songs count, automation stats — all from local cache, instant.
- **Sync triggers**: On-login inline sync + scheduled GitHub Actions cron (every few hours) calling `/api/sync-all` — no persistent worker needed.

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend + API | Next.js 16 (App Router), React 19, TypeScript |
| Auth | Auth.js (NextAuth) with Spotify OAuth provider |
| Database | Neon Postgres (free tier, no expiry) with Prisma ORM |
| Cache / Rate-limits | Upstash Redis (REST, serverless-friendly) |
| Background sync | GitHub Actions scheduled workflow → `/api/sync-all` |
| Hosting | Vercel Hobby (free, personal/non-commercial) |
| Error tracking | Sentry (free tier) |
| Styling | Tailwind CSS v4, Framer Motion, Radix UI primitives |
| Validation | Zod |
| Encryption | AES-256-GCM for token storage (key in Vercel env only) |

## Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Browser       │────▶│   Next.js on     │────▶│   Neon Postgres │
│   (React)       │     │   Vercel         │     │   (Prisma)      │
└─────────────────┘     └────────┬─────────┘     └─────────────────┘
                                 │
                    ┌────────────┴────────────┐
                    ▼                         ▼
            ┌───────────────┐          ┌───────────────┐
            │  Upstash Redis │          │  Spotify API  │
            │  (cache + RL)  │          │  (user data)  │
            └───────────────┘          └───────────────┘
                    ▲
                    │
            ┌───────┴───────┐
            │ GitHub Actions │
            │ (scheduled)    │
            └───────────────┘
```

**Sync flow:**
1. User logs in → inline sync runs: fetch liked songs since `last_liked_sync_at`, cache new artists/tracks, evaluate rules, write to `playlist_tracks` + `automation_log`, push to Spotify.
2. GitHub Actions cron (every few hours) → `POST /api/sync-all` (authenticated with `SYNC_ALL_SECRET`) → runs same sync for all active users.
3. Notifications appear in bell immediately on next app open.

## Getting Started

### Prerequisites

- Node.js 20+
- Spotify Developer account (for Client ID/Secret)
- Spotify Premium subscription (required for API access)
- Neon Postgres database (free tier)
- Upstash Redis database (free tier)
- Vercel account (for deployment)
- GitHub repository (for CI/CD + scheduled sync)

### Environment Variables

Copy `.env.example` to `.env.local` and fill in:

```bash
# Database (Neon Postgres)
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"

# Auth.js
NEXTAUTH_SECRET="generate-with-openssl-rand-base64-32"

# Spotify Developer Dashboard
SPOTIFY_CLIENT_ID="your-client-id"
SPOTIFY_CLIENT_SECRET="your-client-secret"
# Comma-separated Spotify user IDs allowed to sign in (max 5 in Dev Mode)
SPOTIFY_ALLOWED_USER_IDS="user1,user2,user3"

# Token encryption (generate: openssl rand -base64 32)
TOKEN_ENCRYPTION_KEY="base64-encoded-32-byte-key"

# Last.fm API (free, for similar artists fallback)
LASTFM_API_KEY="your-lastfm-key"

# Upstash Redis (free tier)
UPSTASH_REDIS_REST_URL="https://xxx.upstash.io"
UPSTASH_REDIS_REST_TOKEN="your-token"

# GitHub Actions sync trigger secret (generate random string)
SYNC_ALL_SECRET="random-secret-for-github-actions"
```

### Local Development

```bash
# Install dependencies
npm install

# Generate Prisma client
npm run prisma:generate

# Run database migrations (create tables)
npm run prisma:migrate

# Start dev server
npm run dev
```

Open http://localhost:3000

### Database Commands

```bash
# Generate Prisma client after schema changes
npm run prisma:generate

# Create and apply migration in development
npm run prisma:migrate

# Apply pending migrations in production (CI/CD)
npm run prisma:deploy
```

### Code Quality

```bash
# Lint
npm run lint

# Type check
npm run typecheck
```

## Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import project in Vercel
3. Add all environment variables in Vercel Project Settings → Environment Variables
4. Deploy — `vercel.json` configures build command to run `prisma generate` automatically
5. Run `prisma migrate deploy` as a build step or via Vercel CLI after first deploy

### GitHub Actions Sync Cron

The repo includes `.github/workflows/sync.yml` (create it) that runs every few hours:

```yaml
name: Sync All Users
on:
  schedule:
    - cron: '0 */4 * * *'  # Every 4 hours
  workflow_dispatch:

jobs:
  sync:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Trigger sync
        run: |
          curl -X POST https://your-app.vercel.app/api/sync-all \
            -H "Authorization: Bearer ${{ secrets.SYNC_ALL_SECRET }}"
```

Add `SYNC_ALL_SECRET` to GitHub repository secrets (Settings → Secrets → Actions).

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/[...nextauth]/route.ts   # NextAuth endpoint
│   │   └── sync-all/route.ts             # GitHub Actions sync trigger
│   ├── layout.tsx                        # Root layout, providers
│   ├── page.tsx                          # Landing page (SortuneApp)
│   └── globals.css                       # Design tokens, Tailwind v4
├── components/
│   ├── ui/                               # Reusable UI primitives (Button, etc.)
│   ├── sortune-app.tsx                   # Main landing page component
│   ├── liquid-vinyl.tsx                  # Animated vinyl hero element
│   ├── theme-provider.tsx                # next-themes provider
│   └── shader-background.tsx             # WebGL/Canvas background
├── lib/
│   ├── auth.ts                           # NextAuth config (Spotify provider)
│   ├── db.ts                             # Prisma client singleton
│   ├── crypto.ts                         # AES-256-GCM token encryption
│   ├── env.ts                            # Zod-validated env + helpers
│   ├── spotify.ts                        # Spotify API client + types
│   ├── sync.ts                           # Sync logic (users, liked songs, rules)
│   ├── validators.ts                     # Zod schemas for API input
│   ├── demo-data.ts                      # Static demo data for landing page
│   └── utils.ts                          # cn() className helper
├── generated/prisma/                     # Generated Prisma client (output)
└── types/
    └── next-auth.d.ts                    # NextAuth type extensions

prisma/
└── schema.prisma                         # Database schema
```

## Database Schema (Prisma)

Key models:

- **AppUser** — Connected Spotify account, encrypted tokens, sync cursors
- **Artist** — Cached artist data: genres, language_tag (auto/manual), Last.fm fallback
- **Track** — Unique tracks by Spotify ID, ISRC for deduplication
- **TrackArtist** — Junction with role (primary/featured) for correct tagging
- **LikedTrack** — User's liked songs with `added_at` cursor
- **Playlist** — User playlists (app-managed or manual)
- **Rule** — Auto-sort: tag_type (language/genre) + tag_value → target_playlist_id
- **PlaylistTrack** — Reverse index: which playlists contain which tracks, source (manual/automation), rule_id
- **AutomationLog** — Notification feed: track, matched rules, playlists added, acknowledged flag
- **Exclusion** — User overrides: (user, track, playlist) tuples automation respects

## Security

- **Token encryption at rest**: Spotify access/refresh tokens encrypted with AES-256-GCM before storage; key only in Vercel env.
- **Least privilege scopes**: Only requested Spotify scopes the app actually uses.
- **Server-side allowlist**: Independent check of `SPOTIFY_ALLOWED_USER_IDS` on sign-in.
- **No tokens in browser**: All Spotify API calls server-side in API routes.
- **HTTPS everywhere**, auth cookies `httpOnly`/`secure`/`sameSite=lax`.
- **CSRF protection** via Auth.js.
- **Input validation** on every API route (Zod schemas).
- **Rate limiting** via Upstash Redis on API routes.
- **Network isolation**: Neon/Upstash require authenticated connections, server-side only.
- **Audit trail**: Every automated change logged in `automation_log`.

## Cost

**$0/month** for infrastructure:
- Vercel Hobby (free, personal use)
- Neon Postgres (free, no expiry)
- Upstash Redis (free)
- GitHub Actions (free minutes cover CI + sync cron)
- Sentry (free tier)

Only recurring cost: **Spotify Premium** (required for API access).

## Non-Goals (v1)

- Public sign-up / scaling past 5-user Dev Mode cap
- Push notifications or email (in-app bell only)
- Lyrics-based language detection (legal/ToS friction)
- Echo Music integration (it imports your Spotify playlists natively)

## License

MIT — personal tool, not a commercial product.

---

*Not affiliated with Spotify AB. Uses Spotify Web API per their Developer Terms.*