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
 * In order: what can I do now (find a student by name; the session choices for
 * a centre; three steps for a school with no students yet), what needs
 * attention, what was I last doing, and the numbers last, closed at first.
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
import { ADMIN_NAV_LABELS, LEARNER_INTEREST_ROLES, adminNav, type Nav } from "@/lib/adminNav";
import { canGuideStudents, canManageStudents } from "@/lib/adminSeat";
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
import { FindStudent } from "@/components/admin/FindStudent";
import { FirstSteps } from "@/components/admin/FirstSteps";
import { MoreBelow } from "@/components/admin/MoreBelow";
import { SessionDoors, SessionQuestion } from "@/components/admin/SessionDoors";
import { SifterButton } from "@/components/ui";
import { AdminWorkbench } from "@/components/admin/AdminWorkbench";
import { StudentStageTable } from "@/components/admin/StudentStageTable";
import { IntelligenceAlerts } from "./IntelligenceAlerts";
import { SMALL_NUMBERS_NOTE, STUDENT_KPI_DEFINITIONS, studentKpis } from "@/lib/kpiDenominators";

/**
 * The payload is the canonical `StudentIntelligenceSummary`. This screen used
 * to read a hand-written shape through an unchecked cast, and four field names
 * did not match what the API sends (provisioned / unclaimedProvisioned /
 * domainName / domainId vs provisionedByYou / unclaimedCodes / label /
 * domainKey), so those figures rendered blank.
 */
type LearnerIntelligenceView = Partial<StudentIntelligenceSummary>;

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
  const [profileRead, setProfileRead] = useState(false);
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
    }).catch(() => undefined).finally(() => { if (active) setProfileRead(true); });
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

  const showSignals = alerts.status === "error" || (alerts.status === "real" && Boolean(alerts.data?.length));

  const canAdd = canManageStudents(profile) && !closedStatus;
  const addStudents = () => (providerOnly ? adminNav.jambAccounts(router as Nav) : adminNav.students(router as Nav));
  /** A school with no students yet sees what to do first instead of an empty search. */
  const starting = canAdd && !providerOnly && students.status === "real" && !students.data?.totalAffiliated && !students.data?.provisionedByYou;

  return (
    <AdminShell title={title} eyebrow={orgName} hideSearch>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
        showsVerticalScrollIndicator={false}
      >
        {closedStatus ? <ClosedOrganizationNotice status={closedStatus} role={profile?.role} /> : null}

        {/* ── What can I do now ── */}
        {!profileRead || (canAdd && !providerOnly && students.status === "pending") ? (
          <Text style={[styles.panelNote, { color: colors.textMuted }]}>Loading your page.</Text>
        ) : starting ? (
          <FirstSteps verified={status === "verified"} onVerify={() => adminNav.verify(router as Nav)} onAddStudents={addStudents} />
        ) : providerOnly ? (
          <>
            <SessionQuestion />
            <SessionDoors organizationType={profile?.organizationType} entryPath="/(admin)/guidance" />
          </>
        ) : canGuideStudents(profile) ? (
          <FindStudent adminId={user?.id} onWithoutName={() => adminNav.guidanceStart(router as Nav)} />
        ) : (
          <SifterButton label="Help a student" onPress={() => adminNav.guidanceStart(router as Nav)} variant="ghost" color={colors.accentRole.action} size="lg" />
        )}
        {canAdd && profileRead && !starting ? (
          <SifterButton label="Add students" onPress={addStudents} variant="ghost" color={colors.accentRole.action} size="lg" />
        ) : null}

        {/* ── What needs attention, and what was I last doing ── */}
        <AdminWorkbench students={students} providerOnly={providerOnly} wide={wide} />

        {/* ── Signals: only when there is something to read ── */}
        {showSignals ? (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>Guidance signals</Text>
            <IntelligenceAlerts state={alerts} />
          </View>
        ) : null}

        {/* ── Numbers last ── */}
        {starting ? null : <MoreBelow label="See the numbers">
        <Text style={[styles.panelNote, { color: colors.textMuted }]}>
          Totals only. {SMALL_NUMBERS_NOTE}
        </Text>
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

        {/* ── Students' interests (aggregate, no PII) ── */}
        <Panel
          title="Fields your students chose"
          linkLabel={profile?.role && LEARNER_INTEREST_ROLES.includes(profile.role) ? "See what students want to explore" : undefined}
          onPress={() => adminNav.learningInterest(router as Nav)}
        >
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
                    {v.belowThreshold ? "Not shown for fewer than 5 linked students." : "No fields to show yet."}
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
        </MoreBelow>}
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
  linkLabel?: string;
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
      {linkLabel ? <TouchableOpacity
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
      </TouchableOpacity> : null}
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
  stats: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  section: { gap: Spacing.md },
  sectionTitle: { fontSize: FontSize.lg },
  panel: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  panelNote: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  list: { gap: 0 },
  interestRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.sm,
  },
  interestName: { flex: 1, fontSize: FontSize.sm },
  interestPct: { fontSize: FontSize.sm, letterSpacing: 0 },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingTop: Spacing.xs },
  linkText: { fontSize: FontSize.sm },
});
