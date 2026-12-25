import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile, UserType } from "../types/onboarding";
import type { EducatorProfile } from "../types/institution";
import { API, request } from "./api";
import { tokenSubject } from "./tokenSubject";
import { withoutDeviceOnlyFields } from "./juniorSecondary";

export type OnboardingDraft = {
  userId?: string;
  mode?: "student" | "educator";
  choice?: UserType | "educator" | string;
  step?: number;
  studentProfile?: Partial<StartingPointProfile>;
  educatorProfile?: Partial<EducatorProfile> & {
    accessCode?: string;
    accessGranted?: boolean;
  };
  updatedAt: string;
};

const BASE_KEY = "@levelup_onboarding_draft_v1";
const serverWrites = new Map<string, Promise<void>>();

/**
 * Typing in a search field patches the draft on every keystroke. The local
 * copy is written immediately (nothing typed is lost on refresh), but the
 * server PUT is trailing-debounced and sends only the latest draft. It is
 * flushed on blur, stage/step change, unmount, and Continue, and cancelled by
 * every full wipe (clear, sign-out, sign-in/user switch) so a pending PUT can
 * never fire afterwards under another token or user.
 */
export const SERVER_DRAFT_DEBOUNCE_MS = 700;
type PinnedToken = Promise<string | null> | undefined;
const pendingServer = new Map<
  string,
  { timer: ReturnType<typeof setTimeout>; draft: OnboardingDraft; token: PinnedToken }
>();

/**
 * The token current when the learner made the edit. A write that fires later
 * (debounce, unmount flush) is sent with THIS token, never with whichever
 * token is current by then, so it can only ever reach the account that typed
 * it: after a user switch it is either that account's or rejected, and a
 * missing token skips the write. Undefined where no token reader exists.
 */
function pinToken(): PinnedToken {
  try {
    return typeof API?.getToken === "function" ? API.getToken() : undefined;
  } catch {
    return undefined;
  }
}
/**
 * Network writes are bound to the user the draft belongs to. Two browser tabs
 * share one stored token: if another account signs in, this tab's form still
 * holds the previous user's text, and `request` would attach the NEW token to
 * it. Every draft request therefore goes through here first and is skipped
 * unless the token about to be sent belongs to `userId`:
 *  - a token whose subject can be read must name that user;
 *  - a token whose subject cannot be read (opaque, or a claim-less token)
 *    proves nothing, so it must be the very token this user's form was opened
 *    under (`bindOnboardingDraftOwner`, called when the form mounts; bound
 *    lazily by the first draft call otherwise).
 * Only the skip decision reads the unverified claim; the server still
 * authenticates the token. A skip leaves the local copy, keyed by `userId`,
 * untouched. Returns null to skip, otherwise the Authorization header to send
 * (the exact token that was checked, so it cannot change between check and
 * send).
 */
const boundTokens = new Map<string, string>();

function tokenBelongsTo(userId: string, token: string): boolean {
  const subject = tokenSubject(token);
  if (subject) {
    const same = subject === String(userId);
    if (same) boundTokens.set(userId, token); // a refreshed token of the same user
    return same;
  }
  const bound = boundTokens.get(userId);
  if (bound === undefined) {
    boundTokens.set(userId, token); // first sight of an unreadable token: bind it
    return true;
  }
  return bound === token;
}

/**
 * Record the session this user's form was opened under. getOnboardingDraft
 * does it, and every form reads its draft when it mounts, so the binding
 * happens at mount; it is exported for a caller that writes without reading.
 */
export async function bindOnboardingDraftOwner(userId?: string | null): Promise<void> {
  if (!userId || typeof API?.getToken !== "function") return;
  try {
    const token = await API.getToken();
    if (token && !boundTokens.has(userId) && tokenBelongsTo(userId, token)) boundTokens.set(userId, token);
  } catch {
    // best-effort: the first draft call binds lazily
  }
}

async function draftRequestHeaders(
  userId: string,
  pinned?: PinnedToken,
): Promise<Record<string, string> | undefined | null> {
  if (typeof API?.getToken !== "function") return undefined; // no token reader: unchanged
  let current: string | null = null;
  try {
    current = await API.getToken();
  } catch {
    current = null;
  }
  let sent = current;
  if (pinned) {
    sent = await pinned.catch(() => null);
    if (!sent) return null; // edited while signed out: nothing may be sent
  }
  if (!sent) return null; // no session: there is no account to write to
  for (const token of new Set([current, sent])) {
    if (token && !tokenBelongsTo(userId, token)) return null;
  }
  return { Authorization: `Bearer ${sent}` };
}

