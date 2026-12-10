# Phase 1 — Named Events & Team Wording Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each event gets a custom name and a stored theme key, several events can share a year, the name shows on the TV, ballot, email and admin, and the UI says "team" instead of "couple".

**Architecture:** Two new columns on `years` (`name`, `theme`) and the UNIQUE on `year` dropped, via a Drizzle migration with a hand-written backfill. A tiny client-safe `lib/themes/keys.ts` holds the theme keys (one key for now; Phase 2 grows it into the full registry). Request schemas move into `lib/schemas.ts`. Public payloads gain `eventName`.

**Tech Stack:** Next.js 16 App Router, Drizzle + Postgres, Zod, Vitest, Tailwind v4.

**Spec:** `docs/superpowers/specs/2026-12-09-event-themes-design.md` (§4.1 data model, §4.4 team wording, §2 decisions, Phase 1 row in §5)

## Global Constraints

- Event name: trimmed, 1–60 chars, not unique.
- Theme column: `text NOT NULL DEFAULT 'christmas-after-hours'`, validated by Zod against `THEME_KEYS`; never a pg enum.
- Backfill every existing row's name as `Reindeer Games {year}` (test rows included, e.g. `Reindeer Games 9999`).
- `year` stays required, 2000–9999, **not unique**. Sort events by `year DESC, created_at DESC`.
- Event dropdowns label options as `{name} · {year}`.
- `name`/`theme` edits are **not** lock-guarded (the PATCH route already skips the lock check; keep it that way).
- TV welcome screen reads **"Welcome to {event name}"**.
- All UI labels, prompts, API errors and email fallbacks say "team(s)", not "couple(s)". After Hours **quips** about spouses/couples in `lib/copy.ts` `IDLE_LINES`/`UP_NEXT_TAGS` stay as-is.
- Out of scope for Phase 1: `NEXT_PUBLIC_APP_NAME`, "RV" crest, page `<title>`s, colors, decor (all Phase 2).
- Shared DB: local and prod use one Prisma database. **Ask Katie before applying the migration.** Never run `npm run build` while her dev server runs.

## Review Focus

1. **A 60-character event name on the TV and a phone.** The welcome headline and scoreboard header must wrap cleanly without overflow or clipping at 1920×1080. The ballot footer must wrap at 375px. → Task 5 verification step.
2. **Two events in the same year.** Creating the second must succeed (no 409). Both must be distinguishable in the list and in "Copy teams from". → Task 3 verification step.
3. **Whitespace-only or over-long name.** Must be rejected with a 400, not saved as blank. → Task 1 schema tests.
4. **A theme key in the DB the code doesn't know** (e.g. after a theme is removed). Resolve to the default and never throw. → Task 1 `resolveThemeKey` test.
5. **PATCH with only `{ name }`.** Must not touch `isActive`, `theme`, `displayMode` or anything else. → Task 1 "no defaults" test.

---

### Task 1: Theme keys + event request schemas

**Files:**
- Create: `lib/themes/keys.ts`, `lib/themes/keys.test.ts`
- Modify: `lib/schemas.ts` (Editions section), `lib/schemas.test.ts`

**Interfaces:**
- Produces (client-safe, no `server-only`):
  - `THEME_KEYS = ['christmas-after-hours'] as const`
  - `type ThemeKey = (typeof THEME_KEYS)[number]`
  - `DEFAULT_THEME: ThemeKey = 'christmas-after-hours'`
  - `THEME_LABELS: Record<ThemeKey, string>` → `{ 'christmas-after-hours': 'Christmas · After Hours' }`
  - `resolveThemeKey(raw: string | null | undefined): ThemeKey`
  - `createYearSchema` → `{ name: string; year: number; theme: ThemeKey; isTest: boolean; copyTeamsFromYearId?: string }`
  - `patchYearSchema` gains optional `name` and `theme`.

- [ ] **Step 1: Write failing tests**

`lib/themes/keys.test.ts`:
```ts
expect(resolveThemeKey('christmas-after-hours')).toBe('christmas-after-hours');
expect(resolveThemeKey('retired-theme')).toBe(DEFAULT_THEME);
expect(resolveThemeKey(null)).toBe(DEFAULT_THEME);
expect(THEME_KEYS.every((k) => THEME_LABELS[k].length > 0)).toBe(true);
```

