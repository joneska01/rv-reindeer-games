/**
 * The Hall of Records: one list of finished events, newest first. Two sources:
 *
 * - Museum years (2023–2025), shown verbatim from their JSON fixtures because
 *   the old spreadsheet scored them with inconsistent rules (see lib/historical.ts).
 * - Events run in this app, once locked and not a test: ranked by the live
 *   scoring engine, so the totals match what the TV showed on the night.
 *
 * Pure (no DB calls). The history page loads the rows and calls in here.
 */
import type { Game, Score, Team, PartyFoul, CostumeVote } from '@/db/schema';
import { computeStandings } from '@/lib/scoring';
import type { HistoricalYear } from '@/lib/historical';

export interface HallTeam {
  name: string;
  color: string;
  total: number;
  /** Final place. Teams the tie-breakers couldn't separate share one. */
  rank: number;
}

export interface HallEntry {
  key: string;
  year: number;
  notes: string;
  gamesScored: number;
  /** Best first. */
  teams: HallTeam[];
}

export interface FinishedEventData {
  teams: Team[];
  games: Game[];
  scores: Score[];
  votes: CostumeVote[];
  fouls: PartyFoul[];
}

export function fromFixture(fixture: HistoricalYear): HallEntry {
  return {
    key: `fixture-${fixture.year}`,
    year: fixture.year,
    notes: fixture.notes,
    gamesScored: fixture.games.filter((g) => g.counted).length,
    teams: [...fixture.teams]
      .sort((a, b) => a.final_rank - b.final_rank)
      .map((t) => ({ name: t.name, color: t.display_color, total: t.final_total, rank: t.final_rank })),
  };
}

export function fromLiveEvent(
  event: { id: string; year: number },
  data: FinishedEventData,
): HallEntry {
  const { ranked } = computeStandings(data.games, data.scores, data.votes, data.teams, data.fouls);
  const teamById = new Map(data.teams.map((t) => [t.id, t]));

  return {
    key: event.id,
    year: event.year,
    notes: '',
    gamesScored: data.games.filter((g) => g.isComplete).length,
    teams: ranked.flatMap((r) => {
      const t = teamById.get(r.teamId);
      return t ? [{ name: t.name, color: t.displayColor, total: r.totalPoints, rank: r.rank }] : [];
    }),
  };
}

/** Museum years plus finished live events, newest first. Test years never show. */
export function buildHall(fixtures: HistoricalYear[], liveEvents: HallEntry[]): HallEntry[] {
  return [...fixtures.filter((f) => !f.is_test).map(fromFixture), ...liveEvents].sort(
    (a, b) => b.year - a.year,
  );
}