/**
 * Thrown when the token about to be sent for a profile write does not belong
 * to the user whose form is open (another tab signed in as someone else).
 * Carries no token, user id, or form data.
 */
export const FINISH_ERROR_SESSION_CHANGED =
  "Your session changed in another tab, so we paused before saving anything else. Reload this page and sign in again to continue.";

export class SessionChangedError extends Error {
  constructor() {
    super("session_changed");
    this.name = "SessionChangedError";
  }
}

/**
 * Call sites MUST evaluate this themselves (`await checkedWriteHeaders(id)`)
 * and pass the result in: careerData.saveStartingPoint and
 * saveSubjectGrades swallow errors, so a check moved inside them would never
 * block anything and the guard would be silently disabled.
 *
 * The same subject check the draft requests use, for the writes that finish
 * onboarding (starting point, grades, completing the account, creating the
 * workspace). Returns the Authorization header for the exact token that was
 * checked (pass it as `headers` so it cannot change between check and send),
 * or undefined when there is nothing to check against (no user id, no token
 * reader, or no stored token: the request then behaves exactly as before).
 * Throws SessionChangedError when the stored token belongs to someone else.
 */
export async function checkedWriteHeaders(
  userId?: string | null,
): Promise<Record<string, string> | undefined> {
  if (!userId || typeof API?.getToken !== "function") return undefined;
  let token: string | null = null;
  try {
    token = await API.getToken();
  } catch {
    token = null;
  }
  if (!token) return undefined;
  if (!tokenBelongsTo(userId, token)) throw new SessionChangedError();
  return { Authorization: `Bearer ${token}` };
}

/** True while the stored token still belongs to `userId`. */
async function storedTokenIsFor(userId: string): Promise<boolean> {
  if (typeof API?.getToken !== "function") return true;
  try {
    const token = await API.getToken();
    return !token || tokenBelongsTo(userId, token);
  } catch {
    return true;
  }
}

// Bumped by every cancel: an async patch/save that started before a wipe must
// not schedule a write or resurrect the local copy once the wipe has run.
let wipeEpoch = 0;

/** Drop the pending server write for one user, or for everyone when omitted. */
export function cancelPendingOnboardingDraft(userId?: string | null): void {
  wipeEpoch += 1;
  if (userId) latestDrafts.delete(userId);
  else latestDrafts.clear();
  // A full wipe (sign-in, sign-out) ends every binding. A wipe of one user's
  // draft (clear) keeps it: its DELETE must still be checked against the
  // session that user's form was opened under.
  if (!userId) boundTokens.clear();
  discardPendingOnboardingDraft(userId);
}

/**
 * Drop the pending server write without marking a wipe: edits already in
 * flight still reach local storage. For a form that stops belonging to a user.
 */
export function discardPendingOnboardingDraft(userId?: string | null): void {
  for (const [id, entry] of [...pendingServer]) {
    if (userId && id !== userId) continue;
    clearTimeout(entry.timer);
    pendingServer.delete(id);
  }
}

/** Send the pending server write now (one user, or everyone when omitted). */
export async function flushOnboardingDraft(userId?: string | null): Promise<void> {
  const sends: Promise<void>[] = [];
  for (const [id, entry] of [...pendingServer]) {
    if (userId && id !== userId) continue;
    clearTimeout(entry.timer);
    pendingServer.delete(id);
    sends.push(queueServerWrite(id, entry.draft, entry.token).catch(() => undefined));
  }
  await Promise.all(sends);
}

/**
 * When the page becomes hidden (tab switch, app backgrounded, minimised), send
 * the pending debounced draft instead of waiting out the debounce. The flush
 * goes through the same queueServerWrite as every other draft write, so it is
 * checked against the token pinned at edit time: if another account signed in
 * meanwhile, nothing is sent. This is best effort and does NOT cover a tab
 * that is closed or reloaded outright: request() awaits the token and has no
 * keepalive, so a fetch started during unload can be cancelled. Web only.
 *
 * One listener per page: the handle lives on globalThis so a hot-reloaded copy
 * of this module replaces the previous listener instead of stacking another.
 */
