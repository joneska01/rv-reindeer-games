import { describe, it, expect } from 'vitest';
import { buildCostumeResultsEmail, ordinal, type CostumeEmailInput } from './costume-email';

const base: CostumeEmailInput = {
  eventName: 'Reindeer Games 2026',
  isTest: false,
  gameName: 'Costume Contest',
  rows: [
    { place: 1, teamName: 'The Smiths', votePoints: 37 },
    { place: 2, teamName: 'The Lees', votePoints: 22 },
    { place: 2, teamName: 'The Parks', votePoints: 22 },
    { place: 4, teamName: 'The Kims', votePoints: 1 },
  ],
  ballotsIn: 12,
  totalVoters: 14,
};

describe('ordinal', () => {
  it.each([
    [1, '1st'], [2, '2nd'], [3, '3rd'], [4, '4th'],
    [11, '11th'], [12, '12th'], [13, '13th'], [21, '21st'], [22, '22nd'],
  ])('%i → %s', (n, s) => expect(ordinal(n)).toBe(s));
});

describe('buildCostumeResultsEmail', () => {
  it('lists every ranked couple in order, marking ties', () => {
    const { subject, text } = buildCostumeResultsEmail(base);
    expect(subject).toBe('Costume Contest results — Reindeer Games 2026');
    expect(text).toBe(
      [
        'Costume Contest — Reindeer Games 2026 results',
        'Ballots in: 12 of 14',
        '',
        '1st  The Smiths — 37 pts',
        '2nd (tie)  The Lees — 22 pts',
        '2nd (tie)  The Parks — 22 pts',
        '4th  The Kims — 1 pt',
      ].join('\n'),
    );
  });

  it('flags a test edition in the subject and body', () => {
    const { subject, html } = buildCostumeResultsEmail({ ...base, isTest: true });
    expect(subject).toBe('[TEST] Costume Contest results — Reindeer Games 2026');
    expect(html).toContain('TEST EDITION');
  });

  it('escapes host-typed names in the HTML', () => {
    const { html } = buildCostumeResultsEmail({
      ...base,
      rows: [{ place: 1, teamName: 'Tom & <Jerry>', votePoints: 10 }],
    });
    expect(html).toContain('Tom &amp; &lt;Jerry&gt;');
    expect(html).not.toContain('<Jerry>');
  });

  it('escapes a host-typed event name in the HTML', () => {
    const { html } = buildCostumeResultsEmail({ ...base, eventName: 'Fun & <Games>' });
    expect(html).toContain('Fun &amp; &lt;Games&gt;');
  });

  it('says so when nobody voted', () => {
    const { text, html } = buildCostumeResultsEmail({ ...base, rows: [], ballotsIn: 0 });
    expect(text).toContain('No votes were cast.');
    expect(html).toContain('No votes were cast.');
  });
});
