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
 * Someone whose session ended, or who chose "Continue later", has not signed
 * out: a link opened after that may be theirs, so only they get it. If it cannot
 * be told who they were, nobody does.
 *
 * A school's claim code travels on its own (claimLink.ts) and is never kept here.
 */
import { useSyncExternalStore } from "react";

import { DEVICE_OWNER_KEY } from "./deviceOwner";
import { SESSION_PROFILE_KEY } from "./sessionProfile";
import { tokenSubject } from "./tokenSubject";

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

const UNKNOWN = "";

/**
 * The accounts that were here before the link was opened and did not sign out.
 * Read while the page loads: signing in replaces all of this. A sign-out clears
 * it; an expired session leaves the device owner.
 */
function notSignedOut(): string[] {
  try {
    const token = localStorage.getItem("sifter_auth_token_v2"); // api.ts
    const profile = JSON.parse(localStorage.getItem(SESSION_PROFILE_KEY) ?? "null") as { id?: string | number } | null;
    const ids = [localStorage.getItem(DEVICE_OWNER_KEY), profile?.id, token && tokenSubject(token)].filter(Boolean).map(String);
    return ids.length || !token ? ids : [UNKNOWN];
  } catch {
    return [UNKNOWN];
  }
}

/** Until someone signs in. */
let opened = openedNow();
/** The link is only for these, who must all be the same account. Empty: for whoever signs in. */
const onlyFor = opened === null ? [] : notSignedOut();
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

/** Called by tabPerson.ts as the page loads, with who was last here in this tab and did not leave. */
export const sharedLinkPersonStayed = (id: string): void => void onlyFor.push(id);

/** Called by tabPerson.ts with the account that is signed in now. */
export function sharedLinkPersonArrived(id: string): void {
  // One account straight after another: the link was for the first.
  const theirs = opened === null ? person === id : onlyFor.every((earlier) => earlier === id);
  if (!theirs) forgetSharedLink();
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
