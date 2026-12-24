/**
 * Account/device-scoped offline storage for career intelligence.
 *
 * Career payloads and pending mutations are encrypted with AES-256-GCM. The
 * key is kept in SecureStore on native and the account/install namespace is
 * part of both the storage key and authenticated data, so one account cannot
 * read another account's cached path or replay its queue on this install.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import {
  AESEncryptionKey,
  AESKeySize,
  AESSealedData,
  aesDecryptAsync,
  aesEncryptAsync,
} from "expo-crypto";
import { Buffer } from "@craftzdog/react-native-buffer";
import { API_BASE, API } from "./api";
import { getOrCreateDeviceId } from "./deviceId";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { getSavedSessionProfile } from "./sessionProfile";
import { isOnlyOnDevice, localSavedId } from "./personalRows";
import { endpointFamily, evictOldestNonValuableFirst, isUserDataEndpoint } from "./queueValue";

const CACHE_PREFIX = "@sifter_career_cache_v2_";
const QUEUE_PREFIX = "@sifter_career_write_queue_v2_";
const KEY_PREFIX = "sifter_career_aes_v2_";
const MAX_QUEUE_SIZE = 1000;
const IS_WEB = Platform.OS === "web";

let activeUserId: string | null = null;
let activeDeviceId: string | null = null;
let encryptionKeyPromise: Promise<AESEncryptionKey | null> | null = null;
let queueMutationTail: Promise<void> = Promise.resolve();

/**
 * On web several tabs share one stored queue, so the in-memory locks below are
 * not enough: without this, two tabs that come back online together would both
 * send the same note. Falls back to the in-memory lock where Web Locks is missing.
 */
function withBrowserLock<T>(name: string, operation: () => Promise<T>): Promise<T> {
  const locks = IS_WEB && typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!locks?.request) return operation();
  return locks.request(name, operation) as Promise<T>;
}

function withQueueMutationLock<T>(operation: () => Promise<T>): Promise<T> {
  const locked = () => withBrowserLock("sifter-career-queue-store", operation);
  const result = queueMutationTail.then(locked, locked);
  queueMutationTail = result.then(() => undefined, () => undefined);
  return result;
}

const SAVED_CACHE_KEY = "saved_items";
const savesListeners = new Set<() => void>();
export const savesChanged = (): void => { [...savesListeners].forEach((listener) => listener()); };
/** Another tab wrote or removed something in the storage both share. */
const onStorage = ({ key }: StorageEvent) => {
  if (key === null || key.startsWith(QUEUE_PREFIX) || (key.startsWith(CACHE_PREFIX) && key.endsWith(`_${SAVED_CACHE_KEY}`))) savesChanged();
};

/**
 * Hear when what waits on this device, this device's copy of the saved items or
 * the account in use may have changed, whichever tab changed it. Look again then.
 */
export function onSavesChanged(listener: () => void): () => void {
  if (IS_WEB && !savesListeners.size) window.addEventListener("storage", onStorage);
  savesListeners.add(listener);
  return () => {
    savesListeners.delete(listener);
    if (IS_WEB && !savesListeners.size) window.removeEventListener("storage", onStorage);
  };
}

interface CacheEntry<T> {
  value: T;
  ts: number;
  ttl: number;
}

function storagePart(value: string): string {
  return encodeURIComponent(value).replace(/%/g, "_");
}

function activeNamespace(): string | null {
  if (!activeUserId || !activeDeviceId) return null;
  return `${storagePart(activeUserId)}_${storagePart(activeDeviceId)}`;
}

function cacheStorageKey(key: string): string | null {
  const namespace = activeNamespace();
  return namespace ? `${CACHE_PREFIX}${namespace}_${storagePart(key)}` : null;
}

function queueStorageKey(): string | null {
  const namespace = activeNamespace();
  return namespace ? `${QUEUE_PREFIX}${namespace}` : null;
}

function encryptionKeyStorageKey(): string | null {
  const namespace = activeNamespace();
  return namespace ? `${KEY_PREFIX}${namespace}` : null;
}

async function getEncryptionKey(): Promise<AESEncryptionKey | null> {
  if (!activeNamespace()) return null;
  if (!encryptionKeyPromise) {
    encryptionKeyPromise = (async () => {
      const storageKey = encryptionKeyStorageKey();
      if (!storageKey) return null;
      try {
        const encoded = IS_WEB
          ? await AsyncStorage.getItem(storageKey)
          : await SecureStore.getItemAsync(storageKey);
        if (encoded) return AESEncryptionKey.import(encoded, "base64");

        const key = await AESEncryptionKey.generate(AESKeySize.AES256);
        const exported = await key.encoded("base64");
        if (IS_WEB) await AsyncStorage.setItem(storageKey, exported);
        else await SecureStore.setItemAsync(storageKey, exported);
        return key;
      } catch {
        // Never fall back to plaintext career storage.
        return null;
      }
    })();
  }
  return encryptionKeyPromise;
}

async function encryptJson(
  value: unknown,
  associatedData: string,
  knownKey?: AESEncryptionKey,
): Promise<string | null> {
  const key = knownKey ?? (await getEncryptionKey());
  if (!key) return null;
  try {
    const sealed = await aesEncryptAsync(
      Buffer.from(JSON.stringify(value), "utf8"),
      key,
      { additionalData: Buffer.from(associatedData, "utf8") },
    );
    return JSON.stringify({ version: 1, combined: await sealed.combined("base64") });
  } catch {
    return null;
  }
}

async function decryptJson<T>(
  raw: string,
  associatedData: string,
  knownKey?: AESEncryptionKey,
): Promise<T | null> {
  const key = knownKey ?? (await getEncryptionKey());
  if (!key) return null;
  try {
    const envelope = JSON.parse(raw) as { version?: number; combined?: string };
    if (envelope.version !== 1 || !envelope.combined) return null;
    const sealed = AESSealedData.fromCombined(envelope.combined);
    const plaintext = await aesDecryptAsync(sealed, key, {
      output: "bytes",
      additionalData: Buffer.from(associatedData, "utf8"),
    });
    return JSON.parse(Buffer.from(plaintext).toString("utf8")) as T;
  } catch {
    return null;
  }
}

/**
 * Select the account and installation namespace used by career offline data.
 *
 *  - null: a full sign-out. Every account's cache, queue and key is removed,
 *    except the changes the learner was told are kept (see keepOnSignOut).
 *  - null with keepStored: a "continue later" sign-out or an expired session.
 *    The account is deselected but its unsent writes stay for when it returns.
 *  - null with keepOthers: a guest signed out. Only the guest's own is removed.
 *  - null with deleted: the account is gone, so nothing is kept for it.
 *  - an account with dropOthers: a non-guest account signed in. Whatever other
 *    accounts left behind is removed, the same policy as OfflineQueue.dropForeign.
 *  - an account without it (a guest, or a stored session opened again): the
 *    account this tab had open keeps its unsent writes, not its cached copies.
 */
