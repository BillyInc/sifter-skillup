/**
 * Ends a session the server rejected, for the person it belonged to.
 *
 * An account's expiry removes the private text of everyone who used this device
 * (endExpiredSession). A guest is not a known account and can start while a
 * student is away after "Continue later", so a guest's expiry removes only what
 * the guest typed, and the sign-in notice speaks only of that.
 */
import { clearTextOnSessionExpiry } from "./localUserState";
import { beginSignOut, completeSignOut, endExpiredSession, type SessionProfileLike } from "./sessionLifecycle";
import { setSignInNotice } from "./signInNotice";

export async function endExpiredSessionOf(
  who: SessionProfileLike | null | undefined,
  clearToken: () => Promise<void>,
  /** As in completeSignOut: false once another account's sign-in has landed. */
  guard: () => Promise<boolean> = async () => true,
): Promise<void> {
  if (who?.auth_provider !== "guest" || !who.id) return endExpiredSession(who?.id, clearToken, guard);
  if (!(await guard())) return;
  await beginSignOut({ preserveLocalUserState: true });
  await clearToken();
  await completeSignOut({ userId: who.id, preserveLocalUserState: true, guard });
  if (!(await guard())) return;
  setSignInNotice((await clearTextOnSessionExpiry(who.id)) ? "session-ended-removed" : "session-ended");
}