`lib/schemas.test.ts`, new `describe('event schemas')`:
```ts
const base = { name: '  Reindeer Games 2027 ', year: 2027 };
expect(createYearSchema.parse(base)).toEqual({ name: 'Reindeer Games 2027', year: 2027, theme: 'christmas-after-hours', isTest: false });
expect(createYearSchema.safeParse({ ...base, name: '   ' }).success).toBe(false);
expect(createYearSchema.safeParse({ ...base, name: 'x'.repeat(61) }).success).toBe(false);
expect(createYearSchema.safeParse({ ...base, name: 'x'.repeat(60) }).success).toBe(true);
expect(createYearSchema.safeParse({ ...base, theme: 'summer-games' }).success).toBe(false); // not registered yet
expect(createYearSchema.safeParse({ ...base, year: 1999 }).success).toBe(false);
expect(patchYearSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' });
expect(patchYearSchema.parse({ theme: 'christmas-after-hours' })).toEqual({ theme: 'christmas-after-hours' });
```

- [ ] **Step 2: Run `npx vitest run lib/themes lib/schemas`.** Expected: FAIL (module/exports missing).
- [ ] **Step 3: Implement `lib/themes/keys.ts`** as specified in Interfaces. `resolveThemeKey` logs `console.warn` once per unknown key and returns `DEFAULT_THEME`.
- [ ] **Step 4: In `lib/schemas.ts` Editions section**, add `eventName = z.string().trim().min(1).max(60)` and `themeKey = z.enum(THEME_KEYS)`. Move the inline `createSchema` from `app/api/admin/years/route.ts` here as `createYearSchema` (with `name`, `theme: themeKey.default(DEFAULT_THEME)`), and add `name`/`theme` to `patchYearSchema` (no defaults).
- [ ] **Step 5: Run `npx vitest run`.** Expected: all PASS.
- [ ] **Step 6: Commit** `feat: theme keys and event name/theme request schemas`.

### Task 2: Schema change + migration

**Files:**
- Modify: `db/schema.ts` (`years` table)
- Create: `db/migrations/0003_*.sql` (generated, then hand-edited) and its meta snapshot

**Interfaces:**
- Produces: `Year` type gains `name: string`, `theme: string`.

- [ ] **Step 1: Edit `db/schema.ts`.** Remove `.unique()` from `year`. Add `name: text('name').notNull()` and `theme: text('theme').notNull().default('christmas-after-hours')`, with a comment that the theme is validated in app code (`lib/themes/keys.ts`), not by a pg enum.
- [ ] **Step 2: Run `npx drizzle-kit generate`.** Expected: a new `0003_*.sql` containing ADD COLUMN `name`, ADD COLUMN `theme`, and DROP CONSTRAINT `years_year_unique`.
- [ ] **Step 3: Hand-edit the `name` part of the SQL** so it works on existing rows:
```sql
ALTER TABLE "years" ADD COLUMN "name" text;--> statement-breakpoint
UPDATE "years" SET "name" = 'Reindeer Games ' || "year";--> statement-breakpoint
ALTER TABLE "years" ALTER COLUMN "name" SET NOT NULL;
```
- [ ] **Step 4: Stop and ask Katie** before applying: "The migration adds `name` and `theme` to the shared (production) DB. Old production code can still read events but can't *create* one until this branch deploys. OK to apply now?"
- [ ] **Step 5: After her yes, run `npx drizzle-kit migrate`.** Verify with a read-only query (`select year, name, theme from years order by year`): every row has `Reindeer Games {year}` and `christmas-after-hours`.
- [ ] **Step 6: Run `npx tsc --noEmit`.** Expected: errors only where code inserts a `years` row without `name` (fixed in Task 3). Note them, don't fix here.
- [ ] **Step 7: Commit** `feat(db): events get a name and theme; year no longer unique`.

### Task 3: Event API + data helpers

**Files:**
- Modify: `app/api/admin/years/route.ts`, `app/api/admin/years/[id]/route.ts`, `lib/years.ts`, `scripts/seed-dev.ts` (if it inserts years)

**Interfaces:**
- Consumes: `createYearSchema`, `patchYearSchema` (Task 1).
- Produces: `listYearsWithCounts()` ordered `year DESC, createdAt DESC`. POST returns the created row including `name`/`theme`.