export async function setCareerCacheIdentity(
  userId: string | null,
  options: { keepStored?: boolean; dropOthers?: boolean; keepOthers?: boolean; deleted?: boolean } = {},
): Promise<void> {
  const nextUserId = userId?.trim() || null;
  // What is still on its way for an account that is not coming back here is not kept.
  if (options.deleted || options.keepOthers) sending.forEach((entry) => { if (entry.account.userId === activeUserId) entry.forget = true; });
  // This device removes the account's key below, and may put it back for what then fails.
  else if (!nextUserId && !options.keepStored) sending.forEach((entry) => { if (entry.account.userId === activeUserId) entry.restoreKey = true; });
  // Nor once somebody else has signed in. A guest leaves other people's work alone.
  const others = nextUserId ? sending.filter((entry) => entry.account.userId !== nextUserId) : [];
  if (others.length && (options.dropOthers || !(await guestIsSignedIn()))) others.forEach((entry) => { entry.forget = true; });
  let kept: string | null = null;
  if (!(nextUserId && activeUserId === nextUserId && activeDeviceId)) {
    if (activeUserId && !options.keepStored) {
      const told = nextUserId || options.deleted || options.keepOthers ? undefined : toldKept;
      kept = await clearCareerCacheUserState({ keepUnsent: Boolean(nextUserId) && !options.dropOthers, keep: told });
    }
    toldKept = new Set();
    activeUserId = nextUserId;
    activeDeviceId = nextUserId ? await getOrCreateDeviceId().catch(() => null) : null;
    encryptionKeyPromise = null;
    savesChanged();
  }
  if (options.dropOthers || (!nextUserId && !options.keepStored && !options.keepOthers)) await dropOtherAccounts(kept);
}

/** Removes what every account but the selected one (or `kept`) left; with none, everything. */
async function dropOtherAccounts(kept: string | null): Promise<void> {
  // Without a device id nothing of this account can be read now, but it is still theirs.
  const own = kept ?? activeNamespace() ?? (activeUserId ? `${storagePart(activeUserId)}_` : null);
  try {
    const foreign = (await AsyncStorage.getAllKeys()).filter(
      (key) => [QUEUE_PREFIX, CACHE_PREFIX, KEY_PREFIX].some((p) => key.startsWith(p) && !(own && key.startsWith(p + own))),
    );
    if (foreign.length) await AsyncStorage.multiRemove(foreign);
  } catch {}
}

/** The changes the sign-out question said are kept, by id. */
let toldKept: ReadonlySet<string> = new Set();

/** Call when the learner signs out after reading the question, with `kept` as signOutWork gave it. */
export function keepOnSignOut(kept: string[]): void {
  toldKept = new Set(kept);
}

/**
 * Remove encrypted career cache and, unless `keepUnsent`, queued mutations and
 * the account key. One that began to wait here only after the learner was told
 * that it is kept (`keep`) stays, with the key. Answers with the account's
 * namespace then.
 */
export async function clearCareerCacheUserState(options: { keepUnsent?: boolean; keep?: ReadonlySet<string> } = {}): Promise<string | null> {
  // In turn with whatever is being put in the queue, so that is either seen here or finds nobody signed in.
  return withQueueMutationLock(async () => {
    const namespace = activeNamespace();
    const keyStorageKey = encryptionKeyStorageKey();
    const kept = options.keep?.size ? (await loadQueue()).filter((op) => options.keep!.has(op.id)) : [];
    const keepQueue = options.keepUnsent || (kept.length > 0 && (await saveQueue(kept)));
    try {
      const keys = await AsyncStorage.getAllKeys();
      const remove = keys.filter((key) =>
        Boolean(namespace && (key.startsWith(`${CACHE_PREFIX}${namespace}_`) || (!keepQueue && key === `${QUEUE_PREFIX}${namespace}`))),
      );
      if (remove.length) await AsyncStorage.multiRemove(remove);
    } catch {}
    if (keyStorageKey && !keepQueue) {
      try {
        if (IS_WEB) await AsyncStorage.removeItem(keyStorageKey);
        else await SecureStore.deleteItemAsync(keyStorageKey);
      } catch {}
    }
    activeUserId = null;
    activeDeviceId = null;
    encryptionKeyPromise = null;
    savesChanged();
    return keepQueue ? namespace : null;
  });
}

/** Read a fresh encrypted cached value; returns null if missing or expired. */
export async function getCached<T>(key: string): Promise<T | null> {
  return readCached<T>(key, false);
}

/** Read an encrypted value after its refresh TTL, for offline review. */
export async function getCachedStale<T>(key: string): Promise<T | null> {
  return readCached<T>(key, true);
}

async function readCached<T>(key: string, allowExpired: boolean): Promise<T | null> {
  const storageKey = cacheStorageKey(key);
  if (!storageKey) return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (!raw) return null;
    const entry = await decryptJson<CacheEntry<T>>(raw, storageKey);
    if (!entry || typeof entry.ts !== "number" || typeof entry.ttl !== "number") {
      await AsyncStorage.removeItem(storageKey).catch(() => {});
      return null;
    }
    if (!allowExpired && Date.now() - entry.ts > entry.ttl) return null;
    return entry.value;
  } catch {
    return null;
  }
}

/** Cache only an encrypted value; failure never writes plaintext. */
export async function setCached<T>(key: string, value: T, ttlMs: number): Promise<void> {
  const storageKey = cacheStorageKey(key);
  if (!storageKey) return;
  try {
    const encrypted = await encryptJson({ value, ts: Date.now(), ttl: ttlMs }, storageKey);
    if (!encrypted) return;
    await AsyncStorage.setItem(storageKey, encrypted);
    if (key === SAVED_CACHE_KEY) savesChanged();
  } catch {}
}

export interface WriteOp {
  id: string;
  endpoint: string;
  method: "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  createdAt: number;
  /**
   * The account that made the write. queueWrite stamps it (the caller's
   * explicit id, else the career-cache identity at queue time) and flushQueue
   * replays the item only under that account's own token. Items queued before
   * this field existed have none (see USER_DATA_ENDPOINT_PREFIXES).
   */
  ownerUserId?: string;
  /**
   * Set aside for the learner, never resent by itself: a note the server did
   * not accept, or a guidance path that could not safely replace the account's.
   */
  refused?: boolean;
  /**
   * Guidance path only: the server's `updatedAt` this save was made on top of
   * (absent: none that this device knew of). Only ever compared for equality,
   * so no clock has to be right.
   */
  baseUpdatedAt?: string;
  /**
   * Guidance path only: the unsent paths this one replaced (see comparablePath).
   * One may have reached the server although its reply was lost.
   */
  replaced?: string[];
  /** Removal of a saved item only: which item it is (see localSavedId), when this device knows. */
  item?: string;
}

/** The account a write belongs to, taken when it starts so a switch cannot move it. */
export interface CareerAccount {
  userId: string;
  namespace: string;
  key: Promise<AESEncryptionKey | null>;
}

export function careerAccount(): CareerAccount | null {
  const namespace = activeNamespace();
  return namespace && activeUserId
    ? { userId: activeUserId, namespace, key: getEncryptionKey() }
    : null;
}

/** False once another account (or nobody) is selected. */
export function isCurrentAccount(account: CareerAccount | null): boolean {
  return (account?.namespace ?? null) === activeNamespace();
}

