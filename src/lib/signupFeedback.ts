/**
 * Plain-language feedback for the web sign-up form.
 *
 * Nothing here echoes server text. The API's own wording is matched only to pick one of the
 * messages below, so a raw 500 body, a schema error or a stack trace never reaches a student
 * (who may be a minor). It also does not say anything the API does not already say: a rejected
 * school or claim code gets one message whatever the reason, and a failure to link is described
 * as "could not link", never as "this code does not exist".
 */
import { DISPLAY_NAME_MAX } from "./displayName";

export const DISPLAY_NAME_MIN = 2;

export type DisplayNameCheck = { ok: true; value: string | undefined } | { ok: false; error: string };

/**
 * Client-side mirror of the API's `validate_display_name` shape rules (length, no contact
 * details, no long digit runs, allowed characters). It only saves a round trip: the API stays
 * authoritative, including for its reserved/blocked names. An empty field is valid and sends nothing.
 */
export function checkDisplayName(input: string): DisplayNameCheck {
  const value = input.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (!value) return { ok: true, value: undefined };
  if (value.length < DISPLAY_NAME_MIN || value.length > DISPLAY_NAME_MAX) {
    return { ok: false, error: `Use ${DISPLAY_NAME_MIN} to ${DISPLAY_NAME_MAX} characters, or leave this blank.` };
  }
  if (/(https?:|www\.|\.[a-z]{2,}\b|:\/\/|@)/i.test(value)) {
    return { ok: false, error: "Do not use an email address, link or contact details." };
  }
  if ((value.match(/\d/g) ?? []).length >= 5) {
    return { ok: false, error: "Do not use a phone number or a long run of digits." };
  }
  if (!/^[\p{L}\p{N}\p{M} '’.-]+$/u.test(value)) {
    return { ok: false, error: "Use only letters, numbers, spaces, apostrophes, hyphens and full stops." };
  }
  if (!/\p{L}/u.test(value)) return { ok: false, error: "Include at least one letter." };
  return { ok: true, value };
}

export type SignupFailure = { field?: "signup-display-name" | "signup-code"; message: string };

const DISPLAY_NAME_REJECTED = "Please choose a different name to show, or leave it blank.";

/** Map a failed account-creation request to a field (when one is at fault) and a safe message. */
export function describeSignupFailure(error: unknown): SignupFailure {
  const message = error instanceof Error ? error.message : "";
  const status = (error as { status?: number } | null)?.status;
  if (/characters\.$|email address, link|phone number or long run|Use only letters|at least one letter|different name|must be text/i.test(message)) {
    return { field: "signup-display-name", message: DISPLAY_NAME_REJECTED };
  }
  if (/already registered|already exists/i.test(message)) {
    return { message: "An account may already exist for this email. Try logging in instead." };
  }
  if (/invalid verification code/i.test(message)) {
    return { field: "signup-code", message: "That code is not correct. Check your email and try again." };
  }
  if (/expired/i.test(message)) {
    return { field: "signup-code", message: "That code has expired. Choose Send again to get a new one." };
  }
  if (/request a verification code|too many attempts/i.test(message)) {
    return { field: "signup-code", message: "Choose Send again to get a new verification code, then enter it here." };
  }
  if (status === 429 || /must wait|too many/i.test(message)) {
    return { message: "Too many attempts from this device. Wait a little while and try again." };
  }
  if (/terms and privacy/i.test(message)) {
    return { message: "The Terms and Privacy Policy have been updated. Reload this page, read and accept them again, then create your account." };
  }
  if (/failed to fetch|network|timed out|took too long|abort/i.test(message)) {
    return { message: "We could not reach the service. Check your connection and try again. Nothing has been lost." };
  }
  return { message: "We could not create your account. Check your details and try again." };
}

export type LinkKind = "school" | "claim";
export type LinkNoticeItem = { kind: LinkKind; message: string };

const RETRY_HINT = "Your account is ready. You can try again from My school.";

/**
 * After the account exists, a school code or claim code can still fail. Describe it without
 * echoing the code or the server text, and without telling the student why a code was refused.
 */
export function describeLinkFailure(kind: LinkKind, error: unknown): LinkNoticeItem {
  const status = (error as { status?: number } | null)?.status;
  const label = kind === "school" ? "school code" : "claim code";
  if (status === 429) {
    return { kind, message: `Too many attempts with the ${label}. ${RETRY_HINT} Try again a little later.` };
  }
  if (status !== undefined && status >= 400 && status < 500 && status !== 408) {
    return { kind, message: `We could not use that ${label}. Check it with your school. ${RETRY_HINT}` };
  }
  return { kind, message: `We could not check your ${label} just now. ${RETRY_HINT}` };
}
