/**
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const mockSignUpEmail = jest.fn();
const mockSignInEmail = jest.fn();
const mockRequest = jest.fn();
const mockSignInGuest = jest.fn();

jest.mock("../web/src/styles.css", () => ({}));
jest.mock("../web/src/webAuth", () => ({
  WebAuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({ signUpEmail: mockSignUpEmail, signInEmail: mockSignInEmail, signInGuest: (...a: unknown[]) => mockSignInGuest(...a) }),
}));
jest.mock("../src/lib/api", () => ({
  API: { requestPasswordResetCode: jest.fn(), confirmPasswordReset: jest.fn() },
  request: (...args: unknown[]) => mockRequest(...args),
}));
jest.mock("../src/components/brand/LevelUpWebWordmark", () => ({ LevelUpWebWordmark: () => null }));
jest.mock("../src/screens/admin/AdminShell", () => ({ AdminShell: () => null }));

import { AuthEntry } from "../web/src/WebApp";
import { LegalDialog } from "../web/src/LegalDialog";
import { ApiError } from "../src/lib/errors";
import { SignupLinkNotice, addSignupLinkNotice, clearSignupLinkNotice } from "../web/src/signupLinkNotice";
import { describeLinkFailure } from "../src/lib/signupFeedback";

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
  mockSignInGuest.mockReset();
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
      terms_version: "2026-10-29.1",
      privacy_version: "2026-10-29.1",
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
    // Terms are accepted, so that button must not point at the consent error.
    expect($("#signup-terms").hasAttribute("aria-describedby")).toBe(false);
  });
});

async function submitSignup(extra: Record<string, string> = {}) {
  renderAuth("signup");
  setValue($("#signup-first-name"), "Ada");
  setValue($("#signup-last-name"), "Obi");
  setValue($("#signup-dob"), "2008-04-02");
  setValue($("#signup-email"), "ada@example.com");
  setValue($("#signup-password"), "secret123");
  setValue($("#signup-confirm-password"), "secret123");
  Object.entries(extra).forEach(([id, value]) => setValue($(`#${id}`), value));
  click($("#signup-terms"));
  click(acceptButton());
  click(acceptButton());
  await act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
  setValue($("#signup-code"), "123456");
  await act(async () => { $("form[aria-label='Create your account'] button.primary").click(); });
}

describe("web sign-up: Name to show and code failures", () => {
  beforeEach(() => { clearSignupLinkNotice(); window.sessionStorage.clear(); });

  it("offers an optional Name to show with privacy guidance and sends it as display_name", async () => {
    renderAuth("signup");
    const field = $("#signup-display-name") as HTMLInputElement;
    expect($("label[for='signup-display-name']").textContent).toMatch(/Name to show\s*\(optional\)/);
    expect(field.hasAttribute("required")).toBe(false);
    expect($("#signup-display-name-hint").textContent).toMatch(/not your legal name/);
    expect($("#signup-display-name-hint").textContent).toMatch(/Do not use an email address or phone number/);
    await submitSignup({ "signup-display-name": "  Ada  " });
    expect(mockSignUpEmail.mock.calls[0][2].display_name).toBe("Ada");
  });

  it("omits display_name when left blank", async () => {
    await submitSignup();
    expect(mockSignUpEmail.mock.calls[0][2].display_name).toBeUndefined();
  });

  it("focuses an invalid Name to show before sending anything", async () => {
    renderAuth("signup");
    setValue($("#signup-first-name"), "Ada");
    setValue($("#signup-last-name"), "Obi");
    setValue($("#signup-display-name"), "ada@example.com");
    setValue($("#signup-dob"), "2008-04-02");
    setValue($("#signup-email"), "ada@example.com");
    setValue($("#signup-password"), "secret123");
    setValue($("#signup-confirm-password"), "secret123");
    await act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
    expect(mockRequest).not.toHaveBeenCalled();
    expect(document.activeElement).toBe($("#signup-display-name"));
    expect($("#signup-display-name").getAttribute("aria-invalid")).toBe("true");
    expect($("#signup-display-name-error").textContent).toMatch(/contact details/);
  });

  it("puts a server-rejected name on the field, in our words, and focuses it", async () => {
    mockSignUpEmail.mockRejectedValue(new ApiError("Please choose a different name.", 400));
    await submitSignup({ "signup-display-name": "Ada" });
    expect(document.activeElement).toBe($("#signup-display-name"));
    expect($("#signup-display-name-error").textContent).toMatch(/different name to show/);
  });

  it("shows an unknown server failure as a safe alert without the raw text", async () => {
    mockSignUpEmail.mockRejectedValue(new ApiError('relation "skillup_dev.users" does not exist', 500));
    await submitSignup();
    const alert = $("form[aria-label='Create your account']").previousElementSibling as HTMLElement;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toMatch(/could not create your account/i);
    expect(document.body.textContent).not.toMatch(/skillup_dev/);
  });

  it("reports a failed school code and claim code instead of swallowing them, with no raw text or code", async () => {
    mockRequest.mockImplementation(async (path: string) => {
      if (path.endsWith("/affiliate")) throw new ApiError("No school matches that code.", 404);
      if (path.endsWith("/claim")) throw new ApiError("Could not claim the account.", 500);
      return {};
    });
    await submitSignup({ "signup-school-code": "ZZZ-1", "signup-claim-code": "CLAIM-9" });
    expect(mockSignUpEmail).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem("sifter_signup_link_notice_v1")).not.toMatch(/ZZZ-1|CLAIM-9/);
    const notice = document.createElement("div");
    document.body.appendChild(notice);
    const noticeRoot = createRoot(notice);
    const open = jest.fn();
    act(() => noticeRoot.render(<SignupLinkNotice userId="u1" onOpenMySchool={open} />));
    const alert = notice.querySelector("[role='alert']")!;
    expect(alert.textContent).toMatch(/school code/);
    expect(alert.textContent).toMatch(/claim code/);
    expect(alert.textContent).not.toMatch(/No school matches|Could not claim|ZZZ-1|CLAIM-9/);
    act(() => { (alert.querySelector("a.secondary") as HTMLElement).click(); });
    expect(open).toHaveBeenCalled();
    expect(notice.querySelector("[role='alert']")).toBeNull();
    act(() => noticeRoot.unmount());
    notice.remove();
  });

  it("shows no notice when the codes work", async () => {
    await submitSignup({ "signup-school-code": "OK-1" });
    expect(window.sessionStorage.getItem("sifter_signup_link_notice_v1") ?? "[]").toBe("[]");
  });
});

describe("web sign-up: one thing at a time", () => {
  const details = () => $(".form-details");
  const send = () => act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
  const fillRequired = () => {
    setValue($("#signup-first-name"), "Ada");
    setValue($("#signup-last-name"), "Obi");
    setValue($("#signup-dob"), "2008-04-02");
    setValue($("#signup-email"), "ada@example.com");
    setValue($("#signup-password"), "secret123");
    setValue($("#signup-confirm-password"), "secret123");
  };

  it("leaves only the code on screen once it is sent, and can open the details again", async () => {
    renderAuth("signup");
    fillRequired();
    expect(details().hidden).toBe(false);
    await send();
    expect(details().hidden).toBe(true);
    expect($("h2").textContent).toBe("Check your email");
    click($("form[aria-label='Create your account'] .action-row button.link-button"));
    expect(details().hidden).toBe(false);
    expect(($("#signup-first-name") as HTMLInputElement).value).toBe("Ada");
  });

  it("asks for a new code when the email changes", async () => {
    renderAuth("signup");
    fillRequired();
    await send();
    setValue($("#signup-email"), "other@example.com");
    expect($("#signup-code")).toBeNull();
    expect(details().hidden).toBe(false);
  });

  it("opens the closed section that holds a rejected name before focusing it", async () => {
    mockSignUpEmail.mockRejectedValue(new ApiError("Please choose a different name.", 400));
    await submitSignup({ "signup-display-name": "Ada" });
    expect(details().hidden).toBe(false);
    expect(($("#signup-display-name").closest("details") as HTMLDetailsElement).open).toBe(true);
  });
});

describe("web sign-up: send-code failure", () => {
  async function sendCodeWith(error: unknown) {
    mockRequest.mockRejectedValue(error);
    renderAuth("signup");
    setValue($("#signup-first-name"), "Ada");
    setValue($("#signup-last-name"), "Obi");
    setValue($("#signup-dob"), "2008-04-02");
    setValue($("#signup-email"), "ada@example.com");
    setValue($("#signup-password"), "secret123");
    setValue($("#signup-confirm-password"), "secret123");
    await act(async () => { $("form[aria-label='Create your account'] .action-row button.secondary").click(); });
    return ($("form[aria-label='Create your account']").previousElementSibling as HTMLElement).textContent ?? "";
  }
  it("never shows the raw server text", async () => {
    const text = await sendCodeWith(new ApiError('smtp relation "skillup_dev.email_codes" failed at 10.0.0.4', 500));
    expect(text).toMatch(/could not send the verification code/i);
    expect(document.body.textContent).not.toMatch(/smtp|skillup_dev|10\.0\.0\.4/);
  });
  it("keeps the throttling and network distinctions in fixed words", async () => {
    expect(await sendCodeWith(new ApiError("Please wait 42 seconds", 429))).toMatch(/Too many attempts/);
    expect(await sendCodeWith(new Error("Failed to fetch"))).toMatch(/could not reach the service/i);
  });
});

describe("signup link notice: shared-device privacy and behaviour", () => {
  const KEY = "sifter_signup_link_notice_v1";
  let noticeHost: HTMLDivElement;
  let noticeRoot: Root;
  const open = jest.fn();
  const showNotice = (userId: string) => act(() => noticeRoot.render(<SignupLinkNotice userId={userId} onOpenMySchool={open} />));
  const alertEl = () => noticeHost.querySelector("[role='alert']") as HTMLElement | null;
  const school = describeLinkFailure("school", new ApiError("No school matches that code.", 404));
  beforeEach(() => {
    clearSignupLinkNotice(); window.sessionStorage.clear(); open.mockReset();
    noticeHost = document.createElement("div"); document.body.appendChild(noticeHost); noticeRoot = createRoot(noticeHost);
  });
  afterEach(() => { act(() => noticeRoot.unmount()); noticeHost.remove(); });

  it("Dismiss clears the notice and its storage without navigating", () => {
    addSignupLinkNotice(school);
    showNotice("u1");
    expect(alertEl()).not.toBeNull();
    act(() => { (noticeHost.querySelector("button.text-button") as HTMLElement).click(); });
    expect(alertEl()).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBe("[]");
    expect(open).not.toHaveBeenCalled();
  });

  it("stores only {kind, message} per notice, never a code", () => {
    addSignupLinkNotice(describeLinkFailure("school", new ApiError("code ZZZ-1 rejected", 404)));
    addSignupLinkNotice(describeLinkFailure("claim", new ApiError("code CLAIM-9 rejected", 400)));
    const stored = JSON.parse(window.sessionStorage.getItem(KEY)!);
    expect(stored).toHaveLength(2);
    stored.forEach((item: object) => expect(Object.keys(item).sort()).toEqual(["kind", "message"]));
    expect(JSON.stringify(stored)).not.toMatch(/ZZZ-1|CLAIM-9|rejected/);
  });

  it("is a real link that navigates in-app, but leaves modified clicks to the browser", () => {
    addSignupLinkNotice(school);
    showNotice("u1");
    const link = alertEl()!.querySelector("a") as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/settings/my-school");
    expect(link.textContent).toBe("Open My school");
    act(() => { link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true })); });
    expect(open).not.toHaveBeenCalled();
    expect(alertEl()).not.toBeNull();
    act(() => { link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); });
    expect(open).toHaveBeenCalledTimes(1);
    expect(alertEl()).toBeNull();
  });

  it("moves focus to the notice when it appears", () => {
    showNotice("u1");
    expect(alertEl()).toBeNull();
    act(() => addSignupLinkNotice(school));
    expect(alertEl()!.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(alertEl());
  });

  it("is not shown to a different user who signs in in the same tab, and is gone for the first user too", () => {
    addSignupLinkNotice(school);
    showNotice("user-a");
    expect(alertEl()).not.toBeNull();
    showNotice("user-b");
    expect(alertEl()).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBe("[]");
    expect(window.sessionStorage.getItem("sifter_signup_link_notice_owner_v1")).toBeNull();
    showNotice("user-a");
    expect(alertEl()).toBeNull();
  });

  it("is not shown to a second user even when it was written for the first and the tab reloaded", () => {
    addSignupLinkNotice(school);
    showNotice("user-a");
    act(() => noticeRoot.unmount());
    noticeRoot = createRoot(noticeHost);
    showNotice("user-b");
    expect(alertEl()).toBeNull();
  });

  it("is cleared when a new sign-up starts", async () => {
    addSignupLinkNotice(school);
    showNotice("user-a");
    expect(alertEl()).not.toBeNull();
    await submitSignup();
    expect(mockSignUpEmail).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(KEY)).toBe("[]");
    expect(alertEl()).toBeNull();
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
    const termsDialog = $(".legal-modal");
    acceptButton().focus(); // a real click focuses the button it presses
    click(acceptButton());
    expect($("#legal-title").textContent).toBe("Privacy Policy");
    // A fresh dialog (keyed by document), not the Terms dialog re-labelled.
    expect($(".legal-modal")).not.toBe(termsDialog);
    // Focus is inside the new dialog (Close), not dropped on <body>.
    expect(document.activeElement).toBe($(".legal-modal .text-button"));
    click(acceptButton());
    expect($(".legal-modal")).toBeNull();
    expect(document.activeElement).toBe($("#signup-terms"));
    expect(host.hasAttribute("inert")).toBe(false);
  });
});

const fillValidSignup = () => {
  setValue($("#signup-first-name"), "Ada");
  setValue($("#signup-last-name"), "Obi");
  setValue($("#signup-dob"), "2008-04-02");
  setValue($("#signup-email"), "ada@example.com");
  setValue($("#signup-password"), "secret123");
  setValue($("#signup-confirm-password"), "secret123");
};
const sendCodeButton = () => $("form[aria-label='Create your account'] .action-row button.secondary");
const createButton = () => $("form[aria-label='Create your account'] button.primary");
const submitForm = (selector: string) => act(() => { (document.querySelector(selector) as HTMLFormElement).requestSubmit(); });
const flush = () => act(async () => { await Promise.resolve(); });

describe("sign up consent documents", () => {
  it("accepting Terms does not re-open Privacy when Privacy is already accepted", () => {
    renderAuth("signup");
    click($("#signup-privacy"));
    expect($("#legal-title").textContent).toBe("Privacy Policy");
    click(acceptButton());
    expect($(".legal-modal")).toBeNull();
    click($("#signup-terms"));
    expect($("#legal-title").textContent).toBe("Terms & Conditions");
    click(acceptButton());
    expect($(".legal-modal")).toBeNull();
    expect($("#signup-terms").textContent).toBe("Terms accepted");
    expect($("#signup-privacy").textContent).toBe("Privacy accepted");
  });

  it("each document button is described by the consent error only while that document is unaccepted", async () => {
    renderAuth("signup");
    fillValidSignup();
    await act(async () => { sendCodeButton().click(); });
    setValue($("#signup-code"), "123456");
    await act(async () => { createButton().click(); });
    const error = $("#signup-terms-error");
    expect(error.textContent).toMatch(/accept both documents/i);
    expect($("#signup-terms").getAttribute("aria-describedby")).toBe("signup-terms-error");
    expect($("#signup-privacy").getAttribute("aria-describedby")).toBe("signup-terms-error");
    // Accept Privacy only: the error clears, and so does every description.
    click($("#signup-privacy"));
    click(acceptButton());
    expect($("#signup-terms-error")).toBeNull();
    expect($("#signup-terms").hasAttribute("aria-describedby")).toBe(false);
    expect($("#signup-privacy").hasAttribute("aria-describedby")).toBe(false);
    // Fail again with Terms missing: only the Terms button points at the error.
    await act(async () => { createButton().click(); });
    expect($("#signup-terms-error")).not.toBeNull();
    expect($("#signup-terms").getAttribute("aria-describedby")).toBe("signup-terms-error");
    expect($("#signup-privacy").hasAttribute("aria-describedby")).toBe(false);
    expect(document.activeElement).toBe($("#signup-terms"));
  });

  it("clears the consent error as soon as Privacy is accepted", async () => {
    renderAuth("signup");
    fillValidSignup();
    await act(async () => { sendCodeButton().click(); });
    setValue($("#signup-code"), "123456");
    await act(async () => { createButton().click(); });
    expect($("#signup-terms-error")).not.toBeNull();
    click($("#signup-privacy"));
    click(acceptButton());
    expect($("#signup-terms-error")).toBeNull();
    expect($("fieldset.legal-box").hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("web auth form announcements", () => {
  const scrollIntoView = jest.fn();
  beforeEach(() => {
    scrollIntoView.mockReset();
    (Element.prototype as unknown as { scrollIntoView: unknown }).scrollIntoView = scrollIntoView;
    (window as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
  });
  afterEach(() => {
    delete (Element.prototype as unknown as { scrollIntoView?: unknown }).scrollIntoView;
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });
  const live = () => $(".form-announcer");

  it("scrolls a server error into view without moving focus", async () => {
    mockRequest.mockRejectedValue(new Error("Email service unavailable"));
    renderAuth("signup");
    fillValidSignup();
    $("#signup-password").focus();
    await act(async () => { sendCodeButton().click(); });
    const alert = $("[role='alert']");
    expect(alert.textContent).toBe("We could not send the verification code. Check your email address and try again.");
    expect(document.body.textContent).not.toMatch(/Email service unavailable/);
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(alert);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "smooth" });
    expect(document.activeElement).toBe($("#signup-password"));
    expect(document.querySelectorAll("[role='alert']").length).toBe(1);
  });

  it("scrolls again when the same server error comes back on a second submit", async () => {
    mockRequest.mockRejectedValue(new Error("Email service unavailable"));
    renderAuth("signup");
    fillValidSignup();
    await act(async () => { sendCodeButton().click(); });
    await act(async () => { sendCodeButton().click(); });
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("uses instant scrolling when the user prefers reduced motion", async () => {
    (window as unknown as { matchMedia: unknown }).matchMedia = (query: string) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} });
    mockSignInEmail.mockRejectedValue(new Error("Invalid login credentials"));
    renderAuth("login");
    setValue($("#login-email"), "ada@example.com");
    setValue($("#login-password"), "secret123");
    await act(async () => { submitForm("form[aria-label='Log in']"); });
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", behavior: "auto" });
  });

  it("does not scroll when there is no form-level error", () => {
    renderAuth("login");
    click($("form[aria-label='Log in'] button.primary"));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("the live region is always mounted, a single role=status, and empty until a submit fails", () => {
    renderAuth("login");
    expect(live().getAttribute("role")).toBe("status");
    // role=status already implies polite and atomic; the explicit attributes are redundant.
    expect(live().hasAttribute("aria-live")).toBe(false);
    expect(live().hasAttribute("aria-atomic")).toBe(false);
    expect(live().textContent).toBe("");
  });

  it("announces the error of a field that already has focus, and again on a repeated failure", async () => {
    renderAuth("login");
    setValue($("#login-email"), "not-an-email");
    $("#login-email").focus();
    await act(async () => { submitForm("form[aria-label='Log in']"); });
    expect(document.activeElement).toBe($("#login-email"));
    expect(live().textContent).toMatch(/enter a valid email address/i);
    const first = live().firstElementChild;
    await act(async () => { submitForm("form[aria-label='Log in']"); });
    expect(live().textContent).toMatch(/enter a valid email address/i);
    // A new node, so the identical message is announced again.
    expect(live().firstElementChild).not.toBe(first);
    expect(live().firstElementChild).not.toBeNull();
  });

  it("announces an empty password when the password field already has focus", async () => {
    renderAuth("login");
    setValue($("#login-email"), "ada@example.com");
    $("#login-password").focus();
    await act(async () => { submitForm("form[aria-label='Log in']"); });
    expect(document.activeElement).toBe($("#login-password"));
    expect(live().textContent).toBe("Enter your password.");
    expect($("#login-password").getAttribute("aria-describedby")).toBe("login-password-error");
  });

  it("still announces a single error when focus moves to the field (a double read is safer than silence)", async () => {
    renderAuth("login");
    await act(async () => { submitForm("form[aria-label='Log in']"); });
    expect(document.activeElement).toBe($("#login-email"));
    expect($("#login-email").getAttribute("aria-describedby")).toBe("login-email-error");
    expect(live().textContent).toBe("Enter your email address.");
  });

  it("summarises several problems with a count and the first message", async () => {
    renderAuth("signup");
    await act(async () => { sendCodeButton().click(); });
    expect(document.activeElement).toBe($("#signup-first-name"));
    expect(live().textContent).toBe("5 fields need attention: Enter your first name.");
    await act(async () => { sendCodeButton().click(); });
    expect(live().textContent).toBe("5 fields need attention: Enter your first name.");
  });

  it("the reset form announces a focused field error too", async () => {
    renderAuth("forgot");
    $("#forgot-email").focus();
    await act(async () => { submitForm("form[aria-label='Reset your password']"); });
    expect(live().textContent).toBe("Enter your email address.");
  });

  describe("the DOM at the moment the field receives focus", () => {
    // Record what a screen reader would see when focus lands: aria-invalid, aria-describedby and the text it points at.
    type Seen = { id: string; invalid: string | null; describedBy: string | null; described: string };
    const seen: Seen[] = [];
    const record = (event: Event) => {
      const el = event.target as HTMLElement;
      const describedBy = el.getAttribute("aria-describedby");
      const described = (describedBy ?? "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
      seen.push({ id: el.id, invalid: el.getAttribute("aria-invalid"), describedBy, described });
    };
    beforeEach(() => { seen.length = 0; document.addEventListener("focusin", record); });
    afterEach(() => document.removeEventListener("focusin", record));

    it("login with an empty email", async () => {
      renderAuth("login");
      await act(async () => { submitForm("form[aria-label='Log in']"); });
      expect(seen).toEqual([{ id: "login-email", invalid: "true", describedBy: "login-email-error", described: "Enter your email address." }]);
    });

    it("login with an empty password", async () => {
      renderAuth("login");
      setValue($("#login-email"), "ada@example.com");
      seen.length = 0;
      await act(async () => { submitForm("form[aria-label='Log in']"); });
      expect(seen).toEqual([{ id: "login-password", invalid: "true", describedBy: "login-password-error", described: "Enter your password." }]);
    });

    it("reset password with an empty email", async () => {
      renderAuth("forgot");
      await act(async () => { submitForm("form[aria-label='Reset your password']"); });
      expect(seen).toEqual([{ id: "forgot-email", invalid: "true", describedBy: "forgot-email-error", described: "Enter your email address." }]);
    });

    it("sign up with an empty first name", async () => {
      renderAuth("signup");
      await act(async () => { sendCodeButton().click(); });
      expect(seen.length).toBe(1);
      expect(seen[0]).toEqual({ id: "signup-first-name", invalid: "true", describedBy: "signup-first-name-error", described: "Enter your first name." });
    });
  });

  describe("stale live-region text", () => {
    it("is cleared when the user edits the field it was about", async () => {
      renderAuth("login");
      setValue($("#login-email"), "ada@example.com");
      await act(async () => { submitForm("form[aria-label='Log in']"); });
      expect(live().textContent).toBe("Enter your password.");
      setValue($("#login-password"), "x");
      expect(live().textContent).toBe("");
    });

    it("is cleared on submit start, so it does not linger beside a server error", async () => {
      const { API } = require("../src/lib/api");
      API.requestPasswordResetCode.mockReset().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Mail service down"));
      renderAuth("forgot");
      setValue($("#forgot-email"), "ada@example.com");
      await act(async () => { submitForm("form[aria-label='Reset your password']"); });
      expect($("#forgot-code")).not.toBeNull();
      await act(async () => { submitForm("form[aria-label='Reset your password']"); });
      expect(live().textContent).not.toBe("");
      // The resend has no edit in between: only the start of the submit can clear the message.
      await act(async () => { (document.querySelector(".recovery-resend") as HTMLElement).click(); });
      expect($("[role='alert']").textContent).toBe("Mail service down");
      expect(live().textContent).toBe("");
    });

    it("is cleared when a legal document is accepted", async () => {
      renderAuth("signup");
      fillValidSignup();
      await act(async () => { sendCodeButton().click(); });
      setValue($("#signup-code"), "123456");
      await act(async () => { submitForm("form[aria-label='Create your account']"); });
      expect(live().textContent).toBe("Read and explicitly accept both documents before creating your account.");
      click($("#signup-terms"));
      click(acceptButton());
      expect(live().textContent).toBe("");
      // Privacy is still unaccepted: close its dialog, fail again, then accept it.
      key("Escape");
      await act(async () => { submitForm("form[aria-label='Create your account']"); });
      expect(live().textContent).not.toBe("");
      click($("#signup-privacy"));
      click(acceptButton());
      expect(live().textContent).toBe("");
    });
  });
});

describe("LegalDialog page lock", () => {
  const added: Element[] = [];
  const addSibling = (attrs: Record<string, string> = {}) => {
    const element = document.createElement("div");
    Object.entries(attrs).forEach(([name, value]) => element.setAttribute(name, value));
    document.body.appendChild(element);
    added.push(element);
    return element;
  };
  afterEach(() => { added.splice(0).forEach((element) => element.remove()); jest.restoreAllMocks(); });
  function Harness() {
    const [open, setOpen] = React.useState(false);
    return <>
      <button id="opener" onClick={() => setOpen(true)}>open</button>
      {open && <LegalDialog kind="terms" version="v1" onClose={() => setOpen(false)} onAccept={() => setOpen(false)} />}
    </>;
  }
  const openDialog = () => { act(() => root.render(<Harness />)); $("#opener").focus(); click($("#opener")); };

  it("restores only what it changed: pre-existing inert, aria-hidden true and aria-hidden false survive", () => {
    const inertAlready = addSibling({ inert: "" });
    const hiddenTrue = addSibling({ "aria-hidden": "true" });
    const hiddenFalse = addSibling({ "aria-hidden": "false" });
    const plain = addSibling();
    openDialog();
    [inertAlready, hiddenTrue, hiddenFalse, plain].forEach((element) => {
      expect(element.hasAttribute("inert")).toBe(true);
      expect(element.getAttribute("aria-hidden")).toBe("true");
    });
    key("Escape");
    expect(inertAlready.hasAttribute("inert")).toBe(true);
    expect(inertAlready.hasAttribute("aria-hidden")).toBe(false);
    expect(hiddenTrue.hasAttribute("inert")).toBe(false);
    expect(hiddenTrue.getAttribute("aria-hidden")).toBe("true");
    expect(hiddenFalse.hasAttribute("inert")).toBe(false);
    expect(hiddenFalse.getAttribute("aria-hidden")).toBe("false");
    expect(plain.hasAttribute("inert")).toBe(false);
    expect(plain.hasAttribute("aria-hidden")).toBe(false);
    expect(host.hasAttribute("inert")).toBe(false);
  });

  it("makes content added to <body> while open inert too, and restores only that content", async () => {
    openDialog();
    const late = addSibling({ "aria-hidden": "false" });
    const lateInert = addSibling({ inert: "" });
    await flush();
    expect(late.hasAttribute("inert")).toBe(true);
    expect(late.getAttribute("aria-hidden")).toBe("true");
    expect(lateInert.hasAttribute("inert")).toBe(true);
    expect($(".modal-backdrop").closest("[inert]")).toBeNull();
    key("Escape");
    expect(late.hasAttribute("inert")).toBe(false);
    expect(late.getAttribute("aria-hidden")).toBe("false");
    expect(lateInert.hasAttribute("inert")).toBe(true);
    expect(lateInert.hasAttribute("aria-hidden")).toBe(false);
    // After close the observer is gone: later content is left alone.
    const after = addSibling();
    await flush();
    expect(after.hasAttribute("inert")).toBe(false);
    expect(after.hasAttribute("aria-hidden")).toBe(false);
  });

  it("unmounting while open leaves no inert, scroll lock, portal or observer behind", async () => {
    const sibling = addSibling();
    openDialog();
    expect(document.body.style.overflow).toBe("hidden");
    act(() => root.unmount());
    expect(document.body.style.overflow).toBe("");
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.querySelector(".modal-backdrop")).toBeNull();
    expect(document.querySelector(".legal-modal")).toBeNull();
    expect(document.querySelector("[inert]")).toBeNull();
    expect(document.querySelector("[aria-hidden]")).toBeNull();
    const after = addSibling();
    await flush();
    expect(after.hasAttribute("inert")).toBe(false);
    expect(sibling.hasAttribute("inert")).toBe(false);
    root = createRoot(host);
  });

  it("returns focus to the opener even when the engine blurs synchronously as the opener becomes inert", () => {
    const original = Element.prototype.setAttribute;
    jest.spyOn(Element.prototype, "setAttribute").mockImplementation(function (this: Element, name: string, value: string) {
      original.call(this, name, value);
      // WebKit and Firefox drop focus at once when the focused element turns inert.
      if (name === "inert" && document.activeElement && this.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    });
    openDialog();
    expect($(".legal-modal").contains(document.activeElement)).toBe(true);
    key("Escape");
    expect(document.activeElement).toBe($("#opener"));
  });
});

describe("web guest 429 cooldown", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const guestBtn = () => document.querySelector(".stack button.link-button") as HTMLButtonElement;
  const status = () => Array.from(document.querySelectorAll("[role='status']")).map((n) => n.textContent).filter(Boolean).join("|");
  const throttle = async (retryAfter?: number) => {
    mockSignInGuest.mockRejectedValueOnce(new ApiError("Too Many Requests", 429, retryAfter));
    renderAuth("welcome");
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
  };
  // Each tick's timer is scheduled by an effect, so advance one second per act.
  const tick = async (ms: number) => { for (let i = 0; i < ms / 1000; i++) await act(async () => { jest.advanceTimersByTime(1000); }); };

  it("turns the one guest button into a disabled countdown and announces politely once", async () => {
    await throttle(7);
    expect(document.querySelectorAll(".stack button").length).toBe(3);
    expect(guestBtn().textContent).toBe("Try again in 7s");
    expect(guestBtn().getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector("[role='alert']")).toBeNull();
    expect(status()).toMatch(/Too many people are starting guest sessions/);
    // A click during the cooldown does not call the API.
    click(guestBtn());
    expect(mockSignInGuest).toHaveBeenCalledTimes(1);
    // The countdown ticks without re-announcing.
    await tick(1000);
    expect(guestBtn().textContent).toBe("Try again in 6s");
    expect(status()).toMatch(/Too many people/);
  });

  it("bounds the wait: a missing Retry-After uses the default, a huge one is capped", async () => {
    await throttle(undefined);
    expect(guestBtn().textContent).toBe("Try again in 15s");
    act(() => root.unmount());
    root = createRoot(host);
    await throttle(100000);
    expect(guestBtn().textContent).toBe("Try again in 120s");
  });

  it("replaces the stale text with one announcement, re-enables, and restores focus lost to the body", async () => {
    await throttle(5);
    guestBtn().focus();
    await tick(4000);
    guestBtn().blur(); // a disabled control can drop focus
    expect(document.activeElement).toBe(document.body);
    await tick(1000);
    expect(guestBtn().textContent).toBe("Try again");
    expect(guestBtn().getAttribute("aria-disabled")).toBeNull();
    expect(document.querySelector(".error")).toBeNull();
    expect(status()).toBe("You can try again now.");
    expect(document.body.textContent).toContain("You can try again now.");
    expect(document.activeElement).toBe(guestBtn());
  });

  it("does not take focus the user moved to a field", async () => {
    await throttle(5);
    const login = document.querySelector("button.primary") as HTMLButtonElement;
    login.focus();
    await tick(5000);
    expect(guestBtn().textContent).toBe("Try again");
    expect(document.activeElement).toBe(login);
  });

  it("clears the ready text on the next guest attempt and a non-429 failure keeps the plain alert", async () => {
    await throttle(5);
    await tick(5000);
    mockSignInGuest.mockRejectedValueOnce(new Error("Boom"));
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(document.body.textContent).not.toContain("You can try again now.");
    expect($("[role='alert']").textContent).toBe("Boom");
    expect(guestBtn().textContent).toBe("Continue as guest");
  });

  it("resets the back-off after a successful guest start", async () => {
    mockSignInGuest.mockRejectedValueOnce(new ApiError("Too Many Requests", 429));
    renderAuth("welcome");
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(guestBtn().textContent).toBe("Try again in 15s");
    await tick(15000);
    mockSignInGuest.mockResolvedValueOnce(undefined);
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    mockSignInGuest.mockRejectedValueOnce(new ApiError("Too Many Requests", 429));
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(guestBtn().textContent).toBe("Try again in 15s"); // not 30s
  });

  it("resets the back-off after a non-429 failure", async () => {
    mockSignInGuest.mockRejectedValueOnce(new ApiError("Too Many Requests", 429));
    renderAuth("welcome");
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    await tick(15000);
    mockSignInGuest.mockRejectedValueOnce(new Error("Boom"));
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect($("[role='alert']").textContent).toBe("Boom");
    mockSignInGuest.mockRejectedValueOnce(new ApiError("Too Many Requests", 429));
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(guestBtn().textContent).toBe("Try again in 15s"); // not 30s
  });

  it("backs off when throttled again without a Retry-After header", async () => {
    mockSignInGuest.mockRejectedValue(new ApiError("Too Many Requests", 429));
    renderAuth("welcome");
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(guestBtn().textContent).toBe("Try again in 15s");
    await tick(15000);
    click(guestBtn());
    await act(async () => { await Promise.resolve(); });
    expect(guestBtn().textContent).toBe("Try again in 30s");
  });
});
