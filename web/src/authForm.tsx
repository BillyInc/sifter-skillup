/**
 * Accessible building blocks for the Vite web auth forms (log in, create
 * account, reset password). They mirror the native AuthField contract in
 * src/screens/auth/authShared.tsx: the visible label is the input's name, the
 * hint and the error are the input's description, show password is a switch
 * whose name does not change, and a failed submit moves focus to the first
 * field with an error.
 */
import { useState, type InputHTMLAttributes, type MouseEvent, type ReactNode } from "react";

export type FieldErrors = Record<string, string | undefined>;

/** Move focus to the first field (in DOM order) that has an error. `redirect` maps an error id to the element that should receive focus instead. */
export function focusFirstError(errors: FieldErrors, order: string[], redirect: Record<string, string> = {}) {
  const first = order.find((id) => errors[id]);
  if (first && typeof document !== "undefined") document.getElementById(redirect[first] ?? first)?.focus();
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
 * Per-field errors are not alerts: they are announced as the description of the
 * field that receives focus.
 */
export function AuthAlert({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="error" role="alert">{message}</p>;
}

/** Visually hidden polite status text, so loading and disabled states are announced. */
export function BusyStatus({ message }: { message: string }) {
  return <p className="sr-only" role="status" aria-live="polite">{message}</p>;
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
