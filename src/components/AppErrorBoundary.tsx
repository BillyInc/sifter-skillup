import { reloadAppAsync } from "expo";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Platform } from "react-native";

import { ErrorBoundary } from "./ErrorBoundary";
import { PlainMessageScreen } from "./PlainMessageScreen";

const IS_WEB = Platform.OS === "web";

function currentUrl() {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Shown in place of the whole app after a render error. It never receives the
 * error, so no technical detail or user data can reach the screen.
 */
function AppErrorScreen({ onRecover }: { onRecover: () => void }) {
  const router = useRouter();

  // Browser Back/Forward leaves the failed page. Only a different address
  // clears the error, so a page that fails on its own address cannot loop.
  useEffect(() => {
    if (!IS_WEB) return;
    const failedUrl = currentUrl();
    const onPopState = () => { if (currentUrl() !== failedUrl) onRecover(); };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [onRecover]);

  return (
    <PlainMessageScreen
      title="Something went wrong"
      message={`This page could not be shown. Reload ${IS_WEB ? "it" : "the app"}, or go to Home and carry on from there.`}
      actions={IS_WEB
        ? [
            { label: "Reload page", onPress: () => window.location.reload() },
            // A plain link, so Home starts from a clean load even if app files failed.
            { label: "Go to Home", href: "/home" },
          ]
        : [
            { label: "Reload app", onPress: () => { reloadAppAsync("App error screen").catch(onRecover); } },
            // Move off the failed page first; clearing the error draws the new one.
            { label: "Go to Home", onPress: () => { router.replace("/(tabs)/home" as never); onRecover(); } },
          ]}
    />
  );
}

/** Catches render errors anywhere in the app. The shared boundary logs them. */
export function AppErrorBoundary({ children }: { children: ReactNode }) {
  // A new key remounts the app, which is how the error is cleared.
  const [attempt, setAttempt] = useState(0);
  const recover = useCallback(() => setAttempt((n) => n + 1), []);
  return <ErrorBoundary key={attempt} fallback={<AppErrorScreen onRecover={recover} />}>{children}</ErrorBoundary>;
}
