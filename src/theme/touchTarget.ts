/**
 * Minimum tappable edge, in px. 44 is Apple's HIG figure; Material asks for 48
 * and WCAG 2.5.5 (AAA) also says 44. Lives in the theme so controls can
 * reference the same number without importing the component library
 * (re-exported from `components/ui`).
 */
export const TOUCH_TARGET_MIN = 44;
