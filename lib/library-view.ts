/**
 * What the Library screen does with a game's data: the editable draft behind the
 * New/Edit form and the read-only list behind View. Pure — unit-tested.
 */
import type { LibraryGameVM } from '@/lib/view-models';

/** The fields the library form edits — the same ones the library API accepts. */
export type LibraryDraft = Omit<LibraryGameVM, 'id'>;

export const EMPTY_LIBRARY_DRAFT: LibraryDraft = {
  name: '',
  scoreType: 'high_wins',
  scoreSource: 'manual',
  scoreUnit: 'points',
  defaultNumRounds: 1,
  supplies: '',
  notes: '',
};

export function libraryDraftOf({ id: _id, ...draft }: LibraryGameVM): LibraryDraft {
  void _id;
  return draft;
}

const orDash = (text: string) => (text.trim() ? text : '—');

/** Label/value rows for View. Reads the stored fields directly (not the form's
 *  Count/Timing shorthand), so a "lowest wins, counted in rolos" game reads true. */
export function libraryGameDetails(game: LibraryGameVM): { label: string; value: string }[] {
  return [
    {
      label: 'Scores',
      value: game.scoreSource === 'voting' ? 'Costume ballot (guests vote)' : 'Entered by the host',
    },
    { label: 'Winner', value: game.scoreType === 'low_wins' ? 'Lowest score' : 'Highest score' },
    { label: 'Unit', value: game.scoreUnit },
    { label: 'Rounds', value: game.defaultNumRounds === 1 ? '1 round' : `${game.defaultNumRounds} rounds` },
    { label: 'Supplies', value: orDash(game.supplies) },
    { label: 'Host notes', value: orDash(game.notes) },
  ];
}
