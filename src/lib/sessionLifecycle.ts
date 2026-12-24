/**
 * Sign-in / sign-out device-state steps shared by BOTH auth providers: the
 * native/Expo one (src/hooks/useAuth.tsx) and the Vite web shell's adapter
 * (web/src/webAuth.tsx, which aliases `@/hooks/useAuth`). They used to
 * duplicate this logic and the web copy had none of it, so the primary web
 * build never cleared a previous learner's data and could not queue writes.
 *
 * Order matters:
 *  - sign-in: prepareSignIn (reconcile owner, save profile) -> the caller saves
 *    the token -> completeSignIn. The profile is saved BEFORE the token because
 *    queued writes are owned by the saved profile's id; the new token must not
 *    be live while the previous account's profile is still stored.
 *  - sign-out / delete / forced logout: the caller clears the token ->
 *    completeSignOut.
 */
import { clearAllDeviceUserData, clearGuestUserData, clearLocalUserState, clearTextOnSessionExpiry, reconcileDeviceOwner } from './localUserState';
import { clearSessionProfile, saveSessionProfile } from './sessionProfile';
import { clearExplicitLogout, hasExplicitLogout, markExplicitLogout, markPreserveLocalState } from './logoutState';
import { switchLocalUser } from './offlineStorage';
import { setCareerCacheIdentity } from './careerCache';
import { cancelPendingOnboardingDraft } from './onboardingDraft';
import { clearPlanDrafts } from './planEditDraft';
import { settleProfessionalOnLeave } from './professionalLeave';
import { setSignInNotice } from './signInNotice';

export { isNetworkFailure } from './networkFailure';

export type SessionProfileLike = { id: string; auth_provider?: string | null };

/** Before the token is stored: reconcile the device owner and save the profile. */
export async function prepareSignIn(profile: SessionProfileLike): Promise<void> {
  cancelPendingOnboardingDraft();
  clearPlanDrafts();
  await clearLocalUserState();
  await reconcileDeviceOwner(profile.id, { guest: profile.auth_provider === 'guest' });
  await saveSessionProfile(profile);
}

/** After the token is stored. */
export async function completeSignIn(profile: SessionProfileLike): Promise<void> {
  await clearExplicitLogout();
  // Policy for the two unsent-work queues when a DIFFERENT account (guest or
  // not) signs in after a "continue later" sign-out:
  //  - OfflineQueue (writes) is owner-tagged and only ever sent with its own
  //    owner's token, so a guest takeover keeps it (reconcileDeviceOwner);
  //    a non-guest account drops everyone else's.
  //  - The progress/XP queue in offlineStorage (QUEUE_KEY) is NOT owner-tagged
  //    and is drained to /api/sync/drain with whatever token is current, so
  //    keeping it would deliver the previous learner's progress to the new
  //    account. It is therefore dropped for every different account, guest
  //    included (switchLocalUser). The previous learner's unsent progress is
  //    lost in that case; the server copy from their last sync remains.
  await switchLocalUser(profile.id);
  await setCareerCacheIdentity(profile.id, { dropOthers: profile.auth_provider !== 'guest' });
}

/**
 * First step of a sign-out, BEFORE the token is cleared. For the "continue
 * later" sign-out it writes the preserve marker, because other tabs react to
 * the token's removal and must already be able to see that the stored data is
 * meant to stay.
 */
export async function beginSignOut(options: { preserveLocalUserState?: boolean; guest?: boolean } = {}): Promise<void> {
  // A guest's sign-out leaves other people's unsent work, so the marker is set
  // for it too: a page of theirs restored later must not remove that work.
  const keep = Boolean(options.preserveLocalUserState || options.guest);
  // A debounced draft PUT must not fire once the token is gone. The local copy
  // is kept (or wiped by completeSignOut) and re-syncs on the next load.
  cancelPendingOnboardingDraft();
  clearPlanDrafts();
  // The explicit-logout flag is written first too: a guest tab has no token to
  // lose and only reacts to the removal when it can already see this flag.
  await markExplicitLogout({ preserveLocalUserState: keep });
  if (keep) await markPreserveLocalState();
}

