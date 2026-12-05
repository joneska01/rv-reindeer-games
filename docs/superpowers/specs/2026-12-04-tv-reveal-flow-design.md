# TV reveal flow: hide live scores, staged results, full scoreboard

**Date:** 2026-12-04 (the night before the 2026 event) · **Branch:** `feat/tv-reveal-flow`

## Intent

Keep the room guessing. While a game is running, nobody should be able to see how
their score compares, on the TV or by opening the public feed on a phone. The reveal
happens when the host marks the game **Done**: top 3 first, then everyone's results,
then back to the usual split view. At the very end, after the podium reveal, the
host can show a full scoreboard that explains every couple's total, game by game.

## Goals

1. **Live game shows progress, not scores.** The right panel lists every couple with
   whether they have a score yet. For a 2-round game it shows 0, 1 or 2 rounds done.
2. **Staged reveal on Done.** Today's top-3 winner card (8 s), then **that game's full
   results** for every couple (**20 s**), then back to the split view (overall
   standings + intermission/next game).
3. **Full scoreboard.** The existing **Final Results** screen (Awards tab) becomes:
   overall leaderboard on the left, **placement points per finished game** in columns
   to the right, plus demerits. It stays until the host picks another screen (it is a
   `display_mode`, so it already does).

## Non-goals

- No change to the host's Live console. Katie still sees live scores there.
- No change to the costume contest. It is the last game, so Done drops the curtain
  and no winner/results moments play (agreed earlier); its ballots stay hidden as today.
- No new screen type, no new Awards-tab button.

## Anti-goals (a failure even if it "works")

- **Leaking live scores through `/api/scoreboard`.** Hiding them only in the UI isn't
  enough. They are withheld on the server, as the costume tally already is.
- **A database migration.** `display_mode` is a Postgres enum, and adding a value needs
  one. Upgrading Final Results avoids it.
- **Breaking tomorrow.** If it isn't verified tonight it doesn't merge, and the event
  runs on today's `main`.

## Constraints

- Merge only after full verification on the dev server. No deploys during the party.
- Testing uses a throwaway test edition (9997) on the shared DB. Snapshot the active
  edition, restore it, then delete 9997 (see the memory/etiquette notes). **No burst
  tests against production.**
- TV layout must fit a 1080p TV with no scrolling, inside the existing 4% / 3.5%
  safe margins. Plan for **14 couples** and **up to ~8 games**.

## Approaches considered

| | How | Trade-off | |
|---|---|---|---|
| **A. TV plays a sequence** | Add a second "moment" after the winner card: full results, 20 s. The data rides on the existing feed. | No DB changes, reuses tested code, nothing for the host to tap. A TV refresh mid-sequence skips it, the same as today's winner card (by design: a refresh replays nothing). | **Picked** |
| B. Server-timed | Store a "show results until" time on the edition. | Survives a refresh, but needs a migration and clock-sync logic. | Rejected (too much for the night before) |
| C. Host-driven | Buttons on the phone to show/hide full results. | Full control, but more taps mid-party and a new screen type (migration). | Rejected |

Features 1 and 3 each have one sensible way (below).

## Design

### 1. Live game: progress instead of scores (server-side)

- `SbActiveGame` (in `lib/scoreboard.ts`, shaped by the pure `toSbActiveGame` in
  `lib/active-game.ts`): for a **manual** game that is **not complete**, `rankings` is
  **always `[]`** on the wire. A new field `progress: { teamId; roundsDone }[]` is
  added, with **one entry per couple in the edition** (couples with no score get
  `roundsDone: 0`). `roundsDone` counts that couple's score rows for the game (0–2;
  `numRounds` is 1 or 2).
- `toSbActiveGame` needs the edition's teams and the game's scores (both are already
  in `getLiveData`). It stays pure and unit-tested.
- Voting games are unchanged: QR + ballot tracker while open.
- **TV (`NowPlaying`):** replaces the ranked score list with a checklist in **stable
  order (the order couples are listed, i.e. creation order)** so rows never jump and
  imply ranking. Per row: color dot, couple name, and
  - 1-round game: a done mark (✓) or a muted "waiting" mark,
  - 2-round game: two round pips (○○ / ●○ / ●●).
  A short summary line on top, e.g. "9 of 14 couples done". The "Round 1" provisional
  badge goes away (it only made sense next to scores).
