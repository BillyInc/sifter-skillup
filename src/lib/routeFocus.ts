/**
 * Web only. Keeps keyboard focus useful when a route or an in-page step swaps
 * the content under it.
 *
 * The browser drops focus to <body> when the focused control is unmounted (a
 * "Continue" button replaced by the next step). The next Tab, or a screen
 * reader's reading position, then restarts at the top of the document, which
 * is the "Skip to content" link. These helpers move focus to the new content's
 * heading instead, and never while a dialog is open or after the user has
 * moved focus themselves.
 */
export const MAIN_CONTENT_SELECTOR = "#main-content";
const HEADING_SELECTOR = "h1, h2, [role='heading']";
const MODAL_SELECTOR = "[role='dialog'], [role='alertdialog'], [aria-modal='true']";
/** Marks the element focused by this module so only it loses its focus ring. */
export const ROUTE_FOCUS_ATTR = "data-route-focus";
const SETTLE_TIMEOUT_MS = 3000;
/** Time for a closing dialog to hand focus back to its opener before the heading takes it. */
const DIALOG_RETURN_MS = 80;
/** A page kept mounted behind the current one, e.g. a tab the user has left. */
const HIDDEN_PAGE_SELECTOR = "[inert], [aria-hidden='true']";
const TEXT_ENTRY_SELECTOR = "input:not([type='button'], [type='submit'], [type='reset'], [type='checkbox'], [type='radio']), textarea, select, [contenteditable='true']";

/** A dialog is open: its own focus management owns focus. */
export function isModalOpen(doc: Document = document): boolean {
  return doc.querySelector(MODAL_SELECTOR) !== null;
}

/**
 * On the current page: not display:none (a page hidden by Suspense or a stack
 * navigator) and not inside a tab that is mounted but not showing.
 */
function isRendered(el: HTMLElement): boolean {
  return el.getClientRects().length > 0 && !el.closest(HIDDEN_PAGE_SELECTOR);
}

/** The current page's main region. Pages left mounted by a navigator can hold another one. */
export function findMain(doc: Document = document): HTMLElement | null {
  const all = Array.from(doc.querySelectorAll<HTMLElement>(MAIN_CONTENT_SELECTOR));
  return all.find(isRendered) ?? all[0] ?? null;
}

/** The user is in a text field that is still on the page. */
export function isTyping(doc: Document = document): boolean {
  const el = doc.activeElement as HTMLElement | null;
  return !!el?.matches?.(TEXT_ENTRY_SELECTOR) && isRendered(el);
}

export type FocusKind = "heading" | "region" | null;

/**
 * Focus the first rendered heading in the main region, else the region.
 * Does nothing while a dialog is open. Returns what actually took focus.
 */
