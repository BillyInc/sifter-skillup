/**
 * Tells the web shell to open its own search. The phone app also has a window,
 * but one without events, and needs no such message.
 */
export function announceGlobalSearch(term?: string): void {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function" || typeof CustomEvent !== "function") return;
  window.dispatchEvent(new CustomEvent("sifter:open-global-search", { detail: term ?? "" }));
}
