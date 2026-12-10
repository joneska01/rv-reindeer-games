import { describe, it, expect } from 'vitest';
import {
  createGameSchema,
  patchGameSchema,
  createLibraryGameSchema,
  patchLibraryGameSchema,
  createTeamSchema,
  patchTeamSchema,
  patchYearSchema,
  createYearSchema,
} from '@/lib/schemas';

const uuid = '11111111-1111-4111-8111-111111111111';

describe('PATCH schemas never inject defaults', () => {
  // A rename must send ONLY the name — anything else would overwrite saved data.
  it('game', () => expect(patchGameSchema.parse({ name: 'Ring Toss' })).toEqual({ name: 'Ring Toss' }));
  it('library game', () =>
    expect(patchLibraryGameSchema.parse({ name: 'Ring Toss' })).toEqual({ name: 'Ring Toss' }));
  it('team', () => expect(patchTeamSchema.parse({})).toEqual({}));
  it('year', () => expect(patchYearSchema.parse({})).toEqual({}));
});

describe('CREATE schemas fill in defaults', () => {
  it('game: only name, yearId, scoring kind required', () => {
    const g = createGameSchema.parse({
      yearId: uuid,
      name: 'Ring Toss',
      scoreType: 'high_wins',
      scoreSource: 'manual',
    });
    expect(g).toMatchObject({
      instructions: '',
      scoringDescription: '',
      scoreUnit: 'points',
      numRounds: 1,
      roundCombineMethod: 'sum',
    });
  });
  it('game: scoring kind is required (no silent default)', () => {
    expect(createGameSchema.safeParse({ yearId: uuid, name: 'x' }).success).toBe(false);
  });
  it('library game: a bare name is enough', () => {
    expect(createLibraryGameSchema.parse({ name: 'Ring Toss' })).toMatchObject({
      scoreType: 'high_wins',
      scoreSource: 'manual',
      defaultNumRounds: 1,
      supplies: '',
      notes: '',
    });
  });
  it('team: color defaults, and a bad hex is rejected on create and patch', () => {
    expect(createTeamSchema.parse({ yearId: uuid, name: 'Murphys' }).displayColor).toBe('#C41E3A');
    expect(createTeamSchema.safeParse({ yearId: uuid, name: 'x', displayColor: 'red' }).success).toBe(false);
    expect(patchTeamSchema.safeParse({ displayColor: 'red' }).success).toBe(false);
  });
});

describe('enum values come from the database enums', () => {
  it('rejects an unknown scoring source', () => {
    expect(patchGameSchema.safeParse({ scoreSource: 'telepathy' }).success).toBe(false);
  });
  it('rejects an unknown display mode', () => {
    expect(patchYearSchema.safeParse({ displayMode: 'disco' }).success).toBe(false);
  });
});

describe('event schemas', () => {
  const base = { name: '  Reindeer Games 2027 ', year: 2027 };

  it('create: trims the name and fills in theme and test defaults', () => {
    expect(createYearSchema.parse(base)).toEqual({
      name: 'Reindeer Games 2027', year: 2027, theme: 'christmas-after-hours', isTest: false,
    });
  });

  it('create: rejects a blank name', () => {
    expect(createYearSchema.safeParse({ ...base, name: '   ' }).success).toBe(false);
  });

  it('create: allows 60 characters but not 61', () => {
    expect(createYearSchema.safeParse({ ...base, name: 'x'.repeat(60) }).success).toBe(true);
    expect(createYearSchema.safeParse({ ...base, name: 'x'.repeat(61) }).success).toBe(false);
  });

  it('create: rejects a theme that is not registered', () => {
    expect(createYearSchema.safeParse({ ...base, theme: 'summer-games' }).success).toBe(false);
  });

  it('create: rejects a year before 2000', () => {
    expect(createYearSchema.safeParse({ ...base, year: 1999 }).success).toBe(false);
  });

  it('patch: a rename sends only the name', () => {
    expect(patchYearSchema.parse({ name: 'Renamed' })).toEqual({ name: 'Renamed' });
  });

  it('patch: a theme change sends only the theme', () => {
    expect(patchYearSchema.parse({ theme: 'christmas-after-hours' })).toEqual({ theme: 'christmas-after-hours' });
  });
});
