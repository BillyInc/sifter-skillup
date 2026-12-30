import { featureFlags } from './featureFlags';

/**
 * Streaks (counting consecutive days and paying points for them) belong to the
 * learning game and are paused with it. While `learningGameEnabled` is off,
 * nothing shows, records, schedules or sends a streak; what was stored before
 * the pause is left as it is. The server has its own switch, STREAKS_ENABLED:
 * turn both on to bring streaks back.
 */
export function streaksEnabled(): boolean {
  return featureFlags.learningGameEnabled === true;
}

const STREAK_ENDPOINT = '/api/users/streak';

/** A queued streak change that must be dropped, not sent, while streaks are paused. */
export function isPausedStreakWrite(endpoint: unknown): boolean {
  return !streaksEnabled() && typeof endpoint === 'string' && endpoint.split(/[?#]/)[0] === STREAK_ENDPOINT;
}
