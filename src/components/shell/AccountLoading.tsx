import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";
import { WebMainRegion } from "./WebPageRegions";

/** How long an account read may take before the page says so. */
export const SLOW_ACCOUNT_MS = 12_000;

/** Shown while the session is being checked, before any page can be drawn. */
export function AccountLoading() {
  const { colors } = useTheme();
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
              ? "This is taking longer than usual. Check your connection, then reload the page."
              : "This is taking longer than usual. Check your connection, then close the app and open it again."}
        </Text>
      </View>
    </WebMainRegion>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.lg, padding: Spacing.lg },
  name: { fontSize: FontSize.xl },
  text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, textAlign: "center", maxWidth: 360 },
});
