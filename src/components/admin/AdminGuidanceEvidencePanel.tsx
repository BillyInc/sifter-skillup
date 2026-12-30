import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { Badge } from "@/components/ui";
import { StepList } from "./StepList";
import { ExternalLinkGuard } from "@/components/careerIntelligence/ExternalLinkGuard";
import {
  canApproveForStudent,
  canExposeToStudents,
  adminEvidenceQueueState,
  partitionAdminGuidanceEvidence,
  type AdminGuidanceEvidenceRecord,
  type AdminEvidenceState,
} from "@/screens/admin/adminGuidanceEvidence";

export interface AdminGuidanceEvidencePanelProps {
  records: AdminGuidanceEvidenceRecord[];
  onApprove?: (record: AdminGuidanceEvidenceRecord) => void;
}

const ROWS_AT_ONCE = 20;

const stateLabel: Record<AdminEvidenceState, string> = {
  verified: "Verified, awaiting approval",
  approved: "Approved",
  review_required: "Review required",
  no_link: "No verified link",
  not_established: "Relationship not established",
  audit_only: "Audit only",
  unavailable: "Unavailable",
};

function stateVariant(state: AdminEvidenceState): "success" | "warning" | "default" {
  return state === "approved" ? "success" : state === "verified" ? "default" : "warning";
}

const queueLabel: Record<ReturnType<typeof adminEvidenceQueueState>, string> = {
  student_ready: "Student-ready after approval",
  awaiting_approval: "Awaiting authorised approval",
  review_required: "Review required",
  no_link: "No verified link",
  not_established: "Relationship not established",
  audit_only: "Audit only",
  unavailable: "Unavailable",
  identity_incomplete: "Context/ownership incomplete",
  provenance_incomplete: "Provenance incomplete",
};

function displayValue(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "Recorded";
    }
  }
  return "Not recorded";
}

function SourceField({ label, value }: { label: string; value?: unknown }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sourceField}>
      <Text style={[styles.sourceLabel, { color: colors.textSoft }]}>{label}</Text>
      <Text style={[styles.sourceValue, { color: colors.text }]}>{displayValue(value)}</Text>
    </View>
  );
}

function EvidenceRow({ record, onApprove, acceptedView = false }: { record: AdminGuidanceEvidenceRecord; onApprove?: AdminGuidanceEvidencePanelProps["onApprove"]; acceptedView?: boolean }) {
  const { colors } = useTheme();
  const approval = canApproveForStudent(record);
  const exposure = canExposeToStudents(record);
  const queue = adminEvidenceQueueState(record);
  return (
    <View style={[styles.row, { borderColor: colors.border }]}>
      <View style={styles.headingRow}>
        <View style={styles.copy}>
          <Text style={[styles.name, CompassFonts.bodyBold, { color: colors.text }]}>{record.name}</Text>
          <Text style={[styles.meta, { color: colors.textMuted }]}>
            {record.level} · {record.itemType}{record.contextName ? ` · ${record.contextName}` : ""}
          </Text>
        </View>
        <Badge label={stateLabel[record.evidenceState]} variant={stateVariant(record.evidenceState)} size="sm" />
      </View>
      <View style={styles.sourceGrid}>
        <SourceField label="Source URL" value={record.sourceUrl} />
        <SourceField label="Source locator" value={record.sourceLocator} />
        <SourceField label="Access date" value={record.sourceAccessedAt} />
        <SourceField label="Context / owner" value={[record.contextKey, record.guidanceOwner].filter(Boolean).join(" · ")} />
      </View>
      <Text style={[styles.meta, { color: colors.textMuted }]}>Link state: {record.linkState || "not recorded"}{record.noLinkReason ? ` · ${record.noLinkReason}` : ""}</Text>
      {record.relationshipType || record.toName ? (
        <Text style={[styles.meta, { color: colors.textMuted }]}>Relationship: {[record.relationshipType, record.name, record.toName || "target not established"].filter(Boolean).join(" → ")}{record.relationshipStatus ? ` · ${record.relationshipStatus}` : ""}</Text>
      ) : null}
      {(record.sourceReferences?.length || record.sourceLocators?.length || record.sourceIds?.length) ? (
        <Text style={[styles.meta, { color: colors.textSoft }]}>Technical provenance: {record.sourceReferences?.length ?? 0} reference(s) · {record.sourceLocators?.length ?? 0} locator(s) · {record.sourceIds?.length ?? 0} source ID(s)</Text>
      ) : null}
      <Text style={[styles.meta, { color: colors.textMuted }]}>Review queue: {queueLabel[queue]}</Text>
      <View style={[styles.exposure, { backgroundColor: exposure.allowed ? colors.greenSoft : colors.surface.subtle, borderColor: exposure.allowed ? colors.green : colors.border }]}>
        <Text style={[styles.exposureTitle, CompassFonts.bodyBold, { color: exposure.allowed ? colors.green : colors.text }]}>
          Student exposure: {exposure.allowed ? "allowed" : "blocked"}
        </Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>{exposure.reason}</Text>
      </View>
      {record.evidenceNote ? <Text style={[styles.meta, { color: colors.textMuted }]}>Reviewer note: {record.evidenceNote}</Text> : null}
      {record.sourceUrl ? (
        <ExternalLinkGuard
          audience="admin"
          url={record.sourceUrl}
          label="Open source URL"
          description="This opens the retained evidence source for staff review."
          textStyle={[styles.link, { color: colors.accent }]}
        />
      ) : null}
      {record.linkUrl && record.linkUrl !== record.sourceUrl ? (
        <ExternalLinkGuard
          audience="admin"
          url={record.linkUrl}
          label="Open retained item link"
          description="This opens the retained item-specific link for staff review."
          textStyle={[styles.link, { color: colors.accent }]}
        />
      ) : null}
      {acceptedView ? (
        <Text style={[styles.meta, { color: colors.green }]}>Accepted for student exposure: approved evidence and provenance checks passed.</Text>
      ) : (
        <Text style={[styles.meta, { color: colors.textSoft }]}>Internal review only: this row is not student-backed.</Text>
      )}
      {!acceptedView && onApprove && approval.allowed ? (
        <TouchableOpacity accessibilityRole="button" onPress={() => onApprove(record)} style={[styles.approveButton, { borderColor: colors.accent }]}>
          <Text style={[styles.link, CompassFonts.bodyBold, { color: colors.accent }]}>Approve for student review</Text>
        </TouchableOpacity>
      ) : !acceptedView ? (
        <Text style={[styles.meta, { color: colors.textSoft }]}>Approval unavailable: {approval.reason}</Text>
      ) : null}
    </View>
  );
}