/** The account that is writing: `account`, or the one selected now. */
function requireIdentity(account?: CareerAccount | null): CareerAccount {
  const current = careerAccount();
  if (!current) throw new Error("CAREER_CACHE_IDENTITY_REQUIRED");
  if (account && !isCurrentAccount(account)) throw new Error("CAREER_ACCOUNT_CHANGED");
  return account ?? current;
}

/**
 * Endpoints whose queued writes hold data the user would lose
 * (USER_DATA_ENDPOINT_PREFIXES in ./queueValue) are never dropped on a session
 * mismatch, owner-tagged or not (analytics events and unrecognised endpoints
 * are), and are evicted last when the queue is full.
 *
 * Owner-less (legacy) items. The queue is stored per account, so an item found
 * in this account's queue was queued while this account was the career-cache
 * identity; that identity is the only owner we can recover for it.
 *   - Endpoints below hold data the user would lose (saved items, notes, the
 *     guidance path, grades): they are never dropped for lack of an owner. They
 *     are replayed only while the stored token's subject IS that identity, and
 *     otherwise stay queued untouched until the right account is signed in.
 *   - Every other legacy item (analytics events and anything unrecognised) is
 *     dropped: with no owner it must not be sent under whatever token is stored.
 */
function isLegacyKeepEndpoint(endpoint: string): boolean {
  return isUserDataEndpoint(endpoint);
}

/** A write has its id and time from the press on (see onItsWay); one that never went out gets them in the queue. */
type Press = Partial<Pick<WriteOp, "id" | "createdAt">>;
export type QueuableOp = Omit<WriteOp, "id" | "createdAt"> & Press;

/**
 * One account's stored queue. A flush holds on to the one it started with, so
 * that signing out or switching account mid-request cannot make it update
 * another account's queue, or leave a sent note behind to be sent again.
 */
interface QueueStore {
  storageKey: string;
  key: AESEncryptionKey;
}

