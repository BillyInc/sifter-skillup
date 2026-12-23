/**
 * Website only. A link someone opened before signing in, so that signing in or
 * creating an account ends on that page instead of Home.
 *
 * It is kept in this page's memory, never in the browser's storage, and only
 * for whoever is here now: the address counts only when the browser has just
 * opened it (such a history entry has no state yet; see tabPerson.ts), so Back,
 * Forward and a refresh never pick up the page of an earlier person. It is
 * dropped when it is used, and when the person leaves without using it.
 *
 * A school's claim code travels on its own (claimLink.ts) and is never kept here.
 */
import { useSyncExternalStore } from "react";

const MAX_LENGTH = 2000;

/** The address the browser just opened, when it is worth going back to. */
function openedNow(): string | null {
  if (typeof window === "undefined" || !window.location || window.history?.state !== null) return null;
  const { pathname, search } = window.location;
  // "//host" would leave this site. Home is where signing in ends anyway.
  if (!/^\/[^/\\]/.test(pathname) || pathname === "/home") return null;
  if (/[?&]claim=/i.test(search) || pathname.length + search.length > MAX_LENGTH) return null;
  return pathname + search;
}

/** Until someone signs in. */
let opened = openedNow();
/** Waiting for the person who is signing in. */
let link: string | null = null;
let person: string | null = null;
const listeners = new Set<() => void>();

function setLink(next: string | null): void {
  if (link === next) return;
  link = next;
  listeners.forEach((listener) => listener());
}

/** True while the page on screen is the link that was opened. Ask on a first render. */
export const isOpenedLink = (): boolean => opened !== null && opened.split("?")[0] === window.location.pathname;

/** The opened link needs an account: keep it for the person who signs in now. */
export const noteSharedLink = (): void => setLink(opened);

/** The link has been opened, or is no longer wanted. */
export const forgetSharedLink = (): void => setLink(null);

/** Called by tabPerson.ts with the account that is signed in now. */
export function sharedLinkPersonArrived(id: string): void {
  // One account straight after another: the link was for the first.
  if (opened === null && person !== id) forgetSharedLink();
  opened = null;
  person = id;
}

/** Called by tabPerson.ts when nobody is signed in. */
export function sharedLinkPersonLeft(): void {
  if (person) forgetSharedLink();
  person = null;
}

/** The link waiting for the person who just signed in, or null. */
export const sharedLink = (): string | null => link;

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export const useSharedLink = (): string | null => useSyncExternalStore(listen, sharedLink, sharedLink);
