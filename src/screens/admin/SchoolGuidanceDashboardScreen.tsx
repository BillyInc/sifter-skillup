/**
 * SchoolGuidanceDashboardScreen — the educator home for secondary schools,
 * tutorial centres and JAMB cafés (spec §6.0 / §6.1; bug §7.10).
 *
 * §7.10: this screen previously rendered hardcoded `CARDS` and `PATHWAY_ROWS`
 * arrays and never called adminData, so every school saw identical static
 * content regardless of its data. Those arrays are gone. Every number now
 * comes out of an adminData {@link DataState} envelope and is branched through
 * <ComingSoonPanel> / <StatCard> — an unpopulated area renders an honest empty
 * state, never an invented figure.
 *
 * §6 boundary — educators get NO national institution leaderboard, NO peer
 * comparison and NO Domain Reach Audit: a secondary school has no programme
 * mix of its own to audit or benchmark. Those surfaces are university-only
 * (§0.6) and are deliberately absent here. Student data is aggregate-only.
 *
 * Sections, per §6.0:
 *   - Header: school name, school type, admin role
 *   - Student counts (aggregate) + domains represented
 *   - Students by stage, from the same response. JS1-JS3 rows only for a
 *     write-role seat in a secondary school, and only when the server sent them
 *   - Guidance signals (one line while there are none) and one line for
 *     job-market data, which has no source yet
 *   - Hand-off to the Knowledge library for programme lookup
 *   - Your students' interests (aggregate, no PII) with a link to the accounts
 */
import React, { useEffect, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useRouter } from "expo-router";
import {
  CompassFonts,
  FontSize,
  Radius,
  Spacing,
  useTheme,
  webContainer,
} from "@/theme";
import { adminData } from "@/lib/adminData";
import { ADMIN_NAV_LABELS, adminNav, type Nav } from "@/lib/adminNav";
import { canManageStudents, seatRoleLabel } from "@/lib/adminSeat";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { useAuth } from "@/hooks/useAuth";
import { canSeeJsStageCounts, withoutJsStageRows } from "@/lib/jsStageIntelligence";
import type { DataState } from "../../types/career";
import type {
  EducatorProfile,
  InstitutionSummary,
  IntelligenceAlert,
  StudentIntelligenceSummary,
} from "../../types/institution";
import { AdminShell } from "./AdminShell";
import { StatCard } from "./StatCard";
import { ComingSoonPanel } from "./ComingSoonPanel";
import { ClosedOrganizationNotice, isClosedOrganization } from "@/components/admin/ClosedOrganizationNotice";
import { AdminWorkbench } from "@/components/admin/AdminWorkbench";
import { StudentStageTable } from "@/components/admin/StudentStageTable";
import { IntelligenceAlerts } from "./IntelligenceAlerts";
import { SMALL_NUMBERS_NOTE, STUDENT_KPI_DEFINITIONS, studentKpis } from "@/lib/kpiDenominators";

/**
 * The payload is the canonical `StudentIntelligenceSummary`. This screen used
 * to read a hand-written shape through an unchecked cast, and four field names
 * did not match what the API sends (provisioned / unclaimedProvisioned /
 * domainName / domainId vs provisionedByYou / unclaimedCodes / label /
 * domainKey), so those figures rendered blank. `domainsRepresented` is not in
 * the payload at all; it stays optional and the card shows "—" until the API
 * supplies it, rather than a number derived from something else.
 */
type LearnerIntelligenceView = Partial<StudentIntelligenceSummary> & {
  domainsRepresented?: number;
};

function loadingState<T>(): DataState<T> {
  return { status: "pending", data: null };
}

function view<T>(data: unknown): T {
  return (data ?? {}) as T;
}

const fmtInt = (n?: number) => (n == null ? "—" : n.toLocaleString());
const fmtPct = (n?: number) => (n == null ? "—" : `${Math.round(n)}%`);

export function SchoolGuidanceDashboardScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { user } = useAuth();

  const [profile, setProfile] = useState<EducatorProfile | null>(null);
  const [summary, setSummary] =
    useState<DataState<InstitutionSummary>>(loadingState);
  const [alerts, setAlerts] =
    useState<DataState<IntelligenceAlert[]>>(loadingState);
  const [students, setLearners] =
    useState<DataState<StudentIntelligenceSummary>>(loadingState);

  useEffect(() => {
    let active = true;
    getEducatorProfile(user?.id).then((p) => {
      if (active) setProfile(p);
    }).catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Aggregate reads only — educators never receive individual student rows.
  useEffect(() => {
    let active = true;
    (async () => {
      const [s, a, li] = await Promise.all([
        adminData.getInstitutionSummary(),
        adminData.getIntelligenceAlerts(),
        adminData.getStudentIntelligenceSummary(),
      ]);
      if (!active) return;
      setSummary(s);
      setAlerts(a);
      setLearners(li);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Same rule as the admin nav and Session mode: the organisation type counts
  // even when an older saved profile lacks the session-only flag.
  const providerOnly =
    profile?.providerSessionOnly === true ||
    profile?.organizationType === "tutorial_centre" ||
    profile?.organizationType === "jamb_cafe";
  // NOT "General dashboard". An advisory organisation's home is Explore (see
  // adminHomeForProfile) — this is one view among several, and calling it a
  // general dashboard is what made it read as a second, worse copy of the
  // catalogue. It is the cohort: who your students are, in aggregate.
  // The heading is the Home nav label (the row that opens this page), so the
  // row and the page cannot disagree; the content below says what the page is.
  const title = ADMIN_NAV_LABELS.home;
  const orgName =
    (summary.status === "real" ? summary.data?.institutionName : null) ||
    profile?.organizationName ||
    "Your organisation";

  // The summary was read for this visit; the profile may be from sign-in.
  const status = (summary.status === "real" ? summary.data?.verificationStatus : null) ?? profile?.verificationStatus;
  const closedStatus = canManageStudents(profile) && isClosedOrganization(status) ? status : null;

  const learnerState: DataState<StudentIntelligenceSummary> = students;

  // Stage counts come from the response already loaded above. The confirmed
  // profile can only hide JS rows, never add them: the table also
  // needs the server to have returned one.
  const showJsStages = !providerOnly && canSeeJsStageCounts(profile);
  const stageRows =
    students.status === "real" && (students.data?.totalAffiliated ?? 0) > 0
      ? (students.data?.stageCounts ?? [])
      : [];
  const hasStageRows =
    (showJsStages ? stageRows : withoutJsStageRows(stageRows)).length > 0;

  // No signals to show is one line, not a panel. Errors keep the full state.
  const alertsLine =
    alerts.status === "pending"
      ? "Checking for guidance signals."
      : alerts.status === "coming_soon"
        ? "Guidance signals are not available yet."
        : alerts.status === "real" && !alerts.data?.length
          ? "No guidance signals right now."
          : null;

  return (
    <AdminShell title={title} eyebrow={orgName}>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header: school name · school type · role ── */}
        <View style={styles.header}>
          <Text
            style={[
              styles.headerTitle,
              CompassFonts.displayBold,
              { color: colors.text },
            ]}
            numberOfLines={2}
          >
            {orgName}
          </Text>
          <Text
            style={[
              styles.headerMeta,
              CompassFonts.bodySemibold,
              { color: colors.textMuted },
            ]}
          >
            {[
              profile?.organizationType?.replace(/_/g, " "),
              profile?.role ? `${canManageStudents(profile) ? "Admin" : "Your role"}: ${seatRoleLabel(profile.role)}` : null,
            ]
              .filter(Boolean)
              .join("  ·  ")}
          </Text>
          <Text style={[styles.lede, { color: colors.textMuted }]}>
            Who your students are, taken together. You never see an individual
            student&apos;s choices unless they explicitly link their account.
          </Text>
        </View>

        {closedStatus ? <ClosedOrganizationNotice status={closedStatus} role={profile?.role} /> : null}

        {/* ── Aggregate student stats ── */}
        <View style={styles.guidanceActions}>
          {canManageStudents(profile) && !closedStatus ? <TouchableOpacity
            onPress={() =>
              providerOnly
                ? adminNav.jambAccounts(router as Nav)
                : adminNav.students(router as Nav)
            }
            accessibilityRole="button"
            style={[styles.guidanceAction, { borderColor: colors.border }]}
          >
            <Text style={[styles.guidanceActionTitle, { color: colors.text }, CompassFonts.bodySemibold]}>
              Create student accounts
            </Text>
            <Text style={[styles.guidanceActionBody, { color: colors.textMuted }]}>
              {providerOnly
                ? "Add O-level and UTME students and print claim cards."
                : "Add students and print claim cards."}
            </Text>
          </TouchableOpacity> : null}
          <TouchableOpacity
            onPress={() =>
              providerOnly
                ? adminNav.session(router as Nav)
                : adminNav.guidanceStart(router as Nav)
            }
            accessibilityRole="button"
            style={[styles.guidanceAction, { borderColor: colors.border }]}
          >
            <Text style={[styles.guidanceActionTitle, { color: colors.text }, CompassFonts.bodySemibold]}>
              Skip to guidance
            </Text>
            <Text style={[styles.guidanceActionBody, { color: colors.textMuted }]}>
                Choose a target and journey before opening the catalogue.
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.stats}>
          <StatCard
            icon="👥"
            label="Students"
            state={learnerState}
            select={(d) => fmtInt(view<LearnerIntelligenceView>(d).totalAffiliated)}
            selectDelta={(d) => {
              const v = view<LearnerIntelligenceView>(d);
              return v.selfSignedUp != null || v.provisionedByYou != null
                ? `${fmtInt(v.selfSignedUp)} self · ${fmtInt(v.provisionedByYou)} you added`
                : undefined;
            }}
            deltaPositive={() => true}
          />
          <StatCard
            icon="🎟️"
            label="Unclaimed codes"
            state={learnerState}
            definition={STUDENT_KPI_DEFINITIONS.unclaimedCodes}
            select={(d) =>
              fmtInt(view<LearnerIntelligenceView>(d).unclaimedCodes)
            }
          />
          <StatCard
            icon="✅"
            label="Claimed accounts"
            state={learnerState}
            definition={STUDENT_KPI_DEFINITIONS.claimed}
            select={(d) => studentKpis(view<LearnerIntelligenceView>(d)).claimed.value}
            selectDelta={(d) => studentKpis(view<LearnerIntelligenceView>(d)).claimed.detail}
            deltaPositive={() => false}
          />
          <StatCard
            icon="🔑"
            label="Signed in recently"
            state={learnerState}
            definition={STUDENT_KPI_DEFINITIONS.signedIn}
            select={(d) => studentKpis(view<LearnerIntelligenceView>(d)).signedIn.value}
            selectDelta={(d) => studentKpis(view<LearnerIntelligenceView>(d)).signedIn.detail}
            deltaPositive={() => false}
          />
          <StatCard
            icon="🧭"
            label="Domains represented"
            state={learnerState}
            select={(d) =>
              fmtInt(view<LearnerIntelligenceView>(d).domainsRepresented)
            }
          />
        </View>

        {/* ── Students by stage (counts only) ── */}
        {hasStageRows ? (
          <View
            testID="home-stage-counts"
            style={[
              styles.panel,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <Text
              style={[
                styles.sectionTitle,
                CompassFonts.displayBold,
                { color: colors.text },
              ]}
            >
              Students by stage
            </Text>
            <StudentStageTable rows={stageRows} showJsStages={showJsStages} />
          </View>
        ) : null}

        {/* ── Workbench: what needs attention, and where to pick up ── */}
        <AdminWorkbench students={students} providerOnly={providerOnly} wide={wide} />

        {/* ── Signals: a section only when there is something to read ── */}
        <View style={styles.section}>
          {alertsLine ? (
            <Text style={[styles.panelNote, { color: colors.textMuted }]}>
              {alertsLine}
            </Text>
          ) : (
            <>
              <Text
                style={[
                  styles.sectionTitle,
                  CompassFonts.displayBold,
                  { color: colors.text },
                ]}
              >
                Guidance signals
              </Text>
              <IntelligenceAlerts state={alerts} />
            </>
          )}
          <Text style={[styles.panelNote, { color: colors.textMuted }]}>
            Job-market data is not available yet.
          </Text>
        </View>

        {/* ── Lookup hand-off ── */}
        <Panel
          title="Advising a student?"
          linkLabel={`Open ${ADMIN_NAV_LABELS.knowledgeLibrary}`}
          onPress={() => adminNav.explore(router as Nav)}
        >
          <Text style={[styles.panelNote, { color: colors.textMuted }]}>
            Look up programmes, universities and entry requirements in the{" "}
            {ADMIN_NAV_LABELS.knowledgeLibrary}.
          </Text>
        </Panel>

        {/* ── Students' interests (aggregate, no PII) ── */}
        <Panel
          title="Your students' interests"
          linkLabel={`Open ${providerOnly ? ADMIN_NAV_LABELS.jambAccounts : ADMIN_NAV_LABELS.students}`}
          onPress={() =>
            providerOnly
              ? adminNav.jambAccounts(router as Nav)
              : adminNav.students(router as Nav)
          }
        >
          <Text style={[styles.panelNote, { color: colors.textMuted }]}>
            Totals only. {SMALL_NUMBERS_NOTE} This does not show which student
            chose which field.
          </Text>
          <ComingSoonPanel
            state={learnerState}
            emptyTitle="No student interests to show"
            emptyBody="There are no student totals to show right now."
          >
            {(data) => {
              const v = view<LearnerIntelligenceView>(data);
              const top = (v.topDomains ?? []).filter((d) => d.label);
              if (!top.length) {
                return (
                  <Text style={[styles.panelNote, { color: colors.textMuted }]}>
                    There is no field mix to show.
                  </Text>
                );
              }
              return (
                <View style={styles.list}>
                  {top.slice(0, 5).map((d, i) => (
                    <View
                      key={d.domainKey ?? `${d.label}-${i}`}
                      style={[
                        styles.interestRow,
                        { borderTopColor: colors.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.interestName,
                          CompassFonts.bodySemibold,
                          { color: colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {d.label}
                      </Text>
                      <Text
                        style={[
                          styles.interestPct,
                          CompassFonts.data,
                          { color: colors.textSoft },
                        ]}
                      >
                        {fmtPct(d.pct)}
                      </Text>
                    </View>
                  ))}
                </View>
              );
            }}
          </ComingSoonPanel>
        </Panel>

        <Text style={[styles.footNote, { color: colors.textMuted }]}>
          {providerOnly
            ? `Accounts you create are kept in ${ADMIN_NAV_LABELS.jambAccounts}. Use ${ADMIN_NAV_LABELS.sessions} to advise someone without an account.`
            : "Secondary schools do not have a programme mix to audit. Use guidance and peer context to support student decisions."}
        </Text>
      </ScrollView>
    </AdminShell>
  );
}

function Panel({
  title,
  linkLabel,
  onPress,
  children,
}: {
  title: string;
  linkLabel: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          styles.sectionTitle,
          CompassFonts.displayBold,
          { color: colors.text },
        ]}
      >
        {title}
      </Text>
      {children}
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel={`${linkLabel}: ${title}`}
        style={styles.link}
      >
        <Text
          style={[
            styles.linkText,
            CompassFonts.bodySemibold,
            { color: colors.accent },
          ]}
        >
          {linkLabel} →
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default SchoolGuidanceDashboardScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xl,
    flexGrow: 1,
  },
  header: { gap: Spacing.xs },
  headerTitle: { fontSize: FontSize.xxl },
  headerMeta: { fontSize: FontSize.xs, textTransform: "uppercase" },
  lede: {
    maxWidth: 760,
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
  },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  guidanceActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  guidanceAction: {
    flex: 1,
    minWidth: 220,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  guidanceActionTitle: { fontSize: FontSize.sm },
  guidanceActionBody: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: FontSize.lg },
  panel: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  panelNote: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  step: {
    flexDirection: "row",
    gap: Spacing.md,
    alignItems: "flex-start",
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.sm,
  },
  stepIndex: { fontSize: FontSize.sm, letterSpacing: 0, minWidth: 16 },
  stepBody: { flex: 1, fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  list: { gap: 0 },
  interestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.sm,
  },
  interestName: { flex: 1, fontSize: FontSize.sm },
  interestDelta: { fontSize: FontSize.xs },
  interestPct: { fontSize: FontSize.sm, letterSpacing: 0 },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingTop: Spacing.xs },
  linkText: { fontSize: FontSize.sm },
  footNote: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.6 },
});
