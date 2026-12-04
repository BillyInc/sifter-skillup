import { useEffect } from 'react';
import { showToast } from './careerIntelligence/Toast';
import { REFUSAL_MESSAGES, refusalKind, subscribeWriteRefusals, type RefusalKind } from '../lib/writeRefusals';

/** How long the refusal toast stays up. */
export const REFUSAL_TOAST_DURATION_MS = 3000;
/**
 * Refusals of one kind inside this window share a single toast. It must not
 * exceed the toast's own lifetime, or a refusal landing after the toast went
 * away but inside the window would be swallowed with nothing on screen.
 */
export const REFUSAL_TOAST_COALESCE_MS = REFUSAL_TOAST_DURATION_MS;

/**
 * Mounted once at the root: shows a short neutral toast when the server
 * refuses a queued DM or follow. A burst of refusals of the same kind (a
 * double tap, a queue drain) shows one toast. Renders nothing.
 */
export function RefusalToasts() {
  useEffect(() => {
    const lastShown = new Map<RefusalKind, number>();
    return subscribeWriteRefusals(r => {
      const kind = refusalKind(r.endpoint);
      if (!kind) return;
      const now = Date.now();
      const last = lastShown.get(kind);
      if (last !== undefined && now - last < REFUSAL_TOAST_COALESCE_MS) return;
      lastShown.set(kind, now);
      showToast(REFUSAL_MESSAGES[kind], 'warning', REFUSAL_TOAST_DURATION_MS);
    });
  }, []);
  return null;
}

export default RefusalToasts;
