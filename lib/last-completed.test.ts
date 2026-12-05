import { describe, it, expect } from 'vitest';
import { pickLastCompleted, toSbLastCompleted, fullResultRows } from '@/lib/last-completed';
import type { Game } from '@/db/schema';
import type { GameRankingResult } from '@/lib/scoring';

const game = (over: Partial<Game>) =>
  ({
    id: 'g', name: 'Game', scoreSource: 'manual', scoreUnit: 'pts', isComplete: false, completedAt: null, ...over,
  }) as Game;

const at = (iso: string) => new Date(iso);

describe('pickLastCompleted', () => {
  it('returns null when nothing is complete', () => {
    expect(pickLastCompleted([game({ id: 'a' }), game({ id: 'b' })])).toBeNull();
  });

  it('picks the game completed most recently, not the one that sorts last', () => {
    const games = [
      game({ id: 'a', isComplete: true, completedAt: at('2026-12-01T20:30:00Z') }),
      game({ id: 'b', isComplete: true, completedAt: at('2026-12-01T20:10:00Z') }),
    ];
    expect(pickLastCompleted(games)?.id).toBe('a');
  });

  it('ignores a game that is marked complete but has no completion time', () => {
    const games = [
      game({ id: 'a', isComplete: true, completedAt: null }),
      game({ id: 'b', isComplete: true, completedAt: at('2026-12-01T20:10:00Z') }),
    ];
    expect(pickLastCompleted(games)?.id).toBe('b');
  });

  it('ignores a reopened game even if it still has an old completion time', () => {
    const games = [
      game({ id: 'a', isComplete: false, completedAt: at('2026-12-01T21:00:00Z') }),
      game({ id: 'b', isComplete: true, completedAt: at('2026-12-01T20:10:00Z') }),
    ];
    expect(pickLastCompleted(games)?.id).toBe('b');
  });
});

const entry = (teamId: string, place: number, combinedScore: number) => ({
  teamId, combinedScore, place, placementPoints: 0, isProvisional: false,
});

describe('toSbLastCompleted results', () => {
  const g = game({ id: 'g1', name: 'Toss', isComplete: true, completedAt: at('2026-12-01T20:30:00Z') });

  it('results lists every ranked couple with placement points, ties sharing a place', () => {
    const r: GameRankingResult = {
      gameId: 'g1', isProvisional: false,
      rankings: [
        { teamId: 'a', combinedScore: 40, place: 1, placementPoints: 30, isProvisional: false },
        { teamId: 'b', combinedScore: 30, place: 2, placementPoints: 28, isProvisional: false },
        { teamId: 'c', combinedScore: 30, place: 2, placementPoints: 28, isProvisional: false },
        { teamId: 'd', combinedScore: 12, place: 4, placementPoints: 24, isProvisional: false },
      ],
    };
    const sb = toSbLastCompleted(g, r);
    expect(sb.results).toHaveLength(4);
    expect(sb.results[1].place).toBe(2);
    expect(sb.results[2].place).toBe(2);
    expect(sb.results[0]).toEqual({ teamId: 'a', combinedScore: 40, place: 1, placementPoints: 30, isProvisional: false });
    expect(sb.podium.map((p) => p.teamId)).toEqual(['a', 'b', 'c']);
  });

  it('a voting game sends no full results (ballot points stay private), only its podium', () => {
    const costume = game({ id: 'cc', scoreSource: 'voting', isComplete: true, completedAt: at('2026-12-01T22:00:00Z') });
    const r: GameRankingResult = {
      gameId: 'cc', isProvisional: false,
      rankings: [
        { teamId: 'a', combinedScore: 27, place: 1, placementPoints: 30, isProvisional: false },
        { teamId: 'b', combinedScore: 14, place: 2, placementPoints: 28, isProvisional: false },
        { teamId: 'c', combinedScore: 9, place: 3, placementPoints: 26, isProvisional: false },
        { teamId: 'd', combinedScore: 5, place: 4, placementPoints: 24, isProvisional: false },
      ],
    };
    const sb = toSbLastCompleted(costume, r);
    expect(sb.results).toEqual([]);
    expect(sb.podium.map((p) => p.teamId)).toEqual(['a', 'b', 'c']);
  });
});

describe('toSbLastCompleted', () => {
  const g = game({ id: 'cc', name: 'Costume Contest', scoreSource: 'voting', scoreUnit: 'vote points', isComplete: true, completedAt: at('2026-12-01T20:30:00Z') });

  it('carries the game identity and an ISO completion time', () => {
    const r: GameRankingResult = { gameId: 'cc', isProvisional: false, rankings: [entry('a', 1, 17)] };
    expect(toSbLastCompleted(g, r)).toMatchObject({
      gameId: 'cc', name: 'Costume Contest', scoreSource: 'voting', scoreUnit: 'vote points',
      completedAt: '2026-12-01T20:30:00.000Z',
    });
  });

  it('keeps only the top three places, in order', () => {
    const r: GameRankingResult = {
      gameId: 'cc', isProvisional: false,
      rankings: [entry('a', 1, 17), entry('b', 2, 12), entry('c', 3, 9), entry('d', 4, 4), entry('e', 5, 1)],
    };
    expect(toSbLastCompleted(g, r).podium.map((p) => p.teamId)).toEqual(['a', 'b', 'c']);
  });

  it('keeps every team tied for a podium place', () => {
    const r: GameRankingResult = {
      gameId: 'cc', isProvisional: false,
      rankings: [entry('a', 1, 17), entry('b', 2, 12), entry('c', 2, 12), entry('d', 4, 4)],
    };
    expect(toSbLastCompleted(g, r).podium.map((p) => [p.teamId, p.place])).toEqual([['a', 1], ['b', 2], ['c', 2]]);
  });

  it('exposes only the fields the TV needs (no placement points)', () => {
    const r: GameRankingResult = { gameId: 'cc', isProvisional: false, rankings: [entry('a', 1, 17)] };
    expect(toSbLastCompleted(g, r).podium[0]).toEqual({ teamId: 'a', combinedScore: 17, place: 1, isProvisional: false });
  });
});

describe('fullResultRows', () => {
  const res = (teamId: string, place: number) => ({ teamId, combinedScore: 10, place, placementPoints: 30, isProvisional: false });

  it('ranked couples first in result order, then unscored couples in team order', () => {
    const rows = fullResultRows([res('c', 1), res('a', 2)], ['a', 'b', 'c', 'd']);
    expect(rows.map((r) => [r.teamId, r.result?.place ?? null])).toEqual([['c', 1], ['a', 2], ['b', null], ['d', null]]);
  });

  it('lists every couple as unscored when nobody scored', () => {
    expect(fullResultRows([], ['a', 'b']).map((r) => r.result)).toEqual([null, null]);
  });
});
