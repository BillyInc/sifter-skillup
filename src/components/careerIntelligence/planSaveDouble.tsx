/**
 * Test double for SaveButton in suites about the learning plan: only the plan's
 * half of a press, at once, without My World. SaveButton.plan.test.tsx covers
 * how the real button joins the two.
 */
import React from "react";
import { Text, TouchableOpacity } from "react-native";
import type { SaveButtonProps } from "./SaveButton";

export function SaveButton({ label, plan }: SaveButtonProps) {
  if (!plan) return null;
  return (
    <Text accessibilityRole="checkbox" accessibilityLabel={`Save ${label ?? "item"}`} accessibilityState={{ checked: plan.selected }} onPress={() => plan.set(!plan.selected)}>
      {plan.selected ? "Saved" : "Save"}
    </Text>
  );
}

/** The same, found by its word, for suites that show one button at a time. */
function SaveWordButton({ plan, disabled }: SaveButtonProps) {
  if (!plan) return null;
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={plan.selected ? "Saved" : "Save"} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={() => plan.set(!plan.selected)}>
      <Text>{plan.selected ? "Saved" : "Save"}</Text>
    </TouchableOpacity>
  );
}
export const byWord = { SaveButton: SaveWordButton };
