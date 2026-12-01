import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from '@/db/schema';
import { resolveDatabaseUrl } from '@/lib/db-url';

const connectionString = resolveDatabaseUrl();

// Singleton connection — prevents connection pool exhaustion in Next.js dev (hot reload)
const globalForDb = globalThis as unknown as { _pgClient?: ReturnType<typeof postgres> };
if (!globalForDb._pgClient) {
  // idle_timeout (seconds): close a quiet connection ourselves. postgres-js keeps
  // them open forever by default, and one dropped at the far end stalls the next
  // query for a minute before failing with ECONNRESET.
  globalForDb._pgClient = postgres(connectionString, { max: 10, idle_timeout: 20 });
}

export const db = drizzle(globalForDb._pgClient, { schema });
