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
import { D078_MARK_KEYS } from "./d078SnapshotShape";
import { getOrCreateDeviceId } from "./deviceId";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";
import { localSavedId } from "./personalRows";
import { endpointFamily, evictOldestNonValuableFirst, isUserDataEndpoint } from "./queueValue";
import { isSetupUnsaved } from "./setupUnsaved";
import type { DataState, Note } from "../types/career";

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
 *  - null: a full sign-out. Every account's cache, queue and key is removed.
 *  - null with keepStored: a "continue later" sign-out or an expired session.
 *    The account is deselected but its unsent writes stay for when it returns.
 *  - null with keepOthers: a guest signed out. Only the guest's own is removed.
 *  - an account with dropOthers: a non-guest account signed in. Whatever other
 *    accounts left behind is removed, the same policy as OfflineQueue.dropForeign.
 *  - an account without it (a guest, or a stored session opened again): the
 *    account this tab had open keeps its unsent writes, not its cached copies.
 */
export async function setCareerCacheIdentity(
  userId: string | null,
  options: { keepStored?: boolean; dropOthers?: boolean; keepOthers?: boolean } = {},
): Promise<void> {
  const nextUserId = userId?.trim() || null;
  if (!(nextUserId && activeUserId === nextUserId && activeDeviceId)) {
    if (activeUserId && !options.keepStored) {
      await clearCareerCacheUserState({ keepUnsent: Boolean(nextUserId) && !options.dropOthers });
    }
    activeUserId = nextUserId;
    noteSaves.clear();
    noteWords.clear();
    readNotes.clear();
    activeDeviceId = nextUserId ? await getOrCreateDeviceId().catch(() => null) : null;
    encryptionKeyPromise = null;
    savesChanged();
  }
  if (options.dropOthers || (!nextUserId && !options.keepStored && !options.keepOthers)) await dropOtherAccounts();
}

/** Removes what every account but the selected one left; with none selected, everything. */
async function dropOtherAccounts(): Promise<void> {
  // Without a device id nothing of this account can be read now, but it is still theirs.
  const own = activeNamespace() ?? (activeUserId ? `${storagePart(activeUserId)}_` : null);
  try {
    const foreign = (await AsyncStorage.getAllKeys()).filter(
      (key) => [QUEUE_PREFIX, CACHE_PREFIX, KEY_PREFIX].some((p) => key.startsWith(p) && !(own && key.startsWith(p + own))),
    );
    // Not in the middle of a flush taking a sent change out of a queue, which would write it back.
    if (foreign.length) await withQueueMutationLock(() => AsyncStorage.multiRemove(foreign));
  } catch {}
}

/** Remove encrypted career cache and, unless `keepUnsent`, queued mutations and the account key. */
export async function clearCareerCacheUserState(options: { keepUnsent?: boolean } = {}): Promise<void> {
  const namespace = activeNamespace();
  const keyStorageKey = encryptionKeyStorageKey();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const remove = keys.filter((key) =>
      Boolean(namespace && (key.startsWith(`${CACHE_PREFIX}${namespace}_`) || (!options.keepUnsent && key === `${QUEUE_PREFIX}${namespace}`))),
    );
    if (remove.length) await withQueueMutationLock(() => AsyncStorage.multiRemove(remove)); // as in dropOtherAccounts
  } catch {}
  if (keyStorageKey && !options.keepUnsent) {
    try {
      if (IS_WEB) await AsyncStorage.removeItem(keyStorageKey);
      else await SecureStore.deleteItemAsync(keyStorageKey);
    } catch {}
  }
  activeUserId = null;
  activeDeviceId = null;
  encryptionKeyPromise = null;
  savesChanged();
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
    // Nobody is signed in any more, or somebody else is: leave nothing behind.
    if (!encrypted || cacheStorageKey(key) !== storageKey) return;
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
  /** Note on an item only: a request with it has been made, and it may have arrived although no answer came. */
  tried?: boolean;
  /** Note on an item only: answers in a row that did not say whether the account has it (see runFlush). */
  unclear?: number;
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

