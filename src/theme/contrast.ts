/**
 * WCAG 2.x contrast helpers. Pure functions with no theme or platform imports,
 * so components and tests can both use them.
 */

/** WCAG 1.4.3 (AA) minimum for normal-size text. */
export const AA_NORMAL_TEXT = 4.5;

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of an opaque `#rgb` or `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const raw = hex.trim().replace(/^#/, "");
  const full = raw.length === 3 ? raw.replace(/(.)/g, "$1$1") : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`contrast: expected an opaque #rgb or #rrggbb colour, got "${hex}"`);
  }
  const n = parseInt(full, 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

/** WCAG contrast ratio between two opaque colours, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/**
 * The label colour to put on `background`. `preferred` is kept whenever it
 * already meets AA for normal text, so existing designs do not change; only
 * when it fails does the higher-contrast of the two candidates win. A
 * background that is not an opaque hex colour cannot be measured, so the
 * preferred colour is returned unchanged.
 */
export function readableOn(background: string, preferred: string, alternative: string): string {
  try {
    if (contrastRatio(preferred, background) >= AA_NORMAL_TEXT) return preferred;
    return contrastRatio(alternative, background) > contrastRatio(preferred, background) ? alternative : preferred;
  } catch {
    return preferred;
  }
}
