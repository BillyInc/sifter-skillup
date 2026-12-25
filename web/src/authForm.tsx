/**
 * Accessible building blocks for the Vite web auth forms (log in, create
 * account, reset password). They mirror the native AuthField contract in
 * src/screens/auth/authShared.tsx: the visible label is the input's name, the
 * hint and the error are the input's description, show password is a switch
 * whose name does not change, and a failed submit moves focus to the first
 * field with an error.
 */
import { flushSync } from "react-dom";
import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes, type MouseEvent, type ReactNode } from "react";

export type FieldErrors = Record<string, string | undefined>;

/**
 * Move focus to the first field (in DOM order) that has an error. `redirect` maps an error id to the element that should receive focus instead.
 * Returns the field that was targeted and whether focus actually moved (it does not when that field already had focus).
 */
export function focusFirstError(errors: FieldErrors, order: string[], redirect: Record<string, string> = {}): { field?: string; moved: boolean } {
  const first = order.find((id) => errors[id]);
  if (!first || typeof document === "undefined") return { field: first, moved: false };
  const target = document.getElementById(redirect[first] ?? first);
  const before = document.activeElement;
  target?.focus();
  return { field: first, moved: !!target && document.activeElement !== before };
}

/**
 * The text for the form's live region after a failed submit: always the first
 * error's text, prefixed with a count when several fields need attention.
 *
 * The first invalid field also receives focus and carries its error as its
 * description, so a screen reader may read the same text twice. That is
 * deliberate: it is safer than relying on the focus move and the description
 * being announced, which varies between screen readers and browsers (some read
 * only the field name on focus). A repeated sentence is an annoyance; silence
 * leaves the user not knowing what is wrong.
 */
export function failureAnnouncement(errors: FieldErrors, order: string[]): string {
  const messages = order.map((id) => errors[id]).filter((text): text is string => !!text);
  if (!messages.length) return "";
  if (messages.length === 1) return messages[0];
  return `${messages.length} fields need attention: ${messages[0]}`;
}

/**
 * Show the errors, focus the first invalid field and announce the failure.
 * `commit` sets the error state; it is flushed to the DOM before focus moves,
 * so when the field receives focus it already has aria-invalid and its
 * aria-describedby error text, and a screen reader reads them with the field.
 */
export function reportFailure(commit: () => void, errors: FieldErrors, order: string[], announce: (text: string) => void, redirect: Record<string, string> = {}) {
  flushSync(commit);
  focusFirstError(errors, order, redirect);
  announce(failureAnnouncement(errors, order));
}

export type Announcement = { text: string; count: number };

/**
 * State for <FormAnnouncer>. Every call is a new announcement, even with identical text.
 * announce("") clears the region, so a stale message is not left for virtual-cursor reading.
 */
export function useFormAnnouncer(): [Announcement, (text: string) => void] {
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", count: 0 });
  const announce = useCallback((text: string) => setAnnouncement((current) => ({ text, count: current.count + 1 })), []);
  return [announcement, announce];
}

/**
 * One always-mounted live region (role="status" is polite and atomic) for failed-submit announcements. The
 * message lives in a keyed child so a repeated identical message is a new node
 * and is announced again.
 */
export function FormAnnouncer({ announcement }: { announcement: Announcement }) {
  return <div className="sr-only form-announcer" role="status">{announcement.text ? <span key={announcement.count}>{announcement.text}</span> : null}</div>;
}

type WebFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
};

export function WebField({ id, label, optional, hint, error, ...input }: WebFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional ? <span className="field-optional"> (optional)</span> : null}</label>
      <input id={id} aria-required={input.required || undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
      {hint ? <small id={hintId} className="field-hint">{hint}</small> : null}
      {error ? <small id={errorId} className="field-error">{error}</small> : null}
    </div>
  );
}

type WebPasswordFieldProps = Omit<WebFieldProps, "type">;

export function WebPasswordField({ id, label, optional, hint, error, ...input }: WebPasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}{optional ? <span className="field-optional"> (optional)</span> : null}</label>
      <span className="password-field">
        <input id={id} type={shown ? "text" : "password"} aria-required={input.required || undefined} aria-invalid={error ? true : undefined} aria-describedby={describedBy} {...input} />
        {/* A switch with a constant name; its checked state says whether the
            password is visible. The visible word "Show" is part of the name. */}
        <button type="button" role="switch" aria-checked={shown} className="password-toggle" aria-label={`Show ${label.toLowerCase()}`} onMouseDown={(event) => event.preventDefault()} onClick={() => setShown((current) => !current)}>Show</button>
      </span>
      {hint ? <small id={hintId} className="field-hint">{hint}</small> : null}
      {error ? <small id={errorId} className="field-error">{error}</small> : null}
    </div>
  );
}

/**
 * Form-level (server) error. role="alert" is the single announcement; focus is
 * not moved, so the error is not read twice and the user keeps their place.
 * The alert sits above the form, so it is scrolled into view (nearest edge, no
 * focus change) whenever it appears or its text changes. Per-field errors are
 * not alerts: they are announced as the description of the field that receives
 * focus, plus the form's live region.
 */
export function AuthAlert({ message }: { message?: string }) {
  const ref = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!message || !element || typeof element.scrollIntoView !== "function") return;
    const reduced = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [message]);
  if (!message) return null;
  return <p ref={ref} className="error" role="alert">{message}</p>;
}

/**
 * A disabled control can drop keyboard focus. Put it back on `element`, but
 * only if focus is on it or has fallen to the page body, so focus the user
 * moved elsewhere (a field, a link) is never taken.
 */
export function restoreFocusIfLost(element: HTMLElement | null) {
  if (!element || typeof document === "undefined") return;
  const active = document.activeElement;
  if (!active || active === document.body || active === element) element.focus();
}

/** Visually hidden polite status text, so loading and disabled states are announced. */
export function BusyStatus({ message }: { message: string }) {
  return <p className="sr-only" role="status">{message}</p>;
}

/** A real link for navigation between auth modes; modified clicks keep their browser behaviour. */
export function AuthLink({ href, onNavigate, className = "inline-button", children }: { href: string; onNavigate: () => void; className?: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className={`auth-link ${className}`}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onNavigate();
      }}
    >
      {children}
    </a>
  );
}
