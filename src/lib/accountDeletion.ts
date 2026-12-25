/**
 * Shared outcome handling for DELETE /api/users/me.
 *
 * The server soft-deletes, revokes sessions and starts a cooldown, so a timeout,
 * abort or 5xx can mean it DID process the request and only the response was
 * lost. A client cannot reliably tell that from a request that never left, so a
 * failed attempt never claims the account was not deleted.
 *
 * A 401 is the dead session itself. On a first attempt that is an expired
 * session (local learner state is kept). After an earlier failed attempt in the
 * same dialog, a "User not found" 401 most likely means the lost-response deletion went
 * through, so it is treated like a successful deletion.
 */
export const DELETE_ACCOUNT_FAILED_MESSAGE =
  "We couldn't confirm that your account was deleted. If you are still signed in, try again; if you were signed out, your account may already be deleted.";

/** True when the server rejected the session token itself (HTTP 401). */
export function isSessionExpiredError(error: unknown): boolean {
  return (error as { status?: number } | null)?.status === 401;
}

/**
 * True for the 401 a soft-deleted account gets ("User not found"). Other 401s
 * (device_mismatch, device_required, an invalid or revoked token) say nothing
 * about whether the earlier failed attempt went through.
 */
export function isDeletedAccountError(error: unknown): boolean {
  return isSessionExpiredError(error) && /user not found/i.test((error as Error | null)?.message ?? "");
}

/** User-facing text for a failed deletion that did NOT end the session. */
export function deleteAccountFailureMessage(_error?: unknown): string {
  return DELETE_ACCOUNT_FAILED_MESSAGE;
}
