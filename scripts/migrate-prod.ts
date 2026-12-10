/**
 * Apply pending migrations to the PRODUCTION database, on purpose.
 *
 * Local dev and Vercel Preview use the dev database (`npm run db:migrate`).
 * Production is only touched here: this reads the git-ignored
 * .env.production.local, shows which database it's about to change, and
 * waits for you to type "prod".
 *
 * Setup (once, and again whenever production env vars change):
 *   vercel env pull .env.production.local --environment=production
 * Run:
 *   npm run db:migrate:prod
 */
import { config } from 'dotenv';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { resolveDatabaseUrl } from '../lib/db-url';

const ENV_FILE = '.env.production.local';

async function main() {
  if (!existsSync(ENV_FILE)) {
    console.error(`Missing ${ENV_FILE}. Pull it first:\n  vercel env pull ${ENV_FILE} --environment=production`);
    process.exit(1);
  }

  // Only the production file decides: drop any DB URL inherited from the shell.
  for (const key of Object.keys(process.env)) {
    if (/(DATABASE|POSTGRES)_URL$/i.test(key)) delete process.env[key];
  }
  config({ path: ENV_FILE });

  const url = new URL(resolveDatabaseUrl());
  console.log('\nAbout to apply pending migrations to PRODUCTION.');
  console.log(`  host:          ${url.host}`);
  console.log(`  database user: ${url.username.slice(0, 6)}… (prod and dev differ here)\n`);

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Type "prod" to continue: ');
  rl.close();
  if (answer.trim() !== 'prod') {
    console.log('Cancelled. Nothing was changed.');
    process.exit(1);
  }

  const result = spawnSync('npx', ['drizzle-kit', 'migrate'], {
    stdio: 'inherit',
    env: { ...process.env, DB_ENV_FILE: ENV_FILE },
  });
  process.exit(result.status ?? 1);
}

main();
