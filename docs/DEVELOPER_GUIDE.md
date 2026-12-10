# RV Reindeer Games — Developer Guide

A friendly, end-to-end tour of the codebase for a developer who is new to the
project (and fairly new to web development). By the end you should know **what
each part does, where it lives, and where to go to change a given feature.**

> New here? Read sections 1–4 top to bottom, then jump to whatever you're working
> on. Section 9 ("Common tasks") is a recipe book for typical changes.

---

## 1. What the app is

A Christmas-party live-scoring web app. Couples ("teams") compete in party games;
a TV/projector shows a live gilded scoreboard. There's an admin panel for the
host to run the night, a public scoreboard for the room, a costume-vote booth on
guests' phones, and a museum of past years.

The vibe is "after hours": an elegant holiday cocktail party that has turned into a
happy hour. Classy look, cheeky adult copy (innuendo yes, explicit words no).

## 2. Tech stack (and why)

| Piece | What it is | Where |
|---|---|---|
| **Next.js 16 (App Router)** | React framework. Pages are folders under `app/`; server code and UI live together. | `app/` |
| **React 19 + TypeScript** | UI components, fully typed. | `components/` |
| **Tailwind CSS v4** | Utility CSS. Design tokens are defined in CSS (no JS config). | `app/globals.css` |
| **Drizzle ORM** | Typed SQL. You write a schema in TS; it generates migrations. | `db/` |
| **Postgres (Prisma Postgres)** | The database. | hosted |
| **iron-session** | Cookie-based admin login (one shared password). | `lib/auth.ts` |
| **Zod** | Validates incoming request bodies. | `lib/api.ts` |
| **Vitest** | Unit tests for the scoring engine. | `lib/scoring.test.ts` |
| **Vercel** | Hosting + deploys from the `main` branch. | see `DEPLOY.md` |

There are **no WebSockets** — the public pages just poll the server every few
seconds (simple and reliable for a party).

## 3. Getting started

```bash
npm install
cp .env.local.example .env.local   # then fill in the values (see that file)
npm run dev                        # http://localhost:3000
```

Other commands:

```bash
npm run build        # production build (also the best "did I break the build?" check)
npm run lint         # ESLint
npx tsc --noEmit     # type-check everything
npx vitest run       # run the scoring tests
npx drizzle-kit generate   # create a migration after editing db/schema.ts
npx drizzle-kit migrate    # apply pending migrations to the database
npx tsx scripts/seed.ts    # seed the shared game library (idempotent)
```

Environment variables (full list in `.env.local.example`): `DATABASE_URL`,
`ADMIN_PASSWORD`, `SESSION_SECRET` are required; a few `NEXT_PUBLIC_*` tune
display names and poll intervals. Optional `RESEND_API_KEY` + `RESULTS_EMAIL_TO` turn on the
costume-results email (see §6); leave them unset locally and it just logs "skipped".

## 4. The big picture

### How a request flows

- **Public page** (e.g. `/scoreboard`): a *server component* (`app/scoreboard/page.tsx`)
  reads the database once and renders an initial HTML snapshot, then hands a plain
  JSON payload to a *client component* (`ScoreboardView`) that **polls an API**
  (`/api/scoreboard`) every few seconds to stay fresh.
- **Admin action** (e.g. enter a score): a client component calls an **API route**
  (`/api/admin/...`), which validates input, writes to the DB, and returns. The
  page then calls `router.refresh()` to re-pull server data.
- **Scoring**: API routes and pages never do scoring math inline — they call the
  one **pure engine** in `lib/scoring.ts`.

### The three "single sources of truth"

1. **`lib/scoring.ts`** — all points/ranking/tie-break math. Pure functions, zero
   DB calls. If you change scoring rules, you change them here (and nowhere else).
2. **The `years` row** — drives the whole event. Columns like `active_game_id`,
   `display_mode`, `podium_state`, `is_locked`, and `has_started` are the state
   machine for the TV (see §6).
3. **`is_complete` on a game** — only completed games count toward the overall
   leaderboard.

## 5. Directory map

