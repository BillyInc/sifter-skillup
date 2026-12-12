/**
 * MetricDefinition: an accessible "what does this number mean?" disclosure for
 * admin KPIs.
 *
 * Why not a hover tooltip: a definition has to be reachable by keyboard and
 * by touch, so this is a button that toggles an inline panel. The panel sits in
 * the page flow (no modal, no portal, no pointer-only behaviour).
 *
 *   - Trigger: a 44x44 button, aria-expanded + aria-controls, named
 *     "What “<metric>” means". Enter/Space/tap toggles; Escape closes.
 *   - Panel: on web it is always in the DOM (hidden with display: none while
 *     closed) so the metric value can point at it with aria-describedby and a
 *     screen reader reads the definition after the number even if the panel
 *     was never opened. Native renders it only when open.
 *   - Forced colors: the trigger and panel are drawn with borders, and the
 *     expanded state is a thicker border (see web/src/styles.css), so neither
 *     depends on a background fill.
 *
 * Use as: const def = useMetricDefinition(); put <MetricDefinitionButton/> next
 * to the label, <MetricDefinitionPanel/> below it, and spread
 * `describedBy(def.panelId)` on the value.
 */
import React, { useCallback, useId, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { a11yState } from "@/components/onboarding/a11y";
import type { MetricDefinitionText } from "@/lib/kpiDenominators";

export const DEFINITION_TARGET = 44;

export function useMetricDefinition() {
  const raw = useId();
  const panelId = `metric-def-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const [open, setOpen] = useState(false);
  const toggle = useCallback(() => setOpen((value) => !value), []);
  const close = useCallback(() => setOpen(false), []);
  return { open, toggle, close, panelId };
}

/** Props for the metric value so assistive tech reads the definition after it (web). */
export const describedBy = (panelId: string): object | null =>
  Platform.OS === "web" ? { "aria-describedby": panelId } : null;

export function MetricDefinitionButton({
  title,
  open,
  toggle,
  close,
  panelId,
}: {
  title: string;
  open: boolean;
  toggle: () => void;
  close: () => void;
  panelId: string;
}) {
  const { colors } = useTheme();
  const webProps: object | null =
    Platform.OS === "web"
      ? {
          "aria-controls": panelId,
          dataSet: { metricDefinition: "" },
          onKeyDown: (event: { key?: string }) => {
            if (event.key === "Escape" && open) close();
          },
        }
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`What “${title}” means`}
      {...a11yState({ expanded: open })}
      onPress={toggle}
      style={({ pressed }) => [styles.trigger, pressed ? styles.pressed : null]}
      {...webProps}
    >
      <View
        style={[
          styles.glyph,
          open ? styles.glyphOpen : null,
          { borderColor: colors.textRole.secondary, backgroundColor: colors.surface.raised },
        ]}
      >
        <Text
          accessible={false}
          style={[styles.glyphText, CompassFonts.bodySemibold, { color: colors.textRole.secondary }]}
        >
          i
        </Text>
      </View>
    </Pressable>
  );
}

export function MetricDefinitionPanel({
  definition,
  open,
  panelId,
}: {
  definition: MetricDefinitionText;
  open: boolean;
  panelId: string;
}) {
  const { colors } = useTheme();
  // Web keeps the node mounted (hidden) so aria-describedby always resolves.
  if (!open && Platform.OS !== "web") return null;
  const webProps: object | null = Platform.OS === "web" ? { role: "note" } : null;
  return (
    <View
      nativeID={panelId}
      testID={`metric-definition-${panelId}`}
      {...webProps}
      style={[
        styles.panel,
        { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised },
        open ? null : styles.hidden,
      ]}
    >
      <Text style={[styles.panelText, CompassFonts.body, { color: colors.textRole.primary }]}>
        {definition.counts}
      </Text>
      <Text style={[styles.panelText, CompassFonts.body, { color: colors.textRole.secondary }]}>
        <Text style={CompassFonts.bodySemibold}>Note: </Text>
        {definition.notes}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 44x44 hit area; negative margins keep the visible 22px mark compact so the
  // control does not make every card taller.
  trigger: {
    minWidth: DEFINITION_TARGET,
    minHeight: DEFINITION_TARGET,
    marginVertical: -Spacing.sm,
    marginRight: -Spacing.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  glyph: {
    width: 24,
    height: 24,
    borderRadius: Radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  glyphOpen: { borderWidth: 3 },
  pressed: { opacity: 0.7 },
  glyphText: { fontSize: FontSize.xs, lineHeight: 14 },
  panel: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  hidden: { display: "none" },
  panelText: { fontSize: FontSize.sm, lineHeight: 20 },
});
