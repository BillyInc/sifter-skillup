/**
 * Visible report for the optional school code / claim code given at sign-up.
 *
 * Those requests run after the account is created, by which time the sign-up form has already
 * unmounted (the new session swaps in the signed-in app), so a failure cannot be shown on the
 * form. It is kept here, outside React state, and shown above the next screen until dismissed
 * or until the student opens My school. Only the message is stored: never the code.
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { LinkNoticeItem } from "../../src/lib/signupFeedback";
import { AuthLink } from "./authForm";

const KEY = "sifter_signup_link_notice_v1";
/** Which signed-in user the notice belongs to. Stored apart from the message, which stays {kind, message} only. */
const OWNER_KEY = "sifter_signup_link_notice_owner_v1";
type Listener = () => void;
type State = { items: LinkNoticeItem[]; owner: string | null };
const listeners = new Set<Listener>();
const EMPTY: State = { items: [], owner: null };
let cache: State | null = null;

function load(): State {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
    const items: LinkNoticeItem[] = Array.isArray(parsed)
      ? parsed.filter((item) => item && typeof item.message === "string" && (item.kind === "school" || item.kind === "claim")).map(({ kind, message }) => ({ kind, message }))
      : [];
    cache = { items, owner: items.length ? window.sessionStorage.getItem(OWNER_KEY) : null };
  } catch {
    cache = { items: [], owner: null };
  }
  return cache;
}

function commit(next: State) {
  cache = next;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(next.items.map(({ kind, message }) => ({ kind, message }))));
    if (next.owner) window.sessionStorage.setItem(OWNER_KEY, next.owner); else window.sessionStorage.removeItem(OWNER_KEY);
  } catch { /* private mode: keep it in memory */ }
  listeners.forEach((listener) => listener());
}

export function addSignupLinkNotice(item: LinkNoticeItem) {
  const state = load();
  commit({ items: [...state.items.filter((existing) => existing.kind !== item.kind), item], owner: state.owner });
}
export function peekSignupLinkNotices(): LinkNoticeItem[] { return load().items; }
export function clearSignupLinkNotice() {
  const state = load();
  if (state.items.length || state.owner) commit({ items: [], owner: null });
}
/**
 * Tie the notice to the signed-in user. The first user to see it owns it; any other user (a second
 * person on a shared device, in the same tab) drops it. Called whenever the signed-in user changes.
 */
export function reconcileSignupLinkNoticeOwner(userId: string) {
  const state = load();
  if (!state.items.length) { if (state.owner) commit(EMPTY); return; }
  if (state.owner === null) commit({ items: state.items, owner: userId });
  else if (state.owner !== userId) commit(EMPTY);
}

const subscribe = (listener: Listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/**
 * role="alert" so it is announced when it appears, and focused (tabIndex -1) so keyboard and
 * screen-reader users land on it after sign-up. Shown only to the user it belongs to.
 */
export function SignupLinkNotice({ userId, onOpenMySchool }: { userId: string; onOpenMySchool: () => void }) {
  const state = useSyncExternalStore(subscribe, load, () => EMPTY);
  const ref = useRef<HTMLDivElement | null>(null);
  const items = state.owner === null || state.owner === userId ? state.items : [];
  const count = items.length;
  useEffect(() => { reconcileSignupLinkNoticeOwner(userId); }, [userId, state]);
  useEffect(() => {
    if (count) { ref.current?.focus?.({ preventScroll: true }); ref.current?.scrollIntoView?.({ block: "nearest" }); }
  }, [count]);
  if (!count) return null;
  return (
    <div ref={ref} className="link-notice error" role="alert" tabIndex={-1}>
      {items.map((item) => <p key={item.kind}>{item.message}</p>)}
      <div className="link-notice-actions">
        <AuthLink href="/settings/my-school" className="secondary" onNavigate={() => { clearSignupLinkNotice(); onOpenMySchool(); }}>Open My school</AuthLink>
        <button type="button" className="text-button" onClick={clearSignupLinkNotice}>Dismiss</button>
      </div>
    </div>
  );
}