export function focusContentHeading(doc: Document = document): FocusKind {
  if (isModalOpen(doc)) return null;
  const main = findMain(doc);
  if (!main) return null;
  const heading = Array.from(main.querySelectorAll<HTMLElement>(HEADING_SELECTOR)).find(isRendered) ?? null;
  const target = heading ?? (isRendered(main) ? main : null);
  if (!target) return null;
  if (heading && !heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  target.setAttribute(ROUTE_FOCUS_ATTR, "");
  target.addEventListener("blur", () => target.removeAttribute(ROUTE_FOCUS_ATTR), { once: true });
  target.focus({ preventScroll: true });
  if (doc.activeElement !== target) {
    target.removeAttribute(ROUTE_FOCUS_ATTR);
    return null;
  }
  return heading ? "heading" : "region";
}

/** Blur the element this module focused, if it still has focus (e.g. before a dialog opens). */
export function releaseRouteFocus(doc: Document = document): void {
  const el = doc.activeElement as HTMLElement | null;
  if (el?.hasAttribute?.(ROUTE_FOCUS_ATTR)) el.blur();
}

/**
 * Focus the heading now; if only the region (or nothing) could take focus,
 * e.g. a lazy route is still loading, retry as the content changes until a
 * heading takes focus. Gives up after a short timeout, when the user moves
 * focus elsewhere, when a dialog opens, or on cancel. Returns cancel.
 */
export function focusContentWhenReady(doc: Document = document, timeoutMs = SETTLE_TIMEOUT_MS): () => void {
  if (focusContentHeading(doc) === "heading") return () => undefined;
  let done = false;
  let programmatic = false;
  let frame = 0;
  const finish = () => {
    if (done) return;
    done = true;
    observer.disconnect();
    doc.removeEventListener("focusin", onFocusIn, true);
    clearTimeout(timer);
    if (frame) cancelAnimationFrame(frame);
  };
  const onFocusIn = (event: Event) => {
    if (programmatic) return;
    const t = event.target as Element | null;
    // The user (or a dialog) moved focus somewhere other than the region.
    if (t && !t.matches?.(MAIN_CONTENT_SELECTOR)) finish();
  };
  const retry = () => {
    frame = 0;
    if (done) return;
    programmatic = true;
    const kind = focusContentHeading(doc);
    programmatic = false;
    if (kind === "heading") finish();
  };
  const observer = new MutationObserver(() => {
    if (!done && !frame) frame = requestAnimationFrame(retry);
  });
  // The whole body, not the region: a redirect or an auth check can mount the
  // region itself after the navigation.
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "hidden", "class", "inert", "aria-hidden"] });
  doc.addEventListener("focusin", onFocusIn, true);
  const timer = setTimeout(finish, timeoutMs);
  return finish;
}

/**
 * Call after a route change. Leaves a user who is typing alone. When the
 * navigation came from inside a dialog (the phone menu, search results), waits
 * for that dialog to close and hand focus back to its opener, then moves focus
 * to the new page. A dialog that stays open keeps focus. Returns cancel.
 */
export function focusAfterNavigation(doc: Document = document, dialogTimeoutMs = SETTLE_TIMEOUT_MS): () => void {
  if (!isModalOpen(doc)) return isTyping(doc) ? () => undefined : focusContentWhenReady(doc);
  let cancelSettle: () => void = () => undefined;
  let returnTimer: ReturnType<typeof setTimeout> | undefined;
  const observer = new MutationObserver(() => {
    if (isModalOpen(doc)) return;
    stopWaiting();
    returnTimer = setTimeout(() => { cancelSettle = focusContentWhenReady(doc); }, DIALOG_RETURN_MS);
  });
  const giveUp = setTimeout(() => stopWaiting(), dialogTimeoutMs);
  function stopWaiting() {
    observer.disconnect();
    clearTimeout(giveUp);
  }
  observer.observe(doc.body, { childList: true, subtree: true });
  return () => {
    stopWaiting();
    clearTimeout(returnTimer);
    cancelSettle();
  };
}

/**
 * Watch the document; when the element that had focus inside the main region
 * is removed (focus falls to <body>), move focus to the new content heading.
 * Returns a cleanup function.
 */
export function watchContentFocus(doc: Document = document): () => void {
  let lastFocused: Element | null = null;
  let cancelSettle: () => void = () => undefined;
  const onFocusIn = (event: Event) => {
    const target = event.target as Element | null;
    lastFocused = target?.closest?.(MAIN_CONTENT_SELECTOR) ? target : null;
  };
  // A control that loses focus but stays mounted was blurred by the user.
  const onFocusOut = (event: Event) => {
    const target = event.target as Element;
    void Promise.resolve().then(() => {
      if (lastFocused === target && target.isConnected) lastFocused = null;
    });
  };
  doc.addEventListener("focusin", onFocusIn);
  doc.addEventListener("focusout", onFocusOut);
  const observer = new MutationObserver(() => {
    if (!lastFocused || lastFocused.isConnected) return;
    lastFocused = null;
    cancelSettle();
    cancelSettle = focusContentWhenReady(doc);
  });
  observer.observe(doc.body, { childList: true, subtree: true });
  return () => {
    doc.removeEventListener("focusin", onFocusIn);
    doc.removeEventListener("focusout", onFocusOut);
    observer.disconnect();
    cancelSettle();
  };
}
