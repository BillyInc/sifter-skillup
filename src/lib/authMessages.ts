import { isNetworkFailure } from "./networkFailure";

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function friendlyLoginError(error: unknown, fallback = "Could not sign you in."): string {
  const message = error instanceof Error ? error.message : String(error || "");
  if (/invalid email or password|unauthorized|\b401\b/i.test(message)) {
    return "The email or password is incorrect. Check both and try again.";
  }
  if (isNetworkFailure(error) || /failed to fetch|network|timed out|timeout|abort/i.test(message)) {
    return "We could not reach the sign-in service. Check your connection and try again.";
  }
  return message || fallback;
}

/**
 * What happens to a guest session on sign-up / sign-in. Guests cannot save
 * anything and their on-device data is cleared when the account takes over
 * (reconcileDeviceOwner), so nothing is promised to carry over.
 */
export const GUEST_SIGN_UP_NOTE =
  "You are browsing as a guest. A new account starts empty: nothing from your guest browsing is added to it.";
export const GUEST_SIGN_IN_NOTE =
  "You are browsing as a guest. Signing in opens your account: nothing from your guest browsing is added to it.";
