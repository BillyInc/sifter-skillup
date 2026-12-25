/** How the app asks which JAMB programme someone means: in set-up, and on the page of a programme JAMB lists under other names. */
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { FontSize, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";

export const severalJambProgrammes = (name: string) =>
  `JAMB lists more than one programme under “${name}”. Choose the one you mean. Each one has its own subjects and its own universities.`;

export function JambProgrammeChoiceIntro({ name }: { name: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.intro}>
      <Text style={[styles.introText, { color: colors.text }]}>{severalJambProgrammes(name)}</Text>
    </View>
  );
}

export function JambProgrammeChoiceRow({ name, distinction, labelNote, action = "Choose this programme", onChoose }: { name: string; distinction?: string | null; /** Added to the button's label when another row has the same name. */ labelNote?: string | null; action?: string; onChoose: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
      <Text numberOfLines={2} style={[styles.distinction, { color: colors.textMuted }]}>
        {distinction?.trim() || "This is a separate JAMB programme. Its O-level subjects, UTME subjects, and universities are its own."}
      </Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${action}: ${name}${labelNote ? `. ${labelNote}` : ""}`} onPress={onChoose} style={styles.button}>
        <Text style={[styles.buttonText, { color: colors.accentRole.action }]}>{action}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#CBD5E1" },
  introText: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45, fontWeight: "700" },
  row: { paddingVertical: 12, paddingHorizontal: 12 },
  name: { fontSize: 16, fontWeight: "700" },
  distinction: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  button: { minHeight: TOUCH_TARGET_MIN, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 10, marginTop: Spacing.xs },
  buttonText: { fontSize: FontSize.md, fontWeight: "800" },
});
