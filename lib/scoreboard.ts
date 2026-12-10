import 'server-only';
import { getActiveYear } from '@/lib/years';
import { getLiveData, rankStandings } from '@/lib/live';
import { computeGameRankings } from '@/lib/scoring';
import { toSbActiveGame } from '@/lib/active-game';
import { pickLastCompleted, toSbLastCompleted } from '@/lib/last-completed';
import { toTeamVM, toStandingVM, type TeamVM, type StandingVM } from '@/lib/view-models';
import { toGameGrid, type GameColumn } from '@/lib/game-grid';

// ── Public payload types (safe to `import type` from client components) ──────

export interface SbGameRank {
  teamId: string;
  combinedScore: number;
  place: number;
  isProvisional: boolean;
}

/** One team's progress in the live game: how many rounds they have a score for. */
export interface SbTeamProgress {
  teamId: string;
  roundsDone: number;
}

export interface SbActiveGame {
  id: string;
  name: string;
  scoreUnit: string;
  scoreType: 'high_wins' | 'low_wins';
  scoreSource: 'manual' | 'voting';
  numRounds: number;
  isProvisional: boolean;
  /** Costume ballots are being accepted: the TV shows the QR, and `rankings` is withheld. */
  votingOpen: boolean;
  rankings: SbGameRank[];
  /** For voting games: team ids that have cast a ballot. */
  votedTeamIds: string[];
  /** Manual games: every team's rounds done, in team order. Scores stay withheld until Done. */
  progress: SbTeamProgress[];
}

/** A finished game's result for one team, with the overall points it earned. */
export interface SbGameResult extends SbGameRank {
  placementPoints: number;
}

/** The game that finished most recently, with its podium, for the TV's winner card. */
export interface SbLastCompleted {
  gameId: string;
  name: string;
  scoreSource: 'manual' | 'voting';
  scoreUnit: string;
  /** ISO time; the TV compares these to tell a new finish from a reload. */
  completedAt: string;
  /** Top three places (all teams tied for one), best first. */
  podium: SbGameRank[];
  /** Every ranked team, best first, for the full-results card. Unscored teams are absent. */
  results: SbGameResult[];
}

export interface ScoreboardPayload {
  active: boolean;
  /** The active event's id: what tells two events apart (years can repeat). */
  yearId?: string;
  year?: number;
  /** The event's custom name (e.g. "Reindeer Games 2027"). */
  eventName?: string;
  isTest?: boolean;
  locked?: boolean;
  hasStarted?: boolean;
  displayMode?: 'scoreboard' | 'podium' | 'final_results';
  podiumState?: 'hidden' | 'show_third' | 'show_second' | 'show_first' | 'show_all';
  teams?: TeamVM[];
  standings?: StandingVM[];
  activeGame?: SbActiveGame | null;
  lastCompleted?: SbLastCompleted | null;
  totalGames?: number;
  completedGames?: number;
  /** Final Results grid: completed games in schedule order. */
  gameColumns?: GameColumn[];
  /** Final Results grid: teamId → gameId → placement points. */
  gamePoints?: Record<string, Record<string, number>>;
}

/**
 * Single source for the public TV display. Reads the active edition, runs the
 * scoring engine, and shapes a plain JSON payload for `/scoreboard` and the
 * polling API. Returns `{ active: false }` when no edition is running.
 */
export async function buildScoreboard(): Promise<ScoreboardPayload> {
  const year = await getActiveYear();
  if (!year) return { active: false };

  const data = await getLiveData(year.id);
  const { leaderboard, ranked } = rankStandings(data);
  const grid = toGameGrid(data.games, leaderboard);

  const teams = data.teams.map(toTeamVM);
  const standings = ranked.map(toStandingVM);

  let activeGame: SbActiveGame | null = null;
  const live = year.activeGameId
    ? data.games.find((g) => g.id === year.activeGameId)
    : undefined;
  if (live) {
    const result = computeGameRankings(live, data.scores, data.votes, data.teams);
    activeGame = toSbActiveGame(
      live,
      result,
      data.votes,
      year.isLocked,
      data.teams.map((t) => t.id),
      data.scores,
    );
  }

  let lastCompleted: SbLastCompleted | null = null;
  const finished = pickLastCompleted(data.games);
  if (finished) {
    lastCompleted = toSbLastCompleted(
      finished,
      computeGameRankings(finished, data.scores, data.votes, data.teams),
    );
  }

  return {
    active: true,
    yearId: year.id,
    year: year.year,
    eventName: year.name,
    isTest: year.isTest,
    locked: year.isLocked,
    hasStarted: year.hasStarted,
    displayMode: year.displayMode,
    podiumState: year.podiumState,
    teams,
    standings,
    activeGame,
    lastCompleted,
    totalGames: data.games.length,
    completedGames: data.games.filter((g) => g.isComplete).length,
    gameColumns: grid.columns,
    gamePoints: grid.points,
  };
}
