import { useEffect } from "react";
import { Platform } from "react-native";
import { useNavigationContainerRef } from "expo-router";
import { keepAppOnReset } from "@/lib/reuseLiveRoutes";

/**
 * Web only, renders nothing. Mounted once in the root layout, so that browser
 * Back and Forward never mount the whole app again (see reuseLiveRoutes.ts).
 */
export function WebHistoryKeepsApp() {
  const navigation = useNavigationContainerRef();
  useEffect(
    () => (Platform.OS === "web" && navigation.current ? keepAppOnReset(navigation.current) : undefined),
    [navigation],
  );
  return null;
}
