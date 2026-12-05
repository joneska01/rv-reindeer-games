import type { Game, CostumeVote, Score } from '@/db/schema';
import type { GameRankingResult } from '@/lib/scoring';
import type { SbActiveGame } from '@/lib/scoreboard';

/**
 * Shapes the live game for the public TV payload. Pure (no DB), so the rule that
 * matters is unit tested: while costume voting is open the running tally is
 * withheld *here, on the server*. Hiding it only in the UI would still leak it
 * to anyone who opens /api/scoreboard on their phone mid-vote.
 *
 * "Open" mirrors `getVotingState` / `openVotingGame`: a voting game that is not
 * complete, in an edition that is not locked.
 *
 * Manual games in progress are withheld the same way: the room sees only who has
 * turned in a score (`progress`, rounds done per couple, in team order), never
 * the scores. The reveal is the host marking the game Done.
 */
export function toSbActiveGame(
  game: Game,
  result: GameRankingResult,
  votes: Pick<CostumeVote, 'votingTeamId'>[],
  locked: boolean,
  teamIds: string[],
  scores: Pick<Score, 'gameId' | 'teamId'>[],
): SbActiveGame {
  const isVoting = game.scoreSource === 'voting';
  const votingOpen = isVoting && !locked && !game.isComplete;
  const scoresHidden = !isVoting && !game.isComplete;

  return {
    id: game.id,
    name: game.name,
    scoreUnit: game.scoreUnit,
    scoreType: game.scoreType,
    scoreSource: game.scoreSource,
    numRounds: game.numRounds,
    isProvisional: result.isProvisional,
    votingOpen,
    progress: isVoting
      ? []
      : teamIds.map((teamId) => ({
          teamId,
          roundsDone: scores.filter((s) => s.gameId === game.id && s.teamId === teamId).length,
        })),
    rankings: votingOpen || scoresHidden
      ? []
      : result.rankings.map((r) => ({
          teamId: r.teamId,
          combinedScore: r.combinedScore,
          place: r.place,
          isProvisional: r.isProvisional,
        })),
    votedTeamIds: isVoting ? [...new Set(votes.map((v) => v.votingTeamId))] : [],
  };
}
