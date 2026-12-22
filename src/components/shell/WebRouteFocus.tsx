import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { usePathname } from "expo-router";
import { MAIN_CONTENT_SELECTOR, ROUTE_FOCUS_ATTR, focusAfterNavigation, watchContentFocus } from "@/lib/routeFocus";

const STYLE_ID = "route-focus-style";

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
  const previousPath = useRef(pathname);
  const interacted = useRef(false);

  useEffect(() => {
    if (Platform.OS !== "web") return undefined;
    // A heading or region focused by script is a landmark, not a control: no ring.
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `[${ROUTE_FOCUS_ATTR}]:focus, ${MAIN_CONTENT_SELECTOR}:focus { outline: none; }`;
      document.head.appendChild(style);
    }
    const onInteract = () => { interacted.current = true; };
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
    if (previousPath.current === pathname) return undefined;
    previousPath.current = pathname;
    if (Platform.OS !== "web" || !interacted.current) return undefined;
    return focusAfterNavigation();
  }, [pathname]);

  return null;
}
