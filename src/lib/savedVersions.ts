/**
 * The guidance path holds one current route (`learningPlanSnapshot`) and up to
 * 20 saved versions. Choices are saved to the current route automatically, so a
 * save that starts from somewhere else (an older version, another field, a page
 * whose saved route had not loaded) would leave no copy of the route it
 * replaces. These helpers keep that route as a version, once.
 */
import type { GuidanceReportPath } from "@/lib/careerData";

export const SAVED_VERSION_LIMIT = 20;

export const EARLIER_ROUTE_KEPT = "Saved. Your earlier route is kept under Saved versions in My World.";
export const NO_ROOM_FOR_EARLIER_ROUTE = `Not saved yet: this would replace the route in My World, and all ${SAVED_VERSION_LIMIT} saved versions are in use. Delete a version there, or press Save to replace the route and your oldest version.`;
export const SAVED_ROUTE_UNKNOWN = "Not saved yet: your saved route could not be loaded, so nothing was replaced. Your next change will try again.";

type Path = GuidanceReportPath["path"];
type Route = Record<string, unknown>;

/** Leaves out empty values and sorts keys, so the server's copy compares equal. */
function tidy(value: unknown): unknown {
  if (Array.isArray(value)) return value.length ? value.map(tidy) : undefined;
  if (!value || typeof value !== "object") return value ?? undefined;
  const entries = Object.entries(value).map(([key, entry]) => [key, tidy(entry)] as const).filter(([, entry]) => entry !== undefined);
  return entries.length ? Object.fromEntries(entries.sort(([a], [b]) => (a < b ? -1 : 1))) : undefined;
}

/** What the learner chose, without ids, dates or names. Empty when nothing is chosen. */
function choicesIn(route: unknown): string {
  if (!route || typeof route !== "object") return "";
  const { d078SelectionsByRoute, stacks } = route as Route;
  // Each stack also carries its own ids and dates.
  const plans = (Array.isArray(stacks) ? stacks : []).map((stack: Route | null) => ({
    route: stack?.route, selectedIds: stack?.selectedIds, order: stack?.order, removedIds: stack?.removedIds,
  }));
  return JSON.stringify(tidy({ d078SelectionsByRoute, plans })) ?? "";
}

export const sameChoices = (a: unknown, b: unknown) => choicesIn(a) === choicesIn(b);

/**
 * The version fields to save with `next` when it takes the place of the stored
 * route, or null when the stored route would be lost because every version is
 * one the learner kept. An automatic version gives way before a deliberate one.
 *
 * `isOwn` says whether the stored route is the one being edited. With
 * `keepNext` (a Save the learner asked for) `next` becomes a version as well,
 * and that is never refused.
 */
export function versionsWhenReplacing(
  stored: Path,
  next: Route | undefined,
  { isOwn, keepNext }: { isOwn: (snapshotId: unknown) => boolean; keepNext: boolean },
): { fields: Partial<Path>; keptEarlier: boolean } | null {
  const versions = (Array.isArray(stored.learningPlanSnapshots) ? stored.learningPlanSnapshots : [])
    .filter((entry) => !keepNext || entry?.snapshotId !== next?.snapshotId);
  const current = stored.learningPlanSnapshot as Route | undefined;
  const replaced = Boolean(choicesIn(current)) && !sameChoices(current, next) && !(current?.snapshotId && isOwn(current.snapshotId))
    && !versions.some((entry) => sameChoices(entry, current));
  const added: Route[] = keepNext && next ? [next] : [];
  if (replaced) {
    added.unshift({
      ...current,
      snapshotId: current?.snapshotId ?? `earlier-${Date.now()}`,
      stacks: Array.isArray(current?.stacks) ? current.stacks : [],
      keptAutomatically: true,
    });
  }
  if (!added.length) return { fields: {}, keptEarlier: false };
  const over = versions.length + added.length - SAVED_VERSION_LIMIT;
  const dropped = versions.filter((entry) => entry.keptAutomatically === true && entry.snapshotId !== next?.snapshotId).slice(0, Math.max(0, over));
  const noRoom = replaced && over > dropped.length;
  if (noRoom && !keepNext) return null;
  if (noRoom) added.shift();
  return {
    keptEarlier: replaced && !noRoom,
    fields: {
      learningPlanSnapshots: [...versions.filter((entry) => !dropped.includes(entry)), ...added].slice(-SAVED_VERSION_LIMIT),
      // The server adds to its own list, so a dropped version has to be named.
      ...(dropped.length ? { deletedLearningPlanSnapshotIds: [...(stored.deletedLearningPlanSnapshotIds ?? []), ...dropped.map((entry) => String(entry.snapshotId))] } : {}),
    },
  };
}

/** Social Sciences routes saved or continued since the last fresh start; the field, area and role pages share them. */
const continued = new Set<unknown>();
export const isContinuedRoute = (snapshotId: unknown) => continued.has(snapshotId);
export const continueRoute = (snapshotId: unknown) => { if (snapshotId) continued.add(snapshotId); };
/** Call before opening a route that is not the current one, such as an older version. */
export const startFromAnotherRoute = () => continued.clear();