async function loadQueue(store?: QueueStore): Promise<WriteOp[]> {
  const storageKey = store?.storageKey ?? queueStorageKey();
  if (!storageKey) return [];
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = await decryptJson<WriteOp[]>(raw, storageKey, store?.key);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveQueue(queue: WriteOp[], store?: QueueStore): Promise<boolean> {
  const storageKey = store?.storageKey ?? queueStorageKey();
  if (!storageKey) return false;
  try {
    const encrypted = await encryptJson(queue, storageKey, store?.key);
    if (!encrypted) return false;
    await AsyncStorage.setItem(storageKey, encrypted);
    savesChanged();
    return true;
  } catch {
    return false;
  }
}

/**
 * Enqueue an authenticated-account write to replay later. The item is stamped
 * with its owner: `op.ownerUserId` when the caller knows the acting user, else
 * the account this queue belongs to. The result carries `queued`: false if the
 * write was evicted at once because the queue is full of more valuable writes.
 * Pass the `account` that started the write to refuse it after a switch.
 */
export async function queueWrite(
  op: QueuableOp,
  account?: CareerAccount | null,
): Promise<WriteOp & { queued: boolean }> {
  return withQueueMutationLock(async () => {
    const owner = requireIdentity(account);
    return appendToQueue(await loadQueue(), op, owner);
  });
}

/** Call inside the mutation lock, with the account whose queue `existing` is. */
async function appendToQueue(existing: WriteOp[], op: QueuableOp, account: CareerAccount): Promise<WriteOp & { queued: boolean }> {
  requireIdentity(account); // it may have changed while the queue was read
  const { entry, queue: trimmed } = withEntry(existing, op, account);
  if (!(await saveQueue(trimmed))) throw new Error("CAREER_QUEUE_STORAGE_UNAVAILABLE");
  // It waits here now, also while the queue sends it: it is no longer a direct write.
  sending = sending.filter((other) => other.op.id !== op.id);
  // `queued` is false when a full queue evicted this very write (analytics or
  // an unrecognised endpoint arriving behind a queue of user data).
  return { ...entry, queued: trimmed.some((queuedOp) => queuedOp.id === entry.id) };
}

/** The queue with this write in it, in place of what it replaces there. Every write enters a queue this way. */
function withEntry(existing: WriteOp[], op: QueuableOp, account: CareerAccount): { entry: WriteOp; queue: WriteOp[] } {
  let entry: WriteOp = {
    ...op,
    ownerUserId: op.ownerUserId || account.userId,
    id: op.id ?? newWriteId(),
    createdAt: op.createdAt ?? Date.now(),
  };
  const replaced = existing.filter((older) => (older.ownerUserId ?? account.userId) === entry.ownerUserId && isReplacedBy(older, entry));
  if (isGuidancePut(entry) && replaced.length) {
    const previous = replaced[replaced.length - 1];
    entry = {
      ...entry,
      body: withEarlierSave(entry.body as GuidancePayload, previous.body as GuidancePayload),
      baseUpdatedAt: previous.baseUpdatedAt,
      replaced: replaced.flatMap((older) => [...(older.replaced ?? []), comparablePath((older.body as GuidancePayload).path)]).slice(-5),
    };
  }
  // The same note again: the waiting one stays as it is, but a refused one is tried anew.
  const same = replaced.length === 1 && isNoteWrite(entry) && !replaced[0].refused && (replaced[0].body as NotePayload).body === (entry.body as NotePayload).body;
  if (same) return { entry: replaced[0], queue: existing };
  const queue = [...existing.filter((older) => !replaced.includes(older)), entry];
  // A full queue evicts analytics and unrecognised writes before user data.
  return { entry, queue: evictOldestNonValuableFirst(queue, queue.length - MAX_QUEUE_SIZE, (item) => isUserDataEndpoint(item.endpoint)) };
}

const newWriteId = () => `w_${Date.now()}_${Math.random().toString(36).slice(2)}`;

/**
 * A path or an item's note takes the place of the one waiting, and the removal
 * of an item that of its save. Saves stay next to each other: the flush settles them.
 */
function isReplacedBy(older: WriteOp, newer: WriteOp): boolean {
  if (isGuidancePut(newer)) return isWaitingPath(older);
  if (isNoteWrite(newer)) return Boolean((newer.body as NotePayload).entityId) && isNoteWrite(older) && subjectOf(older) === subjectOf(newer);
  return newer.method === "DELETE" && Boolean(newer.item) && isSavedItemWrite(older) && older.method === "POST" && subjectOf(older) === subjectOf(newer);
}

/** What a write is about. Of two writes about the same thing the later one counts. */
function subjectOf(op: WriteOp): string {
  const body = op.body as { entityType?: string; entityId?: string; id?: string } | undefined;
  if (isSavedItemWrite(op)) return `saved ${op.method === "DELETE" ? op.item ?? op.endpoint : localSavedId((body ?? {}) as SavedEntity)}`;
  if (isGuidancePut(op)) return op.refused ? "path set aside" : "path";
  // A note that belongs to no item is always one more note, even with the same words.
  return isNoteWrite(op) && body?.entityId ? `note ${JSON.stringify([body.entityType, body.entityId])}` : op.id;
}

const SAVED_ENDPOINT = "/api/career/saved";
const isSavedItemWrite = (op: Pick<WriteOp, "endpoint">) => endpointFamily(op.endpoint) === SAVED_ENDPOINT;
const isNoteWrite = (op: Pick<WriteOp, "endpoint" | "method" | "body">) =>
  op.endpoint === NOTES_ENDPOINT && op.method === "POST" && !(op.body as { id?: string } | undefined)?.id;

type SavedEntity = { entityType: string; entityId: string };
export const savedItemEndpoint = (id: string) => `${SAVED_ENDPOINT}/${encodeURIComponent(id)}`;

/**
 * Does this write remove that item? A removal pressed before the account had
 * answered the save names the item by its id on this device.
 */
export const removesSavedItem = (op: Pick<WriteOp, "endpoint" | "method">, item: SavedEntity & { id?: string }): boolean =>
  op.method === "DELETE" && [localSavedId(item), ...(item.id ? [item.id] : [])].some((id) => op.endpoint === savedItemEndpoint(id));

/** This account's saves and removals of items that are not on the server yet, oldest first. */
export async function waitingSavedWrites(): Promise<WriteOp[]> {
  const queue = await withQueueMutationLock(() => loadQueue());
  return queue.filter((op) => isSavedItemWrite(op) && (op.ownerUserId ?? activeUserId) === activeUserId);
}

/** What this account would lose if this device forgot it: nothing here is confirmed on the account. */
export interface UnsentWork {
  saves: number;
  removals: number;
  notes: number;
  /** Choices, not only the step the learner is on. */
  guidance: boolean;
}

const SAVE_MARKS = ["resume", "snapshotId", "createdAt", "updatedAt", "keptAs", "reportPathContext"];

/** What the learner chose in a path, without the step they are on and the marks of each save. */
function guidanceChoices(path: PathRecord | undefined): string {
  const choices = JSON.parse(JSON.stringify(path ?? {}, (key, value) => (SAVE_MARKS.includes(key) ? undefined : value))) as PathRecord;
  const isEmpty = (value: unknown) => !value || (typeof value === "object" && !Object.keys(value).length);
  return comparable(PATH_KEYS.map((key) => (isEmpty(choices[key]) ? null : choices[key])));
}

/** Counts it, including what was set aside for the learner. Null when there is none. */
export async function unsentWork(): Promise<UnsentWork | null> {
  return countWork(latestOf(await withQueueMutationLock(ownQueue)));
}

/**
 * What the question before a sign-out has to say. A change is either in `waits`
 * (it is in the queue, also while that is being sent), and goes with a sign-out,
 * or in `onItsWay` (sent directly, no answer yet), and is kept if it then fails.
 * It is counted once: read in turn with whatever moves it from one to the other.
 */
export async function signOutWork(): Promise<{ waits: UnsentWork | null; onItsWay: UnsentWork | null; kept: string[] }> {
  const [queued, going] = await withQueueMutationLock(async () => {
    const own = await ownQueue();
    return [own, sending.filter((entry) => isCurrentAccount(entry.account)).map((entry) => entry.op)];
  });
  const latest = latestOf([...queued, ...going]);
  return {
    waits: await countWork(latest.filter((op) => queued.includes(op))),
    onItsWay: await countWork(latest.filter((op) => going.includes(op))),
    kept: going.map((op) => op.id),
  };
}

/** Without the writes that a later one about the same thing makes void. */
const latestOf = (ops: WriteOp[]) => [...new Map(ops.map((op) => [subjectOf(op), op])).values()];

/** Call inside the mutation lock. */
async function ownQueue(): Promise<WriteOp[]> {
  return (await loadQueue()).filter((op) => (op.ownerUserId ?? activeUserId) === activeUserId);
}

async function countWork(own: WriteOp[]): Promise<UnsentWork | null> {
  const items = (method: WriteOp["method"]) => own.filter((op) => isSavedItemWrite(op) && op.method === method).length;
  const paths = own.filter(isGuidancePut).map((op) => (op.body as GuidancePayload).path);
  const known = paths.length ? (await lastKnownGuidance())?.data?.path : undefined;
  const knownVersions = new Set(versionsOf(known ?? {}).map((entry) => entry.snapshotId));
  const work = {
    saves: items("POST"),
    removals: items("DELETE"),
    notes: own.filter((op) => endpointFamily(op.endpoint) === NOTES_ENDPOINT).length,
    guidance: paths.some((path) => versionsOf(path).some((entry) => !knownVersions.has(entry.snapshotId)) || guidanceChoices(path) !== guidanceChoices(known)),
  };
  return Object.values(work).some(Boolean) ? work : null;
}

/** A direct write that has no answer yet. It leaves the list when it is answered or put in the queue. */
interface Sending {
  account: CareerAccount;
  op: WriteOp;
  /** Its owner is not coming back to this device, or somebody else uses it now. */
  forget?: boolean;
  /** Its owner signed out here, which removed the key. Removed any other way, it is not put back. */
  restoreKey?: boolean;
}
let sending: Sending[] = [];

/**
 * Run a direct write that queues itself when it fails. `write` gets the one
 * write this is from the press on, to queue under the same id. If its owner has
 * signed out by then it cannot, and nobody is told: it is put in the owner's
 * queue instead, for the next time they sign in here.
 */
export async function onItsWay<T extends { status: string }>(account: CareerAccount | null, op: QueuableOp, write: (op: WriteOp) => Promise<T>): Promise<T> {
  const pressed: WriteOp = { ...op, id: newWriteId(), createdAt: Date.now() };
  if (!account) return write(pressed);
  const entry: Sending = { account, op: pressed };
  sending.push(entry);
  savesChanged();
  let settled = false;
  try {
    const result = await write(pressed);
    settled = result.status === "real";
    return result;
  } finally {
    if (!settled && sending.includes(entry) && !isCurrentAccount(account)) await keepForOwner(entry).catch(() => undefined);
    sending = sending.filter((other) => other !== entry);
    savesChanged();
  }
}

interface SignedIn { id?: string; auth_provider?: string }
const guestIsSignedIn = async () => (await getSavedSessionProfile<SignedIn>())?.auth_provider === "guest";

async function keepForOwner(entry: Sending): Promise<void> {
  const { account, op } = entry;
  const heldKey = await account.key;
  const signedIn = await getSavedSessionProfile<SignedIn>(); // in any tab
  if (!heldKey || (signedIn?.id && signedIn.id !== account.userId && signedIn.auth_provider !== "guest")) return;
  await withQueueMutationLock(async () => {
    // A full sign-out removed the account's key with its queue. The key it has now, if any, is the one to use.
    const keyName = `${KEY_PREFIX}${account.namespace}`;
    const stored = IS_WEB ? await AsyncStorage.getItem(keyName) : await SecureStore.getItemAsync(keyName);
    const encoded = stored ?? (await heldKey.encoded("base64"));
    const store: QueueStore = { storageKey: `${QUEUE_PREFIX}${account.namespace}`, key: stored ? await AESEncryptionKey.import(stored, "base64") : heldKey };
    const queue = await loadQueue(store);
    if (entry.forget || (!stored && !entry.restoreKey)) return;
    if (!stored) {
      if (IS_WEB) await AsyncStorage.setItem(keyName, encoded);
      else await SecureStore.setItemAsync(keyName, encoded);
    }
    await saveQueue(withEntry(queue, op, account).queue, store);
  });
}

/** Cancel an optimistic save before it has reached the server. */
export async function cancelQueuedSave(account: CareerAccount | null, entityType: string, entityId: string): Promise<void> {
  await dropQueued(account, (op) => {
    if (op.endpoint !== "/api/career/saved" || op.method !== "POST") return false;
    const body = op.body as { entityType?: string; entityId?: string } | undefined;
    return body?.entityType === entityType && body?.entityId === entityId;
  });
}

async function accountQueue(account: CareerAccount | null): Promise<QueueStore | null> {
  const key = await account?.key;
  return account && key ? { storageKey: `${QUEUE_PREFIX}${account.namespace}`, key } : null;
}

/** Remove writes from one account's queue, even if it is no longer signed in. */
async function dropQueued(account: CareerAccount | null, drop: (op: WriteOp) => boolean): Promise<void> {
  const store = await accountQueue(account);
  if (!store) return;
  await withQueueMutationLock(async () => {
    const queue = await loadQueue(store);
    const remaining = queue.filter((op) => !drop(op));
    if (remaining.length !== queue.length) await saveQueue(remaining, store);
  });
}

/** One direct save, and what was already queued for the same data when it began. */
export interface WriteTicket {
  account: CareerAccount | null;
  queuedIds: ReadonlySet<string>;
}

/** Call first in a direct save whose data may also have older writes queued. */
export async function beginWrite(endpoint: string): Promise<WriteTicket> {
  const account = careerAccount();
  const store = await accountQueue(account);
  const queue = store ? await withQueueMutationLock(() => loadQueue(store)) : [];
  const family = endpointFamily(endpoint);
  return {
    account,
    queuedIds: new Set(queue.filter((op) => endpointFamily(op.endpoint) === family).map((op) => op.id)),
  };
}

/**
 * Send now, unless another account was selected since the write began, here or
 * in another tab. `headers` has the sign-in that was checked to be theirs.
 */
export async function sendAs<T>(account: CareerAccount | null, send: (headers?: Record<string, string>) => Promise<T>): Promise<T> {
  if (account && !isCurrentAccount(account)) throw new Error("CAREER_ACCOUNT_CHANGED");
  return send(await checkedWriteHeaders(account?.userId));
}

/**
 * Run after any write or flush already under way, and before any later one, in
 * every tab. Do not call flushQueue inside: it waits for its own turn.
 */
export function takeTurn<T>(account: CareerAccount | null, operation: () => Promise<T>): Promise<T> {
  const turn = () => withBrowserLock(FLUSH_LOCK, () => {
    if (account && !isCurrentAccount(account)) throw new Error("CAREER_ACCOUNT_CHANGED");
    return operation();
  });
  const result = flushTail.then(turn, turn);
  flushTail = result.catch(() => undefined);
  return result;
}

/**
 * Send a direct save. If older writes for the same data are queued, one may be
 * on its way right now and could land after this one, so take turns with the flush.
 */
export function sendInOrder<T>(ticket: WriteTicket, send: (headers?: Record<string, string>) => Promise<T>): Promise<T> {
  const now = () => sendAs(ticket.account, send);
  return ticket.queuedIds.size ? takeTurn(ticket.account, now) : now();
}

/**
 * An item was saved directly, so older queued writes for it are settled. Above
 * all a queued removal must not run now: the server gives a re-saved item its
 * old id back, and the removal would delete it.
 */
export async function settleSavedItem(
  ticket: WriteTicket,
  saved: { id: string; entityType: string; entityId: string },
): Promise<void> {
  await dropQueued(ticket.account, (op) => {
    if (!ticket.queuedIds.has(op.id)) return false;
    if (op.method === "DELETE") return removesSavedItem(op, saved);
    const body = op.body as { entityType?: string; entityId?: string } | undefined;
    return op.endpoint === "/api/career/saved" && body?.entityType === saved.entityType && body?.entityId === saved.entityId;
  });
}

const GUIDANCE_ENDPOINT = "/api/student/guidance-path";
const GUIDANCE_CACHE_KEY = "guidance_path";
const GUIDANCE_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // careerData's DETAIL_TTL_MS

type PathRecord = Record<string, unknown>;

/** The guidance path as the API returns it (a DataState envelope). */
interface GuidanceState {
  status: string;
  data?: { path?: PathRecord; updatedAt?: string } | null;
}

interface GuidancePayload {
  source?: "self" | "onboarding" | "explore";
  path: PathRecord;
  /** The route this save was made from, and this device's own saves the account may not have. */
  continuesSnapshotIds?: string[];
  /** The account's `updatedAt` as last read. Not queued: the replay reads it again. */
  expectedUpdatedAt?: string | null;
}

/*
 * The guidance path is saved whole, so the last save must win. Every write to it
 * from this device (a save, a deleted version, the flush) therefore runs inside
 * takeTurn, one at a time. A queued path is always newer than what this device
 * wrote before it, and it is sent only onto the version it was made on. If the
 * account's path was changed elsewhere, neither is thrown away: the queued one
 * is set aside and the learner chooses in My World.
 *
 * The cache only ever holds the account's path. One that is waiting is read from
 * the queue, so it is shown for as long as it waits, however old the cache is.
 */
const isGuidancePut = (op: Pick<WriteOp, "endpoint" | "method">) => op.endpoint === GUIDANCE_ENDPOINT && op.method === "PUT";
const isWaitingPath = (op: WriteOp) => isGuidancePut(op) && !op.refused;
const isOwnWaitingPath = (op: WriteOp) => isWaitingPath(op) && (op.ownerUserId ?? activeUserId) === activeUserId;

/** This device just wrote the account's path: older queued ones are settled. */
export async function settleGuidancePath(account: CareerAccount | null, state: GuidanceState): Promise<void> {
  if (!account) return;
  await dropQueued(account, isWaitingPath);
  await cacheGuidance(account, state);
}

async function cacheGuidance(account: CareerAccount, state: GuidanceState): Promise<void> {
  await withQueueMutationLock(async () => {
    if (isCurrentAccount(account)) await setCached(GUIDANCE_CACHE_KEY, state, GUIDANCE_CACHE_TTL_MS);
  });
}

/** The account's path as this device last heard of it, however old. */
export async function lastKnownGuidance(): Promise<GuidanceState | null> {
  return getCachedStale<GuidanceState>(GUIDANCE_CACHE_KEY);
}

/** The path still waiting to be sent, which is the one to show and to build on. */
export async function waitingGuidancePath(): Promise<{ input: GuidancePayload; savedAt: number } | null> {
  const op = (await withQueueMutationLock(() => loadQueue())).filter(isOwnWaitingPath).pop();
  return op ? { input: op.body as GuidancePayload, savedAt: op.createdAt } : null;
}

/** Call before reading the account's path, to pass to keepGuidanceRead with the answer. */
export async function beginGuidanceRead(): Promise<{ account: CareerAccount | null; known?: string }> {
  return { account: careerAccount(), known: await knownVersion() };
}

/** The version of the account's path this device last heard of. */
async function knownVersion(): Promise<string | undefined> {
  return (await getCachedStale<GuidanceState>(GUIDANCE_CACHE_KEY))?.data?.updatedAt;
}

/**
 * Store what a read returned, unless this device has written the path since the
 * read began: the answer is then the older of the two. False if it was not kept.
 */
export async function keepGuidanceRead(
  read: { account: CareerAccount | null; known?: string },
  state: GuidanceState,
): Promise<boolean> {
  return withQueueMutationLock(async () => {
    if (!isCurrentAccount(read.account)) return true; // nothing newer to show, but not ours to store
    if ((await knownVersion()) !== read.known) return false;
    await setCached(GUIDANCE_CACHE_KEY, state, GUIDANCE_CACHE_TTL_MS);
    return true;
  });
}

/** Queue a path that could not be sent, in place of an older one still waiting. */
export async function queueGuidancePath(
  account: CareerAccount | null,
  body: GuidancePayload,
  { id, createdAt }: Press = {},
): Promise<{ id: string }> {
  return withQueueMutationLock(async () => {
    const owner = requireIdentity(account);
    const queue = await loadQueue();
    const { expectedUpdatedAt, ...sent } = body;
    const baseUpdatedAt = expectedUpdatedAt ?? (await knownVersion());
    lastQueued = { heldBefore: queue.filter((op) => isGuidancePut(op) && op.refused).pop()?.id };
    return appendToQueue(queue, { id, createdAt, endpoint: GUIDANCE_ENDPOINT, method: "PUT", body: sent, baseUpdatedAt }, owner);
  });
}

const MAX_CONTINUES_IDS = 200; // the server's limit

/** The loaded route (the first id) and this device's latest saves. */
export function continuesList(ids: unknown[]): string[] {
  const known = [...new Set(ids.filter((id): id is string => typeof id === "string" && Boolean(id)))];
  return known.length > MAX_CONTINUES_IDS ? [known[0], ...known.slice(1 - MAX_CONTINUES_IDS)] : known;
}

function versionsOf(path: PathRecord): PathRecord[] {
  return Array.isArray(path.learningPlanSnapshots) ? path.learningPlanSnapshots as PathRecord[] : [];
}

/** Versions by id, in order. The first copy of an id counts, as on the server. */
export function mergeVersions(...lists: PathRecord[][]): PathRecord[] {
  const byId = new Map<unknown, PathRecord>();
  lists.flat().forEach((entry) => { if (!byId.has(entry.snapshotId)) byId.set(entry.snapshotId, entry); });
  return [...byId.values()];
}

/** The 20 of the learner's own versions the server would keep: unmarked ones go first, then the oldest. */
export function newestVersions(own: PathRecord[]): PathRecord[] {
  const deliberate = (entry: PathRecord) => {
    const mark = entry.keptAs as PathRecord | undefined;
    return mark?.kind === "deliberate" && mark.snapshotId === entry.snapshotId;
  };
  const dropped = new Set([...own.filter((entry) => !deliberate(entry)), ...own.filter(deliberate)].slice(0, Math.max(0, own.length - 20)));
  return own.filter((entry) => !dropped.has(entry));
}

/** A newer save takes the place of a waiting one, and carries what the account has not had yet. */
function withEarlierSave(next: GuidancePayload, earlier: GuidancePayload): GuidancePayload {
  const waiting = earlier.path.learningPlanSnapshot as PathRecord | null | undefined;
  const current = next.path.learningPlanSnapshot as PathRecord | null | undefined;
  const continued = next.continuesSnapshotIds ?? [];
  const goesOn = !waiting || current?.snapshotId === waiting.snapshotId || continued.includes(waiting.snapshotId as string);
  // The account has never seen a route that waited here, so it cannot keep a
  // copy of one that is replaced. Send that route along as a version instead.
  const replaced = !goesOn && waiting && Array.isArray(waiting.stacks) ? [waiting] : [];
  const versions = mergeVersions(versionsOf(earlier.path), replaced, versionsOf(next.path));
  const chain = goesOn ? continuesList([...(earlier.continuesSnapshotIds ?? []), ...continued]) : continued;
  return {
    ...next,
    path: versions.length ? { ...next.path, learningPlanSnapshots: versions } : next.path,
    ...(chain.length ? { continuesSnapshotIds: chain } : {}),
  };
}

// What the server keeps of a path, without the history of versions, which it merges.
const PATH_KEYS = [
  "academicContext", "subjects", "programme", "university", "requirements", "universityRequirements",
  "discoveryDoor", "notes", "learningPlanSnapshot", "domains", "subgroups", "roles", "learningFocus",
  "learningPlanRemovedIds", "learningPlanRemovedIdsByRoute", "learningPlanOrderByRoute", "resume",
];

/** The same text for the same value, whatever its key order. */
export function comparable(content: unknown): string {
  return JSON.stringify(content, (_key, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
      : value,
  );
}

/** Two paths with the same choices give the same text. */
export function comparablePath(path: PathRecord | undefined): string {
  return comparable(PATH_KEYS.map((key) => path?.[key] ?? null));
}

/**
 * May this queued path replace the one the account has now? Only if that is the
 * version it was made on, or one this device sent itself without seeing the reply.
 */
function mayReplace(op: WriteOp, onServer: GuidanceState["data"]): boolean {
  if (!onServer) return true;
  // The same time can be written in more than one way, so compare its value.
  if (op.baseUpdatedAt && Date.parse(op.baseUpdatedAt) === Date.parse(onServer.updatedAt ?? "")) return true;
  const own = [...(op.replaced ?? []), comparablePath((op.body as GuidancePayload).path)];
  return own.includes(comparablePath(onServer.path));
}

export interface HeldGuidancePath {
  id: string;
  savedAt: number;
  input: GuidancePayload;
}

/** The path set aside on this device until the learner says which one to keep. */
export async function heldGuidancePath(): Promise<HeldGuidancePath | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  const op = queue.filter((item) => isGuidancePut(item) && item.refused).pop();
  return op ? { id: op.id, savedAt: op.createdAt, input: op.body as GuidancePayload } : null;
}

/**
 * Hear when writes of one kind began to wait here, or no longer do: sent,
 * refused or replaced, in this tab or in another. `left` is false when one was only added.
 */
export function onWaitingChanged(endpoint: typeof GUIDANCE_ENDPOINT | typeof NOTES_ENDPOINT | typeof SAVED_ENDPOINT, listener: (left: boolean) => void): () => void {
  const look = async () => (await withQueueMutationLock(() => loadQueue()))
    .filter((op) => endpointFamily(op.endpoint) === endpoint && (op.ownerUserId ?? activeUserId) === activeUserId)
    .map((op) => `${op.id}${op.refused ? " refused" : ""}`);
  let active = true;
  let known = look();
  const stop = onSavesChanged(() => {
    const before = known;
    known = look();
    void Promise.all([before, known]).then(([was, is]) => {
      const left = was.some((id) => !is.includes(id));
      if (active && (left || is.some((id) => !was.includes(id)))) listener(left);
    });
  });
  return () => { active = false; stop(); };
}

let lastQueued: { heldBefore?: string } | undefined;

/**
 * The last path this tab queued, with the one that was set aside already then.
 * If another is set aside once nothing waits, it is the queued one.
 */
export const lastQueuedGuidance = (): { heldBefore?: string } | undefined => lastQueued;

const NOTES_ENDPOINT = "/api/career/notes";

export interface NotePayload {
  entityType: string;
  entityId?: string;
  body: string;
}

function isNoteFor(op: WriteOp, entityType: string, entityId?: string): boolean {
  if (!isNoteWrite(op) || (op.ownerUserId && op.ownerUserId !== activeUserId)) return false;
  const body = op.body as NotePayload | undefined;
  return body?.entityType === entityType && body?.entityId === entityId;
}

export interface QueuedNote {
  id: string;
  body: string;
  /** The server did not accept it, so it is not waiting to be sent. */
  refused?: boolean;
}

/** This account's note for one item that is on this device but not on the server. */
export async function queuedNote(entityType: string, entityId: string): Promise<QueuedNote | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  return toQueuedNote(queue.filter((op) => isNoteFor(op, entityType, entityId)).pop());
}