/**
 * After the token has been cleared. `preserveLocalUserState` is the
 * "continue later" sign-out: the same account returning keeps its unsent
 * writes, drafts and cached reads (a different non-guest account signing in
 * later drops them, see reconcileDeviceOwner), and so does the offline-storage
 * progress queue until ANY different account signs in (switchLocalUser compares
 * the stored owner, guests included: see the policy note on completeSignIn).
 *
 * With `preserveLocalUserState` the caller should call markPreserveLocalState()
 * BEFORE clearing the token so other tabs, which react to the token's removal,
 * see the marker and leave the stored data alone (useBrowserSessionWatch).
 */
export async function completeSignOut(options: {
  userId?: string | null;
  preserveLocalUserState?: boolean;
  /** The person signing out is a guest: only the guest's own data is removed. */
  guest?: boolean;
  /** The account was or may have been deleted, so nothing may be kept for it. */
  deleted?: boolean;
  /**
   * Checked before each destructive step; a false answer stops the clean-up.
   * Used by a tab that learned of a sign-out from another tab: if a sign-in
   * landed in the meantime, its profile and data must not be wiped.
   */
  guard?: () => Promise<boolean>;
}): Promise<void> {
  const ok = async () => !options.guard || (await options.guard());
  if (!(await ok())) return;
  cancelPendingOnboardingDraft();
  await clearSessionProfile();
  if (!(await ok())) return;
  const guestId = options.guest && !options.preserveLocalUserState ? options.userId : null;
  await markExplicitLogout({ preserveLocalUserState: options.preserveLocalUserState || Boolean(guestId) });
  if (!options.preserveLocalUserState) {
    if (!(await ok())) return;
    if (guestId) await clearGuestUserData(guestId);
    else await clearAllDeviceUserData(options.userId);
  } else {
    // Unfinished work stays, but not a copy of what the account already has.
    if (!(await ok())) return;
    await settleProfessionalOnLeave(options.userId).catch(() => undefined);
  }
  if (!(await ok())) return;
  // Keeps unsent notes and saves for a "continue later" sign-out.
  await setCareerCacheIdentity(null, guestId ? { keepOthers: true } : { keepStored: options.preserveLocalUserState, deleted: options.deleted });
  if (!options.preserveLocalUserState) {
    if (!(await ok())) return;
    await switchLocalUser('__signed_out__');
  }
}

/**
 * The session ended and the person did not choose to leave: the server rejected
 * the stored token (401), another device took the session over, or the token
 * vanished. Their unsent notes and writes are the only copy, so they stay as with
 * "continue later". An admin's roster rows and a JS student's own text do not:
 * nobody may come back, and the device may be shared. The sign-in notice says
 * when something was removed.
 */
export async function endExpiredSession(
  userId: string | null | undefined,
  clearToken: () => Promise<void>,
  /** As in completeSignOut: false once another account's sign-in has landed. */
  guard: () => Promise<boolean> = async () => true,
): Promise<void> {
  if (!(await guard())) return;
  await beginSignOut({ preserveLocalUserState: true });
  await clearToken();
  await completeSignOut({ userId, preserveLocalUserState: true, guard });
  if (!(await guard())) return;
  setSignInNotice((await clearTextOnSessionExpiry()) ? 'session-ended-removed' : 'session-ended');
}

/**
 * Guard for an async profile fetch (restore / adopt / refresh). Take it BEFORE
 * the request; call the returned function after the await and BEFORE writing
 * the saved profile, the device owner or React state. It answers false when
 * the stored token is no longer the one the request used (another tab signed
 * out or in) or an explicit sign-out landed since the guard was taken, so the
 * stale response writes nothing. The epoch ref only sees this tab's own
 * transitions; this covers other tabs.
 */
export async function startSessionGuard(
  token: string | null,
  getToken: () => Promise<string | null>,
): Promise<() => Promise<boolean>> {
  const loggedOutAtStart = await hasExplicitLogout();
  return async () => {
    if ((await getToken()) !== token) return false;
    return loggedOutAtStart || !(await hasExplicitLogout());
  };
}
