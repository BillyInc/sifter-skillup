import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Above every page, below react-native-web's Modal (9999). */
const DOCK_LAYER = 9000;
const DIALOG_SELECTOR = "[aria-modal='true']";
type Dialog = "none" | "above" | "in-page";

/**
 * Is a dialog open? A Modal is drawn over the dock by its layer. A dialog drawn
 * inside the page itself (the search panel) never can be, because the whole
 * page is one layer under the dock.
 */
function openDialog(): Dialog {
  const open = Array.from(document.querySelectorAll<HTMLElement>(DIALOG_SELECTOR)).filter((el) => el.getClientRects().length > 0);
  if (!open.length) return "none";
  const page = document.getElementById("root");
  return open.some((el) => page?.contains(el)) ? "in-page" : "above";
}

/** Mount at document.body so scrolling or transformed route shells cannot move the dock. */
export function PersistentLearningPlanDockPortal({ children, dock }: { children: ReactNode; dock: ReactNode }) {
  const anchor = useRef<HTMLDivElement>(null);
  const [dialog, setDialog] = useState<Dialog>("none");
  /** The dock control used last, until focus goes to the page. */
  const lastFocus = useRef<HTMLElement | null>(null);
  const shown = Boolean(dock);

  useEffect(() => {
    if (!shown) return;
    const update = () => setDialog(openDialog());
    const onFocus = ({ target }: FocusEvent) => {
      if (!(target instanceof HTMLElement)) return;
      if (anchor.current?.contains(target)) lastFocus.current = target;
      else if (!target.closest(DIALOG_SELECTOR) && openDialog() === "none") lastFocus.current = null;
    };
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal"] });
    document.addEventListener("focusin", onFocus);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", onFocus);
    };
  }, [shown]);

  // A closing dialog gives focus back while the dock is still inert, which does
  // nothing. Do it again once the dock can take it.
  useEffect(() => {
    if (dialog !== "none") return;
    const active = document.activeElement;
    if (lastFocus.current?.isConnected && (!active || active === document.body)) lastFocus.current.focus({ preventScroll: true });
  }, [dialog]);

  const dockPortal = typeof document !== "undefined" && document.body && dock
    ? createPortal(
      <div
        ref={anchor}
        data-testid="persistent-learning-plan-dock-viewport-anchor"
        inert={dialog !== "none"}
        style={{
          position: "fixed",
          insetInlineEnd: 16,
          bottom: 16,
          zIndex: DOCK_LAYER,
          visibility: dialog === "in-page" ? "hidden" : undefined,
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "flex-end",
          width: "max-content",
          maxWidth: "calc(100vw - 32px)",
          pointerEvents: "none",
        }}
      >
        {/* Takes no presses itself: the dock is drawn higher up, and this empty box
            stays behind over the notes button and the phone tab bar. */}
        <div style={{ maxWidth: "100%" }}>{dock}</div>
      </div>,
      document.body,
    )
    : dock;
  return <>{children}{dockPortal}</>;
}
