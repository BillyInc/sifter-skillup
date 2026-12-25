import React, { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { PersistentLearningPlanDockPortal } from "@/components/careerIntelligence/PersistentLearningPlanDockPortal";
import { DockRoomContext, ShellDockContext } from "@/components/careerIntelligence/floatingClearance";

/** `bottom` of the fixed wrapper in PersistentLearningPlanDockPortal.web.tsx. */
const WEB_ANCHOR_BOTTOM = 16;
/** Gap kept above an open tray that needs all the height there is. */
const TRAY_TOP_GAP = 8;

type DockRenderer = () => ReactNode;
/** How the keys of the stored plan and of a programme page's plan begin. */
export const STORED_PLAN = "stored-plan:";
export const PROGRAMME_PLAN = "programme:";
type PersistentLearningPlanDockValue = {
  register: (renderer: DockRenderer, activationKey: string) => void;
  dismiss: () => void;
  /** Whether this is what the dock was given last, so another page has not taken it since. */
  holds: (renderer: DockRenderer) => boolean;
  /** What was given last and its key. Null when nothing was. */
  current: () => { renderer: DockRenderer; key: string } | null;
  /** The tray in it is open. */
  isOpen: () => boolean;
};

const PersistentLearningPlanDockContext = createContext<PersistentLearningPlanDockValue | null>(null);

/**
 * App-shell-owned host for the learner's floating learning-plan tray.
 * Screens can replace its current route content without tying the dock's
 * lifetime or viewport position to a particular detail page.
 */
export function PersistentLearningPlanDockProvider({ children, viewportBottom, openViewportBottom = viewportBottom, viewportTop = 0, hidden = false, section, account }: {
  children: ReactNode;
  /** Distance from the bottom of the viewport, for a shell that knows what else sits there. */
  viewportBottom?: number;
  /** The same while the tray is open. It may cover the notes button, which the collapsed dock sits above. */
  openViewportBottom?: number;
  /** Height taken by the device's status bar or notch. */
  viewportTop?: number;
  /** Another page is in front of the shell, which stays mounted behind it. */
  hidden?: boolean;
  /** The part of the app on screen, such as Explore or My World. */
  section?: string;
  /** Who is signed in. What one account put here is never shown to another. */
  account?: string;
}) {
  const { width, height } = useWindowDimensions();
  const [renderer, setRenderer] = useState<DockRenderer | null>(null);
  const [visible, setVisible] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const currentKey = useRef<string | null>(null);
  const dismissedKey = useRef<string | null>(null);
  const latest = useRef<DockRenderer | null>(null);
  const open = useRef(false);
  open.current = visible && trayOpen;
  const [shownTo, setShownTo] = useState(account);
  if (shownTo !== account) {
    setShownTo(account);
    // Before there was an account, this can be a page that is still open.
    if (shownTo) {
      setRenderer(null);
      setVisible(false);
      latest.current = currentKey.current = dismissedKey.current = null;
    }
  }

  const register = useCallback((nextRenderer: DockRenderer, activationKey: string) => {
    latest.current = nextRenderer;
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

  const holds = useCallback((candidate: DockRenderer) => latest.current === candidate, []);

  const current = useCallback(() => (latest.current && currentKey.current !== null ? { renderer: latest.current, key: currentKey.current } : null), []);

  const isOpen = useCallback(() => open.current, []);

  const value = useMemo(() => ({ register, dismiss, holds, current, isOpen }), [register, dismiss, holds, current, isOpen]);
  const defaultBottom = width < 768 ? 82 : 16;
  // The web portal already sits this far above the viewport's edge.
  const anchor = Platform.OS === "web" ? WEB_ANCHOR_BOTTOM : 0;
  const shellBottom = trayOpen ? openViewportBottom : viewportBottom;
  const bottom = shellBottom === undefined ? defaultBottom : shellBottom - anchor;
  const maxHeight = Math.max(0, height - (openViewportBottom ?? defaultBottom + anchor) - viewportTop - TRAY_TOP_GAP);
  const room = useMemo(() => ({ maxHeight, setOpen: setTrayOpen, section }), [maxHeight, section]);
  // Null when the page has no plan left to show.
  const plan = visible && !hidden ? renderer?.() : null;
  const dock = plan ? <View pointerEvents="box-none" style={[
        styles.dockLayer,
        Platform.OS === "web" ? styles.dockLayerWeb : styles.dockLayerNative,
        { bottom },
      ]}><DockRoomContext.Provider value={room}>{plan}</DockRoomContext.Provider></View> : null;
  return <PersistentLearningPlanDockContext.Provider value={value}>
    <ShellDockContext.Provider value={!!dock && viewportBottom !== undefined}>
      <PersistentLearningPlanDockPortal dock={dock}>{children}</PersistentLearningPlanDockPortal>
    </ShellDockContext.Provider>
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
