/**
 * One-time notice for the sign-in page after a session ended without the person
 * choosing to sign out (the server rejected the token) or after a delete attempt
 * whose response was lost.
 *
 * Held in memory only: nothing is written to storage, it holds a kind and never a
 * name, email, id or any other detail, and it is shown once and then cleared. It is
 * cleared when anyone signs in or out or an account deletion completes, so it
 * cannot reach a different person. It also expires after SIGN_IN_NOTICE_TTL_MS, so a
 * notice nobody saw is never shown to the next person on a shared device. A
 * backwards clock change also drops it. The wording is neutral on purpose: it
 * never says that an account existed, was deleted or was not.
 */
import { useEffect, useState } from "react";

export type SignInNoticeKind = "session-ended" | "session-ended-removed" | "maybe-deleted";

export const SIGN_IN_NOTICE_TEXT: Record<SignInNoticeKind, string> = {
  "session-ended": "Your session ended. Sign in again to continue.",
  "session-ended-removed":
    "Your session ended. Sign in again to continue. To keep it private, some text that was only on this device was removed, so you will need to enter it again.",
  "maybe-deleted": "If you deleted your account, thank you for being with us. If you didn't, sign in again or contact support.",
};

/** How long an unseen notice stays valid (10 minutes). */
export const SIGN_IN_NOTICE_TTL_MS = 10 * 60 * 1000;

let pending: { kind: SignInNoticeKind; at: number } | null = null;

export function setSignInNotice(kind: SignInNoticeKind) { pending = { kind, at: Date.now() }; }
export function clearSignInNotice() { pending = null; }
export function peekSignInNotice(): SignInNoticeKind | null {
  if (pending) {
    const elapsed = Date.now() - pending.at;
    if (elapsed < 0 || elapsed >= SIGN_IN_NOTICE_TTL_MS) pending = null;
  }
  return pending ? pending.kind : null;
}

/**
 * How long a sign-in page must stay up before its notice counts as shown. After
 * an expiry on a page that needs an account, the router puts the sign-in page
 * up, takes it down and puts it up again: the first one must not use the notice up.
 */
export const SIGN_IN_NOTICE_SHOWN_MS = 1000;

/**
 * The notice text for this mount, or null. Clears the stored flag once the page
 * has stayed up. `showing`: false while the page does not show the notice (the
 * welcome page before "Log in"), so that it is not used up unseen.
 */
export function useSignInNotice(showing = true): string | null {
  const [kind, setKind] = useState<SignInNoticeKind | null>(null);
  useEffect(() => {
    if (!showing) return;
    // peek-then-clear (not take-in-initialiser) so a StrictMode double effect cannot lose it.
    const found = peekSignInNotice();
    if (!found) return;
    setKind(found);
    const shown = pending;
    const timer = setTimeout(() => { if (pending === shown) clearSignInNotice(); }, SIGN_IN_NOTICE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [showing]);
  return kind ? SIGN_IN_NOTICE_TEXT[kind] : null;
}
