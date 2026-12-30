/** Form pieces shared by saving a new plan and editing one. */
import React, { useEffect, useRef } from "react";
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import { MAX_PLAN_ITEMS } from "@/lib/planModel";
import { PlanAlert, PlanButton, PlanText, focusOn, headingLevel, planStyles } from "./planUi";

/** Leaving the site or reloading: the browser asks, as Cancel does in the form. */
export function useAskBeforeUnload(dirty: boolean): void {
  useEffect(() => {
    if (Platform.OS !== "web" || !dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
}

/** Asked before what was typed is dropped. */
export function LeaveQuestion({
  unsure,
  unsureNote,
  note,
  stayRef,
  onStay,
  onLeave,
}: {
  /** The last save had no clear answer. */
  unsure: boolean;
  unsureNote: string;
  note: string;
  stayRef: React.RefObject<View | null>;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <View style={planStyles.stack}>
      <PlanText strong>{unsure ? "Leave now?" : "Leave without saving?"}</PlanText>
      <PlanText>{unsure ? unsureNote : note}</PlanText>
      <View style={planStyles.actions}>
        <PlanButton label="Keep editing" tone="primary" buttonRef={stayRef} onPress={onStay} />
        <PlanButton label={unsure ? "Leave" : "Leave without saving"} tone="danger" onPress={onLeave} />
      </View>
    </View>
  );
}

/** One line of text with its name above and a character count below. */
export function PlanField({ label, value, limit, onChange }: { label: string; value: string; limit: number; onChange: (text: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={planStyles.tight}>
      <PlanText strong>{label}</PlanText>
      <TextInput
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        returnKeyType="done"
        style={[styles.input, CompassFonts.body, { color: colors.textRole.primary, borderColor: colors.borderRole.control, backgroundColor: colors.surface.base }]}
      />
      <PlanText muted>
        {[...value.trim()].length} of {limit} characters
      </PlanText>
    </View>
  );
}

export function ListEditor({
  label,
  items,
  typed,
  problem,
  onType,
  onAdd,
  onRemove,
}: {
  label: string;
  items: string[];
  typed: string;
  problem?: string;
  onType: (text: string) => void;
  onAdd: () => void;
  onRemove: (item: string) => void;
}) {
  const { colors } = useTheme();
  const heading = useRef<Text>(null);
  return (
    <View role="group" accessibilityLabel={label} style={planStyles.stack}>
      <Text ref={heading} accessibilityRole="header" {...headingLevel(3)} style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
        {label}
      </Text>
      {items.length ? (
        <View style={planStyles.actions}>
          {items.map((item) => (
            <View key={item} style={[styles.chip, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}>
              <Text style={[styles.chipText, CompassFonts.body, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{item}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item}`}
                onPress={() => {
                  // The button goes with its item, so focus moves to the list's name.
                  focusOn(heading.current);
                  onRemove(item);
                }}
                style={styles.remove}
              >
                <Feather name="x" size={16} color={colors.textRole.secondary} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : (
        <PlanText muted>Nothing added</PlanText>
      )}
      <View style={styles.addRow}>
        <TextInput
          value={typed}
          onChangeText={onType}
          onSubmitEditing={onAdd}
          submitBehavior="submit"
          returnKeyType="done"
          accessibilityLabel={`${label}: new item`}
          style={[
            styles.input,
            styles.addInput,
            CompassFonts.body,
            { color: colors.textRole.primary, borderColor: problem ? colors.accentRole.danger : colors.borderRole.control, backgroundColor: colors.surface.base },
          ]}
        />
        <PlanButton label="Add" accessibilityLabel={`Add to ${label}`} onPress={onAdd} />
      </View>
      {problem ? <PlanAlert message={problem} /> : null}
      <PlanText muted>
        {items.length} of {MAX_PLAN_ITEMS} items
      </PlanText>
    </View>
  );
}

export const planFormStyles = StyleSheet.create({ form: { gap: Spacing.lg } });

const styles = StyleSheet.create({
  label: { fontSize: FontSize.md },
  input: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: FontSize.md },
  addRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  addInput: { flex: 1, minWidth: 0 },
  chip: { flexDirection: "row", alignItems: "center", maxWidth: "100%", borderWidth: 1, borderRadius: Radius.md, paddingLeft: Spacing.md },
  chipText: { fontSize: FontSize.md, flexShrink: 1 },
  remove: { width: TOUCH_TARGET_MIN, height: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center" },
});
