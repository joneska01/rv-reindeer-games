/**
 * The costume-results email the host gets when a voting game is marked Done:
 * a read-off card for announcing the winners while the TV shows the curtain.
 *
 * Pure: takes plain rows, returns subject + HTML + text. Team names are typed
 * by the host, so they are HTML-escaped.
 */

export interface CostumeEmailRow {
  place: number;
  teamName: string;
  votePoints: number;
}

export interface CostumeEmailInput {
  eventName: string;
  isTest: boolean;
  gameName: string;
  rows: CostumeEmailRow[]; // ranked teams, best first (teams with no votes are absent)
  ballotsIn: number;
  totalVoters: number;
}

export interface Email {
  subject: string;
  html: string;
  text: string;
}

export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildCostumeResultsEmail(input: CostumeEmailInput): Email {
  const { eventName, isTest, gameName, rows, ballotsIn, totalVoters } = input;

  // Tied teams share a place; label them so the host announces a tie.
  const placeCounts = new Map<number, number>();
  for (const r of rows) placeCounts.set(r.place, (placeCounts.get(r.place) ?? 0) + 1);
  const label = (place: number) => `${ordinal(place)}${(placeCounts.get(place) ?? 0) > 1 ? ' (tie)' : ''}`;
  const pts = (n: number) => `${n} pt${n === 1 ? '' : 's'}`;

  const subject = `${isTest ? '[TEST] ' : ''}${gameName} results — ${eventName}`;
  const ballots = `Ballots in: ${ballotsIn} of ${totalVoters}`;

  const textLines =
    rows.length === 0
      ? ['No votes were cast.']
      : rows.map((r) => `${label(r.place)}  ${r.teamName} — ${pts(r.votePoints)}`);
  const text = [`${gameName} — ${eventName} results`, ballots, '', ...textLines].join('\n');

  const body =
    rows.length === 0
      ? '<p>No votes were cast.</p>'
      : `<table cellpadding="6" style="border-collapse:collapse;font-size:16px">${rows
          .map(
            (r) =>
              `<tr><td style="font-weight:bold">${label(r.place)}</td><td>${escapeHtml(
                r.teamName,
              )}</td><td style="text-align:right">${pts(r.votePoints)}</td></tr>`,
          )
          .join('')}</table>`;
  const html = `<div style="font-family:Georgia,serif;color:#222">${
    isTest ? '<p style="color:#b45309;font-weight:bold">TEST EDITION</p>' : ''
  }<h2 style="margin:0 0 4px">${escapeHtml(gameName)} — ${escapeHtml(eventName)}</h2><p style="margin:0 0 16px;color:#555">${ballots}</p>${body}</div>`;

  return { subject, html, text };
}