/** The oldest note of this kind that the server did not accept. */
export async function refusedNote(entityType: string, entityId?: string): Promise<QueuedNote | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  return toQueuedNote(queue.find((op) => op.refused && isNoteFor(op, entityType, entityId)));
}

function toQueuedNote(op: WriteOp | undefined): QueuedNote | null {
  if (!op) return null;
  return { id: op.id, body: (op.body as NotePayload).body, ...(op.refused ? { refused: true } : {}) };
}

/** Forget a write that was set aside, once the learner saved it again or discarded it. */
export async function dropRefusedWrite(id: string): Promise<void> {
  await dropQueued(careerAccount(), (op) => op.id === id && op.refused === true);
}

/**
 * Queue a note. The server adds a note per request, so a second save of the
 * same item replaces the one still waiting instead of adding another. Saving
 * the same text again keeps the waiting one as it is, but tries a refused one anew.
 */
export async function queueNote(payload: NotePayload, account?: CareerAccount | null, { id, createdAt }: Press = {}): Promise<{ id: string }> {
  return withQueueMutationLock(async () => {
    const owner = requireIdentity(account);
    return appendToQueue(await loadQueue(), { id, createdAt, endpoint: NOTES_ENDPOINT, method: "POST", body: payload }, owner);
  });
}

