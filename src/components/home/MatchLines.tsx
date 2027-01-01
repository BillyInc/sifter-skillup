/** What was checked for one programme: a mark and a few words on each line. */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, FontSize, CompassFonts } from "../../theme";
import type { MatchLine } from "../../lib/subjectMatches";

const ICON = { yes: "check", no: "alert-circle", unknown: "help-circle" } as const;

export function MatchLines({ lines }: { lines: MatchLine[] }) {
  const { colors } = useTheme();
  const tone = { yes: colors.success, no: colors.warning, unknown: colors.textRole.muted };
  return (
    <View style={styles.lines}>
      {lines.map((line) => (
        <View key={line.text} style={styles.line}>
          <Feather name={ICON[line.state]} size={15} color={tone[line.state]} style={styles.icon} />
          <Text style={[styles.text, { color: colors.textRole.secondary }, CompassFonts.body]}>{line.text}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  lines: { gap: 2 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.xs },
  icon: { marginTop: 3 },
  text: { flex: 1, fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 },
});
