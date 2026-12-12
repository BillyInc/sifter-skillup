import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";

export type StudentsTabKey = "roster" | "add";

const LABELS: Record<StudentsTabKey, string> = { add: "Add students", roster: "Students" };

/**
 * The Students / Add students switch. Exposes tablist/tab semantics with the
 * selected state (aria-selected on web), keeps a 44px target, and is operable
 * with Tab then Enter/Space like any button.
 */
// react-native-web activates a tab on Enter but not on Space; a tab should act on both.
const spaceActivates = (onActivate: () => void) =>
  Platform.OS === "web"
    ? ({
        onKeyDown: (event: { key?: string; preventDefault?: () => void }) => {
          if (event.key === " " || event.key === "Spacebar") {
            event.preventDefault?.();
            onActivate();
          }
        },
      } as object)
    : {};

export function StudentsTabBar({ tab, onSelect }: { tab: StudentsTabKey; onSelect: (tab: StudentsTabKey) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.tabBar, { borderBottomColor: colors.border }]}>
      {(["add", "roster"] as StudentsTabKey[]).map((t) => (
        <Pressable
          key={t}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === t }}
          aria-selected={tab === t}
          accessibilityLabel={LABELS[t]}
          onPress={() => onSelect(t)}
          {...spaceActivates(() => onSelect(t))}
          style={({ pressed }) => [styles.tab, tab === t && { borderBottomColor: colors.text, borderBottomWidth: 2 }, pressed && { opacity: 0.7 }]}
        >
          <Text style={[styles.tabLabel, CompassFonts.bodyBold, { color: tab === t ? colors.text : colors.textMuted }]}>
            {LABELS[t]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tabBar: { flexDirection: "row", borderBottomWidth: 1, paddingHorizontal: Spacing.lg },
  tab: { paddingVertical: Spacing.md, marginRight: Spacing.xl, minHeight: 44, justifyContent: "center" },
  tabLabel: { fontSize: FontSize.md },
});