export type QueuableOp = Omit<WriteOp, "id" | "createdAt"> & { id?: string; createdAt?: number };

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
    if (!encrypted || (!store && queueStorageKey() !== storageKey)) return false;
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

export const newWriteId = (): string => `w_${Date.now()}_${Math.random().toString(36).slice(2)}`;

/** Call inside the mutation lock, with the account whose queue `existing` is. */
async function appendToQueue(existing: WriteOp[], op: QueuableOp, account: CareerAccount): Promise<WriteOp & { queued: boolean }> {
  requireIdentity(account); // it may have changed while the queue was read
  const entry: WriteOp = {
    ...op,
    ownerUserId: op.ownerUserId || account.userId,
    id: op.id ?? newWriteId(),
    createdAt: op.createdAt ?? Date.now(),
  };
  const queue = [...existing, entry];
  // A full queue evicts analytics and unrecognised writes before user data.
  const trimmed = evictOldestNonValuableFirst(queue, queue.length - MAX_QUEUE_SIZE, (item) => isUserDataEndpoint(item.endpoint));
  if (!(await saveQueue(trimmed))) throw new Error("CAREER_QUEUE_STORAGE_UNAVAILABLE");
  // `queued` is false when a full queue evicted this very write (analytics or
  // an unrecognised endpoint arriving behind a queue of user data).
  return { ...entry, queued: trimmed.some((queuedOp) => queuedOp.id === entry.id) };
}

const SAVED_ENDPOINT = "/api/career/saved";
const isSavedItemWrite = (op: Pick<WriteOp, "endpoint">) => endpointFamily(op.endpoint) === SAVED_ENDPOINT;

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
  // Only ever sent directly, never queued. Absent when there are none.
  noteEdits?: number;
  noteDeletions?: number;
  versionDeletions?: number;
  others?: OtherChange[];
  /** The set-up details, when the account did not take them. */
  setup?: true;
}

export type OtherChange = "profile" | "grade" | "collection" | "plan" | "subscription";

const SAVE_MARKS = ["resume", "snapshotId", "createdAt", "updatedAt", "keptAs", "reportPathContext", ...D078_MARK_KEYS] as string[];

/** What the learner chose in a path, without the step they are on and the marks of each save. */
function guidanceChoices(path: PathRecord | undefined): string {
  const choices = JSON.parse(JSON.stringify(path ?? {}, (key, value) => (SAVE_MARKS.includes(key) ? undefined : value))) as PathRecord;
  const isEmpty = (value: unknown) => !value || (typeof value === "object" && !Object.keys(value).length);
  return comparable(PATH_KEYS.map((key) => (isEmpty(choices[key]) ? null : choices[key])));
}

/** The same for two writes about one item. */
function savedItemKey(op: Change): string {
  return op.method === "DELETE" ? op.item ?? op.endpoint : localSavedId(op.body as { entityType: string; entityId: string });
}

/** The same for two notes on one item. A note that belongs to none is always one more. */
function noteKey(op: Change): string | undefined {
  const { id, entityType, entityId } = (op.body ?? {}) as Partial<NotePayload> & { id?: string };
  if (op.method === "DELETE") return op.item;
  return id ?? (entityId ? JSON.stringify([entityType, entityId]) : op.id);
}
const isNoteEdit = (op: Change) => Boolean((op.body as { id?: string } | undefined)?.id);

/** What is about to be written: all that is needed to name it. A path has no body until it was read and changed. */
type Change = Pick<WriteOp, "endpoint" | "method" | "body" | "item"> & { id?: string; createdAt?: number; other?: OtherChange };

/** The changes made in this tab that have no answer yet, from the press on. */
let unanswered: { namespace: string | null; change: Change }[] = [];