type FlushListener = (sentIds: ReadonlySet<string>, refusedIds: ReadonlySet<string>, paths: ReadonlyMap<string, GuidanceState>) => void;
const flushListeners = new Set<FlushListener>();

/**
 * Hear about every finished flush, with the ids the server accepted and those
 * set aside for the learner, and what the server answered to a sent guidance
 * path. Also called when nothing was sent, since another tab may have done the
 * sending.
 */
export function onQueueFlushed(listener: FlushListener): () => void {
  flushListeners.add(listener);
  return () => {
    flushListeners.delete(listener);
  };
}

/** Writes still waiting to be sent (one that was set aside is not). */
export async function pendingWrites(): Promise<number> {
  return withQueueMutationLock(async () => (await loadQueue()).filter((op) => !op.refused).length);
}

const FLUSH_REQUEST_TIMEOUT_MS = 30_000;
const MAX_PATH_RECHECKS = 3;
const FLUSH_LOCK = "sifter-career-queue-flush";
let flushTail: Promise<unknown> = Promise.resolve();
let waitingFlush: Promise<number> | null = null;

/**
 * Replay account-scoped writes when online; preserve auth failures for re-login.
 *
 * Passes run one at a time, across tabs too: overlapping passes would each send
 * the same item. A call made while a pass is running waits for a fresh one, so
 * it also covers items queued since; calls already waiting share that pass.
 */