/** Admin evidence ledger for all four guidance levels and relationship rows. */
export function AdminGuidanceEvidencePanel({ records, onApprove }: AdminGuidanceEvidencePanelProps) {
  const { colors } = useTheme();
  const views = partitionAdminGuidanceEvidence(records);
  return (
    <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.title, CompassFonts.bodyBold, { color: colors.text }]}>Evidence review and student-exposure gate</Text>
      <Text style={[styles.description, { color: colors.textMuted }]}>Admins can inspect programme, domain, subgroup, role and relationship evidence here. Student guidance accepts only explicitly approved rows with a retained source URL or locator and source access date. Review-required, no-link, not-established and audit-only rows remain blocked.</Text>
      <Text style={[styles.summary, CompassFonts.bodySemibold, { color: colors.text }]}>{views.accepted.length} accepted for student exposure · {views.internal.length} internal review rows</Text>
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.text }]}>Accepted / student-facing evidence</Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>Only approved rows with stable ownership and traceable provenance appear here.</Text>
        {views.accepted.length ? <StepList items={views.accepted} step={ROWS_AT_ONCE} noun="rows" render={(record) => <EvidenceRow key={`accepted-${record.id}`} record={record} acceptedView />} /> : <Text style={[styles.meta, { color: colors.textMuted }]}>No approved evidence is accepted for student exposure yet.</Text>}
      </View>
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.text }]}>Internal review queue</Text>
        <Text style={[styles.meta, { color: colors.textMuted }]}>Review-required, no-link, not-established, audit-only, unavailable, identity-incomplete and provenance-incomplete rows stay internal and cannot be exposed to students.</Text>
        {views.internal.length ? <StepList items={views.internal} step={ROWS_AT_ONCE} noun="rows" render={(record) => <EvidenceRow key={`internal-${record.id}`} record={record} onApprove={onApprove} />} /> : <Text style={[styles.meta, { color: colors.textMuted }]}>No internal review rows are available.</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.md },
  title: { fontSize: FontSize.md },
  description: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.55 },
  summary: { fontSize: FontSize.xs },
  section: { gap: Spacing.sm },
  sectionTitle: { fontSize: FontSize.sm },
  row: { borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.md, gap: Spacing.sm },
  headingRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  copy: { flex: 1, gap: 3 },
  name: { fontSize: FontSize.sm },
  meta: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.45 },
  sourceGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  sourceField: { minWidth: 150, flex: 1, gap: 3 },
  sourceLabel: { fontSize: FontSize.xs, textTransform: "uppercase", letterSpacing: 0.4 },
  sourceValue: { fontSize: FontSize.xs },
  exposure: { borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.sm, gap: 3 },
  exposureTitle: { fontSize: FontSize.xs },
  link: { fontSize: FontSize.xs, textDecorationLine: "underline" },
  approveButton: { alignSelf: "flex-start", borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
});

export default AdminGuidanceEvidencePanel;
