import { useEffect } from "react";
import { Platform } from "react-native";
import { usePathname } from "expo-router";
import { MAIN_CONTENT_SELECTOR, ROUTE_FOCUS_ATTR, focusAfterNavigation, watchContentFocus } from "@/lib/routeFocus";

const STYLE_ID = "route-focus-style";

// Kept outside the component: Back or Forward after a refresh makes Expo Router
// mount the root layout again, and that is still a navigation in the same visit.
let interacted = false;
let previousPath: string | null = null;

/** Tests only: start again as a newly loaded page. */
export function resetWebRouteFocus(): void {
  interacted = false;
  previousPath = null;
}

/**
 * Web only, renders nothing. Mounted once above the navigators. When the route
 * changes, moves focus to the new page's heading (see routeFocus.ts), and does
 * the same when a step inside a page removes the control that had focus.
 *
 * Nothing moves until the user has pressed a key or a pointer: the redirects of
 * a first load are not navigation, and must leave Tab starting at the skip link.
 */
export function WebRouteFocus() {
  const pathname = usePathname();

  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    // A heading or region focused by script is a landmark, not a control: no ring.
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `[${ROUTE_FOCUS_ATTR}]:focus, ${MAIN_CONTENT_SELECTOR}:focus { outline: none; }`;
      document.head.appendChild(style);
    }
    const onInteract = () => { interacted = true; };
    document.addEventListener("keydown", onInteract, true);
    document.addEventListener("pointerdown", onInteract, true);
    const stopWatching = watchContentFocus();
    return () => {
      document.removeEventListener("keydown", onInteract, true);
      document.removeEventListener("pointerdown", onInteract, true);
      stopWatching();
    };
  }, []);

  useEffect(() => {
    const changed = previousPath !== null && previousPath !== pathname;
    previousPath = pathname;
    if (!changed || Platform.OS !== "web" || !interacted) return undefined;
    return focusAfterNavigation();
  }, [pathname]);

  return null;
}