```
app/
  page.tsx                  Landing page (links to everything)
  scoreboard/               Public TV display (1 URL, many modes)
  vote/                     Public costume-ballot booth
  history/                  Hall of Records: museum years + finished live events (read-only)
  admin/
    login/                  Host login
    (panel)/                Auth-guarded admin (layout redirects if not logged in)
      setup/                Create events (name, year, theme); rename; manage teams & games per event
      library/              The shared, reusable game catalogue
      live/                 Run the event: game control, scoring, fouls, votes
      closing/              "Awards": display modes, podium reveal, finish & lock
  api/
    auth/                   login / logout
    admin/                  All write endpoints (auth-guarded)
    scoreboard/             GET — public TV payload
    vote/                   GET state + POST a ballot (public)

components/
  shared/      The design kit: Panel, Button, Badge, Medal, SectionHeading, ErrorNote,
               TeamDot, Input/Select/inputClass. Restyle once here, not in 9 files.
  admin/       Admin UI; admin/live/* is the live console. GameManager = GameForm +
               SortableGameList; ScoringKindSelect is shared with the library form.
               LibraryManager = the list, with LibraryGameDetails (View) or
               LibraryGameForm (New/Edit) opening in place.
  scoreboard/  The TV screens (Welcome, Split, Podium, Final, Idle, Intermission) plus the
               costume-vote pieces: VotePrompt (QR + "Scan to vote"), VoteQr, BallotTracker;
               and MomentStage, the full-screen "big moments" (Up Next, winner, demerit)
  vote/        VoteBooth (tap-to-rank couple cards, sticky "your picks" bar, one-shot burst on cast)
  decor/       Snowfall, StringLights, Confetti (steady fall), ConfettiBurst (one-shot),
               Bubbles, IntermissionScene (eye candy);
               seeded.ts is the shared pseudo-random they all use

lib/           Server + shared logic (see §7)
db/            Drizzle schema + generated migrations
seed-data/     2023/24/25 museum JSON (NOT in the database)
scripts/       seed + small CLI helpers
docs/          Specs and this guide
```

## 6. The TV state machine (very important)

`/scoreboard` is **one URL that never navigates**. What it shows is decided
entirely by the active edition's columns. `ScoreboardView` reads the payload and
picks a screen in this order:

```
no active edition ............................ IdleScreen      ("The Stage Is Set")
active & has_started = false .................. WelcomeScreen   ("Welcome to <event name>", reindeer)
active & has_started & display_mode:
    scoreboard ............................... Split view: StandingsBoard + (NowPlaying | Intermission)
    podium ................................... PodiumStage, driven by podium_state:
        hidden ............................... TallyingScreen ("drumroll")
        show_third → show_second → show_first → show_all  (progressive reveal)
    final_results ............................ FinalResults (full scoreboard: totals + points per game)
```

- **`has_started`** flips to `true` the first time the host sets *any* game active
  (in `/api/admin/live/active-game`). It never reverts on its own — so once the
  games begin, the TV won't bounce back to the welcome screen between games. A
  **Rehearsal Reset** sets it back to `false`.
- **`active_game_id`** (FK to `games`, `ON DELETE SET NULL`) is the single "now playing" game. Setting a new one replaces
  the old. When set, the split view's right panel is `NowPlaying`; when null, it's
  the `Intermission` filler.
- **Live games show who's turned in a score, not the scores.** For a manual game
  that isn't complete, `toSbActiveGame` (`lib/active-game.ts`) sends `rankings: []`
  and a `progress` list instead: one `{ teamId, roundsDone }` per couple in the
  edition, in team order (0, 1 or 2 rounds). It's withheld **on the server**, so a
  phone reading `/api/scoreboard` can't peek either. `NowPlaying` draws it with
  `ProgressChecklist`: a ✓ per couple for 1-round games, two round pips for 2-round
  games, two columns past 8 couples, and a "9 of 14 couples done" line. "Done" means
  every round is in. The host's Live console still shows the real scores. Heads-up:
  the engine only ranks a couple once they have a **round-1** score
  (`lib/scoring.ts`), so a round-2-only entry shows as progress but lands as "—" in
  the results. Log round 1 first.
- **Costume voting on the TV.** While the active game is a *voting* game that is
  open (not complete, edition not locked), `NowPlaying` swaps its ranking list for
  `VotePrompt`: a big QR code to `/vote`, the typed address, and the "Ballots In"
  tracker. The running tally is **withheld by the server** (`rankings: []`,
  `votingOpen: true` in `lib/active-game.ts`), not merely hidden in the UI, so it
  can't be read from `/api/scoreboard` mid-vote. The reveal is the host completing the
  game: the active slot clears and the points land in the standings. The host's own
  Live console still shows the live tally.
