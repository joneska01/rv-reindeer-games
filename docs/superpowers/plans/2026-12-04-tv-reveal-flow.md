# TV Reveal Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hide live game scores on the TV (show who's done instead), stage the Done reveal as top 3 → full results (20 s) → split view, and turn Final Results into a full game-by-game scoreboard.

**Architecture:** Every rule lives in pure, unit-tested functions in `lib/` (`active-game.ts`, `last-completed.ts`, `moments.ts`, a new `game-grid.ts`). `buildScoreboard()` in `lib/scoreboard.ts` wires them into the one public payload. The TV components only render that payload. No DB changes.

**Tech Stack:** Next.js 16 App Router, React, TypeScript strict, Tailwind v4 tokens, `motion/react`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-tv-reveal-flow-design.md`

## Global Constraints

- No database migration, no new `display_mode` value, no new Awards-tab button.
- Live manual-game scores are withheld **on the server** (`/api/scoreboard`), not just hidden in the UI.
- The host's Live console (`components/admin/live/*`) is unchanged.
- Voting (costume) games: unchanged while open; they **never** get the `gameResults` moment.
- `MOMENT_MS.gameResults = 20000`; winner stays `8000`. `useStandingChanges` hold on the TV = `40_000`.
- The TV must fit 14 couples × ~8 games at 1080p with no scrolling, inside the existing `Stage` margins.
- Copy goes in `lib/copy.ts`: cheeky but clean (no explicit words).
- Shared DB: browser testing uses a throwaway **9997** test edition. Snapshot the active edition, restore it, delete 9997, stop the dev server. **No burst tests against production.**

## Review Focus

1. **A couple with only one round entered** (round 1 cleared, round 2 kept) → shows 1 of 2 rounds done (row count, not round number). Test in Task 1.
2. **A game marked Done with no scores at all** → winner card + results card still play. Results show every couple as "—", no crash. Test in Task 2 (moment emitted with `results: []`). Visual check in Task 6.
3. **Tied scores in a finished game** → tied couples share a place in the results card, in the engine's order. Test in Task 2.
4. **Final Results before any game is complete** → no game columns, the board still shows totals and demerits. Test in Task 3.
5. **An "Up Next" arriving during the 28 s reveal** (the host sets the next game live quickly) → the results card is not dropped from the queue. Test in Task 2.

---

### Task 1: Live game reports progress, not scores (server)

**Files:**
- Modify: `lib/scoreboard.ts` (types `SbTeamProgress`, `SbActiveGame.progress`; the `toSbActiveGame` call in `buildScoreboard`)
- Modify: `lib/active-game.ts`
- Test: `lib/active-game.test.ts`

**Interfaces:**
- Produces: `interface SbTeamProgress { teamId: string; roundsDone: number }`. `SbActiveGame.progress: SbTeamProgress[]`.
- Produces: `toSbActiveGame(game: Game, result: GameRankingResult, votes: Pick<CostumeVote,'votingTeamId'>[], locked: boolean, teamIds: string[], scores: Pick<Score,'gameId'|'teamId'>[]): SbActiveGame`. Existing params are unchanged; the last two are new.

- [ ] **Step 1: Update the existing test "passes rankings straight through for a manually scored game"** so it asserts the *opposite* for an incomplete manual game: `rankings` is `[]`. Add these tests (use the file's `game()` helper, `teamIds = ['a','b','c']`):
  - `withholds live scores for a manual game in progress`: `toSbActiveGame(game({scoreSource:'manual'}), result, [], false, ['a','b','c'], scores).rankings` → `[]`
  - `reports rounds done per couple, in team order, including couples with no score`: numRounds 2, scores `[{gameId:'g1',teamId:'b'},{gameId:'g1',teamId:'b'},{gameId:'g1',teamId:'a'},{gameId:'other',teamId:'c'}]` → `progress` equals `[{teamId:'a',roundsDone:1},{teamId:'b',roundsDone:2},{teamId:'c',roundsDone:0}]`
  - `counts a couple with only round 2 entered as one round done` (Review Focus 1): scores for `a` = one row → `roundsDone: 1`
  - `voting game: progress is empty and the open tally stays withheld`: `progress` → `[]`, `rankings` → `[]`
- [ ] **Step 2: Run** `npx vitest run lib/active-game.test.ts`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** `rankings` is `[]` when `votingOpen || (scoreSource === 'manual' && !game.isComplete)`, else mapped as today. `progress` is `[]` for voting games; otherwise it is `teamIds.map(id => ({ teamId: id, roundsDone: <count of scores rows with gameId === game.id && teamId === id> }))`. In `buildScoreboard`, pass `data.teams.map(t => t.id)` (already in creation order) and `data.scores`.
- [ ] **Step 4: Run** `npx vitest run lib/active-game.test.ts && npx tsc --noEmit -p .`. Expected: PASS, no type errors.
- [ ] **Step 5: Commit** `feat: TV feed reports who's done, not live scores`.

### Task 2: Done plays top 3, then full results for 20 s (server + moment logic)

**Files:**
- Modify: `lib/scoreboard.ts` (type `SbGameResult`, `SbLastCompleted.results`)
- Modify: `lib/last-completed.ts`, `lib/moments.ts`
- Test: `lib/last-completed.test.ts`, `lib/moments.test.ts` (update the `finished()` helper to include `results`)

**Interfaces:**
- Produces: `interface SbGameResult extends SbGameRank { placementPoints: number }`. `SbLastCompleted.results: SbGameResult[]` (every ranked couple, best first; unscored couples are absent).
- Produces: `Moment` gains `{ kind: 'gameResults'; gameId: string; name: string; scoreUnit: string; results: SbGameResult[] }`. `MOMENT_MS.gameResults = 20000`. `MAX_QUEUE = 5`.

- [ ] **Step 1: Write failing tests.**
  - `last-completed.test.ts` › `results lists every ranked couple with placement points, ties sharing a place` (Review Focus 3): rankings `[a: 40/place1/30pts, b: 30/place2/28pts, c: 30/place2/28pts]` → `results` has length 3, `results[1].place === results[2].place === 2`, `results[0].placementPoints === 30`. `podium` is unchanged.
  - `moments.test.ts` › `a finished game plays the winner card, then the full results`: kinds → `['winner','gameResults']`, and `gameResults.results` equals the feed's `results`.
  - `moments.test.ts` › `a costume (voting) game plays only the winner card`: `finished` with `scoreSource:'voting'` → kinds `['winner']`.
  - `moments.test.ts` › `a game finished with no scores still plays both cards` (Review Focus 2): `podium: [], results: []` → kinds `['winner','gameResults']`.
  - `moments.test.ts` › `an up-next arriving during the reveal does not push out the results card` (Review Focus 5): `capQueue(['winner','gameResults','demerit','demerit','upNext'], true)` keeps `'gameResults'`. Also assert `detectMoments` order for a poll with a finish + a new active game: `['winner','gameResults','upNext']`.
  - `moments.test.ts`: `MOMENT_MS.gameResults === 20000`.
- [ ] **Step 2: Run** `npx vitest run lib/last-completed.test.ts lib/moments.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** `toSbLastCompleted` adds `results` from `result.rankings` (include `placementPoints`). `detectMoments` pushes `gameResults` right after `winner` unless `done.scoreSource === 'voting'`. Same conditions as winner; no other change to ordering. Bump `MAX_QUEUE` to 5.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit -p .`. Expected: all PASS. Fix the other `finished()`/fixture call sites the type change breaks.
- [ ] **Step 5: Commit** `feat: Done plays top 3, then the full game results`.

### Task 3: Game-by-game points for Final Results (server)

**Files:**
- Create: `lib/game-grid.ts`
- Test: `lib/game-grid.test.ts`
- Modify: `lib/scoreboard.ts` (payload fields + wiring)

**Interfaces:**
- Produces: `toGameGrid(games: Pick<Game,'id'|'name'|'isComplete'|'sortOrder'>[], leaderboard: LeaderboardResult): { columns: { id: string; name: string }[]; points: Record<string, Record<string, number>> }`. `points` is keyed teamId → gameId → placement points, taken straight from `LeaderboardEntry.gamePoints`.
- Produces: `ScoreboardPayload.gameColumns?: {id;name}[]`, `ScoreboardPayload.gamePoints?: Record<string, Record<string, number>>`.
- Plan-level note: the spec put `gamePoints` on `StandingVM`. It goes on the payload instead because `toStandingVM` maps `RankedTeam`, which has no `gamePoints`, and the admin Live page shares it. The data and the single source (`computeStandings().leaderboard`) are the same.

- [ ] **Step 1: Write failing tests** in `lib/game-grid.test.ts`:
  - `columns are completed games in schedule order`: games sortOrder 2 (complete), 1 (complete), 3 (open) → `columns.map(c=>c.id)` = ids for sortOrder 1, 2.
  - `points come from the engine's leaderboard per couple`: `leaderboard [{teamId:'a', gamePoints:{g1:30}}]` → `points.a.g1 === 30`.
  - `no completed games gives no columns` (Review Focus 4) → `columns` = `[]`.
- [ ] **Step 2: Run** `npx vitest run lib/game-grid.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `toGameGrid` (pure). In `buildScoreboard`, use `rankStandings(data)`'s `leaderboard` and set `gameColumns` / `gamePoints`.
- [ ] **Step 4: Run** `npx vitest run && npx tsc --noEmit -p .`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: scoreboard feed carries game-by-game points`.

### Task 4: TV live panel becomes a who's-done checklist

**Files:**
- Modify: `components/scoreboard/NowPlaying.tsx` (manual-game branch only; voting/QR and intermission branches untouched)
- Modify: `lib/copy.ts` (checklist labels)

**Interfaces:**
- Consumes: `SbActiveGame.progress`, `numRounds` (Task 1); `TeamVM` for name/color.

- [ ] **Step 1: Replace the manual-game ranked list** with a checklist in `progress` order. Each row has a `TeamDot`, the couple name (`min-w-0 truncate`), and the status: `numRounds === 1` → ✓ when `roundsDone >= 1`, else a muted waiting mark; `numRounds === 2` → two pips (filled = done). Add a summary line "{done} of {total} couples done" (done = `roundsDone >= numRounds`). Remove the "Round 1" badge. Use two columns if 14 rows don't fit the panel at 1080p. Copy in `lib/copy.ts`.
- [ ] **Step 2: Run** `npx tsc --noEmit -p . && npx eslint components/scoreboard/NowPlaying.tsx lib/copy.ts && npx vitest run lib/copy.test.ts`. Expected: clean, PASS.
- [ ] **Step 3: Commit** `feat: TV shows who's turned in a score, not the scores`.

### Task 5: Full-results takeover + longer movement markers

**Files:**
- Modify: `components/scoreboard/MomentStage.tsx` (new `GameResults` takeover rendered for `kind === 'gameResults'`)
- Modify: `components/scoreboard/StandingsBoard.tsx` (call `useStandingChanges(standings, 40_000)` for the TV board)
- Modify: `lib/copy.ts` (`MOMENT_COPY.gameResults` eyebrow)

**Interfaces:**
- Consumes: the `gameResults` moment (Task 2); `teams: TeamVM[]` (already passed to `MomentStage`).

- [ ] **Step 1: Add `GameResults`**, using the same `Takeover` shell as `Winner`. Title = game name. Rows in `results` order: `Medal` for places 1–3, otherwise the place number; `TeamDot`; name; `fmtScore(combinedScore)` + `scoreUnit`; "+{placementPoints}". Then every team not in `results`, with "—". Fit 14 rows (two columns if needed).
- [ ] **Step 2: Set the TV standings marker hold to 40 s.** If `StandingsBoard` is also used by admin, pass `40_000` only from the TV's `ScoreboardView` usage (add a `markerHoldMs` prop).
- [ ] **Step 3: Run** `npx tsc --noEmit -p . && npx eslint components/scoreboard lib/copy.ts && npx vitest run`. Expected: clean, PASS.
- [ ] **Step 4: Commit** `feat: TV shows everyone's results after the top 3`.

### Task 6: Final Results becomes the full scoreboard

**Files:**
- Modify: `components/scoreboard/FinalResults.tsx`, `components/scoreboard/ScoreboardView.tsx` (pass `gameColumns`, `gamePoints`)

**Interfaces:**
- Consumes: `ScoreboardPayload.gameColumns`, `gamePoints` (Task 3); `standings`, `teams`.

- [ ] **Step 1: Rebuild `FinalResults`** as a wide table. Keep the header and champion line. Columns: rank (`Medal` for 1–3), dot + name, **Total** (prominent), one column per `gameColumns` entry (points, "—" if absent), then **Demerits** (`−{foulCount}`, blank if 0). Rows in `standings` order. Use full width (drop `max-w-2xl`). It must fit 14 × ~8 at 1080p, so truncate or wrap long headers.
- [ ] **Step 2: Run** `npx tsc --noEmit -p . && npx eslint components/scoreboard`. Expected: clean.
- [ ] **Step 3: Commit** `feat: Final Results shows the full game-by-game scoreboard`.

### Task 7: Browser verification, guide, PR

**Files:**
- Modify: `docs/DEVELOPER_GUIDE.md` (§6 TV state machine: progress checklist, gameResults moment and timings, voting exception, 40 s markers, Final Results grid; §7 module table: `game-grid.ts`)

- [ ] **Step 1: Start the dev server** (`preview_start` "dev"). Mint an admin cookie from `SESSION_SECRET`. Snapshot the active edition.
- [ ] **Step 2: Through the admin API, create throwaway 9997** with 14 couples (some long names), a 2-round game, a 1-round low-wins game, and the costume contest last. Set it active.
- [ ] **Step 3: Live checklist.** Set the 2-round game live and score a mix (0, 1 and 2 rounds). Screenshot `/scoreboard`. Fetch `/api/scoreboard` and confirm `activeGame.rankings` is `[]` and `progress` matches.
- [ ] **Step 4: Reveal sequence.** Mark it Done and screenshot at ~3 s (winner card), ~12 s (full results, 14 rows, nothing cut off) and ~31 s (split view with ▲▼ markers still visible). Repeat for a game marked Done with no scores (Review Focus 2).
- [ ] **Step 5: Full scoreboard.** Finish the low-wins game, run the costume vote and Done (curtain drops), then Awards → Final Results. Screenshot the grid: everything fits, points match the totals.
- [ ] **Step 6: Clean up.** Restore the active edition, delete 9997, stop the dev server, delete temp scripts. Check `read_console_messages` for errors before stopping.
- [ ] **Step 7: Update the Developer Guide.** Run `npx vitest run && npx tsc --noEmit -p . && npm run lint`. Expected: all clean.
- [ ] **Step 8: Commit, push, open a PR into `main`** with screenshots described and the after-merge notes (no migration; close and reopen the TV/phone tabs; Instant Rollback path). Don't merge.