const FLUSH_HANDLE = "__levelupDraftHiddenFlush";
function installPageLeaveFlush(): void {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return;
  const holder = globalThis as unknown as Record<string, { owner: object; listener: () => void } | undefined>;
  const owner = installPageLeaveFlush;
  if (holder[FLUSH_HANDLE]?.owner === owner) return;
  const previous = holder[FLUSH_HANDLE];
  if (previous && typeof document.removeEventListener === "function") {
    document.removeEventListener("visibilitychange", previous.listener);
  }
  const listener = () => {
    if (document.visibilityState === "hidden") void flushOnboardingDraft().catch(() => undefined);
  };
  holder[FLUSH_HANDLE] = { owner, listener };
  document.addEventListener("visibilitychange", listener);
}

function scheduleServerWrite(userId: string, draft: OnboardingDraft, token: PinnedToken): void {
  installPageLeaveFlush();
  const existing = pendingServer.get(userId);
  if (existing) clearTimeout(existing.timer);
  const timer = setTimeout(() => {
    void flushOnboardingDraft(userId);
  }, SERVER_DRAFT_DEBOUNCE_MS);
  pendingServer.set(userId, { timer, draft, token });
}

function keyFor(userId?: string | null): string {
  return userId ? `${BASE_KEY}:${userId}` : BASE_KEY;
}

function serverPayload(draft: OnboardingDraft) {
  return {
    mode: draft.mode,
    choice: draft.choice,
    step: draft.step ?? 0,
    // A JS student's free-text interests stay in the device copy of the draft.
    studentProfile: draft.studentProfile ? withoutDeviceOnlyFields(draft.studentProfile) : {},
    educatorProfile: draft.educatorProfile ?? {},
  };
}

function queueServerWrite(userId: string, draft: OnboardingDraft, pinned?: PinnedToken): Promise<void> {
  const previous = serverWrites.get(userId) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      const headers = await draftRequestHeaders(userId, pinned);
      if (!headers && typeof API?.getToken === "function") return; // not this user's session
      await request(`/api/users/onboarding-draft`, {
        method: "PUT",
        timeoutMs: 5000,
        body: JSON.stringify(serverPayload(draft)),
        ...(headers ? { headers } : {}),
      });
    })
    .then(() => undefined);
  serverWrites.set(userId, next);
  void next.then(
    () => { if (serverWrites.get(userId) === next) serverWrites.delete(userId); },
    () => { if (serverWrites.get(userId) === next) serverWrites.delete(userId); },
  );
  return next;
}

/** Rewrite this device's copy of a draft only; nothing is sent. */
export async function editLocalOnboardingDraft(
  userId: string,
  edit: (draft: OnboardingDraft) => OnboardingDraft,
): Promise<void> {
  const draft = await getLocalOnboardingDraft(userId);
  if (draft) await AsyncStorage.setItem(keyFor(userId), JSON.stringify(edit(draft)));
}

export async function getLocalOnboardingDraft(userId?: string | null): Promise<OnboardingDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as OnboardingDraft) : null;
  } catch {
    return null;
  }
}

/**
 * A professional's stack and goal are never in the server draft, so the server
 * copy winning must not wipe them from this device (both drafts are this
 * user's: the local one is read under their id).
 */
function withDeviceStack(remote: OnboardingDraft, local: OnboardingDraft | null): OnboardingDraft {
  const { professionalStack, professionalGoal } = local?.studentProfile ?? {};
  if ((!professionalStack && !professionalGoal) || remote.choice !== "professional" || local?.choice !== remote.choice) return remote;
  return { ...remote, studentProfile: { ...remote.studentProfile, professionalStack, professionalGoal } };
}

export async function getOnboardingDraft(
  userId?: string | null,
): Promise<OnboardingDraft | null> {
  await bindOnboardingDraftOwner(userId);
  const local = await getLocalOnboardingDraft(userId);
  if (!userId) return local;

  try {
    const headers = await draftRequestHeaders(userId);
    // Another account's token is stored: its server draft is not this user's,
    // and must not be copied under this user's local key either.
    if (!headers && typeof API?.getToken === "function") return local;
    const remote = await request<OnboardingDraft | null>("/api/users/onboarding-draft", headers ? { headers } : {});
    if (!(await storedTokenIsFor(userId))) return local;
    const winner = remote && withDeviceStack(remote, local);
    if (winner && (!local || String(winner.updatedAt ?? "") >= String(local.updatedAt ?? ""))) {
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify(winner));
      return winner;
    }
    if (local) void queueServerWrite(userId, local);
  } catch {
    // Local-first fallback keeps onboarding usable while the server is down.
  }
  return local;
}

