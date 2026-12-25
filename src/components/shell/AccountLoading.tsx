import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";
import { SifterButton } from "../ui";
import { WebMainRegion } from "./WebPageRegions";

/** How long an account read may take before the page says so. */
export const SLOW_ACCOUNT_MS = 12_000;

const addressNow = (): string => (Platform.OS === "web" ? window.location.pathname + window.location.search : "");

/** Loads `address` from the start. With the site's own origin, so it can never lead to another site. */
function openAgain(address: string) {
  if (address === addressNow()) window.location.reload();
  else window.location.replace(window.location.origin + address);
}

/** Shown while the session is being checked, before any page can be drawn. */
export function AccountLoading() {
  const { colors } = useTheme();
  // Read on the first render: the router then changes the address, because the
  // page it names is not drawn yet. A claim code in it is kept here only.
  const [asked] = useState(addressNow);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_ACCOUNT_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <WebMainRegion>
      <View style={[styles.page, { backgroundColor: colors.surface.base }]}>
        <Text style={[styles.name, CompassFonts.displaySemi, { color: colors.textRole.primary }]}>Sifter LevelUp</Text>
        <ActivityIndicator color={colors.accentRole.action} />
        <Text role="status" accessibilityLiveRegion="polite" style={[styles.text, CompassFonts.body, { color: colors.textRole.secondary }]}>
          {!slow ? "Loading your account…"
            : Platform.OS === "web"
              ? "This is taking longer than usual. Check your connection, then try again."
              : "This is taking longer than usual. Check your connection, then close the app and open it again."}
        </Text>
        {slow && Platform.OS === "web" ? <SifterButton label="Try again" onPress={() => openAgain(asked)} fullWidth={false} /> : null}
      </View>
    </WebMainRegion>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.lg, padding: Spacing.lg },
  name: { fontSize: FontSize.xl },
  text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, textAlign: "center", maxWidth: 360 },
});
