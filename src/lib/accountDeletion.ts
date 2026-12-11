/**
 * Shared outcome handling for DELETE /api/users/me.
 *
 * A failed deletion leaves the account, the session and the device untouched on
 * the server (no cooldown row is written), so the UI must keep the user signed
 * in and say so. A 401 is different: the session itself is dead, so it is ended
 * the same way an expired restore is, and the user is sent to sign in.
 */
export const DELETE_ACCOUNT_FAILED_MESSAGE =
  "We couldn't delete your account, so it has not been deleted and you are still signed in. Try again.";

export const DELETE_ACCOUNT_OFFLINE_MESSAGE =
  "We couldn't reach the server, so your account has not been deleted and you are still signed in. Check your connection and try again.";

/** True when the server rejected the session token itself (HTTP 401). */
export function isSessionExpiredError(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 401;
}

/** User-facing text for a failed deletion that did NOT end the session. */
export function deleteAccountFailureMessage(error: unknown): string {
  const message = (error as Error | null)?.message ?? "";
  const offline =
    error instanceof TypeError ||
    /failed to fetch|network request failed|network error|request took too long|timed out/i.test(message);
  return offline ? DELETE_ACCOUNT_OFFLINE_MESSAGE : DELETE_ACCOUNT_FAILED_MESSAGE;
}