export function flushQueue(): Promise<number> {
  if (waitingFlush) return waitingFlush;
  const pass = async () => {
    waitingFlush = null;
    const sentIds = new Set<string>();
    const refusedIds = new Set<string>();
    const paths = new Map<string, GuidanceState>();
    try {
      return await withBrowserLock(FLUSH_LOCK, () => runFlush(sentIds, refusedIds, paths));
    } finally {
      [...flushListeners].forEach((listener) => listener(sentIds, refusedIds, paths));
    }
  };
  const next = flushTail.then(pass, pass);
  waitingFlush = next;
  flushTail = next.catch(() => undefined);
  return next;
}

interface Reply {
  success?: boolean;
  data?: { status?: string; data?: unknown } | null;
}

async function readReply(res: Response): Promise<Reply | null> {
  try {
    return (await res.json()) as Reply;
  } catch {
    return null;
  }
}

/** False when a 2xx reply says nothing was stored (this API can do that). */
function wasStored(reply: Reply | null): boolean {
  if (!reply) return true; // accepted, with no readable body
  return reply.success !== false && (reply.data?.status ?? "real") === "real";
}

/**
 * Sending a save or removal of an item twice changes nothing, so it leaves the
 * queue only once the account confirms it. A refusal can be a passing database
 * fault or a permanent rule, and this API answers both alike: such a write stays
 * on this device, where the list shows it, and is tried again with every flush.
 */
function savedItemSettled(op: WriteOp, status: number, reply: Reply | null): boolean {
  if (op.method === "DELETE" && (status === 404 || status === 410)) return true; // already gone
  return status < 300 && reply?.success === true && wasStored(reply);
}

/** A 4xx that will not change by trying again later or signing in again. */
function isRefusal(status: number): boolean {
  return status >= 400 && status < 500 && ![401, 403, 408, 429].includes(status);
}

