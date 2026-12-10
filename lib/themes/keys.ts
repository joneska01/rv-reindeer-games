/**
 * The theme keys an event can be given. Client-safe (no DB, no server-only),
 * so admin forms can list them. Phase 2 grows this into the full theme registry
 * (colors, copy, decorations); the stored key on each event stays the same.
 *
 * The DB column is plain text, not a pg enum, so adding a theme is a code-only
 * change. Anything read back from the DB goes through `resolveThemeKey`.
 */
export const THEME_KEYS = ['christmas-after-hours'] as const;

export type ThemeKey = (typeof THEME_KEYS)[number];

export const DEFAULT_THEME: ThemeKey = 'christmas-after-hours';

export const THEME_LABELS: Record<ThemeKey, string> = {
  'christmas-after-hours': 'Christmas · After Hours',
};

const warned = new Set<string>();

/** A stored theme key, or the default if it's missing or no longer exists. Never throws. */
export function resolveThemeKey(raw: string | null | undefined): ThemeKey {
  if (raw && (THEME_KEYS as readonly string[]).includes(raw)) return raw as ThemeKey;
  if (raw && !warned.has(raw)) {
    warned.add(raw);
    console.warn(`[themes] Unknown theme "${raw}"; using "${DEFAULT_THEME}".`);
  }
  return DEFAULT_THEME;
}
