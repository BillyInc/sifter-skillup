import { AccessibilityInfo, Platform, findNodeHandle } from "react-native";

/** The person asked their device for less movement. Read when needed: it can change while a page is open. */
const prefersLessMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

/** Where the part of the page that scrolls begins: below the header, which stays. */
function startOfPage(el: HTMLElement): number {
  for (let box = el.parentElement; box; box = box.parentElement) {
    if (box.scrollHeight > box.clientHeight && /auto|scroll/.test(window.getComputedStyle(box).overflowY)) return Math.max(0, box.getBoundingClientRect().top);
  }
  return 0;
}

/**
 * Web only: scroll the page to an answer that opened out of sight. An answer that
 * already starts in the upper half stays where it is. Movement is smooth unless
 * the person asked for less of it. `always`: also when it is in the upper half
 * now, because an earlier movement can still be carrying it away.
 */
export function bringIntoView(node: unknown, always = false): void {
  if (Platform.OS !== "web" || !node) return;
  const el = node as HTMLElement;
  if (!always && el.getClientRects().length) {
    const { top } = el.getBoundingClientRect();
    if (top >= startOfPage(el) && top < window.innerHeight / 2) return;
  }
  if (!el.style.scrollMarginTop) el.style.scrollMarginTop = "12px"; // not tight against the header
  el.scrollIntoView?.({ behavior: prefersLessMotion() ? "auto" : "smooth", block: "start" });
}

/** Give an answer the keyboard (web) or screen-reader (native) focus, then bring it into view. */
export function showAnswer(node: unknown, scrollTo: unknown = node): void {
  if (!node) return;
  if (Platform.OS === "web") {
    (node as HTMLElement).focus?.({ preventScroll: true });
    bringIntoView(scrollTo);
    return;
  }
  try {
    const handle = findNodeHandle(node as never);
    if (handle != null) void AccessibilityInfo.setAccessibilityFocus(handle);
  } catch {
    // Focus is a help, never a reason to fail.
  }
}
