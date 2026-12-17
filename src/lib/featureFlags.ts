/**
 * featureFlags — small, central place for launch gating.
 *
 * `myWorldLive` controls whether the My World tab exposes the full existing
 * learning game (islands, levels, simulators, tracks, character/XP, Portfolio,
 * Guild) or stays the pre-launch personal page with a Coming-Soon tracks card.
 *
 * Pre-launch it is OFF. Flip it by setting EXPO_PUBLIC_MY_WORLD_LIVE=true in the
 * environment (no code change, coordinated with the go-live release). Reading it
 * through this module — never `process.env` inline — keeps the flip in one spot
 * and makes the gate trivially greppable.
 */
export const featureFlags = {
  /** Master switch for the legacy learning/game layer. */
  learningGameEnabled: process.env.EXPO_PUBLIC_LEARNING_GAME_ENABLED === "true",
  /** When true, My World becomes the live learning-world gateway. */
  myWorldLive:
    process.env.EXPO_PUBLIC_LEARNING_GAME_ENABLED === "true"
    && process.env.EXPO_PUBLIC_MY_WORLD_LIVE === "true",
  /**
   * JS1 / JS2 / JS3 as first-class student user types (onboarding cards, setup
   * form and outlook). OFF by default and must stay off until the database
   * migration that widens the `student_starting_points.user_type` CHECK to
   * accept "js1" | "js2" | "js3" has been applied: until then a server save of
   * those types fails and the app falls back to device-only storage. Flip it
   * with EXPO_PUBLIC_JS_USER_TYPES=true once that migration is live.
   */
  jsUserTypes: process.env.EXPO_PUBLIC_JS_USER_TYPES === "true",
} as const;

export type FeatureFlags = typeof featureFlags;
