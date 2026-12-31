import { clearLocalAccountType } from "./accountType";
import { clearEducatorProfile } from "./educatorProfile";
import { clearStartingPoint } from "./startingPoint";
import { clearOnboardingDraft } from "./onboardingDraft";
import { LOCAL_DRAFTS_KEY, clearAdminResume } from "./adminResume";
import { SENT_DRAFTS_KEY } from "./sentDrafts";
import { SETUP_UNSAVED_KEY } from "./setupUnsaved";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { OfflineQueue, clearOfflineData, clearReadCache } from "./offlineQueue";
import { DEVICE_OWNER_KEY, clearDeviceOwner, getDeviceOwner, recordDeviceOwner } from "./deviceOwner";
import { getSavedSessionProfile } from "./sessionProfile";
import { QUESTIONS_KEY, resolveJsStage } from "./beforeYouChoose";
import { clearAllBrowseState } from "./browseSessionState";
import { forgetGuestSave } from "./guestSave";
import { HOME_OPENED_PREFIX } from "./homeVisit";
import { JS_INTERESTS_KEY, isJsUserType } from "./juniorSecondary";

export async function clearLocalUserState(userId?: string | null): Promise<void> {
  await Promise.all([
    clearLocalAccountType(userId),
    clearEducatorProfile(userId),
    clearStartingPoint(userId),
    clearOnboardingDraft(userId),
  ]);
}

/**
 * AsyncStorage keys that hold one learner's data but are not scoped by user id.
 * Each is verified against the module that owns it.
 */
export const DEVICE_USER_DATA_KEYS = [
  "@levelup_recent_searches_v1", // recentSearches.ts
  "@sifter_notifications_v1", // notificationEngine(V2).ts
  "@sifter_xp_v1", // XPEngine.ts
  "@sifter_feed_bookmarks_v1", // useFeed.ts
  "@sifter_feed_reactions_v1", // useFeed.ts
  "@sifter_monitored_tracks_v1", // useFeed.ts
  "@sifter_streak_v1", // StreakEngine.ts
  "@sifter_coach_explore_v1", // CoachMark usage
  "sifter_notes_v1", // LessonScreen.tsx notes
  "sifter_bookmarks_v1", // LessonScreen.tsx bookmarks
  "sifter_bookmarks", // diaryEngine.ts bookmarks
  "sifter_diary_index", // diaryEngine.ts
  "sifter_last_position", // gameStore.ts
  "pending_rewards", // rewardsEngine.ts: unsent reward results, each tagged with a userId
] as const;

/** Key families (prefix match): per-user suffixes here, per-item ones below. */
const ACCOUNT_DATA_PREFIXES = [
  "levelup:admin-explore:saved-searches:", // AdminExplorePage.tsx
  "@levelup_professional_stack_", // professionalStack.ts: a professional's self-described role/stack and goal, keyed by user id
  "@levelup_before_you_choose_", // beforeYouChoose.ts: resume marker and JS2 free-text questions (a minor's own words), keyed by user id
  HOME_OPENED_PREFIX, // homeVisit.ts: that this account opened its Home here
] as const;

export const DEVICE_USER_DATA_PREFIXES = [
  "@sifter_feed_comments_v1:", // useFeed.ts, one key per post
  "sifter_diary_", // diaryEngine.ts, one key per user's notes
  "sifter_track_setup_v1_", // TrackSetupScreen.tsx, one key per track
  ...ACCOUNT_DATA_PREFIXES,
] as const;

const ONBOARDING_DRAFT_KEY = "@levelup_onboarding_draft_v1"; // onboardingDraft.ts

/**
 * Keys stored once per account as `<name>:<user id>`, or `<name>` alone before
 * accounts were separated. They are found by name because after a session
 * expired, or was used in another tab, the ids on this device are not all known.
 */
export const ACCOUNT_DATA_KEYS = [
  ONBOARDING_DRAFT_KEY,
  "@levelup_starting_point_v1", // startingPoint.ts
  SETUP_UNSAVED_KEY, // setupUnsaved.ts
  "@levelup_account_type_v1", // accountType.ts
  "@levelup_educator_profile_v1", // educatorProfile.ts
  "@levelup_admin_resume_v1", // adminResume.ts
  "@levelup_admin_task_v1", // adminResume.ts
  LOCAL_DRAFTS_KEY, // adminResume.ts: roster rows (student names, guardian details)
  SENT_DRAFTS_KEY, // sentDrafts.ts: which of those rows were sent
] as const;

const isKeyOf = (name: string, key: string) => key === name || key.startsWith(`${name}:`);

