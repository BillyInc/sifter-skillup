import type { D078Runtime } from "./d078RuntimeAccess";

/**
 * Web: download the D078 code and data only when a screen needs them. They are
 * the largest part of the app, and most visits never open a D078 page.
 */
let loaded: D078Runtime | null = null;
let pending: Promise<D078Runtime> | null = null;
let failures = 0;
let missingFromSite = false;

export function peekD078Runtime(): D078Runtime | null {
  return loaded;
}

export function loadD078Runtime(): Promise<D078Runtime> {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("./d078Runtime").then(
      (runtime) => {
        pending = null;
        failures = 0;
        loaded = runtime;
        return runtime;
      },
      (error: unknown) => {
        pending = null;
        failures += 1;
        // Expo names a failed download AsyncRequireError. Any other error means
        // something arrived but it was not our file, and Expo will not ask for
        // that address again until the page reloads.
        missingFromSite = (error as { name?: string } | null)?.name !== "AsyncRequireError";
        throw error;
      },
    );
  }
  return pending;
}

/**
 * Try again after a failure. A new release removes the old files, so a tab that
 * was open during it can never download them; reloading the page picks up the
 * new ones. An offline tab is never reloaded, because that would lose the page.
 */
export function retryD078Runtime(): Promise<D078Runtime> {
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  if (!loaded && !pending && online && (missingFromSite || failures > 1)) {
    window.location.reload();
    return new Promise(() => undefined);
  }
  return loadD078Runtime();
}
