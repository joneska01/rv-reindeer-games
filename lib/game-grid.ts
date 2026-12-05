import type { Game } from '@/db/schema';
import type { LeaderboardResult } from '@/lib/scoring';

export interface GameColumn {
  id: string;
  name: string;
}

export interface GameGrid {
  /** Completed games, in schedule order: the full scoreboard's columns. */
  columns: GameColumn[];
  /** teamId → gameId → placement points, straight from the engine's leaderboard. */
  points: Record<string, Record<string, number>>;
}

/**
 * The game-by-game grid for the Final Results screen. Pure, and it does no math
 * of its own: the points are the scoring engine's `gamePoints`, so the columns
 * always add up to the totals the standings show.
 */
export function toGameGrid(
  games: Pick<Game, 'id' | 'name' | 'isComplete' | 'sortOrder'>[],
  leaderboard: LeaderboardResult,
): GameGrid {
  const columns = games
    .filter((g) => g.isComplete)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((g) => ({ id: g.id, name: g.name }));
  const points = Object.fromEntries(leaderboard.map((e) => [e.teamId, e.gamePoints]));
  return { columns, points };
}
