import { z } from 'zod';
import { adminRoute } from '@/lib/admin-route';
import { ok, parseBody } from '@/lib/api';
import { db } from '@/lib/db';
import { years, games } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { editableGame } from '@/lib/guards';
import { uuid } from '@/lib/schemas';
import { dropsCurtain } from '@/lib/curtain';

const schema = z.object({
  gameId: uuid,
  complete: z.boolean(),
});

/**
 * Mark a game complete (it then counts toward the overall leaderboard) or
 * reopen it. Completing the active game also clears the year's active slot,
 * so the right-hand "now playing" panel empties out.
 *
 * Completing the edition's LAST open game also drops the TV to the podium
 * curtain (drumroll), so the final standings aren't revealed on the split
 * scoreboard before the host's podium reveal. The edition stays unlocked, so a
 * score can still be fixed before Finish & Lock.
 */
export const POST = adminRoute(async (req) => {
  const parsed = await parseBody(req, schema);
  if (parsed.response) return parsed.response;
  const { gameId, complete } = parsed.data;

  const { year } = await editableGame(gameId);

  const updated = await db.transaction(async (tx) => {
    const yearGames = await tx
      .select({ id: games.id, isComplete: games.isComplete })
      .from(games)
      .where(eq(games.yearId, year.id));
    const curtain = complete && dropsCurtain(yearGames, gameId);

    const [row] = await tx
      .update(games)
      .set({ isComplete: complete, completedAt: complete ? new Date() : null })
      .where(eq(games.id, gameId))
      .returning();
    const yearChanges: Partial<typeof years.$inferInsert> = {};
    if (complete && year.activeGameId === gameId) yearChanges.activeGameId = null;
    if (curtain) {
      yearChanges.displayMode = 'podium';
      yearChanges.podiumState = 'hidden';
    }
    if (Object.keys(yearChanges).length > 0) {
      await tx.update(years).set(yearChanges).where(eq(years.id, year.id));
    }
    return row;
  });
  return ok(updated);
});
