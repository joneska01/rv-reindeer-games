import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { resolveDatabaseUrl, toPooledUrl } from '@/lib/db-url';

// Through Prisma's pooler (see toPooledUrl); drizzle-kit migrations stay direct.
const connectionString = toPooledUrl(resolveDatabaseUrl());

// Singleton connection — prevents connection pool exhaustion in Next.js dev (hot reload)
const globalForDb = globalThis as unknown as { _pgClient?: ReturnType<typeof postgres> };
if (!globalForDb._pgClient) {
  // idle_timeout (seconds): close a quiet connection ourselves. postgres-js keeps
  // them open forever by default, and one dropped at the far end stalls the next
  // query for a minute before failing with ECONNRESET.
  //
  // max: 3, not 10. On Vercel an instance is frozen between requests, so the
  // idle_timeout timer can't fire and the instance keeps every connection it
  // opened (we saw 20 idle for 7+ minutes). The database role allows only 45, so
  // a handful of instances (several deploys, or a busy party night) holding 10
  // each ran out: "too many connections for role". The pooler (500) is the real
  // fix; three each stays as a second guard, and a page's parallel queries just
  // take turns.
  //
  // prepare: false — the pooler runs PgBouncer in transaction mode, where a
  // named prepared statement made on one server connection doesn't exist on
  // the next ("prepared statement … does not exist").
  globalForDb._pgClient = postgres(connectionString, { max: 3, idle_timeout: 20, prepare: false });
}

export const db = drizzle(globalForDb._pgClient, { schema });
