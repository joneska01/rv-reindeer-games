# Event Themes & Named Events — Design

**Date:** 2026-12-09 · **Status:** Approved 2026-12-09
**Builds on:** PRD v3, `2026-06-13-rv-reindeer-v3.1-deltas-design.md`

## 1. Intent

The 2026 Reindeer Games ran well. Katie wants to reuse the app for **other events run by different groups of people**, each with its own look and voice:

- **Christmas After Hours** (today's theme): adult holiday happy hour, cheeky copy.
- **Christmas Family**: still Christmas, family-friendly. A different group (families, kids present).
- **Summer Games**: not Christmas at all. A different group again.
- More themes later.

The host picks the theme **when creating an event** and gives each event a **custom name**, not just a year. The product name "Reindeer Games" stays as is for now.

### Goals
- An event has a name, a year and a theme. Several events can share a year.
- Every public surface (home, TV, ballot, Hall of Records) wears the theme of the event that's live.
- Adding a theme later means adding code files, with no database migration.
- Each theme is its own series: its own champions in the Hall of Records.

### Non-goals
- Themes edited in the admin UI or stored in the database.
- Two events live at the same time (still exactly one active event).
- Renaming the product, the repo or the Vercel domain.
- Different scoring rules per theme. One scoring engine, unchanged.
- Theme tags on the shared game library (revisit only if the library gets crowded).

### Anti-goals (a failure even if it works)
- Adult jokes showing up in the Family theme.
- The theme refactor (Phase 2) changing how Christmas After Hours looks or reads. Phase 1's event-name and "team" wording changes are intentional and are the baseline Phase 2 compares against.
- Guests having to pick a theme or event to get where they're going.
- Scoring logic copied per theme.

## 2. Decisions already made

| Decision | Source |
|---|---|
| Different groups play in each themed event | Katie |
| UI says **"team"** in every theme. "Couple" goes away from labels, prompts and errors. | Katie |
| Themes defined in code (registry), event stores a theme key | Proposal (not objected to) |
| One active event; it decides the theme for public pages | Proposal |
| Keep DB table `years` / `year_id`; say "Event" in the UI | Proposal |
| Phased delivery with a checkpoint after each phase | Katie's standing preference |
| Each theme has a **series title**: both Christmas themes say "Reindeer Games", summer says "Summer Games". The event **name** is the specific edition (e.g. "Reindeer Games 2027", "Lake Weekend Summer Games"). | Katie |
| TV welcome screen reads **"Welcome to {event name}"**, replacing "{year} Edition of the Reindeer Games" | Katie |
| **"RV" belongs to the adult Christmas group.** It appears only in the After Hours pack (crest, page titles, email sender "RV Reindeer Games"). Family and Summer get their own crest text and sender name. `NEXT_PUBLIC_APP_NAME` is retired; the theme supplies the name. | Katie |

## 3. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Theme registry in code**: `lib/themes/<key>.ts` holds palette, fonts, copy and decoration slots; `years.theme` stores the key | New theme = new files plus a CSS block. Type-checked, unit-testable, versioned in git. Needs a one-time refactor to semantic tokens. | **Chosen** |
| B. Themes in the database, edited in admin | Flexible, but builds a theme editor for a single author. Copy and decorations are code anyway. | Rejected (YAGNI) |
| C. Separate route tree per theme (`app/(christmas)/…`, `app/(summer)/…`) | Duplicates every page and component; fixes land N times. | Rejected (DRY) |

**Home screen**, considered separately:

| Option | Verdict |
|---|---|
| Neutral home where guests pick a theme, which leads to that theme's home | Rejected. Adds a click and a wrong-choice risk for phones and the TV. The host already picks the live event. |
| `/` wears the active event's theme; a neutral home only when no event is active | **Chosen** |
| Per-event URLs (`/e/<slug>/…`) | Only needed for simultaneous events. Out of scope; noted as the upgrade path. |

## 4. Design

### 4.0 Development database (Phase 0)

Today local dev, Vercel Preview and Production share one Prisma Postgres DB. Every schema change and theme test touches the live site. Phase 0 splits them:

- A **second Prisma Postgres database** (`rv-reindeer-games-dev`), created via the Vercel Marketplace and connected to the **Development and Preview** environments only. The existing database is scoped to **Production** only. Same variable name, different value per environment.
- `vercel env pull .env.local` points local dev at the dev DB. Run migrations `0000`–`0002` there, then seed the game library (`npm run seed`) plus a one-time copy of the production data (`pg_dump` → `pg_restore`; needs `brew install libpq`, explained to Katie first).
- **Production migrations become explicit:** a `db:migrate:prod` script loads a git-ignored `.env.production.local` (from `vercel env pull --environment=production`). It prints the target DB host and requires typing `prod` before running. `drizzle.config.ts` reads the env file path from a variable instead of hard-coding `.env.local`.
- **Test events stay a production feature** (Katie's dress rehearsals on the real TV and phones). They're just no longer how code gets tested.
- **Guardrail from the Neon incident:** after re-scoping, verify the live site with a few sequential requests (no bursts) and confirm Production resolves to `db.prisma.io` via the existing prefixed variable.
- Docs: DEPLOY.md, Developer Guide, CLAUDE.md (env table, "migrations applied manually" now means dev first, prod at merge).

### 4.1 Data model (Phase 1)

`years` table (DB name unchanged; "Event" in the UI and in new code comments):

| Column | Change |
|---|---|
| `name text NOT NULL` | **New.** Trimmed, 1–60 chars. Not unique. Backfill existing rows as `Reindeer Games {year}`. |
| `theme text NOT NULL DEFAULT 'christmas-after-hours'` | **New.** Validated by Zod against the registry keys. Stored as `text`, not a pg enum, so adding a theme needs no migration. |
| `year integer NOT NULL` | **Drop the UNIQUE constraint.** Still required (2000–9999); used for sorting and display. |

- Sort events by `year DESC, created_at DESC` wherever they're listed.
- Event dropdowns (e.g. "Copy teams from") show `name · year`.
- The duplicate-year check in `POST /api/admin/years` goes away.
- `name` and `theme` are editable via `PATCH /api/admin/years/[id]` (added to `patchYearSchema`). *Builder's call:* they're **exempt from the lock guard**. They're display-only and never touch scores, and fixing a finished event's name shouldn't require unlocking it (unlocking flips the TV back to the scoreboard).
- If the database holds a theme key the code no longer knows, fall back to the default theme and log a warning. Never crash a page over it.
- The "use 9999 for test runs" convention is no longer needed to avoid collisions. Test events are just `is_test = true` with any year. Update CLAUDE.md and the Developer Guide.
- Migration is generated with `drizzle-kit generate`, plus a hand-written backfill for `name`. Apply it manually before merge (per the usual deploy flow).

### 4.2 Theme registry (Phase 2)

```
lib/themes/
  types.ts                  ThemeKey, Theme, CopyPack, DecorSlots
  index.ts                  THEMES record, THEME_KEYS, getTheme(key) with fallback
  christmas-after-hours.ts  today's copy + decor, moved here verbatim
  christmas-family.ts       Phase 3
  summer-games.ts           Phase 4
  house.ts                  neutral off-season theme, Phase 5 (not selectable for events)
```

A `Theme` contains:
- `key`, `label` (for the picker), `audience: 'adult' | 'family'`.
- `brand`: the title on the TV and home page (e.g. "Reindeer Games"), eyebrow, tagline, champions heading, crest text, email sender display name.
- `copy`: everything now in `lib/copy.ts` (idle lines, loading lines, vote confirmations, vote prompt, progress copy, moment headings, up-next tags, demerit lines, the foul-list labels that are "Naughty List" today), plus strings now hard-coded in components: home page blurbs and destination cards, WelcomeScreen text, podium heading and "deliberating" line, VoteBooth labels, the "Costume Ballot" fallback label, login eyebrow, the scoring-kind label for voting games, the layout's metadata description.
- `decor`: React components for fixed slots:
  - `Ambient`: full-page layer (Snowfall today)
  - `Banner`: top garland (StringLights today)
  - `Intermission`: NowPlaying filler (IntermissionScene today)
  - `WelcomeParade`: welcome-screen animation (reindeer and sleigh today)
  - Celebration effects (Confetti, Bubbles) stay shared unless a theme overrides them.

`lib/copy.ts` becomes the After Hours pack (or re-exports from it), so `pickLine` and the copy tests keep working. Copy tests run **per theme pack**.

**How a page gets its theme:**
- The root layout (server) reads the active event and sets `data-theme="<key>"` on `<html>`, then wraps children in a client `ThemeProvider` carrying the key.
- Server components call `getTheme(key)`; client components call `useTheme()`.
- Admin pages wear the active event's theme too. No separate admin chrome. The create/edit form shows the theme by label plus a small color swatch.
- **Dev-only theme preview** (*builder's call*). Outside production, a `?theme=<key>` override (persisted in a cookie so it survives navigation; `?theme=` with no value clears it) forces a theme without touching the DB. Local and prod share one database, so this is how Phases 2–5 get screenshotted without making a test event live and re-theming the real site. It's ignored in production.
- **TV re-themes without a manual reload.** The `/api/scoreboard` payload includes the event id and theme key. When either differs from what the page loaded with, the TV does a full reload so the layout and `data-theme` pick it up.

### 4.3 Styling (Phase 2)

Rename Christmas-named tokens in `globals.css` to role names, then replace all usages (about 450). This is a mechanical find-and-replace, verified by screenshots.

| Today | New role name (builder may refine; no theme words allowed) |
|---|---|
| `forest-deep`, `forest` | `bg-deep`, `bg` |
| `panel`, `panel-soft` | `surface`, `surface-soft` |
| `gold`, `gold-soft`, `gold-hi`, `gold-lo` | `accent`, `accent-soft`, `accent-hi`, `accent-lo` |
| `cream`, `sage` | `ink`, `ink-muted` |
| `cherry` | `live` (live signals, fouls) |
| `mint` | `up` (success, moving up) |
| `cranberry`, `cranberry-bright` | `action`, `action-bright` |
| `gilt`, `gilt-strong` | `line`, `line-strong` |
| `silver`, `bronze`, `amber` | unchanged (medals and warnings are universal) |

- Utility classes with theme words (`text-gilt`, `frame-gilt`) get role names too. Rename the `naughty` variant on Button and Badge to `danger`.
- `@theme static` keeps the After Hours values as the defaults. Each other theme overrides the variables in a `[data-theme="<key>"] { … }` block (one CSS file per theme, imported by `globals.css`). The same goes for the body background gradients and grain.
- **Fonts:** load every theme's fonts with `next/font` in the root layout. Each theme block maps `--font-display` and `--font-body` to its families. Mono stays shared.

### 4.4 Team wording (Phase 1)

Every "couple" in UI text, API error messages and email fallbacks becomes "team" (e.g. "Which team are you?", "Pick three different teams…", "9 of 14 teams done", the FinalResults column header). Code comments can be updated in passing. Tests that assert "couples" get updated.

*Builder's call, flagged for Katie:* After Hours **quips** that joke about spouses ("flirt with your own spouse", "Competitive spouses, assemble") stay in the After Hours pack, since that crowd is couples. Only labels and instructions change. Katie can veto.

### 4.5 Christmas Family theme (Phase 3)

- Same decorations as After Hours. Palette slightly brighter and warmer (builder proposes, Katie approves from screenshots).
- New copy pack: same structure, clean humor. "Naughty List" can stay (it's Santa's), but no drinking, flirting or spouse jokes. Claude drafts, Katie edits.
- **Guardrail test:** every string in an `audience: 'family'` pack is checked against a banned-word list (e.g. spiked, booze, drink, sober, flirt, spouse, sexy, hangover). The list lives next to the test.

### 4.6 Summer Games theme (Phase 4)

- New palette, display font, decorations (Ambient, Banner, Intermission, WelcomeParade) and copy pack, including a summer name for the foul list.
- The look is Katie's call. Show browser mockups of 2–3 directions before building.
- Respect `prefers-reduced-motion` the way the current decorations do.

### 4.7 Off-season home & Hall of Records (Phase 5)

- **Going off-season** (*builder's call*): a manual **"End event"** button in the admin event list clears `is_active` with no replacement. It isn't automatic on lock, because the TV still needs the locked event for the podium reveal and Final Results. `PATCH` accepts `isActive: false`.
- **No active event:** `/` renders a neutral `house` theme landing page: product name, the most recent finished event (name, champion), a link to the Hall of Records, and host login. `/scoreboard` and `/vote` keep their current empty states, in house styling.
- **Hall of Records:** one section per theme, newest first. Each section lists finished (`is_locked = true`), non-test events of that theme with standings from the live engine, plus the 2023–2025 museum files under Christmas After Hours. This also fixes a current gap: **the 2026 results aren't in the Hall of Records today.** The page wears the active event's theme; each section's header uses that theme's label.
- Themes with no finished events don't get a section.
- **Unresolved ties** (*builder's call*): live events show tied teams sharing a place ("T-1st"), with no stored override. The host's verbal tie-break isn't recorded. If that ever matters, add a stored champion override later.

## 5. Phases

Each phase ends in its own PR to `main`, a Developer Guide update, and a checkpoint with Katie.

| # | Phase | Ships | Proof |
|---|---|---|---|
| 0 | **Development database** | Second Prisma DB for Development + Preview, `db:migrate:prod` script, docs | Local app runs against the dev DB with copied data; live site still loads from the production DB |
| 1 | **Named events + team wording** | Migration (name, theme, drop unique year). Create/edit form with Name, Year, Theme (one option for now). Event name shown on TV welcome screen, ballot, email subject, admin. "Couple" → "team". | Migration applied locally; Vitest green; screenshots of the create form and TV welcome screen |
| 2 | **Theme engine (no visual change)** | Registry, semantic tokens, copy and decorations moved into the After Hours pack, `data-theme`, ThemeProvider, TV re-theme on event switch | Before/after screenshots of home, TV (all modes), ballot and admin look identical; tests green |
| 3 | **Christmas Family** | Palette + copy pack + guardrail test | Screenshots; guardrail test green |
| 4 | **Summer Games** | Mockups → palette, fonts, decorations, copy | Screenshots of every public surface |
| 5 | **Off-season home + Hall of Records** | House theme, neutral `/`, per-theme history including live finished events | Screenshots with and without an active event |

Phases 3 and 4 depend only on Phase 2 and could swap order.

## 6. Constraints

- Until Phase 0 lands, local and prod share one Prisma DB. Don't switch the active event or theme on a real event while testing. After Phase 0, all development and verification happens on the dev DB; production changes only via `db:migrate:prod` at merge.
- No burst traffic against production when verifying.
- Don't run `npm run build` while the dev server is running.
- The scoring engine (`lib/scoring.ts`) is untouched by every phase.

## 7. Left to the builder

- Final role-token names (within the rule: no theme words).
- The exact file split for theme CSS and the ThemeProvider shape.
- Whether `lib/copy.ts` is deleted or kept as a re-export.
- Draft copy for the Family and Summer packs (Katie edits).
- Summer mockup directions.
