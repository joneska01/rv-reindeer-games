import { describe, it, expect } from 'vitest';
import type { Game, Score, Team, PartyFoul } from '@/db/schema';
import { HISTORICAL_YEARS, type HistoricalYear } from '@/lib/historical';
import { fromFixture, fromLiveEvent, buildHall, type HallEntry } from '@/lib/hall-of-records';

// ── Factories (minimal rows the engine needs) ───────────────────────────────

let n = 0;
const team = (name: string, color = '#ffffff'): Team => ({
  id: name, yearId: 'y', name, displayColor: color, createdAt: new Date(),
});
const game = (id: string, over: Partial<Game> = {}): Game => ({
  id, yearId: 'y', libraryGameId: null, name: id, instructions: '', scoringDescription: '',
  scoreType: 'high_wins', scoreSource: 'manual', scoreUnit: 'points', numRounds: 1,
  roundCombineMethod: 'sum', sortOrder: 0, isComplete: true, completedAt: new Date(),
  createdAt: new Date(), ...over,
});
const score = (gameId: string, teamId: string, raw: number): Score => ({
  id: `s${n++}`, gameId, teamId, round: 1, rawScore: String(raw),
  createdAt: new Date(), updatedAt: new Date(),
});
const foul = (teamId: string): PartyFoul => ({
  id: `f${n++}`, teamId, yearId: 'y', description: null, assessedAt: new Date(),
});

const event = { id: 'evt-2026', year: 2026 };

describe('fromLiveEvent', () => {
  it('ranks a finished event with the live engine, best first', () => {
    const teams = [team('Ames'), team('Bells', '#123456'), team('Carols')];
    const games = [game('g1'), game('g2')];
    const scores = [
      score('g1', 'Ames', 5), score('g1', 'Bells', 9), score('g1', 'Carols', 1),
      score('g2', 'Ames', 3), score('g2', 'Bells', 8), score('g2', 'Carols', 2),
    ];
    const entry = fromLiveEvent(event, { teams, games, scores, votes: [], fouls: [] });

    expect(entry.key).toBe('evt-2026');
    expect(entry.year).toBe(2026);
    expect(entry.teams).toEqual([
      { name: 'Bells', color: '#123456', total: 60, rank: 1 },
      { name: 'Ames', color: '#ffffff', total: 56, rank: 2 },
      { name: 'Carols', color: '#ffffff', total: 52, rank: 3 },
    ]);
  });

  it('takes a point off per party foul', () => {
    const teams = [team('Ames'), team('Bells')];
    const games = [game('g1')];
    const scores = [score('g1', 'Ames', 5), score('g1', 'Bells', 9)];
    const entry = fromLiveEvent(event, {
      teams, games, scores, votes: [], fouls: [foul('Bells'), foul('Bells')],
    });
    expect(entry.teams.find((t) => t.name === 'Bells')?.total).toBe(28);
  });

  it('counts only completed games as scored', () => {
    const teams = [team('Ames'), team('Bells')];
    const games = [game('g1'), game('g2', { isComplete: false, completedAt: null })];
    const scores = [score('g1', 'Ames', 5), score('g1', 'Bells', 9)];
    expect(fromLiveEvent(event, { teams, games, scores, votes: [], fouls: [] }).gamesScored).toBe(1);
  });

  it('shows a tie nobody could break as a shared place', () => {
    const teams = [team('Ames'), team('Bells')];
    const games = [game('g1')];
    const scores = [score('g1', 'Ames', 5), score('g1', 'Bells', 5)];
    const entry = fromLiveEvent(event, { teams, games, scores, votes: [], fouls: [] });
    expect(entry.teams.map((t) => t.rank)).toEqual([1, 1]);
  });
});

describe('fromFixture', () => {
  it('keeps the museum totals and ranks verbatim', () => {
    const fixture = HISTORICAL_YEARS[0] as HistoricalYear;
    const entry = fromFixture(fixture);
    expect(entry.key).toBe(`fixture-${fixture.year}`);
    expect(entry.gamesScored).toBe(fixture.games.filter((g) => g.counted).length);
    expect(entry.teams[0].rank).toBe(1);
    expect(entry.teams.map((t) => t.total)).toEqual(
      [...fixture.teams].sort((a, b) => a.final_rank - b.final_rank).map((t) => t.final_total),
    );
  });
});

describe('buildHall', () => {
  const live = (key: string, year: number): HallEntry => ({ key, year, notes: '', gamesScored: 1, teams: [] });

  it('merges museum years and live events, newest first, without test years', () => {
    const testFixture = { ...HISTORICAL_YEARS[0], year: 9999, is_test: true } as HistoricalYear;
    const hall = buildHall([...HISTORICAL_YEARS, testFixture], [live('evt-2026', 2026)]);
    expect(hall.map((e) => e.year)).toEqual([2026, 2025, 2024, 2023]);
  });
});
