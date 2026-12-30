import { featureFlags } from './featureFlags';

/**
 * Points (XP) belong to the learning game and are paused with it. While
 * `learningGameEnabled` is off, no message or on-device write gives any. The
 * server has its own switch, POINTS_ENABLED: turn both on to bring points back.
 */
export function pointsEnabled(): boolean {
  return featureFlags.learningGameEnabled === true;
}