- **Where the QR points.** `app/scoreboard/page.tsx` builds the URL from the request's
  `host` header (`lib/vote-url.ts`), so the code always matches the site the TV loaded.
  No env var. On `localhost` it says `localhost` (fine for a dev screenshot, useless
  to a phone, so test a real scan on the deployed site).
- **Big moments.** While the TV is in scoreboard mode it plays short full-screen beats:
  **Up Next** (4s) when a game goes live, a **winner card** (8s) when a game completes
  (for the costume contest this is the reveal of the hidden tally: "The votes are in"),
  then **that game's full results** (20s, "Where everyone landed": every couple's
  place, score and "+points", unscored couples last as "—", two columns past 8 rows),
  and a **demerit toast** (4.5s). Voting games (the costume contest) get the winner
  card only, never the full results, and `lastCompleted.results` is sent empty for them,
  so the ballot points stay private even in the raw feed (the host has the email). The full-results rows come from `lastCompleted.results`, ordered by
  `fullResultRows` (`lib/last-completed.ts`). `lib/moments.ts` (`detectMoments`) works out what
  happened by comparing each scoreboard feed with the last; `useMoments` queues them and
  plays one at a time; `MomentStage` draws them. The winner card is fed by
  `lastCompleted` in the feed (the game finished most recently *by completion time*, with
  its top three; `lib/last-completed.ts`). Rules worth knowing: nothing plays on first load
  (a refreshed TV replays nothing), nothing across editions, nothing on the podium or
  final results, reopening a game is not a win, and a backlog (laptop asleep) is capped
  to the newest few (`MAX_QUEUE = 5`, roomy enough that an Up Next arriving mid-reveal
  doesn't push out the results card; only a pile-up of 4+ new moments during the winner
  card would). Order within one poll: winner, full results, demerits, up
  next. The ▲▼ overall markers arrive in the same poll as the winner card, so the TV
  holds them **40s** (`StandingsBoard markerHoldMs`) to outlast the 28s reveal and
  still show who moved when the split view returns. Copy lives in
  `lib/copy.ts` (`MOMENT_COPY`, `upNextRule`, `DEMERIT_LINES`).
- **The podium** fades in from the scoreboard (the content is keyed by display mode),
  plinths rise when revealed, and first place sets off a one-shot `ConfettiBurst`, only
  when the reveal happens live (a TV that loads onto a revealed podium shows no burst).
- **Finishing the last game drops the curtain.** When **Done** completes the edition's
  last open game (in practice the costume contest), `/api/admin/live/complete` also
  sets `podium` + `podium_state: hidden` in the same transaction, so the split view
  never shows the final standings. The edition stays **unlocked** (fix a score, then
  Finish & Lock). The rule is the pure `dropsCurtain` in `lib/curtain.ts`: it fires
  only on the open → done step, never when Done is clicked again on a finished game.
  Because the TV is on the podium, that game's winner card (the costume "votes are
  in" moment) does not play. To get back to the split view, use **Split Scoreboard**
  on the Awards tab.
- **Costume results by email.** Because the winner card doesn't play, Done on a voting
  game also emails the host the costume places (ties marked, ballots in) to read off.
  It runs in `after()` from `next/server`, *after* the response, so a slow or failed
  send never delays or breaks Done; failures only log `[email] costume results failed`.
  Only on the open → done step. `lib/costume-email.ts` builds the message (pure,
  unit-tested); `lib/email.ts` ranks with `computeGameRankings` and POSTs to Resend's
  REST API (no SDK). Sender is Resend's shared `onboarding@resend.dev`, which **only
  delivers to the Resend account's own login email**: that is `RESULTS_EMAIL_TO`. To
  send anywhere else, verify a domain in Resend and change `from`. Env vars live in
  Vercel (Production + Preview; the key is marked Sensitive) and in `.env.local`.
  Test editions send too, with `[TEST]` in the subject.
