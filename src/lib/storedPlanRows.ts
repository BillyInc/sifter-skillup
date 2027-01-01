/** What a stored learning plan holds besides its programme, one line for each, for the tray. */
import type { GuidancePath } from "./guidanceSave";
import { currentRouteItems, type RouteRow } from "./currentRoute";
import { neutralSavedName, useSavedItemNames } from "./savedItemNames";

const KIND: Record<string, string> = { domain: "Field", subgroup: "Specialisation", role: "Job" };

/** One whose name is not known is left out until it is. */
export function useStoredPlanRows(path: GuidancePath | undefined): RouteRow[] {
  const items = path ? currentRouteItems(path) : [];
  const nameOf = useSavedItemNames(items);
  const university = String(path?.university?.name ?? "").trim();
  return [
    ...(university ? [{ label: "University", value: university }] : []),
    ...items.map((item) => ({ item, value: nameOf(item) }))
      .filter(({ item, value }) => value !== neutralSavedName(item))
      .map(({ item, value }) => ({ label: KIND[item.entityType], value })),
  ];
}
