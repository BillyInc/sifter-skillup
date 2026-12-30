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

/** On screen, and starting in the upper half of the page. */
function startsInUpperHalf(el: HTMLElement): boolean {
  if (!el.getClientRects().length) return false;
  const { top } = el.getBoundingClientRect();
  return top >= startOfPage(el) && top < window.innerHeight / 2;
}

/** Web only: a person who reads the page would see this without scrolling. */
export const isInSight = (node: unknown): boolean => Platform.OS === "web" && Boolean(node) && startsInUpperHalf(node as HTMLElement);

/** How long a smooth movement of the page itself can last. */
const OWN_MOVEMENT_MS = 1000;
const SCROLL_KEYS = new Set([" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"]);

/**
 * Web only: whether the person scrolls after the page was moved for them. The
 * wheel, a finger and the keyboard count at once. Other scrolling, such as with
 * the scroll bar, counts once the page's own movement is over.
 */
export function watchScrolling(): { scrolled: () => boolean; stop: () => void } {
  if (Platform.OS !== "web") return { scrolled: () => false, stop: () => undefined };
  const start = Date.now();
  let scrolled = false;
  const byHand = (event: Event) => {
    if (event.type !== "keydown" || SCROLL_KEYS.has((event as KeyboardEvent).key)) scrolled = true;
  };
  const moved = () => {
    if (Date.now() - start > OWN_MOVEMENT_MS) scrolled = true;
  };
  const options = { capture: true, passive: true };
  const gestures = ["wheel", "touchmove", "keydown"];
  for (const name of gestures) window.addEventListener(name, byHand, options);
  window.addEventListener("scroll", moved, options);
  return {
    scrolled: () => scrolled,
    stop: () => {
      for (const name of gestures) window.removeEventListener(name, byHand, options);
      window.removeEventListener("scroll", moved, options);
    },
  };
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
  if (!always && startsInUpperHalf(el)) return;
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
