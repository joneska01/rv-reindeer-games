# Deploying RV Reindeer Games to Vercel

A start-to-finish checklist for shipping to production. You've done Vercel before
(boredom-buster), but this one has a database and secrets, so a few extra steps.

## What you're deploying

Next.js 16 app on Vercel, backed by your **Prisma Postgres** database (provisioned
through the Vercel Marketplace in an earlier session). There are **two** databases (since Dec 2026):

| Database (Vercel Storage) | Connected to | Env var names |
|---|---|---|
| `prisma-postgres-champagne-house` (**live**) | Production only | `rv_reindeer_games_DATABASE_URL` … |
| `rv-reindeer-games-dev` | Preview + Development | `DEV_DATABASE_URL` … |

`lib/db-url.ts` finds whichever `*_DATABASE_URL` the environment has, so no code
cares which one it is. Your laptop's `.env.local` holds the `DEV_` values, PR preview
sites use the dev DB too, and test events on the live site are still the way to
rehearse on the real TV and phones.

### Migrations: dev first, production on purpose

```bash
npm run db:generate        # after editing db/schema.ts
npm run db:migrate         # applies to the DEV database (.env.local)
npm run db:migrate:prod    # applies to PRODUCTION; asks you to type "prod"
```

`db:migrate:prod` reads `.env.production.local` (git-ignored). Create or refresh it with:

```bash
vercel env pull .env.production.local --environment=production
```

Run it before/at merge. Old deployed code ignores new columns, so applying early is safe.
Take a backup of the live DB first, saved outside the repo (e.g. `~/Backups/rv-reindeer-games/`). `PROD_URL` is the `rv_reindeer_games_DATABASE_URL` value in `.env.production.local`; Claude can run this without printing it:

```bash
/opt/homebrew/opt/libpq/bin/pg_dump --format=custom --no-owner --dbname "$PROD_URL" --file prod-before-<migration>.dump
```

> ⚠️ Never run plain `vercel env pull .env.local`: Development has no `SESSION_SECRET`,
> so it would wipe yours. To refresh the `DEV_` lines, pull to a temp file and copy
> only those lines over.

### Refreshing dev data from production

The dev DB was seeded with a one-time copy of production (Dec 9, 2026; production
opened read-only). To refresh it later: empty the dev tables (or recreate the dev
DB), run `npm run db:migrate`, then copy again. Use the newer tools from `libpq` (installed Dec 9, 2026, not on PATH, so call them by full path), e.g. `/opt/homebrew/opt/libpq/bin/pg_dump`. The plain `pg_dump` on PATH is v14 and refuses the v17 server.

---

## 1. Confirm the production build is clean (already done ✅)

```bash
npm run build
```

This was run and passed — all 23 routes compiled. Re-run it any time you've made
changes you want to sanity-check before pushing.

> Heads up: `npm run build` writes to `.next`, the same folder `npm run dev` uses.
> If your dev server is running, stop it first, then restart `npm run dev` after.

## 2. Get the code onto `main`

All the work so far is on the `feature/phase-1-foundation-scoring` branch. Vercel
deploys your **Production branch** (usually `main`) to the production URL. So:

```bash
git checkout main
git merge feature/phase-1-foundation-scoring
git push origin main
```

(Or open a PR from the feature branch into `main` on GitHub and merge it there —
same result, with a nice diff to review. Say the word and I'll do the merge/PR.)

## 3. Set the environment variables in Vercel

Vercel dashboard → your project → **Settings → Environment Variables**. Add these
to the **Production** environment (and Preview, if you want preview deploys to work):

| Variable | Value | Notes |
|---|---|---|
| `ADMIN_PASSWORD` | *(pick a strong one)* | The single password for `/admin/login`. Share with co-hosts only. |
| `SESSION_SECRET` | *(generate — see below)* | Encrypts the login cookie. 32+ chars. |
| `DATABASE_URL` | *(likely already there)* | The Prisma Postgres integration usually injects this automatically. If you don't see it, copy the connection string from **Storage → your Prisma Postgres DB → Connect**. |
| `NEXT_PUBLIC_APP_NAME` | `RV Reindeer Games` | Optional — display name. |
| `NEXT_PUBLIC_POLL_INTERVAL_MS` | `8000` | Optional — scoreboard refresh (ms). |
| `NEXT_PUBLIC_VOTES_POLL_INTERVAL_MS` | `10000` | Optional — vote-booth refresh (ms). |

**Generate a SESSION_SECRET** (run locally, paste the output into Vercel — don't
commit it):

```bash
openssl rand -base64 32
```

> The app is resilient about the DB URL: if Vercel injects a prefixed name like
> `rv_reindeer_games_DATABASE_URL` instead of `DATABASE_URL`, the app auto-detects
> it (`lib/db-url.ts`). So either works.

## 4. Deploy

Pushing to `main` (step 2) triggers a production deploy automatically once the repo
is linked. Watch it in the Vercel dashboard → **Deployments**. If the build fails,
the log tells you which env var or route is unhappy.

(If you prefer the CLI: `vercel --prod` from the project root also works.)

## 5. Smoke-test production

Once it's live, open the production URL and check:

- [ ] Landing page loads, snow falls, links work.
- [ ] `/admin/login` accepts your `ADMIN_PASSWORD`.
- [ ] In the admin panel, create the **real 2026 edition** and set it active.
- [ ] Add your real teams + games (or copy teams from the test year).
- [ ] `/scoreboard` shows the standings; flip display modes from **Closing**.
- [ ] `/vote` opens when you set the Costume Contest active.
- [ ] `/history` shows 2023–2025 plus every finished (locked, non-test) event.

## 6. Before the actual party

- The `9999` test edition is just for rehearsal — it's hidden from `/history` and
  you can wipe it any time via **Setup → Edition 9999 → Rehearsal Reset**.
- Make sure the **real** edition (not the test one) is the **active** one, so
  `/scoreboard` and `/vote` point at the right event.
- Put the production URL on the TV/projector at `/scoreboard` and leave it — it
  polls every 8s and never needs navigating.

---

That's it. Holler if any build log or env step looks off and I'll dig in.
