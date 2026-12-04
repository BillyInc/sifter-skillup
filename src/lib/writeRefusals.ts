/**
 * Permanent server refusals of queued social writes (DM send, follow).
 *
 * offlineWrite resolves `{ queued: true }` before the server has answered, and
 * the queue drops a 403/404 refusal (NEVER_RETRY_REFUSAL_PREFIXES) without a
 * caller to tell. The queue publishes the refusal here so that:
 *  - the owning hook can roll back or mark its optimistic change, and
 *  - the app shows one short, neutral toast.
 *
 * The wording is deliberately the same for blocked, muted, not-mutual and
 * missing targets: it must not reveal why. It is also what the user sees for
 * any 403/404 of these two endpoints, for example a route that is missing
 * after a deploy. Rate limiting (429) is NOT covered: the queue retries it, so
 * it never reaches this module.
 */

export interface WriteRefusal {
  /** Queue item id, as returned by offlineWrite ({ queued: true, id }). */
  id: string;
  endpoint: string;
  status: number;
}

export type RefusalKind = 'dm' | 'follow';

export const REFUSAL_MESSAGES: Record<RefusalKind, string> = {
  dm: "You can't message this person right now.",
  follow: "You can't follow this person right now.",
};

type Listener = (refusal: WriteRefusal) => void;

/**
 * How a queued write left the queue without a refusal:
 *  - accepted: the server took it (2xx, or a settled 409);
 *  - dropped: the queue gave up or lost it, the server did NOT apply it (401
 *    expiry, give-up after maxAttempts, network-failure cap, eviction, storage
 *    failure, other permanent 4xx, account drop). Owners treat it like a
 *    refusal for rollback, but no toast is shown;
 *  - released: sign-out. Nothing is applied or rolled back for the old account.
 */
export type SettleOutcome = 'accepted' | 'dropped' | 'released';

interface Watcher {
  onRefused: (r: WriteRefusal) => void;
  onSettled?: (outcome: SettleOutcome) => void;
  at: number;
}

const listeners = new Set<Listener>();
/** Per-write watchers, keyed by queue item id. Insertion order = age. */
const watchers = new Map<string, Set<Watcher>>();
let watcherCount = 0;
/** Hard cap so a queue that never settles (or a caller that never releases) cannot leak. */
export const MAX_WATCHERS = 200;
/** A watcher this old is dropped when a new one is added (queued writes expire long before). */
const WATCHER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Recently refused ids, so a refusal that beat the caller's subscribe is not lost. */
const recent = new Set<string>();
const RECENT_CAP = 100;

/** Which user-facing action an endpoint belongs to, or null (block/mute etc.). */
export function refusalKind(endpoint: string): RefusalKind | null {
  const path = endpoint.split(/[?#]/)[0];
  if (path === '/api/dms/send') return 'dm';
  if (path === '/api/users/follow' || path === '/api/users/follow-request') return 'follow';
  return null;
}

export function subscribeWriteRefusals(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Number of live per-write watchers (tests / diagnostics). */
export function writeWatcherCount(): number {
  return watcherCount;
}

/** True if this queue item was already refused (checked right after enqueue). */
export function wasWriteRefused(id: string): boolean {
  return recent.has(id);
}

function dropWatcher(id: string, w: Watcher): boolean {
  const set = watchers.get(id);
  if (!set || !set.delete(w)) return false;
  watcherCount--;
  if (set.size === 0) watchers.delete(id);
  return true;
}

/** A watcher removed by the cap / TTL must still be told, or its owner waits forever. */
function evictWatcher(id: string, w: Watcher): void {
  if (!dropWatcher(id, w)) return;
  try { w.onSettled?.('dropped'); } catch { /* ignore */ }
}

function settleWatchers(id: string): Watcher[] {
  const set = watchers.get(id);
  if (!set) return [];
  watchers.delete(id);
  watcherCount -= set.size;
  return Array.from(set);
}

export function publishWriteRefusal(refusal: WriteRefusal): void {
  recent.add(refusal.id);
  if (recent.size > RECENT_CAP) {
    const oldest = recent.values().next().value;
    if (oldest !== undefined) recent.delete(oldest);
  }
  for (const l of Array.from(listeners)) {
    try { l(refusal); } catch { /* one bad listener must not stop the others */ }
  }
  for (const w of settleWatchers(refusal.id)) {
    try { w.onRefused(refusal); } catch { /* ignore */ }
  }
}

/**
 * The queue item left the queue without being refused: sent (`accepted`, the
 * default) or lost without the server applying it (`dropped`). Releases its
 * watchers; each `onSettled` runs once.
 */
export function publishWriteSettled(id: string, outcome: SettleOutcome = 'accepted'): void {
  for (const w of settleWatchers(id)) {
    try { w.onSettled?.(outcome); } catch { /* ignore */ }
  }
}

/** Sign-out: nothing queued survives, so no watcher can ever fire. */
export function releaseAllWriteWatchers(): void {
  const all = Array.from(watchers.values()).flatMap(s => Array.from(s));
  watchers.clear();
  watcherCount = 0;
  for (const w of all) {
    try { w.onSettled?.('released'); } catch { /* ignore */ }
  }
}

/**
 * Run `onRefused` once if the queued write `id` is (or later gets) refused;
 * run `onSettled` instead if it leaves the queue without a refusal. Either way
 * the watcher is released. Returns a cancel function (safe to call twice).
 */
export function watchWriteRefusal(
  id: string,
  onRefused: (r: WriteRefusal) => void,
  onSettled?: (outcome: SettleOutcome) => void,
): () => void {
  if (recent.has(id)) {
    onRefused({ id, endpoint: '', status: 0 });
    return () => {};
  }
  const now = Date.now();
  const w: Watcher = { onRefused, onSettled, at: now };
  // Make room: expire stale watchers first, then evict the oldest over the cap.
  for (const [wid, set] of watchers) {
    for (const old of Array.from(set)) {
      if (now - old.at > WATCHER_TTL_MS) evictWatcher(wid, old);
    }
  }
  while (watcherCount >= MAX_WATCHERS) {
    const first = watchers.entries().next().value;
    if (!first) break;
    const [wid, set] = first;
    const old = set.values().next().value;
    if (!old) { watchers.delete(wid); continue; }
    evictWatcher(wid, old);
  }
  let set = watchers.get(id);
  if (!set) { set = new Set(); watchers.set(id, set); }
  set.add(w);
  watcherCount++;
  return () => { dropWatcher(id, w); };
}

/** Test helper. */
export function _resetWriteRefusals(): void {
  listeners.clear();
  watchers.clear();
  watcherCount = 0;
  recent.clear();
}
