import { describe, it, expect } from 'vitest';
import { EMPTY_LIBRARY_DRAFT, libraryDraftOf, libraryGameDetails } from '@/lib/library-view';
import { createLibraryGameSchema, patchLibraryGameSchema } from '@/lib/schemas';
import type { LibraryGameVM } from '@/lib/view-models';

const game: LibraryGameVM = {
  id: 'l1',
  name: 'Ring Toss',
  scoreType: 'high_wins',
  scoreSource: 'manual',
  scoreUnit: 'rings',
  defaultNumRounds: 2,
  supplies: 'Antler headband, rings',
  notes: 'Toss rings onto partner.',
};

const valueOf = (g: LibraryGameVM, label: string) =>
  libraryGameDetails(g).find((d) => d.label === label)?.value;

describe('libraryDraftOf', () => {
  it('copies every editable field and leaves the id behind', () => {
    const { id, ...rest } = game;
    expect(id).toBe('l1');
    expect(libraryDraftOf(game)).toEqual(rest);
  });

  it('is accepted by the PATCH schema with nothing dropped', () => {
    const draft = libraryDraftOf(game);
    expect(patchLibraryGameSchema.parse(draft)).toEqual(draft);
  });

  it('a blank draft becomes valid once it has a name', () => {
    expect(createLibraryGameSchema.safeParse({ ...EMPTY_LIBRARY_DRAFT, name: 'New' }).success).toBe(true);
  });
});

describe('libraryGameDetails', () => {
  it('lists every stored detail of a game, in reading order', () => {
    expect(libraryGameDetails(game)).toEqual([
      { label: 'Scores', value: 'Entered by the host' },
      { label: 'Winner', value: 'Highest score' },
      { label: 'Unit', value: 'rings' },
      { label: 'Rounds', value: '2 rounds' },
      { label: 'Supplies', value: 'Antler headband, rings' },
      { label: 'Host notes', value: 'Toss rings onto partner.' },
    ]);
  });

  it('says so when the lowest score wins, with a single round', () => {
    const timed = { ...game, scoreType: 'low_wins' as const, defaultNumRounds: 1 };
    expect(valueOf(timed, 'Winner')).toBe('Lowest score');
    expect(valueOf(timed, 'Rounds')).toBe('1 round');
  });

  it('names the costume ballot for a voting game', () => {
    expect(valueOf({ ...game, scoreSource: 'voting' }, 'Scores')).toBe('Costume ballot (guests vote)');
  });

  it('shows a dash for empty or whitespace-only text', () => {
    const bare = { ...game, supplies: '', notes: '   ' };
    expect(valueOf(bare, 'Supplies')).toBe('—');
    expect(valueOf(bare, 'Host notes')).toBe('—');
  });
});
