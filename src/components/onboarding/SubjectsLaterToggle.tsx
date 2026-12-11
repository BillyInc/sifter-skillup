/**
 * "I'll add my subjects later" - the secondary action beside Continue on the two
 * subject-gated setup doors (SS1 / SS2 and the SS3 / UTME "I don't know the
 * programme yet" door).
 *
 * It is a toggle, so it can be undone, and it is local to the form: nothing is
 * stored. Whether a saved profile is "deferred" is derived later from its
 * subject lists being below the matcher's minimum.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, FontSize } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { SpacePressable, a11yToggle } from "./a11y";
import { SUBJECTS_LATER_LABEL } from "./continueHelper";

export function SubjectsLaterToggle({
  selected,
  onToggle,
}: {
  selected: boolean;
  onToggle: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: Spacing.xs }}>
      <SpacePressable
        role="button"
        accessibilityRole="button"
        accessibilityLabel={SUBJECTS_LATER_LABEL}
        {...a11yToggle(selected)}
        onPress={onToggle}
        style={[
          styles.button,
          {
            borderColor: selected ? colors.accentRole.action : colors.borderRole.subtle,
            backgroundColor: selected ? colors.surface.subtle : "transparent",
          },
        ]}
      >
        {selected ? <Feather name="check" size={16} color={colors.accentRole.action} /> : null}
        <Text style={[styles.label, { color: colors.accentRole.action }]}>{SUBJECTS_LATER_LABEL}</Text>
      </SpacePressable>
      <Text style={[styles.caption, { color: colors.textMuted }]}>
        You can still explore programmes and see their official requirements. Subject matching
        starts once you add your subjects. We use your subjects only to show which programmes may
        fit. They never decide admission.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  label: { fontSize: FontSize.md, fontWeight: "700" },
  caption: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
});

export default SubjectsLaterToggle;
