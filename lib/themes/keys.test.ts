import { describe, it, expect } from 'vitest';
import { THEME_KEYS, THEME_LABELS, DEFAULT_THEME, resolveThemeKey } from '@/lib/themes/keys';

describe('resolveThemeKey', () => {
  it('passes a registered key through', () => {
    expect(resolveThemeKey('christmas-after-hours')).toBe('christmas-after-hours');
  });

  it('falls back to the default for a key the code no longer knows', () => {
    expect(resolveThemeKey('retired-theme')).toBe(DEFAULT_THEME);
  });

  it('falls back to the default when there is no key', () => {
    expect(resolveThemeKey(null)).toBe(DEFAULT_THEME);
  });
});

describe('THEME_LABELS', () => {
  it('labels every theme for the picker', () => {
    expect(THEME_KEYS.every((k) => THEME_LABELS[k].length > 0)).toBe(true);
  });
});
