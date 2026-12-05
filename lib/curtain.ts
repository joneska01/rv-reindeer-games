/**
 * Should marking this game Done drop the TV curtain?
 *
 * Yes when it finishes the edition's LAST open game: the standings would
 * otherwise update on the split scoreboard and reveal the overall winner before
 * the host runs the podium reveal. Only on the open → done transition, so
 * re-clicking Done on a finished game never yanks the TV back to the curtain.
 *
 * Pure: takes the edition's games as they are *before* the update.
 */
export function dropsCurtain(
  games: readonly { id: string; isComplete: boolean }[],
  completingGameId: string,
): boolean {
  const target = games.find((g) => g.id === completingGameId);
  if (!target || target.isComplete) return false;
  return games.every((g) => g.id === completingGameId || g.isComplete);
}
