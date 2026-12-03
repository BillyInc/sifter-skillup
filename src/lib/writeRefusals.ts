/**
 * Permanent server refusals of queued social writes (DM send, follow).
 *
 * offlineWrite resolves `{ queued: true }` before the server has answered, and
 * the queue drops a 403/404 refusal (NEVER_RETRY_REFUSAL_PREFIXES) without a
 * caller to tell. The queue publishes the refusal here so that:
 *  - the owning hook can roll back or mark its optimistic change, and
 *  - the app shows one short, neutral toast.
 *
 * The wording is deliberately the same for blocked, muted, not-mutual,
 * missing and rate-limited targets: it must not reveal why.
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

const listeners = new Set<Listener>();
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

/** True if this queue item was already refused (checked right after enqueue). */
export function wasWriteRefused(id: string): boolean {
  return recent.has(id);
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
}

/**
 * Run `onRefused` once if the queued write `id` is (or later gets) refused.
 * Returns a cancel function.
 */
export function watchWriteRefusal(id: string, onRefused: (r: WriteRefusal) => void): () => void {
  if (recent.has(id)) {
    onRefused({ id, endpoint: '', status: 0 });
    return () => {};
  }
  const unsub = subscribeWriteRefusals(r => {
    if (r.id !== id) return;
    unsub();
    onRefused(r);
  });
  return unsub;
}

/** Test helper. */
export function _resetWriteRefusals(): void {
  listeners.clear();
  recent.clear();
}