/** Run what a press started. Until it ends, the question before a sign-out names the change. */
export async function whileUnanswered<T>(change: Change, write: () => Promise<T>): Promise<T> {
  const entry = { namespace: activeNamespace(), change };
  unanswered.push(entry);
  savesChanged();
  try {
    return await write();
  } finally {
    unanswered = unanswered.filter((other) => other !== entry);
    savesChanged();
  }
}

/** The same for a guidance choice, from before the path is read or an earlier choice is done. `mine`: not a student's. */
export function whileChoosing<T>(mine: boolean, write: () => Promise<T>): Promise<T> {
  return mine ? whileUnanswered({ endpoint: GUIDANCE_ENDPOINT, method: "PUT" }, write) : write();
}

/** The same for a change that is only ever sent directly. */
export function whileChanging<T>(other: OtherChange, write: () => Promise<T>): Promise<T> {
  return whileUnanswered({ endpoint: "", method: "PUT", other }, write);
}

/** What waits in the queue, including what was set aside for the learner. Null when there is none. */
export async function queuedWork(): Promise<UnsentWork | null> {
  return countWork(await ownQueue());
}

/** The same with what has no answer yet, or is on this device only. A change that is in both is one change. */
export async function unsentWork(): Promise<UnsentWork | null> {
  // First, so that one which goes to the queue meanwhile is not missed.
  const pressed = unanswered.filter((entry) => entry.namespace === activeNamespace()).map((entry) => entry.change);
  const [work, setup] = await Promise.all([ownQueue().then((own) => countWork([...own, ...pressed])), isSetupUnsaved(activeUserId)]);
  return setup ? { saves: 0, removals: 0, notes: 0, guidance: false, ...work, setup } : work;
}

async function ownQueue(): Promise<WriteOp[]> {
  return (await withQueueMutationLock(() => loadQueue())).filter((op) => (op.ownerUserId ?? activeUserId) === activeUserId);
}

