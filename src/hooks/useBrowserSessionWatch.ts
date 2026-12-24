/**
 * Browser-only: a Back/Forward navigation can restore an authenticated React
 * tree from the bfcache after sign-out, and another tab can sign out. The
 * stored token, not the in-memory profile, is authoritative. Shared by both
 * auth providers.
 */
import { useEffect, useRef } from 'react';
import { API } from '../lib/api';
import { hasExplicitLogout, hasPreserveLocalState } from '../lib/logoutState';
import { tokenSubject } from '../lib/tokenSubject';
import { getSavedSessionProfile } from '../lib/sessionProfile';
import { completeSignOut, endExpiredSession } from '../lib/sessionLifecycle';
import { setCareerCacheIdentity } from '../lib/careerCache';
import { cancelPendingOnboardingDraft } from '../lib/onboardingDraft';
import { clearPlanDrafts } from '../lib/planEditDraft';

type WatchedUser = { id: string; auth_provider?: string | null };

/** Delay before adopting a session another tab is in the middle of creating. */
const FOREIGN_SESSION_ADOPT_MS = 1000;

export function useBrowserSessionWatch(
  user: WatchedUser | null,
  handlers: {
    /** Clear React state: this tab's user is gone. */
    onSignedOut: () => void;
    /** Another account is signing in from another tab; re-read the session. */
    onForeignSession: () => void;
  },
) {
  // Read through a ref so the listeners are not re-registered on every render.
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const userRef = useRef(user);
  userRef.current = user;
  // The adopt timer outlives the effect: onSignedOut sets the user to null,
  // which re-runs the effect, and its cleanup must not cancel the pending
  // re-read of the session another tab created.
  const adoptTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (adoptTimerRef.current) clearTimeout(adoptTimerRef.current);
      adoptTimerRef.current = null;
    },
    [],
  );

  // Unsaved plan forms are kept in this tab's memory only. However this account
  // stops being shown (another tab's sign-out, a guest, an expiry), they go.
  const userId = user?.id;
  useEffect(() => (userId === undefined ? undefined : clearPlanDrafts), [userId]);

  // The token this tab's user signed in under. Needed when a token's subject
  // cannot be read (opaque token): then a different stored token string is the
  // only sign that another session replaced it.
  const knownTokenRef = useRef<{ id: string; token: string } | null>(null);
  useEffect(() => {
    if (!user) {
      knownTokenRef.current = null;
      return;
    }
    const id = String(user.id);
    let current = true;
    void API.getToken().then((token) => {
      if (!current || !token) return;
      if (knownTokenRef.current?.id !== id) knownTokenRef.current = { id, token };
    }).catch(() => {});
    return () => { current = false; };
  }, [user]);

  useEffect(() => {
    // Feature-detect, don't infer from `typeof window`. React Native defines a
    // `window` global WITHOUT addEventListener, so a bare existence check
    // passes on native and then throws
    // "window.addEventListener is not a function" for every signed-in user.
    // The same is true under the jest react-native environment.
    if (
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function' ||
      typeof document === 'undefined' ||
      typeof document.addEventListener !== 'function'
    ) {
      return;
    }

    let active = true;
    let reconciling = false;

    /**
     * After a short delay (the other tab is still finishing its sign-in), adopt
     * the stored session if it is still a different one from what this tab
     * shows: a token is present and, for a signed-out tab, a saved profile
     * exists and no sign-out marker is set.
     */
    const scheduleAdopt = () => {
      if (adoptTimerRef.current) return;
      adoptTimerRef.current = setTimeout(async () => {
        adoptTimerRef.current = null;
        const current = userRef.current;
        const token = await API.getToken();
        if (!token) return;
        const subject = tokenSubject(token);
        if (current && (!subject || subject === String(current.id))) return;
        if (!current) {
          const saved = await getSavedSessionProfile<{ id?: string | number }>();
          if (saved?.id == null) return;
          if (subject && subject !== String(saved.id)) return;
          if (await hasExplicitLogout()) return;
        }
        handlersRef.current.onForeignSession();
      }, FOREIGN_SESSION_ADOPT_MS);
    };

    /** React state is stale: clear it, then re-read whatever session is stored. */
    const adoptStoredSession = () => {
      handlersRef.current.onSignedOut();
      scheduleAdopt();
    };

    const reconcileBrowserRestore = async () => {
      if (!active || reconciling) return;
      const stored = API.hasStoredToken();
      const token = stored === false ? null : await API.getToken();
      if (!active) return;
      if (!user) {
        // Signed-out tab: adopt a session another tab created (checked again
        // after a short delay; see scheduleAdopt). Nothing to clear here.
        if (token) scheduleAdopt();
        return;
      }
      if (token) {
        // A token is present, but is it this tab's user's? A tab that missed
        // the removal event (frozen, bfcache) while another account signed in
        // would otherwise keep showing account A's UI over B's token. Only the
        // React state is replaced; B's stored data is B's to keep.
        const subject = tokenSubject(token);
        if (subject && subject !== String(user.id)) adoptStoredSession();
        else if (!subject) {
          // Unreadable subject: the token this tab signed in under is the only
          // reference. A different string means another session took over.
          const known = knownTokenRef.current;
          if (known && known.id === String(user.id) && known.token !== token) adoptStoredSession();
        }
        return;
      }

      // Offline guest mode intentionally has no token. It is only invalidated
      // here when the user explicitly signed out; real guest sessions have a
      // token and therefore still pass the authoritative check above.
      if (user.auth_provider === 'guest' && !(await hasExplicitLogout())) return;

      reconciling = true;
      const userId = user.id;
      try {
        // The token is gone, but another tab may be partway through signing a
        // DIFFERENT account in (it saves that account's profile and owner
        // before its token). Clearing now would wipe the queue, drafts and
        // owner key it just wrote. Re-check that the token is still gone and
        // that the saved session is still this user's (or absent).
        const again = await API.getToken();
        const saved = await getSavedSessionProfile<{ id?: string | number }>();
        const otherAccount = saved?.id != null && String(saved.id) !== String(userId);
        if (!active) return;
        if (again || otherAccount) {
          adoptStoredSession();
          return;
        }
        // Clear React state before awaiting storage cleanup so a restored
        // screen cannot remain visible during the browser-history transition.
        handlersRef.current.onSignedOut();
        // Re-checked before every destructive step: another tab may sign in
        // between the check above and the wipe.
        const guard = async () => {
          if (await API.getToken()) return false;
          const now = await getSavedSessionProfile<{ id?: string | number }>();
          return !(now?.id != null && String(now.id) !== String(userId));
        };
        const signedOutOnPurpose = await hasExplicitLogout();
        if (!signedOutOnPurpose && saved?.id != null) {
          // Nobody signed out and nobody cleaned up: the session was lost, so
          // the person's unsent work is still theirs, as with an expiry.
          await endExpiredSession(userId, async () => undefined, guard);
          return;
        }
        // The preserve marker (an expired session, "continue later", or a guest
        // leaving, here or in another tab, perhaps before a bfcache restore)
        // means the queue, drafts and device owner are someone's unsent work
        // and not this tab's to wipe. No sign-out and no saved profile means a
        // guest took over in another tab. Either way that tab has cleaned up;
        // this one only stops reading the account.
        if (!signedOutOnPurpose || (await hasPreserveLocalState())) {
          cancelPendingOnboardingDraft();
          if (!(await API.getToken())) await setCareerCacheIdentity(null, { keepStored: true });
          return;
        }
        // A full sign-out or a deletion, which the person asked for. This tab
        // cannot tell which, so it keeps nothing.
        await completeSignOut({ userId, guard, deleted: true });
      } finally {
        reconciling = false;
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === 'sifter_auth_token_v2') void reconcileBrowserRestore();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reconcileBrowserRestore();
    };

    window.addEventListener('pageshow', reconcileBrowserRestore);
    window.addEventListener('popstate', reconcileBrowserRestore);
    window.addEventListener('storage', onStorage);
    // A backgrounded tab can miss the storage event; coming back to it is the
    // moment a person could type into the previous account's form.
    window.addEventListener('focus', reconcileBrowserRestore);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.removeEventListener('pageshow', reconcileBrowserRestore);
      window.removeEventListener('popstate', reconcileBrowserRestore);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', reconcileBrowserRestore);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user]);
}
