/**
 * RosterBatchWorkspace: the roster rows of the Students tab as a workspace for
 * acting on several students at once.
 *
 * It renders only what the consent-aware roster endpoint already returned for
 * this admin (name, stage, stream, claim state, guidance saved). It adds no
 * field, no export and no new request: the one bulk action offered is the
 * existing batch removal of unclaimed, unguided school-created accounts, and the
 * screen that owns it asks for confirmation with counts first. Actions the
 * backend only supports one student at a time are shown disabled with the
 * reason instead of looping over the selection.
 *
 * Selection is controlled by the parent and is always limited to the rows in
 * view (see selectionInView), so a filter change cannot leave a hidden student
 * selected.
 */
import React from "react";
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { SelectCheckbox } from "@/components/admin/SelectCheckbox";
import { MetricDefinitionButton, MetricDefinitionPanel, useMetricDefinition } from "@/components/admin/MetricDefinition";
import {
  ROSTER_VIEW_DEFINITION,
  groupByStage,
  selectionStateFor,
  summariseSelection,
  toggleRows,
  toggleStudent,
  viewCounts,
} from "@/lib/rosterSelection";
import type { RosterStudent } from "../../types/institution";

export interface RosterRowActions {
  onGuide: (student: RosterStudent) => void;
  /** False hides the guidance actions for a row (JS stages have no guidance contract yet). */
  canGuide?: (student: RosterStudent) => boolean;
  /** False for a seat the server lets view students but not save guidance. */
  canSaveGuidance?: boolean;
  /** False for a view-only seat: no selection, removal or claim cards. */
  canManage?: boolean;
  onReport: (student: RosterStudent) => void;
  onOpenClaimCard: (student: RosterStudent) => void;
}

interface Props extends RosterRowActions {
  /** Rows in view (after filters). */
  students: RosterStudent[];
  /** Selected ids; the parent keeps this limited to `students`. */
  selected: string[];
  onSelectedChange: (next: string[]) => void;
  stageText: (student: RosterStudent) => string | null | undefined;
  metaText: (student: RosterStudent) => string;
  onRequestRemoval: () => void;
  removalBusy: boolean;
  /** Lets the screen return focus to the Remove button when its dialog closes. */
  removeButtonRef?: React.Ref<View>;
}