async function countWork(own: Change[]): Promise<UnsentWork | null> {
  // Saving or removing one item twice is still one item, and the last press counts, in whichever tab it was.
  const pressed = own.filter(isSavedItemWrite).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
  const saved = [...new Map(pressed.map((op) => [savedItemKey(op), op.method])).values()];
  const items = (method: WriteOp["method"]) => saved.filter((last) => last === method).length;
  // Of one note too, only the last press counts.
  const notes = [...new Map(own.filter((op) => endpointFamily(op.endpoint) === NOTES_ENDPOINT).map((op) => [noteKey(op), op])).values()];
  const noteDeletions = notes.filter((op) => op.method === "DELETE").length;
  const noteEdits = notes.filter(isNoteEdit).length;
  const others = [...new Set(own.flatMap((op) => op.other ?? []))];
  const puts = own.filter(isGuidancePut);
  const paths = puts.flatMap((op) => (op.body ? [(op.body as GuidancePayload).path] : []));
  const known = paths.length ? (await lastKnownGuidance())?.data?.path : undefined;
  const knownVersions = new Set(versionsOf(known ?? {}).map((entry) => entry.snapshotId));
  const work = {
    saves: items("POST"),
    removals: items("DELETE"),
    notes: notes.length - noteEdits - noteDeletions,
    noteEdits: noteEdits || undefined,
    noteDeletions: noteDeletions || undefined,
    versionDeletions: new Set(own.filter((op) => op.method === "DELETE" && endpointFamily(op.endpoint) === GUIDANCE_ENDPOINT).map((op) => op.endpoint)).size || undefined,
    guidance: paths.length < puts.length || paths.some((path) => versionsOf(path).some((entry) => !knownVersions.has(entry.snapshotId)) || guidanceChoices(path) !== guidanceChoices(known)),
    others: others.length ? others : undefined,
  };
  return Object.values(work).some(Boolean) ? work : null;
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
 * Run after any write or flush already under way, in both lanes, and before any
 * later one, in every tab. Do not call flushQueue inside: it waits for its own turn.
 */
export function takeTurn<T>(account: CareerAccount | null, operation: () => Promise<T>): Promise<T> {
  const { notes, rest } = lanes;
  const restBefore = rest.tail;
  // The notes lock first, always: a later note cannot go ahead while this waits
  // for the rest, and two of these never wait for each other.
  const turn = () => withBrowserLock(notes.lock, () => restBefore.then(() => withBrowserLock(rest.lock, () => {
    if (account && !isCurrentAccount(account)) throw new Error("CAREER_ACCOUNT_CHANGED");
    return operation();
  })));
  const result = notes.tail.then(turn);
  notes.tail = rest.tail = result.catch(() => undefined);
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
  const removal = `/api/career/saved/${encodeURIComponent(saved.id)}`;
  await dropQueued(ticket.account, (op) => {
    if (!ticket.queuedIds.has(op.id)) return false;
    if (op.method === "DELETE") return op.endpoint === removal;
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
): Promise<{ id: string }> {
  return withQueueMutationLock(async () => {
    const owner = requireIdentity(account);
    const queue = await loadQueue();
    const waiting = queue.filter(isOwnWaitingPath);
    const previous = waiting[waiting.length - 1];
    const { expectedUpdatedAt, ...sent } = body;
    const baseUpdatedAt = previous ? previous.baseUpdatedAt : expectedUpdatedAt ?? (await knownVersion());
    const replaced = waiting
      .flatMap((op) => [...(op.replaced ?? []), comparablePath((op.body as GuidancePayload).path)])
      .slice(-5);
    lastQueued = { heldBefore: queue.filter((op) => isGuidancePut(op) && op.refused).pop()?.id };
    return appendToQueue(
      queue.filter((op) => !waiting.includes(op)),
      {
        endpoint: GUIDANCE_ENDPOINT,
        method: "PUT",
        body: previous ? withEarlierSave(sent, previous.body as GuidancePayload) : sent,
        baseUpdatedAt,
        ...(replaced.length ? { replaced } : {}),
      },
      owner,
    );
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
  if (op.endpoint !== NOTES_ENDPOINT || op.method !== "POST") return false;
  if (op.ownerUserId && op.ownerUserId !== activeUserId) return false;
  const body = op.body as (NotePayload & { id?: string }) | undefined;
  return !body?.id && body?.entityType === entityType && body?.entityId === entityId;
}

/** A new note on an item: neither a quick note nor an edit. The queue has only the newest of each item. */
function isItemNote(op: WriteOp): op is WriteOp & { body: Required<NotePayload> } {
  const body = op.body as Partial<NotePayload> & { id?: string } | undefined;
  return op.endpoint === NOTES_ENDPOINT && op.method === "POST" && Boolean(body?.entityType && body.entityId && !body.id);
}

export interface QueuedNote {
  id: string;
  body: string;
  /** The server did not accept it, so it is not waiting to be sent. */
  refused?: boolean;
  /** It may be on the account already, but the server does not say. "long": it has not said so several times. */
  unclear?: "yes" | "long";
}

/** After this many answers that do not say whether a note arrived, the learner is told that it is taking long. */
const LONG_UNCLEAR = 3;

/** Notes on an item that this tab has made a request with. */
const triedHere = new Set<string>();
/** The words of each item's note that this tab last saved, or read as waiting. */
const noteWords = new Map<string, string>();
/** Queued notes on an item that a page here asked about: they have a lane of their own (see lanes). */
const itemNoteIds = new Set<string>();

/**
 * Whether these are the words this tab last knew for the item's note. They may
 * have arrived since, seen by nobody, so look on the account before sending them.
 */
export function sameNoteAgain({ entityType, entityId, body }: NotePayload): boolean {
  const key = noteSaveKey(entityType, entityId ?? "");
  const again = noteWords.get(key) === body;
  noteWords.set(key, body);
  return again;
}

/** Whether the item's latest note has these words, from the server's own list. Null when it gives no list. */
export function isLatestNote(list: unknown, body: string): boolean | null {
  return Array.isArray(list) ? (list[0] as Note | undefined)?.body === body : null;
}

type ReadNote = Pick<Note, "entityType" | "entityId" | "body">;
const readNotes = new Map<string, ReadNote>();

/** Keep which item each note read from the account is on, for a change to it by id alone. */
export function rememberReadNotes(notes: unknown): void {
  if (!Array.isArray(notes)) return;
  (notes as (Note | null)[]).forEach((note) => {
    if (note?.id) readNotes.set(note.id, { entityType: note.entityType, entityId: note.entityId, body: note.body });
  });
}

export const readNote = (id: string): ReadNote | undefined => readNotes.get(id);

/** Notes that must not be sent any more. Also kept here, in case the device fails to store that. */
const retired = new Set<string>();

/** The account has these waiting notes, or something newer was sent directly: do not send them. */
export async function dropNotes(account: CareerAccount | null, ids: string[]): Promise<void> {
  ids.forEach((id) => retired.add(id));
  await dropQueued(account, (op) => ids.includes(op.id));
}

/** What waits for one item now, so that a text saved later, in another tab, is not dropped with it. */
export async function waitingNoteIds(entityType: string, entityId: string): Promise<string[]> {
  const queue = await withQueueMutationLock(() => loadQueue());
  return queue.filter((op) => isNoteFor(op, entityType, entityId)).map((op) => op.id);
}

/** This account's note for one item that is on this device but not on the server. */
export async function queuedNote(entityType: string, entityId: string): Promise<QueuedNote | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  const note = toQueuedNote(queue.filter((op) => isNoteFor(op, entityType, entityId)).pop());
  if (note) itemNoteIds.add(note.id);
  if (note && !note.refused) noteWords.set(noteSaveKey(entityType, entityId), note.body);
  return note;
}

/** The oldest note of this kind that the server did not accept. */
export async function refusedNote(entityType: string, entityId?: string): Promise<QueuedNote | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  return toQueuedNote(queue.find((op) => op.refused && isNoteFor(op, entityType, entityId)));
}

function toQueuedNote(op: WriteOp | undefined): QueuedNote | null {
  if (!op) return null;
  return {
    id: op.id,
    body: (op.body as NotePayload).body,
    ...(op.refused ? { refused: true } : op.unclear ? { unclear: op.unclear >= LONG_UNCLEAR ? "long" : "yes" } : {}),
  };
}

/** Forget a write that was set aside, once the learner saved it again or discarded it. */
export async function dropRefusedWrite(id: string): Promise<void> {
  await dropQueued(careerAccount(), (op) => op.id === id && op.refused === true);
}

/**
 * Queue a note. The server adds a note per request, so a second save of the
 * same item replaces the one still waiting instead of adding another. Saving
 * the same text again keeps the waiting one as it is, but tries a refused one anew.
 * `tried`: it may be on the account already, so look there before sending it.
 */
export async function queueNote(payload: NotePayload, account?: CareerAccount | null, id?: string, tried?: boolean): Promise<{ id: string }> {
  const { entityType, entityId, body } = payload;
  const queued = await withQueueMutationLock(async () => {
    const owner = requireIdentity(account);
    const queue = await loadQueue();
    const waiting = entityId ? queue.filter((op) => isNoteFor(op, entityType, entityId)) : [];
    if (waiting.length === 1 && !waiting[0].refused && !retired.has(waiting[0].id) && (waiting[0].body as NotePayload).body === body) return waiting[0];
    return appendToQueue(
      queue.filter((op) => !waiting.includes(op)),
      { id, endpoint: NOTES_ENDPOINT, method: "POST", body: payload, ...(tried ? { tried } : {}) },
      owner,
    );
  });
  if (entityId) itemNoteIds.add(queued.id);
  return queued;
}

/** A note on an item that is being saved: what was in the box at the press, and the answer to come. */
export interface NoteSave {
  body: string;
  done: Promise<DataState<Note>>;
}
/** Of the account in use, so that a page the learner comes back to can go on from there. Forgotten when they sign out. */
const noteSaves = new Map<string, NoteSave>();
const noteSaveKey = (entityType: string, entityId: string) => JSON.stringify([entityType, entityId]);

export function noteBeingSaved(entityType: string, entityId: string): NoteSave | undefined {
  return noteSaves.get(noteSaveKey(entityType, entityId));
}

export function rememberNoteSave(entityType: string, entityId: string, save: NoteSave): void {
  const key = noteSaveKey(entityType, entityId);
  const forget = () => { if (noteSaves.get(key) === save) noteSaves.delete(key); };
  noteSaves.set(key, save);
  void save.done.then(forget, forget);
}

type FlushListener = (sentIds: ReadonlySet<string>, refusedIds: ReadonlySet<string>, paths: ReadonlyMap<string, GuidanceState>) => void;
const flushListeners = new Set<FlushListener>();

/**
 * Hear about every finished pass (see lanes), with the ids the server accepted and those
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
/**
 * A note on an item depends on no other change: there is one per item. So these
 * notes and the rest are sent apart, one at a time each, and neither waits for
 * the other, also when it is pressed while the other's pass is running. A change
 * that is sent directly holds both (see takeTurn).
 */
interface Lane {
  lock: string;
  tail: Promise<unknown>;
  /** The pass that has not begun yet, if any. */
  waiting: Promise<number> | null;
  has: (op: WriteOp) => boolean;
}
const lanes: Record<"notes" | "rest", Lane> = {
  notes: { lock: "sifter-career-queue-flush-notes", tail: Promise.resolve(), waiting: null, has: isItemNote },
  rest: { lock: "sifter-career-queue-flush", tail: Promise.resolve(), waiting: null, has: (op) => !isItemNote(op) },
};

/**
 * Passes of one lane run one at a time, across tabs too: overlapping passes
 * would each send the same item. A call made while a pass is running waits for
 * a fresh one, so it also covers items queued since; calls already waiting
 * share that pass.
 */
function flushLane(lane: Lane): Promise<number> {
  if (lane.waiting) return lane.waiting;
  const pass = async () => {
    lane.waiting = null;
    const sentIds = new Set<string>();
    const refusedIds = new Set<string>();
    const paths = new Map<string, GuidanceState>();
    try {
      return await withBrowserLock(lane.lock, () => runFlush(lane, sentIds, refusedIds, paths));
    } finally {
      [...flushListeners].forEach((listener) => listener(sentIds, refusedIds, paths));
    }
  };
  const next = lane.tail.then(pass, pass);
  lane.waiting = next;
  lane.tail = next.catch(() => undefined);
  return next;
}

/** Replay account-scoped writes when online; preserve auth failures for re-login. */
export async function flushQueue(): Promise<number> {
  const [notes, rest] = await Promise.all([flushLane(lanes.notes), flushLane(lanes.rest)]);
  return notes + rest;
}

/** What became of one queued write. Neither: it still waits, or another tab sent it. */
export interface Settled {
  sent: boolean;
  refused: boolean;
  /** The sign-in was not accepted. It still waits. */
  signIn?: boolean;
  /** The connection failed or took too long. It still waits. */
  noAnswer?: boolean;
  /** The account's answer to a sent guidance path. */
  path?: GuidanceState;
}
const settleListeners = new Set<(id: string, settled: Settled) => void>();
const settled = (id: string, outcome: Settled) => [...settleListeners].forEach((listener) => listener(id, outcome));

/** Hear what became of each write as soon as that is known, not only when the whole pass has ended. */
export function onWriteSettled(listener: (id: string, outcome: Settled) => void): () => void {
  settleListeners.add(listener);
  return () => { settleListeners.delete(listener); };
}

/** Flush, and answer as soon as this write has left the queue or was refused: the rest may take much longer. */
export function flushUntilSettled(id: string): Promise<Settled> {
  return new Promise((resolve) => {
    const listener = (which: string, outcome: Settled) => { if (which === id) resolve(outcome); };
    settleListeners.add(listener);
    void flushQueue().catch(() => 0);
    void flushLane(itemNoteIds.has(id) ? lanes.notes : lanes.rest).catch(() => 0).then(() => { // the same pass
      settleListeners.delete(listener);
      resolve({ sent: false, refused: false });
    });
  });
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

async function runFlush(lane: Lane, sentIds: Set<string>, refusedIds: Set<string>, paths: Map<string, GuidanceState>): Promise<number> {
  const account = careerAccount();
  if (!account || !activeDeviceId) return 0;
  const storageKey = queueStorageKey();
  const key = await getEncryptionKey();
  if (!storageKey || !key) return 0;
  const store: QueueStore = { storageKey, key };
  const waitingOps = (await withQueueMutationLock(() => loadQueue(store))).filter(lane.has);
  if (!waitingOps.length) return 0;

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
  // Called after each confirmed change, so that one is neither named as
  // unconfirmed nor sent again if the page closes or a later request fails.
  const removeConsumed = async () => {
    await withQueueMutationLock(async () => {
      const current = await loadQueue(store);
      const remaining = current.filter((op) => !consumedIds.has(op.id));
      if (remaining.length !== current.length) await saveQueue(remaining, store);
    });
    consumedIds.forEach((id) => settled(id, { sent: sentIds.has(id), refused: false, path: paths.get(id) }));
  };
  const markRefused = (id: string) =>
    withQueueMutationLock(async () => {
      refusedIds.add(id);
      const current = await loadQueue(store);
      const setAside = current.find((op) => op.id === id);
      if (setAside && isItemNote(setAside)) noteWords.delete(noteSaveKey(setAside.body.entityType, setAside.body.entityId));
      if (!setAside) return; // removed meanwhile, for example by a sign-out
      const isPath = isGuidancePut(setAside);
      await saveQueue(
        current
          // One path is set aside at a time: the newest.
          .filter((op) => !(isPath && isGuidancePut(op) && op.refused))
          .map((op) => (op.id === id ? { ...op, refused: true } : op)),
        store,
      );
    }).then(() => settled(id, { sent: false, refused: true }));
  /**
   * Call just before a note on an item is sent. The queue has only the newest
   * one of an item, so one that is no longer there must not be sent.
   */
  const startNote = (id: string): Promise<"gone" | "first" | "again"> =>
    withQueueMutationLock(async () => {
      const current = await loadQueue(store);
      const waiting = current.find((op) => op.id === id);
      if (!waiting || retired.has(id) || !isCurrentAccount(account)) return "gone";
      if (waiting.tried || triedHere.has(id)) return "again";
      triedHere.add(id); // also when a full device cannot store that
      await saveQueue(current.map((op) => (op.id === id ? { ...op, tried: true } : op)), store);
      return "first";
    });
  /** The server answered, but not whether it has this note (or, with false, that it has not). Say so at once: the rest may take long. */
  const setUnclear = async (id: string, isUnclear: boolean) => {
    await withQueueMutationLock(async () => {
      const current = await loadQueue(store);
      if (!isUnclear && !current.some((op) => op.id === id && op.unclear)) return;
      await saveQueue(current.map((op) => (op.id === id ? { ...op, unclear: isUnclear ? (op.unclear ?? 0) + 1 : undefined } : op)), store);
    });
    if (isUnclear) settled(id, { sent: false, refused: false });
  };
  // Older builds queued every path save. Only an owner's last one counts.
  const lastPath = new Map<string | undefined, string>();
  waitingOps.filter(isWaitingPath).forEach((op) => lastPath.set(op.ownerUserId ?? account.userId, op.id));

  let rechecks = 0;
  // Notes that failed in a way the next one would too.
  let notesStopped: Pick<Settled, "signIn"> | null = null;
  let notesUnanswered = 0;
  const send = async (queue: WriteOp[]) => {
    for (let index = 0; index < queue.length; index += 1) {
      const op = queue[index];
      if (op.refused) continue; // waits for the learner, not for a connection
      const noted = isItemNote(op) ? op.body : null;
      if (noted && notesStopped) {
        settled(op.id, { sent: false, refused: false, ...notesStopped });
        continue;
      }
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
            await removeConsumed();
            continue;
          }
          if (!mayReplace(op, saved.data)) {
            await cacheGuidance(account, saved);
            await markRefused(op.id);
            continue;
          }
          expectedUpdatedAt = saved.data?.updatedAt;
        }
        if (noted) {
          let start = await startNote(op.id);
          if (start === "again") {
            // The server adds a note per request, so look whether the last one arrived.
            const query = new URLSearchParams({ entity_type: noted.entityType, entity_id: noted.entityId });
            const check = await fetch(`${API_BASE}${op.endpoint}?${query.toString()}`, {
              method: "GET",
              headers: opHeaders,
              cache: "no-store",
              signal: controller.signal,
            });
            if (check.status === 401 || check.status === 403) {
              notesStopped = { signIn: true };
              settled(op.id, { sent: false, refused: false, signIn: true });
              continue;
            }
            const arrived = isLatestNote(check.ok ? (await readReply(check))?.data?.data : null, noted.body);
            if (arrived === null) {
              await setUnclear(op.id, true); // cannot tell: look again in the next pass, send nothing
              continue;
            }
            if (arrived) {
              flushed += 1;
              consumedIds.add(op.id);
              sentIds.add(op.id);
              await removeConsumed();
              continue;
            }
            await setUnclear(op.id, false);
            start = await startNote(op.id); // it may have been replaced, or the learner signed out, during the look
          }
          if (start === "gone") {
            if (retired.has(op.id)) consumedIds.add(op.id); // the device may be able to remove it now
            settled(op.id, { sent: false, refused: false });
            continue;
          }
        }
        const res = await fetch(`${API_BASE}${op.endpoint}`, {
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
        if (res.status === 408 || res.status === 429) { // try again later
          if (!noted) break;
          if (res.status === 429) notesStopped = {};
          settled(op.id, { sent: false, refused: false });
          continue;
        }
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
              ? savedItemKey(older) === savedItemKey(op)
              : id && older.endpoint === `${SAVED_ENDPOINT}/${encodeURIComponent(id)}`))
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
          if (isPath && res.ok && reply?.data) {
            paths.set(op.id, reply.data as GuidanceState);
            // First, so that the path is always in one of the two.
            await cacheGuidance(account, reply.data as GuidanceState);
          }
          flushed += 1;
          consumedIds.add(op.id);
          if (res.ok) sentIds.add(op.id);
          await removeConsumed();
        } else if (res.status === 401 || res.status === 403) {
          settled(op.id, { sent: false, refused: false, signIn: true });
          if (!noted) break;
          notesStopped = { signIn: true };
        } else if (noted) {
          await setUnclear(op.id, true); // it may have been stored before the server failed
        } else if (!isSaved && !isNote) {
          // The server failed on this one. Newer writes of its kind wait for it;
          // the rest go. Saved items and notes do not even wait for each other.
          held.add(holdKey);
        }
      } catch {
        if (!noted) {
          settled(op.id, { sent: false, refused: false, noAnswer: true });
          break;
        }
        // One slow note does not stop the others, but two mean the connection.
        notesUnanswered += 1;
        if (notesUnanswered > 1) notesStopped = {};
        // The server may still be working on one that took too long, so it is not tried again at once.
        if (controller.signal.aborted) await setUnclear(op.id, true);
        else settled(op.id, { sent: false, refused: false, noAnswer: true });
      } finally {
        clearTimeout(timeout);
      }
    }
  };
  try {
    await send(waitingOps);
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
