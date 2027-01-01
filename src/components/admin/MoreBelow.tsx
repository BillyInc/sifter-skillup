import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";

/** One line that opens the rest of a page in place. Closed at first. */
export function MoreBelow({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <SpacePressable accessibilityRole="button" {...a11yState({ expanded: open })} onPress={() => setOpen((value) => !value)} style={[styles.toggle, { borderTopColor: colors.border }]}>
        <Text style={[styles.label, CompassFonts.bodySemibold, { color: colors.text }]}>{label}</Text>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
      </SpacePressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.lg },
  toggle: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  label: { fontSize: FontSize.md },
});