/** Remove every account's data except `keepUserId`'s (null: everyone's). */
async function clearAccountKeys(keepUserId: string | null): Promise<void> {
  try {
    const perAccount = (key: string) =>
      ACCOUNT_DATA_KEYS.some((name) => isKeyOf(name, key)) ||
      ACCOUNT_DATA_PREFIXES.some((p) => key.startsWith(p));
    const doomed = (await AsyncStorage.getAllKeys()).filter(
      (key) => perAccount(key) && !(keepUserId && key.endsWith(`:${keepUserId}`)),
    );
    if (doomed.length) await AsyncStorage.multiRemove(doomed);
  } catch {
    // Best effort: signing in or out must still complete.
  }
}

const hasText = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";

/** True when a stored list holds something a person typed: not an empty list or a blank roster row. */
function holdsTypedText(raw: string | null): boolean {
  try {
    const list: unknown = JSON.parse(raw ?? "null");
    return Array.isArray(list) && list.some((item) => hasText(item) || hasText(item?.fullName) || hasText(item?.guardianName));
  } catch {
    return false; // Unreadable: it could not have been shown again either.
  }
}

/**
 * The session expired. The person may be gone and the device may be shared, so
 * this does not wait for the next sign-in to remove, for every account:
 *  - an admin's roster rows (student names, guardian details);
 *  - what a JS student typed: interests, questions and, when a JS student used
 *    this device, recent searches.
 * Everything else, unsent notes and writes included, stays for its author.
 * Returns true when interests, questions or roster details someone typed were
 * there to remove: the person would have to enter those again.
 *
 * With `guestId` the session was a guest's: only that guest's text is removed
 * and reported, because someone who chose "Continue later" may still come back.
 * Recent searches are the guest's own by then (see reconcileDeviceOwner).
 */
export async function clearTextOnSessionExpiry(guestId?: string): Promise<boolean> {
  clearAllBrowseState();
  const spared = (key: string) => guestId !== undefined && !key.endsWith(`:${guestId}`);
  try {
    const keys = await AsyncStorage.getAllKeys();
    const doomed = keys.filter((key) => !spared(key) && [LOCAL_DRAFTS_KEY, QUESTIONS_KEY, JS_INTERESTS_KEY].some((name) => isKeyOf(name, key)));
    let removed = false;
    for (const key of doomed) if (holdsTypedText(await AsyncStorage.getItem(key))) removed = true;
    if (doomed.length) await AsyncStorage.multiRemove(doomed);

    let jsStudent = false;
    for (const key of keys) {
      const draft = isKeyOf(ONBOARDING_DRAFT_KEY, key);
      if (!draft && !isKeyOf("@levelup_starting_point_v1", key)) continue;
      try {
        const value = JSON.parse((await AsyncStorage.getItem(key)) ?? "null");
        const profile = draft ? value?.studentProfile : value;
        if (!resolveJsStage(profile) && !(draft && isJsUserType(value?.choice))) continue;
        jsStudent = true;
        if (!draft || !profile?.interestAreas || spared(key)) continue;
        // The server's copy of the draft never has them (withoutDeviceOnlyFields).
        const { interestAreas, ...rest } = profile;
        await AsyncStorage.setItem(key, JSON.stringify({ ...value, studentProfile: rest }));
        if (holdsTypedText(JSON.stringify(interestAreas))) removed = true;
      } catch {
        // Unreadable: nothing in it can be shown either.
      }
    }
    if (jsStudent) await AsyncStorage.removeItem("@levelup_recent_searches_v1");
    return removed;
  } catch {
    return false; // Best effort: the sign-out must still complete.
  }
}

/**
 * Saved career plans: the read-only copy in the career cache, for every account.
 * setCareerCacheIdentity only wipes the account that was active in this tab, so
 * a session that ended before the tab loaded would leave its copy behind.
 */
export const isCachedPlansKey = (key: string): boolean =>
  key.startsWith("@sifter_career_cache_v2_") && key.endsWith("_career_plans_v1"); // careerCache.ts, plansData.ts

/**
 * The learner keys that are not scoped by account. The families that are keyed
 * by account go with them, except when `guestId` is given (a guest arriving or
 * leaving removes only the guest's own) or `returningId` (an account signing in
 * keeps its own: it may be back after a guest used the device).
 */
async function clearUnscopedUserKeys({ guestId, returningId }: { guestId?: string; returningId?: string } = {}): Promise<void> {
  const spared = (key: string) =>
    ACCOUNT_DATA_PREFIXES.some((p) => key.startsWith(p)) &&
    (guestId !== undefined ? !key.endsWith(`:${guestId}`) : returningId !== undefined && key.endsWith(`:${returningId}`));
  try {
    const all = await AsyncStorage.getAllKeys();
    const doomed = new Set<string>(DEVICE_USER_DATA_KEYS);
    for (const key of all) {
      if (isCachedPlansKey(key) || (DEVICE_USER_DATA_PREFIXES.some((p) => key.startsWith(p)) && !spared(key))) doomed.add(key);
    }
    await AsyncStorage.multiRemove([...doomed]);
  } catch {
    // Best effort: sign-out must still complete.
  }
}

