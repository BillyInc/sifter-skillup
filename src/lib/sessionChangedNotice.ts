import { FINISH_ERROR_SESSION_CHANGED } from "./onboardingDraft";

/**
 * The session-changed message is an assertive alert. A screen announces it on
 * its own page (or step), so the learning tray's status line must not repeat
 * it: pass every status message bound for the tray through here. Other
 * messages are unchanged.
 */
export function trayStatusMessage(message: string | null | undefined): string | null | undefined {
  return message === FINISH_ERROR_SESSION_CHANGED ? null : message;
}
