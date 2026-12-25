import { FINISH_ERROR_SESSION_CHANGED } from "./onboardingDraft";

/** True for the session-changed message (the one assertive alert). */
export function isSessionChangedMessage(message: string | null | undefined): boolean {
  return message === FINISH_ERROR_SESSION_CHANGED;
}

/**
 * The session-changed message is an assertive alert. A screen announces it on
 * its own page (or step), so the learning tray's status line must not repeat
 * it: pass every status message bound for the tray through here. Other
 * messages are unchanged.
 */
export function trayStatusMessage(message: string | null | undefined): string | null | undefined {
  return isSessionChangedMessage(message) ? null : message;
}
