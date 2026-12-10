# RV Reindeer Games — CLAUDE.md

Christmas-themed live scoring web app for an annual holiday party. Couples compete in games; a TV/projector shows a live scoreboard. Built with Next.js 16 App Router, Drizzle ORM, and Prisma Postgres (via the Vercel Marketplace). Theme is "After hours" — an elegant holiday cocktail party that has turned into a happy hour, geared toward adults: classy look, cheeky copy (innuendo yes, explicit words no; see `lib/copy.ts`). See `docs/superpowers/specs/2026-06-13-rv-reindeer-v3.1-deltas-design.md` for decisions that refine PRD v3.

## Essential Commands

```bash
npm run dev           # Start development server (localhost:3000)
npm run build         # Production build
npm run lint          # ESLint
npx drizzle-kit generate   # Generate migration from schema changes
npm run db:migrate         # Apply pending migrations to the DEV database (.env.local)
npm run db:migrate:prod    # Apply to PRODUCTION (reads .env.production.local, type "prod")
npx tsx scripts/seed.ts    # Seed shared game library, idempotent (NOT historical years)
npx vitest                 # Run unit tests (scoring engine + museum fixtures)
```

## Environment Variables

Copy `.env.local.example` to `.env.local` and fill in:

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL connection string. Any `*_DATABASE_URL` works (`lib/db-url.ts`): Production has `rv_reindeer_games_*` (live DB), Preview + Development have `DEV_*` (dev DB). Never `vercel env pull .env.local`: it drops `SESSION_SECRET`. |
| `ADMIN_PASSWORD` | Yes | Single password for admin panel |
| `SESSION_SECRET` | Yes | 32+ char string for iron-session encryption |
| `NEXT_PUBLIC_APP_NAME` | No | Display name (default: "RV Reindeer Games") |
| `NEXT_PUBLIC_POLL_INTERVAL_MS` | No | Scoreboard poll interval in ms (default: 8000) |
| `RESEND_API_KEY` | No | Resend key (sending access) for the costume-results email; unset = no email |
| `RESULTS_EMAIL_TO` | No | Where the costume-results email goes — must be the Resend account's login email |

## Key Architecture Decisions

- **Admin API routes** are wrapped in `adminRoute()` (`lib/admin-route.ts`) and use the `editable…()` guards in `lib/guards.ts` for the lock check; request schemas live in `lib/schemas.ts`. Guards throw `ApiError`; the wrapper turns it (or any failure) into JSON.
- **Single scoring engine** at `/lib/scoring.ts` — pure functions, zero DB calls. All API routes and components import from here. Never duplicate scoring logic.
- **`active_game_id` on the Year row** is the single source of truth for which game is active. Setting a new active game must atomically clear the previous one.
- **Only completed games** (`is_complete = true`) contribute to the overall leaderboard. The active game's scores appear only in the right panel.
- **HTTP polling** — scoreboard polls every 8s, votes every 10s; the admin Live console `router.refresh()`es every 10s (`lib/hooks/useAutoRefresh.ts`, paused when the tab is hidden). No WebSockets.
- **`/scoreboard` never navigates** — all three display modes (split view, podium, final results) render at this single URL, driven by `Year.display_mode`.

## Scoring Engine Contract (`/lib/scoring.ts`)

```typescript
computeStandings(games, scores, votes, teams, partyFouls): { leaderboard, ranked }  // ranks each game once; what the UI calls
computeLeaderboard(games, scores, votes, teams, partyFouls): LeaderboardResult
computeGameRankings(game, scores, votes, teams): GameRankingResult
applyTieBreakers(teams, leaderboard, games, scores, votes): RankedTeam[]
```

Points table: 1st=30, 2nd=28, 3rd=26, 4th=24 … 16th+=1. Tied teams share the higher place; next distinct score skips consumed places.

Party fouls: each `PartyFoul` row = −1 from team total. Count rows, don't use a stored counter.

Tie-breakers cascade: each step splits a tied group and only teams still level continue to the next step (so a step that separates just some teams still counts). Step 4 uses the last game *completed* (`completed_at`), not sort order. Teams still level after step 4 are flagged `unresolvedTie` for the host to settle.

Costume Contest tie-breaker: excluded from step 1 (game wins) but included in step 2 (top-3 finishes).

## Database Schema Summary

- `years` — one row per event: `name` + `year` (not unique) + `theme` key (`lib/themes/keys.ts`); `display_mode` + `podium_state` drive the TV display
- `teams` — max 16 per event (API-enforced); the UI says "team", never "couple"
- `games` — `score_type` (high/low), `score_source` (manual/voting), `num_rounds`, `round_combine_method`
- `scores` — UNIQUE(game_id, team_id, round); upsert on write
- `party_fouls` — individual records, not a counter
- `costume_votes` — UNIQUE(year_id, voting_team_id); upsert on re-vote
- `game_library` — shared global; test year deletion does not affect it

## Test Mode

Test events have `is_test = true`. They show an amber warning badge everywhere in admin, are excluded from the public `/history` view, and are the only events that can be deleted. Any year works (years aren't unique). Develop against the dev DB; test events on the live site are for dress rehearsals.

## Seed Data

Historical years are **museum fixtures** in `/seed-data/2023.json`, `2024.json`, `2025.json` — display-only, served straight from JSON via `lib/historical.ts`, **not** seeded into the DB and **not** recomputed by the live engine. The original spreadsheet (removed; see git history) scored each year with different/inconsistent rules (2024 ignored fouls; 2025 dropped a game + scored costume ad-hoc), so totals are preserved verbatim. Each game carries `counted`; each foul carries `applied`. See the v3.1 design doc §4.

**Engine verification:** `lib/scoring.test.ts` proves the live engine against **2023** (the one rule-consistent year reproduces documented standings exactly) plus a synthetic suite covering every rule, and asserts museum-fixture integrity for all three years. Keep this green before building scoreboard/admin UI.
