import 'server-only';
import type { Game, Year } from '@/db/schema';
import { getLiveData } from '@/lib/live';
import { computeGameRankings } from '@/lib/scoring';
import { buildCostumeResultsEmail, type Email } from '@/lib/costume-email';

/**
 * Email the host via Resend's REST API (one call, so no SDK). Sends from
 * Resend's shared `onboarding@resend.dev` sender, which may only deliver to the
 * Resend account's own address: that is RESULTS_EMAIL_TO.
 *
 * Unconfigured (no RESEND_API_KEY / RESULTS_EMAIL_TO) it logs and skips, so
 * local dev and tests work without a key. Never logs the key.
 */
export async function sendHostEmail(email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.RESULTS_EMAIL_TO;
  if (!key || !to) {
    console.warn(`[email] RESEND_API_KEY or RESULTS_EMAIL_TO not set; skipped "${email.subject}"`);
    return;
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: 'RV Reindeer Games <onboarding@resend.dev>',
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  console.info(`[email] sent "${email.subject}"`);
}

/** Rank a finished voting game with the scoring engine and email the results. */
export async function emailCostumeResults(game: Game, year: Year): Promise<void> {
  const data = await getLiveData(year.id);
  const { rankings } = computeGameRankings(game, data.scores, data.votes, data.teams);
  const nameOf = new Map(data.teams.map((t) => [t.id, t.name]));

  await sendHostEmail(
    buildCostumeResultsEmail({
      eventName: year.name,
      isTest: year.isTest,
      gameName: game.name,
      rows: rankings.map((r) => ({
        place: r.place,
        teamName: nameOf.get(r.teamId) ?? 'Unknown couple',
        votePoints: r.combinedScore,
      })),
      ballotsIn: new Set(data.votes.map((v) => v.votingTeamId)).size,
      totalVoters: data.teams.length,
    }),
  );
}
