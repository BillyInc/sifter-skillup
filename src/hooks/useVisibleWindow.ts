/**
 * The part of the window that an on-screen keyboard leaves visible, on web.
 * Phone and tablet browsers can lay the keyboard over the page: `100%` still reaches behind it.
 */
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

const viewport = () => (Platform.OS === "web" && typeof window !== "undefined" ? window.visualViewport : null) ?? null;

function subscribe(listener: () => void): () => void {
  const view = viewport();
  view?.addEventListener("resize", listener);
  view?.addEventListener("scroll", listener);
  return () => {
    view?.removeEventListener("resize", listener);
    view?.removeEventListener("scroll", listener);
  };
}

/** A string, so that an unchanged answer is the same answer. */
function read(): string {
  const view = viewport();
  // Without a field in use there is no keyboard: the page was zoomed in on.
  if (!view || !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "")) return "";
  const covered = document.documentElement.clientHeight - view.height;
  return covered > 1 ? `${Math.max(0, Math.round(view.offsetTop))} ${Math.round(view.height)}` : "";
}

const ignore = () => () => undefined;

/** Null while nothing is covered, and while not `enabled`. */
export function useVisibleWindow(enabled = true): { top: number; height: number } | null {
  const area = useSyncExternalStore(enabled ? subscribe : ignore, () => (enabled ? read() : ""), () => "");
  if (!area) return null;
  const [top, height] = area.split(" ").map(Number);
  return { top, height };
}
