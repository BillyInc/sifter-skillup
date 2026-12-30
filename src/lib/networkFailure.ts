/**
 * True when an error means the request never got an answer (offline, DNS,
 * timeout) rather than the server rejecting it. Shared by both auth providers
 * so a transient outage keeps the cached session instead of ending it.
 */
export function isNetworkFailure(e: unknown): boolean {
  const message = (e as Error)?.message ?? "";
  return (
    e instanceof TypeError ||
    /failed to fetch|network request failed|network error|request took too long|timed out/i.test(message)
  );
}

/** What to say instead of the browser's own words ("Failed to fetch"). */
export const CANNOT_REACH = "We could not reach LevelUp. Check your internet connection and try again.";

/** The server could not be reached at all: `request` says so in these words, and not when an answer was only slow. */
export const isUnreachable = (e: unknown): boolean => (e as Error)?.message === CANNOT_REACH;
