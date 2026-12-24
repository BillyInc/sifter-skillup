/**
 * SelectCheckbox: a 44x44 checkbox for selecting rows.
 *
 * `checked` may be "mixed" for a select-all box when only some of its rows are
 * selected. Exposes the checkbox role and state (aria-checked on web, with
 * "mixed" kept distinct from true). react-native-web activates a Pressable on
 * Enter but not Space, and a checkbox must act on Space, so the web key handler
 * toggles on Space (the same fix StudentsTabBar uses for tabs).
 *
 * Forced colors: the box is a 2px border plus a glyph (check, or dash for
 * mixed), so checked, mixed and unchecked differ by shape, not fill. The
 * data-select-checkbox hook lets src/styles/shared-web.css thicken the border in the
 * system Highlight colour for the on states (inline colours need !important).
 */
import React from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

export type CheckedValue = boolean | "mixed";

type KeyEventLike = { key?: string; preventDefault?: () => void };

export function SelectCheckbox({
  checked,
  label,
  onToggle,
  disabled,
  testID,
  text,
}: {
  checked: CheckedValue;
  /** Accessible name, e.g. "Select all 12 students in this view". */
  label: string;
  onToggle: () => void;
  disabled?: boolean;
  testID?: string;
  /** Words shown beside the box, part of the same target. */
  text?: string;
}) {
  const { colors } = useTheme();
  const on = checked !== false;
  // Thicker border when on: a second cue that does not depend on fill colour.
  const webProps: object | null =
    Platform.OS === "web"
      ? {
          "aria-checked": checked === "mixed" ? "mixed" : checked,
          dataSet: { selectCheckbox: "" },
          onKeyDown: (event: KeyEventLike) => {
            if (event.key === " " || event.key === "Spacebar") {
              event.preventDefault?.();
              if (!disabled) onToggle();
            }
          },
        }
      : null;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onToggle}
      style={({ pressed }) => [styles.target, text ? styles.targetWithText : null, pressed && { opacity: 0.7 }]}
      {...webProps}
    >
      <View
        style={[
          styles.box,
          on ? styles.boxOn : null,
          { borderColor: on ? colors.text : colors.borderRole.control, backgroundColor: on ? colors.text : "transparent" },
        ]}
      >
        {on ? (
          <Text accessible={false} style={[styles.mark, CompassFonts.displayBold, { color: colors.bg }]}>
            {checked === "mixed" ? "–" : "✓"}
          </Text>
        ) : null}
      </View>
      {text ? <Text style={[styles.text, { color: colors.text }]}>{text}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  targetWithText: { flexDirection: "row", justifyContent: "flex-start", gap: Spacing.sm },
  text: { flexShrink: 1, fontSize: FontSize.md },
  box: { width: 24, height: 24, borderWidth: 2, borderRadius: Radius.sm, alignItems: "center", justifyContent: "center" },
  boxOn: { borderWidth: 3 },
  mark: { fontSize: 14, lineHeight: 16 },
});