- **Final Results is the full scoreboard.** Awards → **Final Results** shows one
  table: rank, couple, **Total**, then one column per *completed* game (schedule
  order) with the placement points each couple earned ("—" if they didn't place),
  then **Demerits** (−n). Every row adds up to its total because the columns are the
  engine's own `gamePoints` (`lib/game-grid.ts` → `toGameGrid`), carried on the
  payload as `gameColumns` + `gamePoints`. Sized for 14 couples × ~8 games at 1080p;
  long game names wrap to two lines. It's a `display_mode`, so it stays up until the
  host picks another screen.
- **Finish & Lock** (`/api/admin/live/finish`) freezes editing and drops the TV to
  `podium` + `podium_state: hidden` (the drumroll) — deliberately NOT the final
  standings, so the host runs the reveal without spoilers.

The host drives all of this from the **Awards** tab (`components/admin/ClosingControls.tsx`).

## 7. The `lib/` modules

| File | Role | Notes |
|---|---|---|
| `scoring.ts` | **The engine.** `computeLeaderboard`, `computeGameRankings`, `applyTieBreakers`, and `computeStandings` (both in one pass). | Pure. Unit-tested. Change scoring rules here only. Each completed game is ranked once and shared. |
| `scoring-kinds.ts` | Maps the admin's "Count / Timing / Voting" dropdown ↔ stored `score_type`/`score_source`/`score_unit`. | Shared by both game forms. |
| `library-view.ts` | The Library screen's data shaping: the form draft (`libraryDraftOf`, `EMPTY_LIBRARY_DRAFT`) and the label/value rows behind View (`libraryGameDetails`). | Pure. Unit-tested. |
| `scoreboard.ts` | `buildScoreboard()` — shapes the public TV JSON payload. | Used by the page (SSR) and `/api/scoreboard`. |
| `moments.ts` | `detectMoments(prev, next)` — which big moments (up next, winner, full game results, demerit) happened between two scoreboard feeds; plus durations (`MOMENT_MS`) and `capQueue`. | Pure. Unit-tested. The single place that decides what the TV celebrates. |
| `last-completed.ts` | `pickLastCompleted(games)` + `toSbLastCompleted(game, result)` — the game finished most recently, its podium (winner card) and every couple's `results` with placement points; `fullResultRows(results, teamIds)` orders the full-results card (ranked first, then unscored couples). | Pure. Unit-tested. By completion time, not sort order. |
| `format.ts` | `fmtScore(n)` — whole numbers whole, otherwise up to 2 decimals, no float noise. | Shared by the live panel and the winner card. |
| `standings-diff.ts` | `diffStandings(prev, next)` — who moved, scored, or took a demerit between two looks at the standings. | Pure. Unit-tested. Drives the ▲▼ markers; the "big moments" will reuse it. Returns nothing on first load, and a team's very first ranking isn't a move. |
| `costume-email.ts` | `buildCostumeResultsEmail(input)`: subject, HTML and text for the costume-results email. | Pure. Unit-tested. Escapes team names. |
| `email.ts` | `sendHostEmail()` (Resend REST call) + `emailCostumeResults(game, year)`. | Server-only. Skips with a warning when the env vars are unset. |
| `curtain.ts` | `dropsCurtain(games, gameId)`: does marking this game Done finish the edition's last open game (so the TV drops to the curtain)? | Pure. Unit-tested. Only the open → done step counts. |
| `active-game.ts` | `toSbActiveGame()` — shapes the live game for the TV: **withholds live scores** (manual game not yet done) and **the costume tally while voting is open**, and reports per-couple `progress` instead. | Pure. Unit-tested. The one place that decides what the TV may see of a live game. |
| `game-grid.ts` | `toGameGrid(games, leaderboard)` — the Final Results columns (completed games in schedule order) and each couple's placement points per game, straight from the engine's `gamePoints`. | Pure. Unit-tested. No new math. |
| `vote-url.ts` | `buildVoteUrl(host, proto)` — the address the TV's QR code points at, from the request headers. | Pure. Unit-tested. Rejects anything that isn't a plain `host[:port]`. |
| `live.ts` | `getLiveData()` (one parallel DB pass — five queries, one round trip) + `rankStandings()` (calls `computeStandings`). | Shared by Live, Awards and the TV scoreboard. |
| `voting.ts` | `getVotingState()` + `openVotingGame()` — is voting open, and for whom. | Shared by `/vote` page and API. |
| `years.ts`, `setup.ts` | Server-only DB queries for editions, teams, games, library. | `import 'server-only'`. |
| `historical.ts` | Loads the museum JSON fixtures (display-only). | Past years are NOT recomputed. |
| `hall-of-records.ts` | Pure: merges museum years with finished live events (`listFinishedEvents()` in `years.ts`: locked and not a test) into one newest-first list. Live events are ranked by `computeStandings`. | Ties the tie-breakers couldn't split share a place; the host's call on the night isn't stored. |
| `auth.ts` | iron-session: `getSession`. | One shared `ADMIN_PASSWORD`. |
| `admin-route.ts` | `adminRoute()` — wraps every admin API handler: 401 if not signed in, and any thrown error comes back as JSON (never an HTML error page). | Pass route params as a type argument: `adminRoute<{ id: string }>(…)`. |
| `guards.ts` | `editableYear / editableGame / editableTeam / editableFoul` — load the row **and** its edition in one query; throw 404 if missing, 423 if the edition is locked. | Every write route that edits edition data goes through one. |
| `schemas.ts` | Shared Zod request-body schemas (games, library, teams, events: `createYearSchema` / `patchYearSchema`). Enum values come from `db/schema.ts`; theme keys from `lib/themes/keys.ts`. | PATCH schemas are built from default-free fields — see the comment in the file. |
| `api.ts` | `ok()`, `fail()`, `parseBody()` (Zod), `ApiError`, `assertUnlocked()`, `toErrorResponse()`, `isUniqueViolation()` — pure response/error helpers. | No DB or `next/headers` imports, so Vitest can load it. |
| `db.ts`, `db-url.ts` | Drizzle client + resilient connection-string resolution. | Idle connections close after 20s (`idle_timeout`): a kept-open one that had been dropped stalled a save for 61s, then `ECONNRESET`. **App traffic goes through Prisma's pooler** (`toPooledUrl` rewrites `db.prisma.io` → `pooled.db.prisma.io`, with `prepare: false`); drizzle-kit migrations stay on the direct host. Pool max is 3 per instance as a second guard (see §11). Restart `npm run dev` after changing these options (the client is cached across hot reloads). |
| `copy.ts` | Centralized witty copy: intermission lines, Up Next quips, demerit toasts, ballot confirmations, the "Naughty List". | The voice rule is in the file header. Each list rotates, so adding or cutting a line is a one-line change; `copy.test.ts` guards against duplicates and lines that are too long. |
| `ballot.ts` | The tap-to-rank rules: `tapTeam` (tap picks, tap again undoes), `rankOf`, `toBallotPicks`, `RANK_POINTS`. | Pure. Unit-tested. Three "slots", so undoing a pick leaves the others where they were. `RANK_POINTS` must match `aggregateVotePoints` in `scoring.ts`. |
| `cn.ts` | `cn(...)` — merge Tailwind class strings. | Plain joiner, **not** tailwind-merge: never pass two conflicting utilities (`h-10` + `h-9`); CSS order decides and it's fragile. |
| `view-models.ts` | `TeamVM`, `GameVM`, `LibraryGameVM`, `StandingVM` + their `toXxxVM()` mappers. | The one definition of what the server hands client components. Pure, unit-tested. Never ship host-only fields (e.g. game `instructions`). |
| `hooks/useApi.ts` | Admin mutations: busy/error state, refreshes server data. | `jsonInit(method, body)` builds the request. |
| `hooks/usePolling.ts` | `usePolling(url, ms, initial)` for the TV scoreboard and vote booth. | Keeps last good data, never stacks requests, pauses while the tab is hidden and refreshes on return. |
| `hooks/useMoments.ts` | `useMoments(data)` — queues the moments `detectMoments` finds and returns the one to show now. | Compares by value during render; each moment holds the screen for `MOMENT_MS`, then the next plays. |
| `hooks/useStandingChanges.ts` | `useStandingChanges(standings, holdMs)` — remembers who just moved (default 20s; the TV passes 40s) so the board can show ▲▼. | Compares by value (polling hands back a fresh array every time). Only changes seen *after* mount count, so a refreshed TV shows no phantom moves. |
| `hooks/useAutoRefresh.ts` | `router.refresh()` on an interval for admin panels. | Also pauses while hidden. |

## 8. Data model (the tables)

Defined in `db/schema.ts`. Highlights:

- **`years`** — one row per **event** (the table keeps its old name; the UI says "Event").
  Each has a `name` (1–60 chars, not unique), a `year` (**not unique**: several events
  can share one) and a `theme` key (plain text, validated against `lib/themes/keys.ts`;
  read it via `resolveThemeKey`, which falls back to the default). `name` and `theme`
  are display-only, so PATCH lets you change them even on a locked event. Migration
  `0003` backfilled existing rows as `Reindeer Games {year}`. The TV state machine lives
  here too (`active_game_id`, `display_mode`, `podium_state`, `is_locked`, `is_test`,
  `has_started`).
- **`teams`** — the competitors (max 16/event, enforced in the API). The UI always says "team". `display_color` is theirs.
- **`games`** — `score_type` (high/low wins), `score_source` (manual/voting),
  `num_rounds` (1–2), `round_combine_method` (sum/average), `is_complete`, `sort_order`.
- **`scores`** — one row per (game, team, round). `UNIQUE(game_id, team_id, round)`;
  writes upsert. `raw_score` is numeric (supports decimals → seconds to the hundredth).
- **`party_fouls`** — one row = one −1. We **count rows**, never store a counter.
- **`costume_votes`** — one ballot per voting team: `UNIQUE(year_id, voting_team_id)`;
  re-voting upserts. Points: 1st=10, 2nd=7, 3rd=5.
- **`game_library`** — the shared, reusable catalogue. Pulling a library game into an
  edition copies it; later edits to the library don't touch existing editions.

After editing this file, run `npx drizzle-kit generate` then `npx drizzle-kit migrate`.

## 9. Common tasks (recipes)

**Add a game to the shared library:** Admin → Library → "New Game", or add it to the
`LIBRARY` array in `scripts/seed.ts` and run the seed. The "Scoring" dropdown picks
Count / Timing / Voting (mapped in `lib/scoring-kinds.ts`).

**View or edit a library game:** Admin → Library → **View** (read-only: scoring, winner,
unit, rounds, supplies, host notes) or **Edit** on the row. Both open inside that row, one
at a time. The `instructions` and `scoring_description` columns on `game_library` have no
UI. To add a field to the library, touch `libraryFields` in `lib/schemas.ts`,
`LibraryGameVM` + its mapper, `lib/library-view.ts`, and `LibraryGameForm`.

**Change the points table or a tie-breaker:** `lib/scoring.ts` (`PLACEMENT_POINTS`,
`applyTieBreakers`). Then update/extend `lib/scoring.test.ts` and keep it green.

**Change what the TV shows / add a display state:** the switch lives in
`components/scoreboard/ScoreboardView.tsx`; the individual screens are siblings in
`components/scoreboard/`. New persisted states need a `years` column (§6, §8).

**Tweak the score-entry inputs (e.g. timing precision):**
`components/admin/live/ScoreEntry.tsx` (`isTiming`, the `step` attribute).

**Edit witty copy / sayings:** `lib/copy.ts`.

**Add or change an animation:** keyframes go in the `@media (prefers-reduced-motion:
no-preference)` block of `app/globals.css` (so they're accessibility-safe), then use
the `.animate-*` class. ⚠️ See the Turbopack note in §11.

**Scoreboard motion (the `motion` library):** ambient effects stay plain CSS; anything
that reacts to *data changing* uses `motion/react` in the scoreboard components only.
Rows glide with `<motion.li layout="position">` (keyed by team id, so a re-sort slides
instead of snapping); totals count up with `AnimatedNumber`; the rotating intermission
lines fade with `FadingLine`; the leader's row has a CSS `.sheen`. `ScoreboardView` wraps
everything in `<MotionConfig reducedMotion="user">`, so anyone who asked their device for
less motion gets plain swaps. Two rules: key a list by something that changes when its
*meaning* changes (the live-game list is keyed by game id so scores don't count across
from the previous game), and never let motion delay real data (the number is always the
true value; the tween is cosmetic).

**Change colors / fonts:** the `@theme static` block at the top of `app/globals.css`
(e.g. `--color-gold`) and `app/layout.tsx` (font imports). The palette is "After hours":
pine velvet (`forest-deep`, `forest`, `panel`, `panel-soft`), gold, cream/sage text, and
two neon accents with a job each: **`cherry` = live signals and demerits**, **`mint` =
success and moving up**. Cranberry is only for buttons and the badges that already use
it. Components use the utilities (`text-gold`, `bg-panel/60`) or `var(--color-…)`; **never
a raw hex**. The exceptions are team colors (the host's data), the `#888` fallback for a
missing team color, and the QR code (fixed for scan contrast). Glows are theme shadows
(`shadow-glow-gold`), so there are no `rgba()` box-shadows in components.
`@theme static` emits every variable even when no utility uses it, so inline
`var(--color-mint)` in the decor components always resolves.

**Add a neon sign or glow:** `neon-cherry` / `neon-mint` make text glow (put them with
`eyebrow`); `animate-neon` adds the occasional buzz. `frame-neon` wraps a panel in a
neon tube drawn on `::after`, so it doesn't fight `frame-gilt`. `sign-glow` is a soft
gold halo for hero titles only (filters are costly on a TV, so don't spread it).

**Add an admin write endpoint:** copy an existing route under `app/api/admin/`.
Export the handler as `adminRoute(async (req) => { … })`, validate with `parseBody`
+ a schema from `lib/schemas.ts`, call the matching `editable…()` guard if it edits
an edition (that's your lock check), and return via `ok`/`fail`. To bail out with a
specific status from deep inside, `throw new ApiError(status, message)`.

**Add a game-scoring option (new score type/source/round rule):** add the value to
the enum in `db/schema.ts` (then `drizzle-kit generate` + `migrate`); the Zod schemas
pick it up automatically. UI labels live in `lib/scoring-kinds.ts`.

## 10. Testing & verification

- `npx vitest run` proves the engine against the one rule-consistent historical
  year (2023) plus a synthetic suite covering every rule, and asserts the museum
  fixtures are internally consistent. **Keep this green.**
- `components/scoreboard/VoteQr.test.ts` renders the QR, turns it back into pixels and
  scans it with `jsqr` (a dev-only dependency), so it proves the code decodes to the
  vote URL, keeps its quiet zone, and stays high-contrast. The QR colors are fixed on
  purpose (not theme tokens): don't "style" them to match the palette.
- **Rehearsing the vote on the TV.** Locally you're on the dev database, so activate
  any test event freely. On the live site, activating a test event changes what guests
  see: note the flags first and put them back (and delete any test ballots) when done.
- `npx tsc --noEmit` and `npm run lint` should both be clean before committing.
- `npm run build` is the final "does it really build?" check (catches things dev
  mode hides).

## 11. Conventions & gotchas (read before you're surprised)

- **Decor must be hydration-safe.** `Snowfall`/`Confetti`/`Bubbles` share one seeded
  pseudo-random (`components/decor/seeded.ts`, `Math.sin` rounded to 6 decimals) so
  server and browser render identical inline styles. Don't introduce
  `Math.random()`/`Date.now()` during render.
- **⚠️ App traffic must go through the pooler: the direct host allows only 45 connections.**
  On Vercel an instance is frozen between requests, so postgres-js's 20s `idle_timeout`
  can't fire and the instance keeps every connection it opened (we saw 20 to 34 sit idle
  for minutes). Open tabs also stay pinned to the deployment they loaded, so a night of
  deploys leaves several old instances alive. On Dec 4, 2026 that hit Prisma Postgres's
  **45 direct connections per database** and the Live console failed with
  `too many connections for role` ("This page couldn't load"). Two fixes:
  - **`lib/db.ts` connects through Prisma's PgBouncer pooler** (`pooled.db.prisma.io`, transaction
    mode; 500 client connections on our plan, sharing a few real ones). `toPooledUrl` in
    `lib/db-url.ts` rewrites the host, so the env vars stay the same. Transaction mode needs
    **`prepare: false`** and rules out session features (`SET`, LISTEN/NOTIFY, advisory
    locks, temp tables). We use none, and `db.transaction()` is fine. **drizzle-kit
    migrations stay on the direct host** (`drizzle.config.ts` uses `resolveDatabaseUrl()`).
    Proof: 60 pooled clients held open at once all worked, while real connections went 7 → 11.
  - **Pool `max: 3`** per instance as a second guard.
  Vercel's `attachDatabasePool` would also help, but it supports `pg`, not postgres-js.
  **To diagnose:** `vercel logs --since 30m --query 'level:error'`, then count
  `pg_stat_activity` for the current user with a one-connection client on the direct host.
  **To clear a stuck cap:** connect directly (retry until a slot frees) and
  `pg_terminate_backend` the app's own idle connections. **Don't burst-test production**
  (that spins up new instances).
- **Don't run DB scripts while `npm run dev` is up.** The dev server holds up to 3
  connections too, and so does each script. Stop the dev server first, or drive the change
  through the app's own admin API instead. Don't leave a dev server running on event night.
- **⚠️ No correlated subqueries in a Drizzle `sql` template.** In a single-table select,
  Drizzle writes columns *without* their table name, so
  `` sql`(select count(*) from ${teams} where ${teams.yearId} = ${years.id})` `` becomes
  `where "year_id" = "id"`, and `"id"` binds to `teams.id`. It quietly returns 0, no error.
  (This is why the Setup list showed "0 teams · 0 games".) Use a join, which makes Drizzle
  add the table names, plus `countDistinct` when two joins multiply rows. See
  `listYearsWithCounts` in `lib/years.ts`. Check with `.toSQL()` when in doubt.
- **The TV is built for an older screen.** `ScoreboardView`'s margins are a share of the
  screen (4% sides, 3.5% bottom) because TVs often crop the picture edge, and the QR is
  sized from screen height so nothing scrolls. Keep new TV elements inside that frame.
- **Flex truncation needs `min-w-0`.** A `flex-1 truncate` text node will blow out
  the layout on narrow screens unless it also has `min-w-0`. (We hit this; it's why
  you'll see `min-w-0` on every team-name row.)
- **Animations live under the reduced-motion media query** so they auto-disable for
  users who prefer reduced motion.
- **⚠️ Turbopack dev cache:** editing the *body* of an existing `@keyframes` in
  `globals.css` sometimes isn't hot-reloaded — the browser keeps the old animation.
  Renaming the keyframe forces a fresh one, and **restarting `npm run dev`** always
  clears it. Production builds are always correct.
- **`SESSION_SECRET` is mandatory in production** (32+ chars). `lib/auth.ts` throws
  on admin routes if it's missing or short — the dev fallback is public in the repo.
  The public TV/vote pages keep working; only admin login fails.
- **Older requirements docs live in `docs/archive/`.** The current spec is
  `RV-Reindeer-Games-PRD-v3.md` plus the v3.1 deltas design doc.
- **Open things where the host clicked.** The library's edit form used to render above the
  list, so clicking Edit further down opened it off-screen (the browser's scroll anchoring
  keeps the visible rows still, so it looked like nothing happened). Now the panel opens in
  the row and calls `scrollIntoView({ block: "nearest" })`, with `scroll-mt-44` to clear the
  sticky header; the button reads "Saving…" while it waits, and a save error sits beside it. Do the same for any new
  edit-in-a-long-list screen.
- **Admin mutations go through `useApi`** (`lib/hooks/useApi.ts`): one fetch helper with
  busy/error state that always clears, even on a network failure. Don't hand-roll another.
  Panels that must reflect *other people's* actions use `useAutoRefresh`; public pages that
  poll an endpoint (TV, vote booth) use `usePolling`.
- **Server → client data goes through `lib/view-models.ts`.** Add a field there (and to its
  mapper) rather than building ad-hoc objects in a page. Use `TeamDot`, `ErrorNote` and
  `Input`/`Select` from `components/shared/` instead of re-pasting their markup.
- **Score inputs keep unsaved drafts across refreshes.** `ScoreEntry` drops a draft only
  once the server value matches it — don't reset drafts wholesale or the host's typing
  in a neighbouring cell will vanish.
- **Local dev has its own database** (§12). Setting an event active on the *live* site
  still deactivates the real one and flips the public TV, so rehearse there only when the
  real event isn't running.
- **Never print the admin password** in logs/terminal. To test admin pages, mint an
  iron-session cookie from `SESSION_SECRET` instead of typing the password.
- **Museum years are frozen.** `seed-data/*.json` are display-only and intentionally
  preserve each year's original (sometimes inconsistent) scoring. Don't run them
  through the live engine. See `docs/superpowers/specs/...deltas-design.md` §4.
- **Events join the Hall of Records when locked.** Finishing an event (Closing →
  lock) puts it on `/history`, scored by the live engine. Test events never appear.

## 12. Deploy & database

Full steps in **`DEPLOY.md`**. In short: production deploys from `main` on Vercel.
There are two Prisma Postgres databases: the **live** one (Production only) and a
**dev** one (Preview + Development, `DEV_*` env vars, what `.env.local` points at).
**Migrations are applied manually** (Vercel does not run them): `npm run db:migrate`
for dev while building, then `npm run db:migrate:prod` (reads `.env.production.local`,
asks you to type `prod`) before/at merge. Old deployed code ignores new columns, so
applying early is safe. Never `vercel env pull .env.local` (it would drop
`SESSION_SECRET`, which only exists in Production and your `.env.local`).

---

Questions this guide didn't answer? The high-level decisions are recorded in
`CLAUDE.md` and `docs/superpowers/specs/2026-06-13-rv-reindeer-v3.1-deltas-design.md`.
