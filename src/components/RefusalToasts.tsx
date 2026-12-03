import { useEffect } from 'react';
import { showToast } from './careerIntelligence/Toast';
import { REFUSAL_MESSAGES, refusalKind, subscribeWriteRefusals } from '../lib/writeRefusals';

/**
 * Mounted once at the root: shows a short neutral toast when the server
 * refuses a queued DM or follow. Renders nothing.
 */
export function RefusalToasts() {
  useEffect(
    () =>
      subscribeWriteRefusals(r => {
        const kind = refusalKind(r.endpoint);
        if (kind) showToast(REFUSAL_MESSAGES[kind], 'warning');
      }),
    [],
  );
  return null;
}

export default RefusalToasts;
