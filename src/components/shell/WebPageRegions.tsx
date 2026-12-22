import React, { useLayoutEffect, useRef, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { MAIN_CONTENT_ID } from "./SkipToContent";

/**
 * One tab's page. The tab navigator keeps every visited tab mounted, and on web
 * it only stacks them, so their controls stayed in the Tab order. `inert` takes
 * a tab that is not showing out of the Tab order, clicks and the accessibility
 * tree while its state, layout and scroll position stay as they are.
 *
 * Native renders the children alone: its screens are detached by the platform.
 */
export function TabPage({ children }: { children: ReactNode }) {
  return Platform.OS === "web" ? <WebTabPage>{children}</WebTabPage> : <>{children}</>;
}

function WebTabPage({ children }: { children: ReactNode }) {
  const focused = useIsFocused();
  const ref = useRef<View>(null);
  // react-native-web does not forward an `inert` prop, so set the attribute.
  useLayoutEffect(() => {
    (ref.current as unknown as HTMLElement | null)?.toggleAttribute?.("inert", !focused);
  }, [focused]);
  return <View ref={ref} style={styles.fill}>{children}</View>;
}

/** The main region of pages without the app shell (sign-in, setup). Native renders the children alone. */
export function WebMainRegion({ children }: { children: ReactNode }) {
  if (Platform.OS !== "web") return <>{children}</>;
  return <View role="main" nativeID={MAIN_CONTENT_ID} tabIndex={-1} style={styles.fill}>{children}</View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
