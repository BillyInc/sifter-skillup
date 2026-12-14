import fs from "fs";
import path from "path";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

describe("web sign-in accessibility wiring", () => {
  const form = read("web/src/authForm.tsx");
  const app = read("web/src/WebApp.tsx");
  const css = read("web/src/styles.css");

  it("names every input with a real label and describes it with its hint and error", () => {
    expect(form).toMatch(/<label htmlFor=\{id\}>/);
    expect(form).toContain("aria-invalid={error ? true : undefined}");
    expect(form).toContain("aria-describedby={describedBy}");
    // Field errors are descriptions of the focused field, not assertive alerts.
    expect(form).toMatch(/className="field-error">/);
    expect(form).not.toMatch(/className="field-error" role="alert"/);
  });

  it("exposes show password as a switch with a constant name", () => {
    expect(form).toContain('role="switch"');
    expect(form).toContain("aria-checked={shown}");
    expect(form).toContain("aria-label={`Show ${label.toLowerCase()}`}");
  });

  it("announces form errors and busy state, and focuses the first error on a failed submit", () => {
    expect(form).toMatch(/className="error" role="alert">/);
    expect(form).not.toMatch(/role="alert" tabIndex/);
    expect(form).toContain('<div className="sr-only form-announcer" role="status">');
    expect(form).not.toMatch(/role="status" aria-live/);
    expect(form).toContain("flushSync(commit)");
    expect(app).toContain("reportFailure(() => setErrors(next), next,");
    // One announcer per submit form (login, signup, forgot) plus the Welcome guest
    // cooldown, which announces the throttle and its end through the same region.
    expect((app.match(/<FormAnnouncer announcement=\{announcement\} \/>/g) ?? []).length).toBe(4);
    const welcome = app.slice(app.indexOf("function Welcome("), app.indexOf("function Login("));
    expect(welcome).toContain("<FormAnnouncer announcement={announcement} />");
    expect(form).toContain("scrollIntoView");
    expect((app.match(/<form [^>]*noValidate/g) ?? []).length).toBe(3);
    expect(app).toContain("aria-busy={busy || undefined}");
  });

  it("sets email, name, code and password input hints for browsers and keyboards", () => {
    expect(app).toContain('type="email" inputMode="email" autoComplete="email"');
    expect(app).toContain('autoComplete="current-password"');
    expect(app).toContain('autoComplete="new-password"');
    expect(app).toContain('inputMode="numeric" autoComplete="one-time-code"');
    expect(app).toContain('autoComplete="given-name"');
  });

  it("moves focus to the new heading on mode change and handles Escape in the legal dialog", () => {
    expect(app).toMatch(/querySelector<HTMLElement>\("h2"\)\?\.focus\(\)/);
    expect(read("web/src/LegalDialog.tsx")).toContain("useEscapeToClose(true, onClose, () => dialogRef.current)");
  });

  it("keeps 320px layouts inside the viewport with 44px targets and reduced motion", () => {
    expect(css).toMatch(/\.intro-brand-lockup > div \{ width: 100% !important;/);
    expect(css).toMatch(/\.password-toggle \{[^}]*min-height: 44px/);
    expect(css).toMatch(/\.auth-link \{[^}]*min-height: 44px/);
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).not.toContain(":invalid:not(:placeholder-shown)");
  });
});
