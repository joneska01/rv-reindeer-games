import { adminRoute } from '@/lib/admin-route';
import { ok, parseBody } from '@/lib/api';
import { db } from '@/lib/db';
import { years, teams } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createYearSchema } from '@/lib/schemas';

export const POST = adminRoute(async (req) => {
  const parsed = await parseBody(req, createYearSchema);
  if (parsed.response) return parsed.response;
  const { name, year, theme, isTest, copyTeamsFromYearId } = parsed.data;

  // Several events can share a year, so there's no duplicate-year check.
  const [created] = await db.insert(years).values({ name, year, theme, isTest }).returning();

  if (copyTeamsFromYearId) {
    const source = await db
      .select({ name: teams.name, displayColor: teams.displayColor })
      .from(teams)
      .where(eq(teams.yearId, copyTeamsFromYearId));
    if (source.length > 0) {
      await db.insert(teams).values(
        source.map((t) => ({ yearId: created.id, name: t.name, displayColor: t.displayColor })),
      );
    }
  }

  return ok(created, 201);
});