const badgeText = (s: RosterStudent) =>
  s.provenance === "provisioned" && s.claimState === "unclaimed" ? "School-managed" : s.hasConsent ? "Shared by student" : "Claimed";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function RosterBatchWorkspace({
  students,
  selected,
  onSelectedChange,
  stageText,
  metaText,
  onRequestRemoval,
  removalBusy,
  removeButtonRef,
  onGuide,
  canGuide,
  canSaveGuidance = true,
  canManage = true,
  onReport,
  onOpenClaimCard,
}: Props) {
  const { colors } = useTheme();
  const def = useMetricDefinition();
  const counts = viewCounts(students);
  const summary = summariseSelection(students, selected);
  const groups = groupByStage(students, stageText);
  const allState = selectionStateFor(students, selected);
  const none = summary.selected === 0;

  const rowActions = (s: RosterStudent) => {
    const canOpen = s.visible && (s.provenance === "provisioned" || s.hasConsent) && (canGuide ? canGuide(s) : true);
    const btn = (label: string, onPress: () => void) => (
      <TouchableOpacity
        key={label}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${s.fullName || "Unnamed student"}`}
        onPress={onPress}
        style={[styles.miniBtn, { borderColor: colors.border }]}
      >
        <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>{label}</Text>
      </TouchableOpacity>
    );
    return (
      <>
        {s.guidanceComplete
          ? canOpen
            ? [btn("Report", () => onReport(s)), canSaveGuidance ? btn("Review guidance", () => onGuide(s)) : null]
            : null
          : canOpen && canSaveGuidance
            ? btn("Guide student", () => onGuide(s))
            : null}
        {canManage && s.provenance === "provisioned" && s.claimState === "unclaimed" ? btn("Claim card", () => onOpenClaimCard(s)) : null}
      </>
    );
  };

  const renderRow = (s: RosterStudent) => {
    const checked = selected.includes(s.userId);
    const meta = metaText(s);
    return (
      <View
        key={s.userId}
        testID={`roster-row-${s.userId}`}
        style={[
          styles.row,
          { backgroundColor: colors.card, borderColor: checked ? colors.text : colors.border },
          checked && styles.rowSelected,
          !canManage && styles.rowPlain,
        ]}
      >
        {canManage ? <SelectCheckbox
          checked={checked}
          label={`Select ${s.fullName || "Unnamed student"}`}
          onToggle={() => onSelectedChange(toggleStudent(selected, s.userId))}
        /> : null}
        <View style={styles.rowMain}>
          <Text style={[styles.rowName, CompassFonts.bodyBold, { color: colors.text }]}>{s.fullName || "Unnamed student"}</Text>
          {meta ? <Text style={[styles.rowMeta, { color: colors.textMuted }]}>{meta}</Text> : null}
        </View>
        <Text
          style={[styles.badge, CompassFonts.bodyBold, { color: colors.textMuted, backgroundColor: colors.bgSecondary, borderColor: colors.border }]}
        >
          {badgeText(s)}
        </Text>
        <View style={styles.rowActions}>{rowActions(s)}</View>
      </View>
    );
  };

  const removeLabel =
    summary.deferred > 0
      ? `Remove the first ${summary.batchIds.length} of ${summary.removable} accounts`
      : `Remove ${plural(summary.removable, "account")}`;
  const removalReason = none
    ? null
    : summary.removable === 0
      ? "None of the selected accounts can be removed: they are claimed, shared by the student, or already have guidance saved."
      : summary.deferred > 0
        ? `One request removes at most ${summary.batchIds.length} accounts, in the order shown. The other ${summary.deferred} stay selected for the next run.${summary.protectedCount > 0 ? ` ${plural(summary.protectedCount, "selected account")} will be left untouched: claimed, shared by the student, or guidance already saved.` : ""}`
        : summary.protectedCount > 0
        ? `${plural(summary.protectedCount, "selected account")} will be left untouched: claimed, shared by the student, or guidance already saved.`
        : null;

  return (
    <View style={styles.wrap}>
      {/* Counts for the rows in view, with a definition (not the whole cohort). */}
      <View style={[styles.summary, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
        <View style={styles.summaryHead}>
          <Text style={[styles.summaryTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Students in this view</Text>
          <MetricDefinitionButton title={ROSTER_VIEW_DEFINITION.title} open={def.open} toggle={def.toggle} close={def.close} panelId={def.panelId} />
        </View>
        <View style={styles.summaryRow}>
          {[
            { label: "Shown", value: counts.total },
            { label: "Not claimed yet", value: counts.notClaimed },
            { label: "Claimed or self-signed", value: counts.claimed },
            { label: "Guidance saved", value: counts.guidanceSaved },
          ].map((m) => (
            <View key={m.label} style={styles.summaryCell} accessible accessibilityLabel={`${m.label}: ${m.value}`}>
              <Text style={[styles.summaryValue, CompassFonts.displayBold, { color: colors.textRole.primary }]}>{m.value}</Text>
              <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>{m.label}</Text>
            </View>
          ))}
        </View>
        <MetricDefinitionPanel definition={ROSTER_VIEW_DEFINITION} open={def.open} panelId={def.panelId} />
      </View>

      {/* Selection toolbar */}
      {canManage ? <View style={[styles.toolbar, { borderColor: colors.border, backgroundColor: colors.card }]} accessibilityRole="toolbar" accessibilityLabel="Selection">
        <View style={styles.toolbarLead}>
          <SelectCheckbox
            testID="roster-select-all"
            checked={allState === "all" ? true : allState === "some" ? "mixed" : false}
            label={allState === "all" ? `Clear all ${plural(students.length, "student")} in this view` : `Select all ${plural(students.length, "student")} in this view`}
            onToggle={() => onSelectedChange(toggleRows(selected, students))}
          />
          <Text style={[styles.toolbarText, CompassFonts.bodySemibold, { color: colors.text }]}>Select all in view</Text>
        </View>
        <Text
          testID="roster-selected-count"
          accessibilityRole="text"
          accessibilityLiveRegion="polite"
          {...(Platform.OS === "web" ? ({ role: "status" } as object) : null)}
          style={[styles.toolbarText, { color: colors.textMuted }]}
        >
          {none ? "No students selected" : `${summary.selected} of ${plural(students.length, "student")} selected`}
        </Text>
        {!none ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Clear selection"
            onPress={() => onSelectedChange([])}
            style={[styles.miniBtn, styles.tall, { borderColor: colors.border }]}
          >
            <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Clear selection</Text>
          </TouchableOpacity>
        ) : null}
      </View> : null}

      {/* Bulk actions: only what the backend already supports. */}
      {!none ? (
        <View style={[styles.actions, { borderColor: colors.border, backgroundColor: colors.card }]} accessibilityLabel="Actions for the selected students">
          <View style={styles.actionRow}>
            <Pressable
              ref={removeButtonRef}
              testID="roster-bulk-remove"
              accessibilityRole="button"
              accessibilityLabel={removeLabel}
              accessibilityState={{ disabled: summary.removable === 0 || removalBusy }}
              disabled={summary.removable === 0 || removalBusy}
              onPress={onRequestRemoval}
              style={[
                styles.actionBtn,
                { borderColor: colors.danger, opacity: summary.removable === 0 || removalBusy ? 0.5 : 1 },
              ]}
            >
              <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.danger }]}>
                {removeLabel}…
              </Text>
            </Pressable>
            <Pressable
              testID="roster-bulk-cards"
              accessibilityRole="button"
              accessibilityLabel="Print claim cards, not available for several students"
              accessibilityState={{ disabled: true }}
              disabled
              style={[styles.actionBtn, { borderColor: colors.border, opacity: 0.5 }]}
            >
              <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Print claim cards</Text>
            </Pressable>
          </View>
          {removalReason ? (
            <Text testID="roster-removal-reason" style={[styles.note, { color: colors.textMuted }]}>{removalReason}</Text>
          ) : null}
          <Text testID="roster-bulk-unsupported" style={[styles.note, { color: colors.textMuted }]}>
            Claim cards, reports and guidance open for one student at a time; they are not available for a selection yet. Nothing is exported.
          </Text>
        </View>
      ) : null}

      {/* Rows, grouped by stage when there is more than one */}
      {groups.length > 1
        ? groups.map((group) => {
            const state = selectionStateFor(group.students, selected);
            return (
              <View key={group.label} style={styles.group} accessibilityRole="none">
                <View style={styles.groupHead}>
                  {canManage ? <SelectCheckbox
                    checked={state === "all" ? true : state === "some" ? "mixed" : false}
                    label={`${state === "all" ? "Clear" : "Select"} all ${plural(group.students.length, "student")} in ${group.label}`}
                    onToggle={() => onSelectedChange(toggleRows(selected, group.students))}
                  /> : null}
                  <Text accessibilityRole="header" style={[styles.groupTitle, CompassFonts.bodyBold, { color: colors.text }]}>
                    {group.label} · {plural(group.students.length, "student")}
                  </Text>
                </View>
                {group.students.map(renderRow)}
              </View>
            );
          })
        : students.map(renderRow)}
    </View>
  );
}


const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  summary: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  summaryHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  summaryTitle: { fontSize: FontSize.sm },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  summaryCell: { minWidth: 96, gap: 2 },
  summaryValue: { fontSize: FontSize.xl },
  summaryLabel: { fontSize: FontSize.xs },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingRight: Spacing.md,
  },
  toolbarLead: { flexDirection: "row", alignItems: "center" },
  toolbarText: { fontSize: FontSize.sm },
  actions: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  actionBtn: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  note: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  group: { gap: Spacing.sm },
  groupHead: { flexDirection: "row", alignItems: "center" },
  groupTitle: { fontSize: FontSize.md, flexShrink: 1 },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingVertical: Spacing.xs,
    paddingRight: Spacing.md,
    gap: Spacing.sm,
  },
  rowSelected: { borderWidth: 2 },
  rowPlain: { paddingLeft: Spacing.md },
  rowMain: { flex: 1, minWidth: 140 },
  rowName: { fontSize: FontSize.md },
  rowMeta: { fontSize: FontSize.sm },
  rowActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  badge: {
    fontSize: FontSize.xs,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    overflow: "hidden",
  },
  miniBtn: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  tall: { minHeight: 44 },
  miniBtnText: { fontSize: FontSize.xs, textAlign: "center" },
});
