/**
 * Web only. Keeps keyboard focus useful when a route or an in-page step swaps
 * the content under it.
 *
 * The browser drops focus to <body> when the focused control is unmounted (a
 * "Continue" button replaced by the next step). The next Tab, or a screen
 * reader's reading position, then restarts at the top of the document, which
 * is the "Skip to content" link. `watchContentFocus` moves focus to the new
 * content's heading instead, and only when focus was actually lost, so it
 * never steals focus from a control the user is still using.
 */
export const MAIN_CONTENT_SELECTOR = "#main-content";
const HEADING_SELECTOR = "h1, h2, [role='heading']";

/** Focus the first heading in the main region, else the region itself. */
export function focusContentHeading(doc: Document = document): HTMLElement | null {
  const main = doc.querySelector<HTMLElement>(MAIN_CONTENT_SELECTOR);
  if (!main) return null;
  const heading = main.querySelector<HTMLElement>(HEADING_SELECTOR);
  const target = heading ?? main;
  if (heading && !heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  return target;
}

/**
 * Watch the document; when the element that had focus inside the main region
 * is removed and focus fell to <body>, move focus to the content heading.
 * Listens on the document so it works however late the region mounts.
 * Returns a cleanup function.
 */
export function watchContentFocus(doc: Document = document): () => void {
  let lastFocused: Element | null = null;
  const onFocusIn = (event: Event) => {
    const target = event.target as Element | null;
    lastFocused = target?.closest?.(MAIN_CONTENT_SELECTOR) ? target : null;
  };
  doc.addEventListener("focusin", onFocusIn);
  const observer = new MutationObserver(() => {
    if (!lastFocused || lastFocused.isConnected) return;
    lastFocused = null;
    const active = doc.activeElement;
    if (!active || active === doc.body) focusContentHeading(doc);
  });
  observer.observe(doc.body, { childList: true, subtree: true });
  return () => {
    doc.removeEventListener("focusin", onFocusIn);
    observer.disconnect();
  };
}
