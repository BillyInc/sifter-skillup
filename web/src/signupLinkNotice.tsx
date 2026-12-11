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

const KEY = "sifter_signup_link_notice_v1";
type Listener = () => void;
const listeners = new Set<Listener>();
let cache: LinkNoticeItem[] | null = null;

function read(): LinkNoticeItem[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(window.sessionStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed) ? parsed.filter((item) => item && typeof item.message === "string" && (item.kind === "school" || item.kind === "claim")) : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(items: LinkNoticeItem[]) {
  cache = items;
  try { window.sessionStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode: keep it in memory */ }
  listeners.forEach((listener) => listener());
}

export function addSignupLinkNotice(item: LinkNoticeItem) { write([...read().filter((existing) => existing.kind !== item.kind), item]); }
export function clearSignupLinkNotice() { if (read().length) write([]); }

const subscribe = (listener: Listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** role="alert" so it is announced when it appears. Focus is left where it is. */
export function SignupLinkNotice({ onOpenMySchool }: { onOpenMySchool: () => void }) {
  const items = useSyncExternalStore(subscribe, read, () => []);
  const ref = useRef<HTMLDivElement | null>(null);
  const count = items.length;
  useEffect(() => {
    if (count) ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [count]);
  if (!count) return null;
  return (
    <div ref={ref} className="link-notice error" role="alert">
      {items.map((item) => <p key={item.kind}>{item.message}</p>)}
      <div className="link-notice-actions">
        <button type="button" className="secondary" onClick={() => { clearSignupLinkNotice(); onOpenMySchool(); }}>Open My school</button>
        <button type="button" className="text-button" onClick={clearSignupLinkNotice}>Dismiss</button>
      </div>
    </div>
  );
}
