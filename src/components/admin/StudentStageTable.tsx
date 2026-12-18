/**
 * StudentStageTable: a plain count table of affiliated students by the stage
 * they recorded, split by how they joined (signed up themselves under the
 * school code vs. provisioned by the admin). Counts only; the server never
 * returns an individual record. Replaces the template "snapshot + trend" idea.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme, Spacing, FontSize } from "../../theme";
import type { StudentIntelligenceStage } from "../../types/institution";
import { jsStageCounts, withoutJsStageRows } from "../../lib/jsStageIntelligence";

const STAGE_LABEL: Record<string, string> = {
  js1: "JS1 student",
  js2: "JS2 student",
  js3: "JS3 student",
  senior_secondary: "Senior secondary (SS1/SS2)",
  ss3_secondary: "Senior secondary (SS3)",
  jamb: "JAMB / UTME candidate",
  student: "In a programme",
  skilled_worker: "Skilled worker / artisan",
  professional: "Working professional",
  graduate: "Graduate",
  not_recorded: "Stage not recorded yet",
};

export function stageLabel(stage: string): string {
  return STAGE_LABEL[stage] ?? stage.replace(/_/g, " ");
}

/**
 * `showJsStages` is true only for a write-role seat in a secondary school. The
 * permission comes from a device-local profile, so it is not trusted on its
 * own: the JS group is drawn only when the server itself returned at least one
 * JS row. A server that returned none may have withheld them, so nothing about
 * JS is rendered (no zeros, no "none recorded" note).
 */
export function StudentStageTable({
  rows,
  showJsStages = false,
}: {
  rows: StudentIntelligenceStage[];
  showJsStages?: boolean;
}) {
  const { colors } = useTheme();
  const generalRows = withoutJsStageRows(rows);
  const serverReturnedJs = rows.length > generalRows.length;
  const drawJs = showJsStages && serverReturnedJs;
  if (!generalRows.length && !drawJs) return null;
  const js = drawJs ? jsStageCounts(rows) : [];
  // The JS group is deliberately not `accessible` and unlabelled: a labelled,
  // accessible group collapses its children, so a screen reader would hear the
  // label without the counts. Each row stays individually reachable.
  const cell = { color: colors.text } as const;
  const renderRow = (r: StudentIntelligenceStage) => (
    <View key={r.stage} style={[styles.row, { borderColor: colors.border }]}>
      <Text style={[styles.stage, cell]}>{stageLabel(r.stage)}</Text>
      <Text style={[styles.num, cell]}>{r.total.toLocaleString()}</Text>
      <Text style={[styles.num, cell]}>{r.selfSignedUp.toLocaleString()}</Text>
      <Text style={[styles.num, cell]}>{r.provisionedByYou.toLocaleString()}</Text>
    </View>
  );
  return (
    <View accessibilityRole="summary" accessibilityLabel="Students by stage">
      <View style={[styles.row, { borderColor: colors.border }]}>
        <Text style={[styles.stage, styles.head, { color: colors.textMuted }]}>Stage</Text>
        <Text style={[styles.num, styles.head, { color: colors.textMuted }]}>Total</Text>
        <Text style={[styles.num, styles.head, { color: colors.textMuted }]}>Self-signed-up</Text>
        <Text style={[styles.num, styles.head, { color: colors.textMuted }]}>Added by you</Text>
      </View>
      {drawJs ? (
        <View testID="js-stage-group">
          {js.map(renderRow)}
          <Text style={[styles.note, { color: colors.textMuted }]}>
            JS1-JS3 are school class stages, separate from O-level and UTME. Counts only; a student appears under a
            stage once the stage is recorded for their account.
          </Text>
        </View>
      ) : null}
      {generalRows.map(renderRow)}
    </View>
  );
}

export default StudentStageTable;

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.sm,
  },
  head: { fontWeight: "600" },
  stage: { flex: 2, fontSize: FontSize.sm },
  num: { flex: 1, fontSize: FontSize.sm, textAlign: "right" },
  note: { fontSize: FontSize.sm, paddingVertical: Spacing.xs },
});
