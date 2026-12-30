/**
 * The Add students tab of a rejected or suspended organisation: why students
 * cannot be added, and the rows entered earlier, which stay where they are.
 * Nothing here writes, so the rows are ready again if the organisation reopens.
 */
import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  CompassFonts,
  FontSize,
  Radius,
  Spacing,
  useTheme,
  webContainer,
} from "@/theme";
import {
  ClosedOrganizationNotice,
  type ClosedStatus,
} from "@/components/admin/ClosedOrganizationNotice";
import { StudentsTabBar } from "@/components/admin/StudentsTabBar";
import { useAuth } from "@/hooks/useAuth";
import { learnerStageLabel } from "@/lib/adminLearnerAudience";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";
import { getAdminProvisioningDrafts } from "@/lib/adminResume";
import { provisioningData } from "@/lib/provisioningData";
import {
  matchSentDrafts,
  provisioningModeFor,
  type ProvisioningMode,
  type StudentsTab,
} from "@/lib/provisioningFlow";
import type { EducatorProfile, ProvisionDraft } from "../../types/institution";
import { AdminShell } from "./AdminShell";

type Kept = { rows: ProvisionDraft[]; allRead: boolean; onDevice: boolean };

export function ClosedAddStudentsScreen({
  status,
  profile,
  routeMode,
  onTabChange,
}: {
  status: ClosedStatus;
  profile: EducatorProfile;
  routeMode: ProvisioningMode;
  onTabChange: (tab: StudentsTab) => void;
}) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [kept, setKept] = useState<Kept | null>(null);
  const userId = user?.id;
  const { organizationId } = profile;
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    void Promise.all([
      getAdminProvisioningDrafts(userId),
      provisioningData.listDrafts(organizationId).catch(() => null),
    ]).then(([typed, onServer]) => {
      if (!active) return;
      // A typed row whose sending had no answer can be on the server as well.
      const sent = matchSentDrafts(typed, onServer ?? []);
      const started = typed.filter(
        (row) =>
          !sent.has(row.id) &&
          Boolean(
            row.fullName?.trim() ||
            row.guardianName?.trim() ||
            row.studentClass,
          ),
      );
      setKept({
        rows: [...started, ...(onServer ?? [])],
        allRead: onServer !== null,
        onDevice: started.length > 0,
      });
    });
    return () => {
      active = false;
    };
  }, [userId, organizationId]);

  const jamb =
    provisioningModeFor(profile.organizationType, routeMode) === "jamb";
  return (
    <AdminShell
      title={jamb ? ADMIN_NAV_LABELS.jambAccounts : ADMIN_NAV_LABELS.students}
      eyebrow={jamb ? "Provider guidance" : "Students & provisioning"}
    >
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <StudentsTabBar tab="add" onSelect={onTabChange} />
        <ScrollView
          contentContainerStyle={[styles.scroll, webContainer as object]}
          showsVerticalScrollIndicator={false}
        >
          <ClosedOrganizationNotice status={status} role={profile.role} />
          {kept && !kept.allRead ? (
            <Text style={[styles.body, { color: colors.textMuted }]}>
              We could not load every row you entered earlier. Nothing was
              removed.
            </Text>
          ) : null}
          {kept?.rows.length ? (
            <View
              testID="kept-rows"
              style={[
                styles.panel,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text
                accessibilityRole="header"
                style={[
                  styles.title,
                  CompassFonts.bodyBold,
                  { color: colors.text },
                ]}
              >
                Not added yet ({kept.rows.length})
              </Text>
              <Text style={[styles.body, { color: colors.textMuted }]}>
                These students have no account. The rows are kept as you left
                them.
                {kept.onDevice
                  ? " Rows typed on this device are removed if you sign out."
                  : ""}
              </Text>
              {kept.rows.map((row) => (
                <Text
                  key={row.id}
                  style={[styles.body, { color: colors.text }]}
                >
                  {[
                    row.fullName?.trim() || "No name yet",
                    row.studentType
                      ? learnerStageLabel(
                          row.studentType,
                          profile.organizationType,
                        )
                      : row.studentClass,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ))}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: Spacing.lg, gap: Spacing.lg },
  panel: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
