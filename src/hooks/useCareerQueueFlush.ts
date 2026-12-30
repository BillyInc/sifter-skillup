/**
 * Sends the career writes that were made offline (notes, saved items, the
 * guidance path) for the signed-in user: when the session loads, when the
 * connection returns and when the app or tab is opened again. Used by both auth
 * providers: src/hooks/useAuth (native and the deployed Expo web export) and
 * web/src/webAuth (the Vite shell). flushQueue checks who owns
 * each write and runs one pass at a time, so extra triggers are harmless.
 */
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { flushQueue } from "../lib/careerCache";

type Connection = {
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};

export function useCareerQueueFlush(userId: string | null | undefined): void {
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const flushWhenOnline = (state: Connection) => {
      if (
        !active ||
        state.isConnected === false ||
        state.isInternetReachable === false
      )
        return;
      // On failure the queue stays as it is for the next trigger.
      void flushQueue().catch(() => {});
    };
    const check = () =>
      void NetInfo.fetch()
        .then(flushWhenOnline)
        .catch(() => {});
    const unsubscribe = NetInfo.addEventListener(flushWhenOnline);
    const foreground = AppState?.addEventListener?.("change", (next) => {
      if (next === "active") check();
    });
    // In browsers with a Network Information API (Chromium), NetInfo listens to
    // that API and can miss the connection returning. The browser's own event
    // does not. Not checked against NetInfo, which may still say offline.
    const online = () => flushWhenOnline({});
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) window.addEventListener("online", online);
    check();
    return () => {
      active = false;
      unsubscribe();
      foreground?.remove?.();
      if (web) window.removeEventListener("online", online);
    };
  }, [userId]);
}