/**
 * The last draft written on this page, per user. A form tells nobody else what
 * it holds, but it writes every change here, so this is how the page's way out
 * (OnboardingBackGuard) knows whether anything was changed.
 */
const latestDrafts = new Map<string, OnboardingDraft>();
const draftListeners = new Set<(userId: string, draft: OnboardingDraft) => void>();

/** Calls `listener` with the draft this user has now, if any, and with every later one. */
export function watchOnboardingDraft(userId: string, listener: (draft: OnboardingDraft) => void): () => void {
  const own = (id: string, draft: OnboardingDraft) => { if (id === userId) listener(draft); };
  draftListeners.add(own);
  const now = latestDrafts.get(userId);
  if (now) listener(now);
  return () => { draftListeners.delete(own); };
}

export async function saveOnboardingDraft(
  draft: Omit<OnboardingDraft, "updatedAt"> & { updatedAt?: string },
  options: { debounceServer?: boolean; pinned?: PinnedToken } = {},
): Promise<void> {
  const epoch = wipeEpoch;
  const pinned = options.debounceServer ? (options.pinned ?? pinToken()) : undefined;
  const full: OnboardingDraft = {
    ...draft,
    updatedAt: draft.updatedAt ?? new Date().toISOString(),
  };
  if (full.userId) {
    const { userId } = full;
    latestDrafts.set(userId, full);
    draftListeners.forEach((tell) => tell(userId, full));
  }
  try {
    await AsyncStorage.setItem(keyFor(full.userId), JSON.stringify(full));
  } catch {
    // Draft persistence is best-effort; the server remains the cross-device copy.
  }
  if (!full.userId || epoch !== wipeEpoch) return;
  if (options.debounceServer) {
    scheduleServerWrite(full.userId, full, pinned);
    return;
  }
  // An immediate write supersedes (and includes) anything still pending.
  const pending = pendingServer.get(full.userId);
  if (pending) {
    clearTimeout(pending.timer);
    pendingServer.delete(full.userId);
  }
  await queueServerWrite(full.userId, full).catch(() => undefined);
}

export async function patchOnboardingDraft(
  userId: string | undefined | null,
  patch: Partial<OnboardingDraft>,
  options: { immediate?: boolean } = {},
): Promise<void> {
  const epoch = wipeEpoch;
  const pinned = options.immediate ? undefined : pinToken();
  // Patches are emitted on every form change; use the local snapshot here so
  // a field edit does not trigger a server GET before every server PUT.
  const current = await getLocalOnboardingDraft(userId);
  // A wipe (sign-out, user switch, clear) landed while the snapshot was read.
  if (epoch !== wipeEpoch) return;
  await saveOnboardingDraft(
    {
      ...(current ?? {}),
      ...patch,
      userId: userId ?? current?.userId,
    },
    // The local copy is always immediate; only the network write is debounced.
    { debounceServer: !options.immediate, pinned },
  );
}

export async function clearOnboardingDraft(userId?: string | null): Promise<void> {
  // Synchronously, before any await: nothing pending may fire after a wipe.
  cancelPendingOnboardingDraft(userId);
  try {
    if (userId) {
      await AsyncStorage.removeItem(keyFor(userId));
    } else {
      await AsyncStorage.removeItem(BASE_KEY);
    }
  } catch {
    // ignore
  }
  if (userId) {
    const previous = serverWrites.get(userId) ?? Promise.resolve();
    const deletion = previous
      .catch(() => undefined)
      .then(async () => {
        const headers = await draftRequestHeaders(userId);
        if (!headers && typeof API?.getToken === "function") return; // not this user's session
        await request(`/api/users/onboarding-draft`, {
          method: "DELETE",
          timeoutMs: 5000,
          ...(headers ? { headers } : {}),
        });
      })
      .then(() => undefined);
    serverWrites.set(userId, deletion);
    await deletion.catch(() => undefined);
    if (serverWrites.get(userId) === deletion) serverWrites.delete(userId);
  }
}
