import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";

/** What a school with no students yet does first, in order. */
export function FirstSteps({ verified, onVerify, onAddStudents }: { verified: boolean; onVerify: () => void; onAddStudents: () => void }) {
  const { colors } = useTheme();
  const steps = [
    { title: "Verify your school", body: verified ? "Done." : "Send one document that shows you work here.", done: verified, onPress: verified ? undefined : onVerify },
    { title: "Add students", body: "Type a few names, or upload a class list.", done: false, onPress: onAddStudents },
    { title: "Share the cards", body: "Each student gets a card with a code. You can print them as soon as students are added.", done: false, onPress: undefined },
  ];
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>Three steps to start</Text>
      {steps.map((step, index) => {
        const inner = <>
          <View style={[styles.mark, { borderColor: step.done ? colors.success : colors.border }]}>
            {step.done ? <Feather name="check" size={16} color={colors.success} /> : <Text style={[styles.number, CompassFonts.bodySemibold, { color: colors.text }]}>{index + 1}</Text>}
          </View>
          <View style={styles.text}>
            <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{step.title}</Text>
            <Text style={[styles.body, { color: colors.textMuted }]}>{step.body}</Text>
          </View>
          {step.onPress ? <Feather name="chevron-right" size={18} color={colors.textMuted} /> : null}
        </>;
        return step.onPress
          ? <TouchableOpacity key={step.title} accessibilityRole="button" accessibilityLabel={`${step.title}. ${step.body}`} onPress={step.onPress} style={[styles.step, { backgroundColor: colors.card, borderColor: colors.border }]}>{inner}</TouchableOpacity>
          : <View key={step.title} style={[styles.step, { borderColor: colors.border }]}>{inner}</View>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  title: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2, marginBottom: Spacing.xs },
  step: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  mark: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  number: { fontSize: FontSize.sm },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
