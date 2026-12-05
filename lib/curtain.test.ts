import { describe, it, expect } from 'vitest';
import { dropsCurtain } from './curtain';

const g = (id: string, isComplete: boolean) => ({ id, isComplete });

describe('dropsCurtain', () => {
  it('drops when Done finishes the last open game', () => {
    expect(dropsCurtain([g('a', true), g('b', true), g('costume', false)], 'costume')).toBe(true);
  });

  it('drops for whichever game is last, not just the costume contest', () => {
    expect(dropsCurtain([g('a', true), g('b', false), g('c', true)], 'b')).toBe(true);
  });

  it('drops for a one-game edition', () => {
    expect(dropsCurtain([g('only', false)], 'only')).toBe(true);
  });

  it('stays up while other games are still open', () => {
    expect(dropsCurtain([g('a', false), g('b', false), g('c', true)], 'a')).toBe(false);
  });

  it('stays up when Done is re-clicked on an already finished game', () => {
    expect(dropsCurtain([g('a', true), g('b', true)], 'b')).toBe(false);
  });

  it('stays up for a game not in this edition', () => {
    expect(dropsCurtain([g('a', true)], 'stranger')).toBe(false);
  });
});