- Must fit 14 rows in the right panel without scrolling. Use a two-column checklist if
  needed (builder's call).

### 2. Done: top 3 → full results (20 s) → split view

- `SbLastCompleted` gains `results: SbGameRank[]`: **every ranked couple** for that
  game, best first (ties share a place). `podium` stays as-is for the winner card.
  Built in `toSbLastCompleted` (pure, tested).
- `lib/moments.ts`: a new moment kind **`gameResults`** carrying the same game info +
  `results`. `detectMoments` pushes it **immediately after** `winner` whenever a winner
  is detected (same conditions: scoreboard mode only, nothing on first load, nothing
  across editions, reopening isn't a win). `MOMENT_MS.gameResults = 20000`.
  **Except voting games** (the costume contest): they never get `gameResults`. If the
  costume game is marked Done while another game is still open (so no curtain), it
  plays today's 8 s "votes are in" top 3 only, keeping the full ballot points hidden
  (non-goal: no change to the costume contest; the host reads them from the email).
  *(Builder-check item, decided from the non-goals.)*
- Queue: winner (8 s) → gameResults (20 s) → any demerits / up-next that arrived in the
  same poll or during the show, in the existing order. Raise `MAX_QUEUE` if needed so a
  next-game "Up Next" arriving during the 28 s doesn't push the results card out
  (builder's call; add a test for it).
- **TV (`MomentStage`):** a full-screen takeover in the same style as the winner card.
  Title = game name. Rows: place (medal for top 3), color dot, couple name, the game
  score with its unit (`fmtScore` + `scoreUnit`), and the placement points earned
  ("+30"). Couples with no score are listed last as "—" (they earned nothing; the
  list is "everyone"). Must fit 14 rows (two columns if needed).
- After it ends, the screen underneath is the normal split view.
- **Keep the overall movement markers visible after the reveal.** `StandingsBoard`'s
  ▲▼ markers (`useStandingChanges`, `holdMs = 20_000`) arrive in the same poll as the
  winner card and would expire behind the 28 s takeover. Raise the hold to **40 s** so
  the room still sees about 12 s of who moved overall when the split view returns (the
  same payoff as today). *(Builder-check item, my call: the simplest option, with no
  coupling between hooks.)*

### 3. Final Results → full scoreboard

- The payload gains **`gameColumns: { id; name }[]`**: the **completed** games in
  schedule (`sort_order`) order. `StandingVM` gains **`gamePoints: Record<gameId,
  number>`** from the engine's leaderboard (`computeStandings().leaderboard`), which
  already computes it. One source of truth, no new math. These are completed games
  only, the same information the totals already reveal, so it is fine to send always.
- **TV (`FinalResults`):** a wide table on one screen, header "The Final Tally · 2026"
  + champion line as today.
  - Left: rank (medal for top 3), color dot, couple name, **total** (prominent).
  - Right: one column per completed game (short game name as header, placement
    points per cell, "—" if the couple didn't place), then a **Demerits** column
    (−n, blank if none).
  - Rows in rank order (ties as the engine ranks them).
  - Fits 14 rows × ~8 game columns at 1080p without scrolling. Long game names wrap
    or truncate in the header (builder's call).
- Unchanged: how the host gets there (Awards → **Final Results**), and it stays until
  another screen is chosen. The celebrate/confetti behavior stays as is.

## Testing (definition of done)

- Unit tests: `toSbActiveGame` withholds rankings and reports `progress` (1-round,
  2-round, unscored couples, voting unchanged); `toSbLastCompleted.results` (ties,
  low-wins order); `detectMoments` emits winner → gameResults and keeps both under the
  queue cap with a simultaneous up-next; `gamePoints` / `gameColumns` shaping.
- `vitest`, `tsc --noEmit`, eslint clean.
- **Browser check on the dev server** with a throwaway 9997 edition (14 couples, a
  2-round game, a 1-round game, costume last): screenshots of the progress checklist
  mid-game (mixed 0/1/2 rounds), the winner card → full results → split view timing,
  `/api/scoreboard` showing no live scores, and the full scoreboard on Final Results.
  Restore the active edition and delete 9997 afterward. Stop the dev server.
- Developer Guide §6 (TV state machine) updated.

## Left to the builder

Exact visuals within the existing "After hours" style (`globals.css` tokens, `Panel`,
`Medal`, `TeamDot`), one vs two columns for 14 rows, column header truncation, copy for
the new labels (in `lib/copy.ts`, cheeky but clean), and whether `MAX_QUEUE` changes.

## Rollback

Don't merge. Or, after merging, Vercel → Deployments → previous → ⋯ → Instant Rollback.
