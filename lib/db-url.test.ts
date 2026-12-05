import { describe, it, expect } from 'vitest';
import { toPooledUrl } from './db-url';

describe('toPooledUrl', () => {
  it('swaps the Prisma direct host for the pooled host, keeping everything else', () => {
    expect(toPooledUrl('postgres://user:p%40ss@db.prisma.io:5432/postgres?sslmode=require')).toBe(
      'postgres://user:p%40ss@pooled.db.prisma.io:5432/postgres?sslmode=require',
    );
  });

  it('leaves an already pooled URL alone', () => {
    const url = 'postgres://u:p@pooled.db.prisma.io:5432/postgres?sslmode=require';
    expect(toPooledUrl(url)).toBe(url);
  });

  it('leaves other hosts (local Postgres) alone', () => {
    const url = 'postgres://user:password@localhost:5432/rv_reindeer_games';
    expect(toPooledUrl(url)).toBe(url);
  });

  it('does not match look-alike hosts', () => {
    const url = 'postgres://u:p@notdb.prisma.io:5432/postgres';
    expect(toPooledUrl(url)).toBe(url);
  });

  it('returns an unparseable string unchanged', () => {
    expect(toPooledUrl('not a url')).toBe('not a url');
  });
});
