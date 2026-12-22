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
 *  - keepStored: the "continue later" sign-out. The account is deselected but
 *    its unsent writes stay on the device for when it returns.
 *  - dropOthers: a non-guest account signed in. Whatever other accounts left
 *    behind is removed, the same policy as OfflineQueue.dropForeign.
 */
export async function setCareerCacheIdentity(
  userId: string | null,
  options: { keepStored?: boolean; dropOthers?: boolean } = {},
): Promise<void> {
  const nextUserId = userId?.trim() || null;
  if (!(nextUserId && activeUserId === nextUserId && activeDeviceId)) {
    if (activeUserId && !options.keepStored) await clearCareerCacheUserState();
    activeUserId = nextUserId;
    activeDeviceId = nextUserId ? await getOrCreateDeviceId().catch(() => null) : null;
    encryptionKeyPromise = null;
  }
  if (options.dropOthers) await dropOtherAccounts();
}

async function dropOtherAccounts(): Promise<void> {
  const namespace = activeNamespace();
  if (!namespace) return;
  try {
    const foreign = (await AsyncStorage.getAllKeys()).filter(
      (key) =>
        (key.startsWith(QUEUE_PREFIX) && key !== `${QUEUE_PREFIX}${namespace}`) ||
        (key.startsWith(CACHE_PREFIX) && !key.startsWith(`${CACHE_PREFIX}${namespace}_`)) ||
        (key.startsWith(KEY_PREFIX) && key !== `${KEY_PREFIX}${namespace}`),
    );
    if (foreign.length) await AsyncStorage.multiRemove(foreign);
  } catch {}
}

/** Remove encrypted career cache, queued mutations and the account key. */
export async function clearCareerCacheUserState(): Promise<void> {
  const namespace = activeNamespace();
  const keyStorageKey = encryptionKeyStorageKey();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const remove = keys.filter((key) =>
      Boolean(namespace && (key.startsWith(`${CACHE_PREFIX}${namespace}_`) || key === `${QUEUE_PREFIX}${namespace}`)),
    );
    if (remove.length) await AsyncStorage.multiRemove(remove);
  } catch {}
  if (keyStorageKey) {
    try {
      if (IS_WEB) await AsyncStorage.removeItem(keyStorageKey);
      else await SecureStore.deleteItemAsync(keyStorageKey);
    } catch {}
  }
  activeUserId = null;
  activeDeviceId = null;
  encryptionKeyPromise = null;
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
    if (encrypted) await AsyncStorage.setItem(storageKey, encrypted);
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

export type QueuableOp = Omit<WriteOp, "id" | "createdAt">;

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
 */
export async function queueWrite(op: QueuableOp): Promise<WriteOp & { queued: boolean }> {
  return withQueueMutationLock(async () => {
    if (!activeNamespace() || !activeUserId) throw new Error("CAREER_CACHE_IDENTITY_REQUIRED");
    return appendToQueue(await loadQueue(), op);
  });
}

