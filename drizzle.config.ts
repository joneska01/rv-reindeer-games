import type { Config } from 'drizzle-kit';
import { config } from 'dotenv';
import { resolveDatabaseUrl } from './lib/db-url';

// Standalone CLI (not Next.js). By default it loads .env.local (the dev DB),
// falling back to .env. `npm run db:migrate:prod` sets DB_ENV_FILE to
// .env.production.local so production is only ever migrated on purpose.
if (process.env.DB_ENV_FILE) {
  config({ path: process.env.DB_ENV_FILE });
} else {
  config({ path: '.env.local' });
  config();
}

export default {
  schema: './db/schema.ts',
  out: './db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: resolveDatabaseUrl(),
  },
} satisfies Config;
