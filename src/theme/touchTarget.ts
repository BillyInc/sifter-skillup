/**
 * Minimum tappable edge, in px. 44 is Apple's HIG figure; Material asks for 48
 * and WCAG 2.5.5 (AAA) also says 44. Lives in the theme so controls can
 * reference the same number without importing the component library
 * (re-exported from `components/ui`).
 */
export const TOUCH_TARGET_MIN = 44;

/** Smallest text size, in px, for text a learner has to read. `FontSize.xs` (9) and `sm` (11) are below it. */
export const TEXT_MIN = 12;

/**
 * Height for a control that may stay compact on a mouse-driven desktop layout:
 * `dense` there, the full touch minimum on phones, tablets and native. This is
 * real box size because react-native-web does not extend the DOM box for `hitSlop`.
 */
export function controlMinHeight(dense: number, layout: { isWeb: boolean; isDesktop: boolean }): number {
  return layout.isWeb && layout.isDesktop ? dense : TOUCH_TARGET_MIN;
}
