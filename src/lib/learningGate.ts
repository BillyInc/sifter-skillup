import { featureFlags } from "./featureFlags";

/**
 * SkillUp learning routes are currently exposed only through My World.
 * Keep the route list in one place so navigation and the integrity guard agree.
 */
export const LEGACY_LEARNING_PREFIXES = [
  "/fields",
  "/map",
  "/skills",
  "/portfolio",
  "/streaks",
  "/guild",
  "/community",
  "/feed",
  "/profile/diary",
  "/profile/github",
  "/track-room",
  "/starknet-track",
  "/ecosystem-track",
  "/cairo-builder-track",
  "/world",
] as const;

export const MY_WORLD_LEARNING_SOURCE = "myworld";

function pathnameOnly(path: string | null | undefined) {
  return (path ?? "").split("?", 1)[0].replace("/(tabs)", "");
}

export function isLegacyLearningPath(path: string | null | undefined) {
  const pathname = pathnameOnly(path);
  return LEGACY_LEARNING_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Learner referral, leaderboard, merchandise and game profile pages. They belong
 * to the same paused layer, but are kept out of LEGACY_LEARNING_PREFIXES so
 * nothing changes for them when the learning game is switched on. Admin
 * Referrals (`/admin/affiliation`) is a different, live page.
 */
const RETIRED_ONLY_PREFIXES = ["/referral", "/leaderboard", "/merchandise", "/myworld/game-profile"] as const;

/** Where a signed-in person goes instead of a retired page. */
export const RETIRED_PAGE_HREF = "/(tabs)/myworld";

/** True when the page is closed because the learning game is switched off. */
export function isRetiredPath(path: string | null | undefined) {
  if (featureFlags.learningGameEnabled) return false;
  const pathname = pathnameOnly(path);
  return isLegacyLearningPath(pathname) || RETIRED_ONLY_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/** Add the explicit My World origin to learning links rendered by My World. */
export function withMyWorldLearningGate(path: string) {
  if (!isLegacyLearningPath(path) || path.includes("from=myworld")) {
    return path;
  }
  return `${path}${path.includes("?") ? "&" : "?"}from=${MY_WORLD_LEARNING_SOURCE}`;
}