export { DEVICE_OWNER_KEY };

/**
 * Call when an account signs in (BEFORE its profile is saved: the saved
 * profile is still the previous account's). Cached reads and admin drafts
 * survive a "continue later" sign-out, but they are not all scoped by account,
 * so if a different account (or an unknown previous owner) now signs in they
 * are removed. The same user returning keeps them. When the previous owner is
 * known and different, their device learner data (DEVICE_USER_DATA_KEYS and
 * prefixes) is removed too. A non-guest account also removes the drafts and
 * profiles (ACCOUNT_DATA_KEYS) of every other account, whoever was here last.
 *
 * The previous owner is the recorded device owner or, for a session that
 * predates the owner key, the id in the still-saved session profile.
 *
 * Queued writes: they carry their own ownerId and are only ever sent with that
 * account's token, so they are never visible to the incoming account. A normal
 * (non-guest) account that signs in drops EVERY queued write it does not own
 * (not just the previous owner's), so the guest-then-account chain (A queues,
 * "continue later", a guest signs in, then B signs in) cannot leave A's text on
 * disk. A GUEST session is the exception: it clears the shared, unscoped data
 * above (guest data must not mix with the previous learner's) but keeps other
 * owners' queued writes, so trying the app as a guest after "continue later"
 * cannot destroy that learner's unsent work. Those writes still expire after
 * FOREIGN_OWNER_MAX_AGE_MS, and are dropped when any non-guest account signs in
 * (A returning keeps their own).
 *
 * The offline-storage progress queue is a separate, unowned queue and follows
 * a stricter rule: see completeSignIn in sessionLifecycle.
 */
export async function reconcileDeviceOwner(
  userId: string,
  options: { guest?: boolean } = {},
): Promise<void> {
  let previous: string | null = await getDeviceOwner();
  if (!previous) {
    try {
      const saved = await getSavedSessionProfile<{ id?: string | number }>();
      previous = saved?.id != null && saved.id !== "" ? String(saved.id) : null;
    } catch {
      previous = null;
    }
  }
  if (previous !== userId) {
    clearAllBrowseState();
    await clearReadCache();
    if (previous) await clearAdminResume(previous);
    await clearAdminResume();
    if (previous) {
      // A different account signed in after a "continue later" sign-out: the
      // previous learner's unscoped data must not carry over.
      await clearUnscopedUserKeys(options.guest ? { guestId: userId } : { returningId: userId });
    }
  }
  // Keep only this account's own queued writes (a guest keeps everyone's).
  if (!options.guest) {
    await clearAccountKeys(userId);
    await OfflineQueue.dropForeign(userId);
  }
  await recordDeviceOwner(userId);
}

/**
 * Everything a previous user left on this device. Clears:
 *  - the per-user state above (account type, educator profile, starting
 *    point, onboarding draft);
 *  - admin resume/task and roster drafts (student names, guardian details),
 *    scoped and legacy unscoped;
 *  - the same two for every other account that used this device;
 *  - the offline write queue and cached reads (`sifter_cache_*`);
 *  - the unscoped learner keys in DEVICE_USER_DATA_KEYS and the key families
 *    in DEVICE_USER_DATA_PREFIXES;
 *  - the recorded device owner.
 * It does NOT clear the auth token/session profile (the caller does), theme,
 * legal acceptance, intro-seen flags, the device id, offline progress (see
 * switchLocalUser) or career-cache data (see setCareerCacheIdentity), except
 * every account's copy of saved career plans.
 * Call on sign-out, account deletion and forced logout only; never while the
 * same user is still signed in, because queued writes are that user's unsent data.
 */
export async function clearAllDeviceUserData(userId?: string | null): Promise<void> {
  clearAllBrowseState();
  forgetGuestSave();
  await Promise.all([
    clearLocalUserState(userId),
    clearAccountKeys(null),
    clearAdminResume(userId),
    // Unscoped legacy keys, in case the user id is unknown.
    userId ? clearAdminResume() : Promise.resolve(),
    clearOfflineData(),
    clearUnscopedUserKeys(),
    clearDeviceOwner(userId),
  ]);
}

/**
 * What a guest left on this device, when the guest signs out. Work another
 * person has not sent yet, and their drafts, stay for them: a guest is not a
 * known account, and trying the app must not cost someone else their work.
 */
export async function clearGuestUserData(guestId: string): Promise<void> {
  clearAllBrowseState();
  forgetGuestSave();
  await Promise.all([
    clearLocalUserState(guestId),
    clearAdminResume(guestId),
    clearAdminResume(),
    OfflineQueue.dropOwner(guestId),
    clearReadCache(),
    clearUnscopedUserKeys({ guestId }),
    clearDeviceOwner(guestId),
  ]);
}
