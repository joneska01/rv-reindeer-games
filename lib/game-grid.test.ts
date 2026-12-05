import { describe, it, expect } from 'vitest';
import { toGameGrid } from './game-grid';
import type { LeaderboardEntry } from '@/lib/scoring';

const g = (id: string, sortOrder: number, isComplete: boolean) => ({ id, name: `Game ${id}`, sortOrder, isComplete });
const entry = (teamId: string, gamePoints: Record<string, number>): LeaderboardEntry => ({
  teamId, totalPoints: 0, partyFoulCount: 0, gamesCompleted: 0, gamePoints, gameRawScores: {},
});

describe('toGameGrid', () => {
  it('columns are completed games in schedule order', () => {
    const grid = toGameGrid([g('two', 2, true), g('one', 1, true), g('three', 3, false)], []);
    expect(grid.columns).toEqual([{ id: 'one', name: 'Game one' }, { id: 'two', name: 'Game two' }]);
  });

  it("points come from the engine's leaderboard per couple", () => {
    const grid = toGameGrid([g('g1', 1, true)], [entry('a', { g1: 30 }), entry('b', {})]);
    expect(grid.points.a.g1).toBe(30);
    expect(grid.points.b).toEqual({});
  });

  it('no completed games gives no columns', () => {
    expect(toGameGrid([g('g1', 1, false)], [entry('a', {})]).columns).toEqual([]);
  });
});
