/**
 * One-time notice for the sign-in page after a session ended without the person
 * choosing to sign out (the server rejected the token) or after a delete attempt
 * whose response was lost.
 *
 * Held in memory only: nothing is written to storage, it holds a kind and never a
 * name, email, id or any other detail, and it is shown once and cleared on read. It is
 * cleared when anyone signs in or out or an account deletion completes, so it
 * cannot reach a different person. The wording is neutral on purpose: it never
 * says that an account existed, was deleted or was not.
 */
import { useEffect, useState } from "react";

export type SignInNoticeKind = "session-ended" | "maybe-deleted";

export const SIGN_IN_NOTICE_TEXT: Record<SignInNoticeKind, string> = {
  "session-ended": "Your session ended. Sign in again to continue.",
  "maybe-deleted": "If you deleted your account, thank you for being with us. If you didn't, sign in again or contact support.",
};

let pending: SignInNoticeKind | null = null;

export function setSignInNotice(kind: SignInNoticeKind) { pending = kind; }
export function clearSignInNotice() { pending = null; }
export function peekSignInNotice(): SignInNoticeKind | null { return pending; }

/** The notice text for this mount, or null. Reads once, then clears the stored flag. */
export function useSignInNotice(): string | null {
  const [kind, setKind] = useState<SignInNoticeKind | null>(null);
  useEffect(() => {
    // peek-then-clear (not take-in-initialiser) so a StrictMode double effect cannot lose it.
    const found = peekSignInNotice();
    if (found) setKind(found);
    clearSignInNotice();
  }, []);
  return kind ? SIGN_IN_NOTICE_TEXT[kind] : null;
}
