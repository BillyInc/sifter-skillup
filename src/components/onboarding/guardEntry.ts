/**
 * Marks the history entry this document pushed for the guard. It is new on
 * every page load, so after a refresh (when the stored entry state survives but
 * the entry below it may belong to another page) the guard pushes a fresh one.
 */
export const GUARD_ENTRY_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export function isGuardEntry(state: unknown): boolean {
  return !!state && typeof state === "object" && (state as { onboardingGuard?: unknown }).onboardingGuard === GUARD_ENTRY_ID;
}

/** Puts one guard entry above the page's own, unless it is already there. */
export function pushGuardEntry(): void {
  if (isGuardEntry(window.history.state)) return;
  window.history.pushState({ ...(window.history.state ?? {}), onboardingGuard: GUARD_ENTRY_ID }, "", window.location.href);
}

/**
 * Whether the page is on its guard entry, passed from one set-up screen to the
 * next in the same place (form and chooser take turns on one address). The
 * router writes over the entry's state, so the mark alone cannot tell.
 */
let handedOver: { href: string; length: number } | null = null;
// Any step through the history is a step off that entry.
const forget = (event: PopStateEvent) => { if (event.isTrusted) handedOver = null; };

export function handOverGuardEntry(standsOnIt: boolean): void {
  handedOver = standsOnIt ? { href: window.location.href, length: window.history.length } : null;
  // The capture phase: before the router can show a set-up page again on another entry.
  if (standsOnIt) window.addEventListener("popstate", forget, true);
}

export function takeOverGuardEntry(): boolean {
  const before = handedOver;
  handedOver = null;
  window.removeEventListener("popstate", forget, true);
  return isGuardEntry(window.history.state)
    || (before !== null && before.href === window.location.href && before.length === window.history.length);
}
