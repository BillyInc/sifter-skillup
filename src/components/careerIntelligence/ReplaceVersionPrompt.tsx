import React from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { versionLabel } from "@/lib/guidanceSave";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

/** Twenty versions are kept. Asks before one more pushes out the oldest. */
export function ReplaceVersionPrompt({ version, onReplace, onCancel }: {
  version: Record<string, unknown> | null;
  onReplace: () => void;
  onCancel: () => void;
}) {
  const { colors } = useTheme();
  if (!version) return null;
  return <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
    <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
      <View accessibilityRole="alert" style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Replace your oldest saved version?</Text>
        <Text style={[styles.body, CompassFonts.body, { color: colors.textRole.secondary }]}>You already have 20 saved versions, which is the most that can be kept. Saving this one removes the oldest: {versionLabel(version)}.</Text>
        <View style={styles.actions}>
          <RouteButton label="Keep the oldest version" onPress={onCancel} variant="secondary" />
          <RouteButton label="Replace it" onPress={onReplace} variant="quiet" />
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.lg },
  card: { width: "100%", maxWidth: 420, padding: Spacing.lg, borderWidth: 1, borderRadius: Radius.lg, gap: Spacing.md },
  title: { fontSize: FontSize.lg },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: Spacing.sm },
});
