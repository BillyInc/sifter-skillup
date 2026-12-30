import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity } from "react-native";
import { FontSize, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";

/** A long list a page at a time: the first `step` items, and a button for the next ones. */
export function StepList<T>({ items, step, noun, render }: {
  items: readonly T[];
  step: number;
  /** What the items are, for the button: "Show 20 more reports (31 left)". */
  noun: string;
  render: (item: T, index: number) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const [shown, setShown] = useState(step);
  const left = items.length - shown;
  return (
    <>
      {items.slice(0, shown).map(render)}
      {left > 0 ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => setShown((count) => count + step)} style={styles.button}>
          <Text style={[styles.text, { color: colors.accent }]}>{`Show ${Math.min(step, left)} more ${noun} (${left} left)`}</Text>
        </TouchableOpacity>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: TOUCH_TARGET_MIN, justifyContent: "center", alignSelf: "flex-start" },
  text: { fontSize: FontSize.sm, fontWeight: "700", textDecorationLine: "underline" },
});
