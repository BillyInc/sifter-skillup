/**
 * What the learner has changed on a Social Sciences page since its last
 * confirmed save. Only the handlers of the learner's own actions add to it.
 * Loading, reopening, reloading, Back and printing never do, so none of them can
 * cause a save, whatever the page shows by comparison with the account.
 */
import { useContext, useEffect, useRef, type MutableRefObject } from "react";
import { NavigationContext } from "@react-navigation/native";
import { useLocalSearchParams } from "expo-router";
import { serializeD078RouteStacks, type D078RouteStackState } from "@/lib/d078RouteStacks";
import { newSnapshotId } from "@/lib/guidanceSave";
import type { D078RouteTitle } from "@/lib/sociologyReader";

export interface RouteChanges {
  userId?: string;
  /** The stored route the page goes on from, then the page's own saves. */
  ids: string[];
  /** The learner's actions so far, and how many of them a confirmed save has. */
  made: number;
  saved: number;
  /** The title the stored route has, once known. A change that is not saved yet can still change it. */
  title?: D078RouteTitle;
}

/**
 * On the way to the next page. Kept in memory and used once: the address has
 * only the key, so a reload, Back or a copied link brings no change with it.
 */
const handedOver = new Map<string, RouteChanges>();

/** The address part that takes this page's changes to the next one. `acted`: going there is itself a change, such as opening an area. */
export function handOver(changes: RouteChanges, acted: boolean): string {
  const key = newSnapshotId("change");
  handedOver.set(key, { ...changes, ids: [...changes.ids], made: acted || changes.made > changes.saved ? 1 : 0, saved: 0 });
  return `d078_change=${key}`;
}

export function useRouteChanges(userId?: string): MutableRefObject<RouteChanges> {
  const params = useLocalSearchParams<{ snapshot_id?: string | string[]; d078_change?: string | string[] }>();
  const [opened, key] = [params.snapshot_id, params.d078_change].map((value) => (Array.isArray(value) ? value[0] : value));
  const start = (): RouteChanges => {
    const given = key ? handedOver.get(key) : undefined;
    return given && given.userId === userId ? given : { userId, ids: opened ? [opened] : [], made: 0, saved: 0 };
  };
  const changes = useRef<RouteChanges>(null as unknown as RouteChanges);
  changes.current ??= start();
  const last = useRef(opened);
  // The web router can keep this page and change its address to another saved version.
  if (last.current !== opened) {
    last.current = opened;
    if (opened && !changes.current.ids.includes(opened)) changes.current = start();
  }
  useEffect(() => { if (key) handedOver.delete(key); }, [key]);
  return changes;
}

/**
 * Call with what a save stored. An address that names choices then names these,
 * so a reload does not show the ones from before. An address without any shows
 * the account's current route anyway. Changes only the address of this page,
 * and only while it is the one shown.
 */
export function useSavedAddress(changes: MutableRefObject<RouteChanges>): (saved: D078RouteStackState) => void {
  const navigation = useContext(NavigationContext);
  const { d078_selection: named } = useLocalSearchParams<{ d078_selection?: string }>();
  return (saved) => {
    const selection = saved.stacks.find((stack) => stack.id === saved.activeStackId)?.selection;
    if (!named || !selection || !navigation?.isFocused()) return;
    navigation.setParams({
      d078_selection: JSON.stringify(selection),
      d078_route_stacks: serializeD078RouteStacks(saved),
      snapshot_id: changes.current.ids.at(-1),
    } as never);
  };
}
