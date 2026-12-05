/**
 * Resolve the Postgres connection string.
 *
 * Normally this is `DATABASE_URL`. But `vercel env pull` in *repo-link* mode
 * prefixes variables with the project name (e.g. `rv_reindeer_games_DATABASE_URL`),
 * so we fall back to any `*_DATABASE_URL` / `*_POSTGRES_URL` key. In production
 * the unprefixed `DATABASE_URL` is set, so the fallback is a local-dev convenience.
 */
export function resolveDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const keys = Object.keys(process.env);
  const fallback =
    keys.find((k) => /_DATABASE_URL$/i.test(k) && !/PRISMA/i.test(k)) ??
    keys.find((k) => /_POSTGRES_URL$/i.test(k) && !/PRISMA/i.test(k));

  if (fallback && process.env[fallback]) return process.env[fallback]!;

  throw new Error(
    'DATABASE_URL is not set (and no *_DATABASE_URL / *_POSTGRES_URL fallback found). ' +
      'Run `vercel env pull .env.local` after connecting Prisma Postgres.',
  );
}

/** Prisma Postgres's direct and pooled hosts (same port, user and password). */
const PRISMA_DIRECT_HOST = 'db.prisma.io';
const PRISMA_POOLED_HOST = 'pooled.db.prisma.io';

/**
 * App traffic goes through Prisma's PgBouncer pooler (transaction mode), not
 * the direct host. The direct host allows only 45 connections per database,
 * and frozen Vercel instances keep theirs open, so a busy night ran out ("too
 * many connections"). The pooler accepts 500 and shares a few real
 * connections. Migrations (drizzle-kit) keep the direct URL. Any other host
 * (e.g. a local Postgres) is returned unchanged.
 */
export function toPooledUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.hostname !== PRISMA_DIRECT_HOST) return url;
  parsed.hostname = PRISMA_POOLED_HOST;
  return parsed.toString();
}
