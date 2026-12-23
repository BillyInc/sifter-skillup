import { useEffect } from "react";
import { Platform } from "react-native";
import { useNavigationContainerRef } from "expo-router";
import { keepAppOnReset } from "@/lib/reuseLiveRoutes";
import { setTabNavigation } from "@/lib/tabPerson";

/**
 * Renders nothing. Mounted once in the root layout, so that on the website
 * browser Back and Forward never mount the whole app again (reuseLiveRoutes.ts),
 * and so that the next person gets no page with the last one's parameters
 * (tabPerson.ts).
 */
export function WebHistoryKeepsApp() {
  const navigation = useNavigationContainerRef();
  useEffect(() => {
    const app = navigation.current;
    if (!app) return undefined;
    setTabNavigation(app);
    return Platform.OS === "web" ? keepAppOnReset(app) : undefined;
  }, [navigation]);
  return null;
}