- [ ] **Step 1: POST.** Parse with `createYearSchema`, delete the duplicate-year lookup and its 409, and insert `name` and `theme`. Copy-teams logic is unchanged.
- [ ] **Step 2: PATCH.** When present, write `body.name` and `body.theme` in the `rest` update. No lock check (spec §4.1). Change "Year not found." to "Event not found." here and in `lib/guards.ts` / `live/finish`.
- [ ] **Step 3: `lib/years.ts`.** Order by `desc(years.year), desc(years.createdAt)`.
- [ ] **Step 4: Fix every remaining `tsc` error from Task 2** (seed scripts insert `name: \`Reindeer Games ${year}\``).
- [ ] **Step 5: Run `npx tsc --noEmit && npx vitest run && npm run lint`.** Expected: clean.
- [ ] **Step 6: Verify (Review Focus #2)** against the local dev server, logged in via a minted session cookie (never the password). Create two **test** events in year 9999 with different names: both return 201. PATCH one with `{ name }` only: only `name` changes. Delete both test events afterward. Don't touch the active event.
- [ ] **Step 7: Commit** `feat(api): create and rename named events; several per year`.

### Task 4: Admin UI for named events

**Files:**
- Modify: `components/admin/YearManager.tsx`, `app/admin/(panel)/setup/page.tsx`, `app/admin/(panel)/setup/[id]/page.tsx`, `app/admin/(panel)/live/page.tsx`, `app/admin/(panel)/closing/page.tsx`, `components/admin/ResetEditionButton.tsx`
- Create: `components/admin/EventDetailsForm.tsx`

**Interfaces:**
- Consumes: `THEME_KEYS`, `THEME_LABELS` (Task 1); POST/PATCH from Task 3.
- Produces: `YearRow` gains `name: string; theme: string`. `<EventDetailsForm yearId name theme />` (client component; PATCHes `{ name, theme }` and `router.refresh()`es).

- [ ] **Step 1: Create form** (`YearManager`). Fields in order: **Event name** (text, required, maxLength 60, placeholder `Reindeer Games 2027`), **Year**, **Theme** (Select over `THEME_KEYS` with `THEME_LABELS`, default `DEFAULT_THEME`), **Copy teams from** (options `{name} · {year}`), test checkbox. Button "Create Event". Client validation: non-empty trimmed name; year 2000–9999 (drop the "use 9999" hint).
- [ ] **Step 2: List rows** show the name as the title, the year and theme label (`THEME_LABELS[resolveThemeKey(theme)]`) as secondary text, then the existing badges. Empty state: "No events yet. Create the first one above."
- [ ] **Step 3: Setup index page.** Heading "Events". Rewrite the blurb: each event has a name, a year and a theme; copy teams from a past event; tick "test run" for a rehearsal you can delete. No 9999 instruction.
- [ ] **Step 4: Setup detail page.** `<h1>` is `{year.name}` with `{year.year}` as a small secondary line. Back link: "← All events". Add `EventDetailsForm` above TeamManager, enabled even when locked. Rename "edition" to "event" in this page's user-facing text.
- [ ] **Step 5: Live and Closing pages** show `{active.name}` in the badge instead of the year. `ResetEditionButton` takes `name` instead of `year` and its confirm reads `Reset test event "${name}"? …`.
- [ ] **Step 6: Run `npx tsc --noEmit && npm run lint`.** Expected: clean.
- [ ] **Step 7: Verify in the browser** (preview server, minted cookie). Screenshot the create form, the list with two test events in one year, and the detail page renaming a test event. Clean up the test events.
- [ ] **Step 8: Commit** `feat(admin): create, list and rename named events`.

### Task 5: Event name on the TV, ballot and email

**Files:**
- Modify: `lib/scoreboard.ts`, `components/scoreboard/ScoreboardView.tsx`, `components/scoreboard/WelcomeScreen.tsx`, `lib/voting.ts`, `components/vote/VoteBooth.tsx`, `lib/costume-email.ts`, `lib/costume-email.test.ts`, `lib/email.ts`

**Interfaces:**
- Produces: `ScoreboardPayload.eventName?: string`, `VoteState.eventName?: string`, `CostumeEmailInput.eventName: string` (replaces `year: number`).

- [ ] **Step 1: Update the failing email tests.** Replace `year: 2026` in `base` with `eventName: 'Reindeer Games 2026'`. Expect subject `'[TEST] Costume Contest results — Reindeer Games 2026'`, and the plain-text first line `'Costume Contest — Reindeer Games 2026 results'`.
- [ ] **Step 2: Run `npx vitest run lib/costume-email`.** Expected: FAIL.
- [ ] **Step 3: Switch `buildCostumeResultsEmail` to `eventName`** (escaped in HTML like other host-typed text). `lib/email.ts` passes `year.name`.
- [ ] **Step 4: Run `npx vitest run`.** Expected: PASS.
- [ ] **Step 5: Add `eventName: year.name`** to the payloads in `lib/scoreboard.ts` and `lib/voting.ts` (keep `year`).
- [ ] **Step 6: Update the screens.**
  - `WelcomeScreen({ eventName })`: eyebrow "Welcome to", headline `{eventName}` with `text-balance`. Size it so a 60-character name fits on at most two lines at 1920 wide. Drop the "of the Reindeer Games" line.
  - `ScoreboardView` Header: the eyebrow becomes `{year}` and the main line becomes `{eventName}` (truncate with `title` attribute).
  - `VoteBooth` Shell footer: `{eventName}`.
- [ ] **Step 7: Verify (Review Focus #1).** The welcome screen only renders for the active event, and the DB is shared with production. So **ask Katie to OK briefly activating a test event** with a 60-character name. Screenshot the TV at 1920×1080 (welcome screen, then the header after setting a game live) and the ballot footer at 375px. Then re-activate whatever was active before and delete the test event.
- [ ] **Step 8: Commit** `feat: event name on the TV welcome, scoreboard header, ballot and results email`.

### Task 6: "Couple" → "team" wording

**Files:**
- Modify: `lib/copy.ts` (`PROGRESS_COPY.summary` only), `lib/copy.test.ts`, `app/api/vote/route.ts`, `components/vote/VoteBooth.tsx`, `components/admin/TeamManager.tsx`, `components/admin/live/CostumeMonitor.tsx`, `components/scoreboard/FinalResults.tsx`, `lib/email.ts`, `app/layout.tsx` (metadata description), `app/page.tsx` (tagline "Couples compete." → "Teams compete.")

- [ ] **Step 1: Update the tests first.** `copy.test.ts`: `summary(9, 14)` → `'9 of 14 teams done'`, `summary(0, 1)` → `'0 of 1 team done'`, and rename the "names the couple" test to "names the team".
- [ ] **Step 2: Run `npx vitest run lib/copy`.** Expected: FAIL.
- [ ] **Step 3: Change the strings.** `PROGRESS_COPY.summary` → team/teams. Vote API errors → "Pick three different teams for 1st, 2nd, and 3rd." / "Unknown team on the ballot." VoteBooth → "Which team are you?", "— choose your team —", "Choose your team first". TeamManager empty state → "No teams yet. Add your first team above." CostumeMonitor → "Teams vote at /vote…". FinalResults column header → "Team". Email fallback → "Unknown team". Layout description: replace "couples compete" with "teams compete". Leave `IDLE_LINES`/`UP_NEXT_TAGS` quips alone (Global Constraints). Update "couple" in code comments while in these files.
- [ ] **Step 4: Run `grep -rni "couple" app components lib --include='*.ts*'`.** Expected: hits only in `IDLE_LINES`/`UP_NEXT_TAGS` quips (and the `lib/copy.ts` header comment).
- [ ] **Step 5: Run `npx vitest run && npm run lint`.** Expected: PASS.
- [ ] **Step 6: Commit** `refactor: say "team" instead of "couple" across the UI`.

### Task 7: Docs, full verification, PR

**Files:**
- Modify: `docs/DEVELOPER_GUIDE.md`, `CLAUDE.md`

- [ ] **Step 1: Developer Guide.** Cover events having name + theme + year, several per year, the theme key living in `lib/themes/keys.ts` (registry coming in Phase 2), lock-exempt rename, and the migration `0003` with its backfill.
- [ ] **Step 2: CLAUDE.md.** Update the Test Mode section: no "use 9999" rule, year not unique. Update the `years` line in the schema summary with `name`, `theme`.
- [ ] **Step 3: Full check.** Run `npx vitest run`, `npx tsc --noEmit` and `npm run lint`; all clean. Ask Katie before `npm run build` if her dev server is running.
- [ ] **Step 4: Commit** `docs: named events in the developer guide and CLAUDE.md`, push the `feat/event-themes` branch, and open a PR into `main` with screenshots and the post-merge note: the migration is already applied to the shared DB (or apply `0003` before merge if not), nothing else to deploy.