/** Call inside the mutation lock, with an identity selected. */
async function appendToQueue(existing: WriteOp[], op: QueuableOp): Promise<WriteOp & { queued: boolean }> {
  const entry: WriteOp = {
    ...op,
    ownerUserId: op.ownerUserId || activeUserId || undefined,
    id: `w_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    createdAt: Date.now(),
  };
  const queue = [...existing, entry];
  // A full queue evicts analytics and unrecognised writes before user data.
  const trimmed = evictOldestNonValuableFirst(queue, queue.length - MAX_QUEUE_SIZE, (item) => isUserDataEndpoint(item.endpoint));
  if (!(await saveQueue(trimmed))) throw new Error("CAREER_QUEUE_STORAGE_UNAVAILABLE");
  // `queued` is false when a full queue evicted this very write (analytics or
  // an unrecognised endpoint arriving behind a queue of user data).
  return { ...entry, queued: trimmed.some((queuedOp) => queuedOp.id === entry.id) };
}

/** Cancel an optimistic save before it has reached the server. */
export async function cancelQueuedSave(entityType: string, entityId: string): Promise<void> {
  await withQueueMutationLock(async () => {
    const queue = await loadQueue();
    const remaining = queue.filter((op) => {
      if (op.endpoint !== "/api/career/saved" || op.method !== "POST") return true;
      const body = op.body as { entityType?: string; entityId?: string } | undefined;
      return body?.entityType !== entityType || body?.entityId !== entityId;
    });
    if (remaining.length !== queue.length) await saveQueue(remaining);
  });
}

const NOTES_ENDPOINT = "/api/career/notes";

export interface NotePayload {
  entityType: string;
  entityId?: string;
  body: string;
}

function isNoteFor(op: WriteOp, entityType: string, entityId: string): boolean {
  if (op.endpoint !== NOTES_ENDPOINT || op.method !== "POST") return false;
  if (op.ownerUserId && op.ownerUserId !== activeUserId) return false;
  const body = op.body as (NotePayload & { id?: string }) | undefined;
  return !body?.id && body?.entityType === entityType && body?.entityId === entityId;
}

/** This account's note for one item that has not reached the server yet. */
export async function queuedNote(
  entityType: string,
  entityId: string,
): Promise<{ id: string; body: string } | null> {
  const queue = await withQueueMutationLock(() => loadQueue());
  const match = queue.filter((op) => isNoteFor(op, entityType, entityId)).pop();
  return match ? { id: match.id, body: (match.body as NotePayload).body } : null;
}

/**
 * Queue a note. The server adds a note per request, so a second save of the
 * same item replaces the one still waiting instead of adding another. Saving
 * the same text again keeps the waiting one as it is.
 */
export async function queueNote(payload: NotePayload): Promise<{ id: string }> {
  const { entityType, entityId, body } = payload;
  return withQueueMutationLock(async () => {
    if (!activeNamespace() || !activeUserId) throw new Error("CAREER_CACHE_IDENTITY_REQUIRED");
    const queue = await loadQueue();
    const waiting = entityId ? queue.filter((op) => isNoteFor(op, entityType, entityId)) : [];
    if (waiting.length === 1 && (waiting[0].body as NotePayload).body === body) return waiting[0];
    return appendToQueue(
      queue.filter((op) => !waiting.includes(op)),
      { endpoint: NOTES_ENDPOINT, method: "POST", body: payload },
    );
  });
}

type FlushListener = (sentIds: ReadonlySet<string>) => void;
const flushListeners = new Set<FlushListener>();

/**
 * Hear about every finished flush, with the ids the server accepted. Also
 * called when nothing was sent, since another tab may have done the sending.
 */
export function onQueueFlushed(listener: FlushListener): () => void {
  flushListeners.add(listener);
  return () => {
    flushListeners.delete(listener);
  };
}

export async function pendingWrites(): Promise<number> {
  return withQueueMutationLock(async () => (await loadQueue()).length);
}

const FLUSH_REQUEST_TIMEOUT_MS = 30_000;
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
    try {
      return await withBrowserLock("sifter-career-queue-flush", () => runFlush(sentIds));
    } finally {
      [...flushListeners].forEach((listener) => listener(sentIds));
    }
  };
  const next = flushTail.then(pass, pass);
  waitingFlush = next;
  flushTail = next.catch(() => undefined);
  return next;
}

/** False when a 2xx reply says the note was not stored (this API can do that). */
async function noteWasStored(res: Response): Promise<boolean> {
  try {
    const reply = (await res.json()) as { success?: boolean; data?: { status?: string } | null };
    return reply?.success !== false && (reply?.data?.status ?? "real") === "real";
  } catch {
    return true; // accepted, with no readable body
  }
}

async function runFlush(sentIds: Set<string>): Promise<number> {
  if (!activeNamespace() || !activeDeviceId) return 0;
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

  try {
    for (let index = 0; index < queue.length; index += 1) {
      const op = queue[index];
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
      const owner = op.ownerUserId || (isLegacyKeepEndpoint(op.endpoint) ? activeUserId : null);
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
      try {
        const res = await fetch(`${API_BASE}${op.endpoint}`, {
          method: op.method,
          headers: { ...opHeaders, "Idempotency-Key": op.id },
          body: op.body != null ? JSON.stringify(op.body) : undefined,
          signal: controller.signal,
        });
        if (res.status === 408 || res.status === 429) break; // try again later
        if (isNote && res.ok && !(await noteWasStored(res))) {
          held.add(holdKey);
          continue;
        }
        // A refused note is the learner's own text: keep it rather than drop it
        // unseen. It does not hold back other notes.
        if (isNote && !res.ok && res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403) continue;
        if (res.ok || res.status === 409 || (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 403)) {
          flushed += 1;
          consumedIds.add(op.id);
          if (res.ok) sentIds.add(op.id);
          // A note sent twice becomes two notes, so forget it at once in case
          // the page closes during the next request.
          if (isNote) await removeConsumed();
        } else if (res.status === 401 || res.status === 403) {
          break;
        } else {
          break;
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
