import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile, UserType } from "../types/onboarding";
import type { EducatorProfile } from "../types/institution";
import { API, request } from "./api";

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
// Bumped by every cancel: an async patch/save that started before a wipe must
// not schedule a write or resurrect the local copy once the wipe has run.
let wipeEpoch = 0;

/** Drop the pending server write for one user, or for everyone when omitted. */
export function cancelPendingOnboardingDraft(userId?: string | null): void {
  wipeEpoch += 1;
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

function scheduleServerWrite(userId: string, draft: OnboardingDraft, token: PinnedToken): void {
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
    studentProfile: draft.studentProfile ?? {},
    educatorProfile: draft.educatorProfile ?? {},
  };
}

function queueServerWrite(userId: string, draft: OnboardingDraft, pinned?: PinnedToken): Promise<void> {
  const previous = serverWrites.get(userId) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      let headers: Record<string, string> | undefined;
      if (pinned) {
        const token = await pinned.catch(() => null);
        if (!token) return; // edited while signed out: nothing may be sent
        headers = { Authorization: `Bearer ${token}` };
      }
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

async function getLocalOnboardingDraft(userId?: string | null): Promise<OnboardingDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as OnboardingDraft) : null;
  } catch {
    return null;
  }
}

export async function getOnboardingDraft(
  userId?: string | null,
): Promise<OnboardingDraft | null> {
  const local = await getLocalOnboardingDraft(userId);
  if (!userId) return local;

  try {
    const remote = await request<OnboardingDraft | null>("/api/users/onboarding-draft");
    if (remote && (!local || String(remote.updatedAt ?? "") >= String(local.updatedAt ?? ""))) {
      await AsyncStorage.setItem(keyFor(userId), JSON.stringify(remote));
      return remote;
    }
    if (local) void queueServerWrite(userId, local);
  } catch {
    // Local-first fallback keeps onboarding usable while the server is down.
  }
  return local;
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
      .then(() => request(`/api/users/onboarding-draft`, { method: "DELETE", timeoutMs: 5000 }))
      .then(() => undefined);
    serverWrites.set(userId, deletion);
    await deletion.catch(() => undefined);
    if (serverWrites.get(userId) === deletion) serverWrites.delete(userId);
  }
}
