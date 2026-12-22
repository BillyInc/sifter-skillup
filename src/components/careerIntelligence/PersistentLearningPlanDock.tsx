import React, { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { PersistentLearningPlanDockPortal } from "@/components/careerIntelligence/PersistentLearningPlanDockPortal";
import { PhoneDockContext } from "@/components/careerIntelligence/floatingClearance";

/** `bottom` of the fixed wrapper in PersistentLearningPlanDockPortal.web.tsx. */
const WEB_ANCHOR_BOTTOM = 16;

type DockRenderer = () => ReactNode;
type PersistentLearningPlanDockValue = {
  register: (renderer: DockRenderer, activationKey: string) => void;
  dismiss: () => void;
};

const PersistentLearningPlanDockContext = createContext<PersistentLearningPlanDockValue | null>(null);

/**
 * App-shell-owned host for the learner's floating learning-plan tray.
 * Screens can replace its current route content without tying the dock's
 * lifetime or viewport position to a particular detail page.
 */
export function PersistentLearningPlanDockProvider({ children, viewportBottom }: {
  children: ReactNode;
  /** Distance from the bottom of the viewport, for a phone shell that knows what else sits there. */
  viewportBottom?: number;
}) {
  const { width } = useWindowDimensions();
  const [renderer, setRenderer] = useState<DockRenderer | null>(null);
  const [visible, setVisible] = useState(false);
  const currentKey = useRef<string | null>(null);
  const dismissedKey = useRef<string | null>(null);

  const register = useCallback((nextRenderer: DockRenderer, activationKey: string) => {
    setRenderer(() => nextRenderer);
    if (currentKey.current === activationKey) return;
    currentKey.current = activationKey;
    if (dismissedKey.current !== activationKey) {
      dismissedKey.current = null;
      setVisible(true);
    }
  }, []);

  const dismiss = useCallback(() => {
    dismissedKey.current = currentKey.current;
    setVisible(false);
  }, []);

  const value = useMemo(() => ({ register, dismiss }), [register, dismiss]);
  const defaultBottom = width < 768 ? 82 : 16;
  // The web portal already sits WEB_ANCHOR_BOTTOM above the viewport's edge.
  const bottom = viewportBottom === undefined ? defaultBottom
    : Platform.OS === "web" ? viewportBottom - WEB_ANCHOR_BOTTOM : viewportBottom;
  const dock = visible && renderer ? <View pointerEvents="box-none" style={[
        styles.dockLayer,
        Platform.OS === "web" ? styles.dockLayerWeb : styles.dockLayerNative,
        { bottom },
      ]}>{renderer()}</View> : null;
  return <PersistentLearningPlanDockContext.Provider value={value}>
    <PhoneDockContext.Provider value={!!dock && viewportBottom !== undefined}>
      <PersistentLearningPlanDockPortal dock={dock}>{children}</PersistentLearningPlanDockPortal>
    </PhoneDockContext.Provider>
  </PersistentLearningPlanDockContext.Provider>;
}

export function usePersistentLearningPlanDock(): PersistentLearningPlanDockValue | null {
  return useContext(PersistentLearningPlanDockContext);
}

const styles = StyleSheet.create({
  dockLayer: { zIndex: 1000, alignItems: "flex-end", justifyContent: "flex-end" },
  // The web portal owns viewport anchoring in a raw DOM wrapper. Keeping this
  // RN view unpositioned prevents route-shell/layout styles from competing
  // with the fixed anchor and lets the tray size itself naturally.
  dockLayerWeb: { maxWidth: "100%" as any },
  dockLayerNative: { position: "absolute", left: 16, right: 16, bottom: 0 },
});
