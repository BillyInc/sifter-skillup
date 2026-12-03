/**
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const mockSignUpEmail = jest.fn();
const mockSignInEmail = jest.fn();
const mockRequest = jest.fn();

jest.mock("../web/src/styles.css", () => ({}));
jest.mock("../web/src/webAuth", () => ({
  WebAuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ signUpEmail: mockSignUpEmail, signInEmail: mockSignInEmail, signInGuest: jest.fn() }),
}));
jest.mock("../src/lib/api", () => ({
  API: { requestPasswordResetCode: jest.fn(), confirmPasswordReset: jest.fn() },
  request: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock("../src/components/brand/LevelUpWebWordmark", () => ({ LevelUpWebWordmark: () => null }));
jest.mock("../src/screens/admin/AdminShell", () => ({ AdminShell: () => null }));

import { AuthEntry } from "../web/src/WebApp";
import { LegalDialog } from "../web/src/LegalDialog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement("div");
  host.id = "root";
  document.body.appendChild(host);
  root = createRoot(host);
  // jest-expo's native URL polyfill is not usable under jsdom; use Node's.
  Object.defineProperty(window, "URLSearchParams", { value: require("url").URLSearchParams, configurable: true });
  window.history.replaceState({}, "", "/");
  document.title = "Original";
  mockSignUpEmail.mockReset().mockResolvedValue(undefined);
  mockSignInEmail.mockReset();
  mockRequest.mockReset().mockResolvedValue({});
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.removeAttribute("style");
  document.documentElement.removeAttribute("style");
});

const $ = (selector: string) => document.querySelector(selector) as HTMLElement;
const click = (element: Element | null) => act(() => { (element as HTMLElement).click(); });
const key = (name: string, init: KeyboardEventInit = {}) =>
  act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init })); });
const setValue = (element: HTMLElement, value: string) => act(() => {
  const input = element as HTMLInputElement;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
const renderAuth = (mode: "welcome" | "login" | "signup" | "forgot") => act(() => root.render(<AuthEntry initialMode={mode} />));

describe("web sign-in behaviour", () => {
  it("empty log in submit marks the email invalid and focuses it", () => {
    renderAuth("login");
    click($("form[aria-label='Log in'] button.primary"));
    const email = $("#login-email");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(email);
    expect(email.getAttribute("aria-describedby")).toBe("login-email-error");
    expect($("#login-email-error").textContent).toMatch(/enter your email/i);
    // A field error is the focused field's description, not a second assertive announcement.
    expect($("#login-email-error").getAttribute("role")).toBeNull();
  });

  it("empty sign up submit focuses the first invalid field and names every invalid field", () => {
    renderAuth("signup");
    click($("form[aria-label='Create your account'] .action-row button.secondary"));
    const first = $("#signup-first-name");
    expect(document.activeElement).toBe(first);
    expect(first.getAttribute("aria-invalid")).toBe("true");
    ["signup-last-name", "signup-dob", "signup-email", "signup-password"].forEach((id) => expect($(`#${id}`).getAttribute("aria-invalid")).toBe("true"));
    expect(document.querySelectorAll("[role='alert']").length).toBe(0);
  });

  it("show password is a switch whose name does not change", () => {
    renderAuth("login");
    const toggle = $("#login-password").parentElement!.querySelector("button")!;
    expect(toggle.getAttribute("role")).toBe("switch");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    click(toggle);
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    expect(toggle.getAttribute("aria-label")).toBe("Show password");
    expect(($("#login-password") as HTMLInputElement).type).toBe("text");
  });

  it("restores the document title when the auth screens unmount", () => {
    renderAuth("login");
    expect(document.title).toBe("Log in | Sifter LevelUp");
    act(() => root.unmount());
    expect(document.title).toBe("Original");
    root = createRoot(host);
  });

  it("does not move focus to the heading on first load, but does when the mode changes", () => {
    renderAuth("login");
    expect(document.activeElement).toBe(document.body);
    click(document.querySelector("a.forgot-link"));
    expect(document.activeElement).toBe($(".auth-card h2"));
    expect($(".auth-card h2").textContent).toBe("Reset your password");
  });

  it("sign up sends the unchanged payload after both documents are accepted", async () => {
    renderAuth("signup");
    setValue($("#signup-first-name"), "Ada");
    setValue($("#signup-last-name"), "Obi");
    setValue($("#signup-dob"), "2008-04-02");
    setValue($("#signup-email"), "ada@example.com");
    setValue($("#signup-password"), "secret123");
    setValue($("#signup-confirm-password"), "secret123");
    click($("#signup-terms"));
    stubScrolledToEnd();
    click(acceptButton());
    click(acceptButton());
    expect($(".legal-modal")).toBeNull();
    await act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
    setValue($("#signup-code"), "123456");
    await act(async () => { $("form[aria-label='Create your account'] button.primary").click(); });
    expect(mockRequest).toHaveBeenCalledWith("/api/auth/email-code/request", { method: "POST", body: JSON.stringify({ email: "ada@example.com" }) });
    expect(mockSignUpEmail).toHaveBeenCalledWith("ada@example.com", "secret123", {
      email_code: "123456",
      first_name: "Ada",
      middle_name: undefined,
      last_name: "Obi",
      date_of_birth: "2008-04-02",
      terms_version: "2026-08-14",
      privacy_version: "2026-08-14",
      analytics_consent: false,
    });
  });

  it("focuses the first unaccepted document button when only the privacy policy is missing", async () => {
    renderAuth("signup");
    setValue($("#signup-first-name"), "Ada");
    setValue($("#signup-last-name"), "Obi");
    setValue($("#signup-dob"), "2008-04-02");
    setValue($("#signup-email"), "ada@example.com");
    setValue($("#signup-password"), "secret123");
    setValue($("#signup-confirm-password"), "secret123");
    click($("#signup-terms"));
    stubScrolledToEnd();
    click(acceptButton()); // Terms accepted, Privacy dialog now open
    click($(".legal-modal .text-button")); // Close without accepting Privacy
    await act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
    setValue($("#signup-code"), "123456");
    await act(async () => { $("form[aria-label='Create your account'] button.primary").click(); });
    expect(mockSignUpEmail).not.toHaveBeenCalled();
    expect(document.activeElement).toBe($("#signup-privacy"));
    expect($("#signup-privacy").getAttribute("aria-describedby")).toBe("signup-terms-error");
  });
});

function acceptButton() { return $(".legal-modal > button.primary"); }
function stubScrolledToEnd() {
  // jsdom has no layout, so a short document is "already at the end" (0 <= 0 + 8).
  expect(acceptButton().hasAttribute("disabled")).toBe(false);
}

describe("LegalDialog focus management", () => {
  function Harness({ kind = "terms" as "terms" | "privacy", onClose = jest.fn() }) {
    const [open, setOpen] = React.useState(false);
    return <>
      <button id="opener" onClick={() => setOpen(true)}>open</button>
      <p id="background">background</p>
      {open && <LegalDialog kind={kind} version="v1" onClose={() => { onClose(); setOpen(false); }} onAccept={() => setOpen(false)} />}
    </>;
  }
  const openDialog = () => { act(() => root.render(<Harness />)); $("#opener").focus(); click($("#opener")); };

  it("starts on Close, so Shift+Tab from the initial focus stays inside the dialog", () => {
    openDialog();
    const close = $(".legal-modal .text-button");
    expect(document.activeElement).toBe(close);
    key("Tab", { shiftKey: true });
    const dialog = $(".legal-modal");
    // The trap redirected focus to the last stop inside the modal.
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(dialog.querySelectorAll("button:not([disabled]), [tabindex='0']")[dialog.querySelectorAll("button:not([disabled]), [tabindex='0']").length - 1]);
  });

  it("Shift+Tab from the dialog container itself also wraps inside", () => {
    openDialog();
    $(".legal-modal").focus();
    expect(document.activeElement).toBe($(".legal-modal"));
    key("Tab", { shiftKey: true });
    expect($(".legal-modal").contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe($(".legal-modal"));
  });

  it("Escape closes the dialog and returns focus to the opener", () => {
    openDialog();
    key("Escape");
    expect($(".legal-modal")).toBeNull();
    expect(document.activeElement).toBe($("#opener"));
  });

  it("locks scrolling and makes the page inert while open, and restores both on close", () => {
    openDialog();
    expect(document.body.style.overflow).toBe("hidden");
    expect(host.hasAttribute("inert")).toBe(true);
    expect(host.getAttribute("aria-hidden")).toBe("true");
    expect($(".modal-backdrop").closest("[inert]")).toBeNull();
    key("Escape");
    expect(document.body.style.overflow).toBe("");
    expect(host.hasAttribute("inert")).toBe(false);
    expect(host.hasAttribute("aria-hidden")).toBe(false);
  });
});

describe("sign up document flow focus", () => {
  it("moves into the Privacy dialog after accepting Terms and ends on the opener when both are accepted", () => {
    renderAuth("signup");
    $("#signup-terms").focus();
    click($("#signup-terms"));
    expect($("#legal-title").textContent).toBe("Terms & Conditions");
    click(acceptButton());
    expect($("#legal-title").textContent).toBe("Privacy Policy");
    // Focus is inside the new dialog (Close), not dropped on <body>.
    expect(document.activeElement).toBe($(".legal-modal .text-button"));
    click(acceptButton());
    expect($(".legal-modal")).toBeNull();
    expect(document.activeElement).toBe($("#signup-terms"));
    expect(host.hasAttribute("inert")).toBe(false);
  });
});
