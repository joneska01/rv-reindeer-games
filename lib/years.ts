import 'server-only';
import { db } from '@/lib/db';
import { years, teams, games } from '@/db/schema';
import { eq, desc, countDistinct, and } from 'drizzle-orm';
import type { Year } from '@/db/schema';

export interface YearWithCounts extends Year {
  teamCount: number;
  gameCount: number;
}

/** All events, newest first (by year, then creation), with team & game counts for the admin list. */
export async function listYearsWithCounts(): Promise<YearWithCounts[]> {
  // Joins (not correlated `sql` subqueries): Drizzle leaves column names
  // unqualified in a single-table select, so a subquery's `"id"` would bind to
  // the inner table and every count would read 0. Distinct counts undo the
  // teams × games fan-out of the two joins.
  const rows = await db
    .select({
      year: years,
      teamCount: countDistinct(teams.id),
      gameCount: countDistinct(games.id),
    })
    .from(years)
    .leftJoin(teams, eq(teams.yearId, years.id))
    .leftJoin(games, eq(games.yearId, years.id))
    .groupBy(years.id)
    .orderBy(desc(years.year), desc(years.createdAt));
  return rows.map((r) => ({ ...r.year, teamCount: r.teamCount, gameCount: r.gameCount }));
}

export async function getActiveYear(): Promise<Year | null> {
  const [y] = await db.select().from(years).where(eq(years.isActive, true)).limit(1);
  return y ?? null;
}

export async function getYear(id: string): Promise<Year | null> {
  const [y] = await db.select().from(years).where(eq(years.id, id)).limit(1);
  return y ?? null;
}

/** Events that are over (locked) and real (not a test), newest first: the Hall of Records' live entries. */
export async function listFinishedEvents(): Promise<Year[]> {
  return db
    .select()
    .from(years)
    .where(and(eq(years.isLocked, true), eq(years.isTest, false)))
    .orderBy(desc(years.year), desc(years.createdAt));
}