async function runFlush(sentIds: Set<string>, refusedIds: Set<string>, paths: Map<string, GuidanceState>): Promise<number> {
  const account = careerAccount();
  if (!account || !activeDeviceId) return 0;
  const storageKey = queueStorageKey();
  const key = await getEncryptionKey();
  if (!storageKey || !key) return 0;
  const store: QueueStore = { storageKey, key };
  const queue = await withQueueMutationLock(() => loadQueue(store));
  if (!queue.length) return 0;

  const token = await API.getToken().catch(() => null);
  if (!token) return 0;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
    "X-Device-Id": activeDeviceId,
  };
  const consumedIds = new Set<string>();
  // owner|endpoint-family pairs with an item that was kept this pass. Later
  // items of the same owner and family wait too, so a removal never overtakes
  // the earlier add it follows.
  const held = new Set<string>();
  let flushed = 0;
  // Queue writes may arrive while HTTP replay is in flight. Remove only the
  // operations this pass actually consumed; never overwrite newly queued
  // work with the stale snapshot loaded before the requests.
  const removeConsumed = () =>
    withQueueMutationLock(async () => {
      const current = await loadQueue(store);
      const remaining = current.filter((op) => !consumedIds.has(op.id));
      if (remaining.length !== current.length) await saveQueue(remaining, store);
    });
  const markRefused = (id: string) =>
    withQueueMutationLock(async () => {
      refusedIds.add(id);
      const current = await loadQueue(store);
      const setAside = current.find((op) => op.id === id);
      const isPath = Boolean(setAside && isGuidancePut(setAside));
      await saveQueue(
        current
          // One path is set aside at a time: the newest.
          .filter((op) => !(isPath && isGuidancePut(op) && op.refused))
          .map((op) => (op.id === id ? { ...op, refused: true } : op)),
        store,
      );
    });
  // Older builds queued every path save. Only an owner's last one counts.
  const lastPath = new Map<string | undefined, string>();
  queue.filter(isWaitingPath).forEach((op) => lastPath.set(op.ownerUserId ?? account.userId, op.id));

  let rechecks = 0;
  try {
    for (let index = 0; index < queue.length; index += 1) {
      const op = queue[index];
      if (op.refused) continue; // waits for the learner, not for a connection
      const isPath = isGuidancePut(op);
      if (isPath && lastPath.get(op.ownerUserId ?? account.userId) !== op.id) {
        consumedIds.add(op.id);
        continue;
      }
      // Replay only under the account that made the write, and with the exact
      // token that was checked (not the one read before the loop).
      //  - a stored token for someone else (stale tab) never sends the item.
      //    Data the user would lose (USER_DATA_ENDPOINT_PREFIXES: saved items, notes,
      //    guidance path, grades) stays queued, untouched, until its owner is
      //    signed in again; analytics events and unrecognised endpoints are
      //    dropped (privacy-safe, no retry).
      //  - legacy, owner-less: the owner is this queue's account, see above.
      //  - an unexpected failure of the check keeps the item for the next flush.
      // A kept item holds back later items of the same owner and endpoint
      // family (see `held`); other owners and families still go. No case aborts
      // the whole pass, and consumed ids never reorder the rest.
      const owner = op.ownerUserId || (isLegacyKeepEndpoint(op.endpoint) ? account.userId : null);
      if (!owner) {
        consumedIds.add(op.id);
        continue;
      }
      const holdKey = `${owner}|${endpointFamily(op.endpoint)}`;
      if (held.has(holdKey)) continue;
      let opHeaders = headers;
      try {
        const checked = await checkedWriteHeaders(owner);
        if (!checked) { held.add(holdKey); continue; } // no session to check against: keep, send nothing
        opHeaders = { ...headers, ...checked };
      } catch (error) {
        if (error instanceof SessionChangedError && !isLegacyKeepEndpoint(op.endpoint)) consumedIds.add(op.id);
        else held.add(holdKey);
        continue;
      }
      const isNote = op.endpoint === NOTES_ENDPOINT;
      let { endpoint } = op;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), FLUSH_REQUEST_TIMEOUT_MS);
      let expectedUpdatedAt: string | undefined;
      try {
        if (isPath) {
          // Another device or an administrator may have changed the path since.
          const check = await fetch(`${API_BASE}${op.endpoint}`, {
            method: "GET",
            headers: opHeaders,
            cache: "no-store",
            signal: controller.signal,
          });
          const saved = check.ok ? ((await readReply(check))?.data as GuidanceState | null | undefined) : null;
          if (saved?.status !== "real") {
            held.add(holdKey); // cannot tell: keep it for the next pass
            continue;
          }
          if (saved.data && comparablePath(saved.data.path) === comparablePath((op.body as GuidancePayload).path)) {
            // It arrived earlier and only the reply was lost.
            await cacheGuidance(account, saved);
            flushed += 1;
            consumedIds.add(op.id);
            sentIds.add(op.id);
            paths.set(op.id, saved);
            continue;
          }
          if (!mayReplace(op, saved.data)) {
            await cacheGuidance(account, saved);
            await markRefused(op.id);
            continue;
          }
          expectedUpdatedAt = saved.data?.updatedAt;
        }
        if (op.method === "DELETE" && op.item && isOnlyOnDevice({ id: op.item }) && endpoint === savedItemEndpoint(op.item)) {
          // Removed before the account had answered the save: only the account can say if it has the item, and its id there.
          const list = await fetch(`${API_BASE}${SAVED_ENDPOINT}`, { method: "GET", headers: opHeaders, cache: "no-store", signal: controller.signal });
          const saved = list.ok ? ((await readReply(list))?.data as { status?: string; data?: (SavedEntity & { id: string })[] } | null | undefined) : null;
          if (saved?.status !== "real" || !Array.isArray(saved.data)) continue; // cannot tell: it waits
          const onAccount = saved.data.find((item) => localSavedId(item) === op.item);
          if (!onAccount) {
            consumedIds.add(op.id);
            continue;
          }
          endpoint = savedItemEndpoint(onAccount.id);
        }
        const res = await fetch(`${API_BASE}${endpoint}`, {
          method: op.method,
          headers: { ...opHeaders, "Idempotency-Key": op.id },
          body: op.body != null ? JSON.stringify(expectedUpdatedAt ? { ...(op.body as GuidancePayload), expectedUpdatedAt } : op.body) : undefined,
          signal: controller.signal,
        });
        if (isPath && res.status === 409 && rechecks < MAX_PATH_RECHECKS) {
          // Saved elsewhere since the check above: look at it again.
          rechecks += 1;
          index -= 1;
          continue;
        }
        if (isPath && res.status === 409) {
          held.add(holdKey);
          continue;
        }
        if (res.status === 408 || res.status === 429) break; // try again later
        const isSaved = isSavedItemWrite(op);
        const reply = res.ok && (isNote || isPath || isSaved) ? await readReply(res) : null;
        if (isSaved && (res.ok || isRefusal(res.status))) {
          // One that was not accepted holds back no other.
          if (!savedItemSettled(op, res.status, reply)) continue;
          // An item saved again has its old id back, so an older removal that
          // was not accepted must not run after this. Neither must an older copy of this change.
          const id = op.method === "POST" ? (reply?.data?.data as { id?: string } | null | undefined)?.id : undefined;
          queue.slice(0, index)
            .filter((older) => isSavedItemWrite(older) && older.ownerUserId === op.ownerUserId && (older.method === op.method
              ? subjectOf(older) === subjectOf(op)
              : op.method === "POST" && removesSavedItem(older, { ...(op.body as SavedEntity), id })))
            .forEach((older) => consumedIds.add(older.id));
        }
        const stored = res.ok && wasStored(reply);
        // A refused note or path is the learner's own work: keep it, but stop
        // sending it until they save it again. It does not hold back others.
        if ((isNote && res.ok && !stored) || ((isNote || isPath) && isRefusal(res.status))) {
          await markRefused(op.id);
          continue;
        }
        if (isPath && res.ok && !stored) {
          held.add(holdKey);
          continue;
        }
        if (res.ok || isRefusal(res.status)) {
          flushed += 1;
          consumedIds.add(op.id);
          if (res.ok) sentIds.add(op.id);
          // A note sent twice becomes two notes, so forget it at once in case
          // the page closes during the next request.
          if (isNote) await removeConsumed();
          if (isPath && res.ok && reply?.data) {
            paths.set(op.id, reply.data as GuidanceState);
            await cacheGuidance(account, reply.data as GuidanceState);
          }
        } else if (res.status === 401 || res.status === 403) {
          break;
        } else if (!isSaved) {
          // The server failed on this one. Newer writes of its kind wait for it;
          // the rest go. Saved items do not even wait for each other.
          held.add(holdKey);
        }
      } catch {
        break;
      } finally {
        clearTimeout(timeout);
      }
    }
  } finally {
    if (consumedIds.size) await removeConsumed();
  }
  return flushed;
}

export async function clearQueue(): Promise<void> {
  await withQueueMutationLock(async () => {
    const storageKey = queueStorageKey();
    if (!storageKey) return;
    try { await AsyncStorage.removeItem(storageKey); } catch {}
  });
}
