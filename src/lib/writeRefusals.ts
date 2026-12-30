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
 *  - dropped: the queue gave up or lost it, it is not confirmed applied by the server (401
 *    expiry, give-up after maxAttempts, network-failure cap, eviction, storage
 *    failure, other permanent 4xx, account drop). Owners treat it like a
 *    refusal for rollback, but no toast is shown;
 *  - released: tracking stopped without a verdict: sign-out, or the watcher
 *    was evicted by the cap/TTL while its write may still be queued and later
 *    delivered. Owners change nothing (no rollback, no "failed" mark).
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
/**
 * Recent terminal outcomes by queue id, so an outcome that beat the caller's
 * subscribe is not lost: offlineWrite publishes before it returns the id (a
 * fast drain, or the new item being its own capacity victim). Small, bounded
 * and short-lived; cleared on sign-out.
 */
const terminal = new Map<string, { outcome: SettleOutcome | 'refused'; at: number }>();
const TERMINAL_CAP = 100;
export const TERMINAL_TTL_MS = 60 * 1000;

function rememberTerminal(id: string, outcome: SettleOutcome | 'refused'): void {
  const now = Date.now();
  terminal.delete(id);
  terminal.set(id, { outcome, at: now });
  for (const [k, v] of terminal) {
    if (terminal.size <= TERMINAL_CAP && now - v.at <= TERMINAL_TTL_MS) break;
    terminal.delete(k);
  }
}

function recallTerminal(id: string): SettleOutcome | 'refused' | undefined {
  const t = terminal.get(id);
  if (!t) return undefined;
  if (Date.now() - t.at > TERMINAL_TTL_MS) { terminal.delete(id); return undefined; }
  return t.outcome;
}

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
  return recallTerminal(id) === 'refused';
}

function dropWatcher(id: string, w: Watcher): boolean {
  const set = watchers.get(id);
  if (!set || !set.delete(w)) return false;
  watcherCount--;
  if (set.size === 0) watchers.delete(id);
  return true;
}

/**
 * A watcher removed by the cap / TTL must still be told, or its owner waits
 * forever. The write may still be queued and later delivered, so this is
 * 'released' (no verdict), never 'dropped' (which owners treat as a failure).
 */
function evictWatcher(id: string, w: Watcher): void {
  if (!dropWatcher(id, w)) return;
  try { w.onSettled?.('released'); } catch { /* ignore */ }
}

function settleWatchers(id: string): Watcher[] {
  const set = watchers.get(id);
  if (!set) return [];
  watchers.delete(id);
  watcherCount -= set.size;
  return Array.from(set);
}

export function publishWriteRefusal(refusal: WriteRefusal): void {
  rememberTerminal(refusal.id, 'refused');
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
  if (outcome !== 'released') rememberTerminal(id, outcome);
  for (const w of settleWatchers(id)) {
    try { w.onSettled?.(outcome); } catch { /* ignore */ }
  }
}

/** Sign-out: nothing queued survives, so no watcher can ever fire. */
export function releaseAllWriteWatchers(): void {
  const all = Array.from(watchers.values()).flatMap(s => Array.from(s));
  terminal.clear();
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
  const done = recallTerminal(id);
  if (done !== undefined) {
    try {
      if (done === 'refused') onRefused({ id, endpoint: '', status: 0 });
      else onSettled?.(done);
    } catch { /* ignore */ }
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
  terminal.clear();
}
