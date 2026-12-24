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
