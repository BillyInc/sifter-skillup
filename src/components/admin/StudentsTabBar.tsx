import React, { useRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";

export type StudentsTabKey = "roster" | "add";

const LABELS: Record<StudentsTabKey, string> = { add: "Add students", roster: "Students" };

const ORDER: StudentsTabKey[] = ["add", "roster"];

/**
 * The tab to move to for a key, or null when the key is not a tab-navigation
 * key. WAI-ARIA tabs pattern: Left/Right move to the previous/next tab and wrap
 * at the ends, Home/End jump to the first/last.
 */
export function nextTabForKey(current: StudentsTabKey, key: string | undefined): StudentsTabKey | null {
  const index = ORDER.indexOf(current);
  switch (key) {
    case "ArrowRight":
    case "Right":
      return ORDER[(index + 1) % ORDER.length];
    case "ArrowLeft":
    case "Left":
      return ORDER[(index - 1 + ORDER.length) % ORDER.length];
    case "Home":
      return ORDER[0];
    case "End":
      return ORDER[ORDER.length - 1];
    default:
      return null;
  }
}

type KeyEventLike = { key?: string; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; preventDefault?: () => void };

/**
 * The Students / Add students switch. Exposes tablist/tab semantics with the
 * selected state (aria-selected on web) and keeps a 44px target.
 *
 * Keyboard (web), per the WAI-ARIA tabs pattern: the tablist is ONE Tab stop
 * (roving tabindex: the selected tab is 0, the other -1); Left/Right/Home/End
 * move focus AND select the tab (automatic activation, which is the same result
 * as Enter/Space on a tab, and cheap here because switching only swaps the
 * panel). Native has no hardware-keyboard tab order to rove, so the key handling
 * and tabIndex are web-only and native keeps plain press behaviour.
 */
export function StudentsTabBar({ tab, onSelect }: { tab: StudentsTabKey; onSelect: (tab: StudentsTabKey) => void }) {
  const { colors } = useTheme();
  const refs = useRef<Partial<Record<StudentsTabKey, { focus?: () => void } | null>>>({});
  const isWeb = Platform.OS === "web";

  const onKeyDown = (current: StudentsTabKey) => (event: KeyEventLike) => {
    if (event.key === " " || event.key === "Spacebar") {
      // react-native-web activates on Enter but not Space; a tab acts on both.
      event.preventDefault?.();
      onSelect(current);
      return;
    }
    // Alt+Left / Cmd+Left are browser history shortcuts, not tab navigation.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const next = nextTabForKey(current, event.key);
    if (!next) return;
    event.preventDefault?.();
    if (next !== current) onSelect(next);
    refs.current[next]?.focus?.();
  };

  return (
    <View accessibilityRole="tablist" style={[styles.tabBar, { borderBottomColor: colors.border }]}>
      {ORDER.map((t) => (
        <Pressable
          key={t}
          ref={(node) => {
            refs.current[t] = node as unknown as { focus?: () => void } | null;
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === t }}
          aria-selected={tab === t}
          accessibilityLabel={LABELS[t]}
          onPress={() => onSelect(t)}
          {...(isWeb ? ({ tabIndex: tab === t ? 0 : -1, onKeyDown: onKeyDown(t) } as object) : {})}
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
