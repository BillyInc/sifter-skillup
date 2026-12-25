/**
 * StudentProvisioningScreen — replaces the locked roster with the real,
 * consent-aware student area for verified institutions.
 *
 * Two tabs:
 *   - Roster: the individually-visible students (provisioned-unclaimed OR
 *     consented), plus the honest counts — "142 affiliated · 118 aggregate-only
 *     · 24 shared with you". The visibility rule is enforced server-side; this
 *     screen only renders what it's given.
 *   - Add students: the assisted-import funnel — upload photos of an attendance
 *     / result sheet (vision pre-fill) or add rows manually → correct in the
 *     review grid → select → generate accounts → print/share login cards.
 *
 * Privacy: uploaded images are sent for transient extraction and never stored;
 * the grid never carries academic data.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Modal,
} from "react-native";
import { ClosedOrganizationNotice, type ClosedStatus } from "@/components/admin/ClosedOrganizationNotice";
import { StudentsTabBar } from "@/components/admin/StudentsTabBar";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { useRouter } from "expo-router";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  Shadow,
  webContainer,
} from "@/theme";
import { AdminShell } from "./AdminShell";
import LocalLegalNotice from "@/components/LocalLegalNotice";
import { canSeeJsStageCounts } from "@/lib/jsStageIntelligence";
import { featureFlags } from "@/lib/featureFlags";
import { canGuideStudents, canManageStudents } from "@/lib/adminSeat";
import { getEducatorProfile } from "@/lib/educatorProfile";
import {
  getAdminProvisioningDrafts,
  saveAdminProvisioningDrafts,
  saveAdminTask,
} from "@/lib/adminResume";
import { forgetSentDrafts, inTurnWithOtherTabs, noteSentDrafts, readSentDrafts } from "@/lib/sentDrafts";
import { useAuth } from "@/hooks/useAuth";
import { learnerStageLabel } from "@/lib/adminLearnerAudience";
import {
  canGuideStage,
  classLabelForStage,
  isJsClassLabel,
  isJsStage,
  isStageAllowedForOrg,
  provisioningStageOptions,
  rosterRowsForOrganization,
  sanitizeDraftForOrg,
  stageNeedsStream,
} from "@/lib/provisioningStages";
import { RosterFilterBar } from "@/components/admin/RosterFilters";
import { RosterBatchWorkspace } from "@/components/admin/RosterBatchWorkspace";
import { SessionChangedAlert } from "@/components/careerIntelligence/SessionChangedAlert";
import { SessionChangedError, checkedWriteHeaders, FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { isSessionChangedMessage } from "@/lib/sessionChangedNotice";
import { describeBatchRemovalError, describeRemovalResult, displayOrder, selectionInView, selectionPresentIn, summariseSelection, withoutIds } from "@/lib/rosterSelection";
import {
  EMPTY_ROSTER_FILTERS,
  applyRosterFilters,
  buildRosterFilterGroups,
  getRememberedRosterFilters,
  rememberRosterFilters,
  sanitizeRosterFilters,
  type RosterFilters,
} from "@/lib/rosterFilters";
import { savedGuidancePathLabel } from "@/lib/adminGuidanceResume";
import {
  adoptSentDrafts,
  clearSent,
  isDraftTicked,
  isLocalDraftId,
  markSent,
  matchSentDrafts,
  moveTicks,
  newLocalDraftId,
  provisioningDraftsNeedTicks,
  provisioningModeFor,
  selectedProvisioningDraftIds,
} from "@/lib/provisioningFlow";
import { CANNOT_REACH, isNetworkFailure } from "@/lib/networkFailure";
import { SpacePressable, a11yState, radioGroupKeys, webNoTabStop } from "@/components/onboarding/a11y";
import { SelectCheckbox } from "@/components/admin/SelectCheckbox";
import {
  provisioningData,
  type DraftImage,
} from "@/lib/provisioningData";
import type {
  OrgRole,
  ProvisionDraft,
  GeneratedStudent,
  ProvisioningMergeCandidate,
  ProvisioningStream,
  ProvisioningStudentType,
  RosterSummary,
} from "../../types/institution";

type Tab = "roster" | "add";
type AddStage = "import" | "review" | "done";
type MergeAction = "confirm" | "dismiss";

const STREAMS: { value: ProvisioningStream; label: string }[] = [
  { value: "science", label: "Science" },
  { value: "art", label: "Art" },
  { value: "commercial", label: "Commercial" },
];

// Stage options (JS1-JS3 for secondary schools only; O-level/UTME for tutorial
// centres and JAMB cafes) come from src/lib/provisioningStages.ts, keyed on the
// confirmed organisation type. The server enforces the same rule.

function streamLabel(stream?: ProvisioningStream | null) {
  return STREAMS.find((s) => s.value === stream)?.label ?? "";
}

/** A row someone has started: a new entry or upload must not remove it unasked. */
function isStartedDraft(draft: ProvisionDraft) {
  return Boolean((draft.fullName ?? "").trim() || (draft.guardianName ?? "").trim() || draft.studentClass);
}

/** Rows typed here, then the server's drafts. A row whose sending had no answer takes the server's id. */
function withServerDrafts(typed: ProvisionDraft[], onServer: ProvisionDraft[]): ProvisionDraft[] {
  const pairs = matchSentDrafts(typed, onServer);
  const taken = new Set([...pairs.values()].map((draft) => draft.id));
  return [...adoptSentDrafts(typed, pairs), ...onServer.filter((draft) => !taken.has(draft.id))];
}

/** What to say when a request failed: the server's own reason, never the browser's words. */
function failureText(error: unknown, fallback: string): string {
  return isNetworkFailure(error) ? CANNOT_REACH : (error as Error)?.message || fallback;
}

const errorStatus = (error: unknown) => (error as { status?: number } | null)?.status ?? 0;

/** Runs a card or report action. Returns what to tell the person when it fails. */
async function documentFailure(
  what: string,
  run: (onRefused: (reason: string) => void) => Promise<boolean>,
): Promise<string | null> {
  let reason: string | null = null;
  const done = await run((r) => { reason = r; }).catch(() => false);
  return done ? null : reason ?? `The ${what} could not be opened. Check your connection and try again.`;
}

/** A row for a JS student: the stage chosen, or the class read from the list until one is. */
function isJsDraft(draft: ProvisionDraft) {
  return draft.studentType ? isJsStage(draft.studentType) : isJsClassLabel(draft.studentClass);
}

function makeLocalDraft(
  studentType: ProvisioningStudentType | null,
): ProvisionDraft {
  return {
    id: newLocalDraftId(),
    fullName: "",
    studentClass: null,
    stream: null,
    studentType,
    needsReview: true,
    guardianConsent: false,
    guardianName: null,
    status: "draft",
  };
}

export function StudentProvisioningScreen({
  initialMode = "school",
  initialTab = "add",
  onTabChange,
  closed,
  role,
  onRefused,
}: {
  initialMode?: "school" | "jamb";
  initialTab?: Tab;
  /** The organisation cannot add students now. The open form keeps its rows and says why. */
  closed?: ClosedStatus;
  role?: OrgRole | null;
  /** The server refused to add students, so the status may have changed. */
  onRefused?: () => void;
  /** Lets a route mirror the visible tab into its URL. */
  onTabChange?: (tab: Tab) => void;
}) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>(initialTab);
  // Follow the route when it changes (link, Back/Forward, edited URL).
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  const [organizationType, setOrganizationType] = useState<string | null>(null);
  const [organizationId, setOrganizationId] = useState<string | undefined>();
  const [canManage, setCanManage] = useState(true);
  const [canGuide, setCanGuide] = useState(true);
  const [canUseJs, setCanUseJs] = useState(false);
  const [organizationContextReady, setOrganizationContextReady] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setOrganizationContextReady(false);
    getEducatorProfile(user?.id).then((profile) => {
      if (active) {
        setOrganizationType(profile?.organizationType ?? null);
        setOrganizationId(profile?.organizationId ?? undefined);
        setCanManage(canManageStudents(profile));
        setCanGuide(canGuideStudents(profile));
        setCanUseJs(canSeeJsStageCounts(profile));
      }
    }).catch(() => { if (active) setOrganizationType(null); }).finally(() => { if (active) setOrganizationContextReady(true); });
    return () => { active = false; };
  }, [user?.id, attempt]);

  // The URL mode is only a navigation hint. The confirmed organisation type is
  // authoritative, so a provider cannot widen itself into school stages.
  const effectiveMode = provisioningModeFor(organizationType, initialMode);
  const isUniversity = organizationType === "university";

  return (
    <AdminShell title={effectiveMode === "jamb" ? ADMIN_NAV_LABELS.jambAccounts : ADMIN_NAV_LABELS.students} eyebrow={effectiveMode === "jamb" ? "Provider guidance" : "Students & provisioning"}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        {!organizationContextReady ? (
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: Spacing.sm }}>
            <ActivityIndicator color={colors.accentRole.action} />
            <Text style={[styles.cardHint, { color: colors.textMuted }]}>Loading your organisation’s account options…</Text>
          </View>
        ) : null}
        {organizationContextReady && isUniversity ? (
          <View style={{ padding: Spacing.xl, gap: Spacing.sm }}>
            <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>Student accounts are not created here</Text>
            <Text style={[styles.lede, { color: colors.textMuted }]}>University administrators use programme and curriculum intelligence. Student account provisioning is available to secondary schools and JAMB guidance providers only.</Text>
          </View>
        ) : null}
        {organizationContextReady && !organizationType ? (
          <View style={{ padding: Spacing.xl, gap: Spacing.sm, alignItems: "flex-start" }} accessibilityRole="alert">
            <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>We could not confirm your organisation</Text>
            <Text style={[styles.lede, { color: colors.textMuted }]}>The student stages you can use depend on it. Try again.</Text>
            <SecondaryButton label="Try again" onPress={() => setAttempt((value) => value + 1)} />
          </View>
        ) : null}
        {organizationContextReady && organizationType && !isUniversity ? <>
        {/* Tab switch */}
        {canManage ? <StudentsTabBar tab={tab} onSelect={(t) => { setTab(t); onTabChange?.(t); }} /> : null}
        {tab === "roster" || !canManage ? <RosterTab organizationType={organizationType} canManage={canManage} canGuide={canGuide} /> : <AddStudentsTab initialMode={effectiveMode} organizationType={organizationType} canUseJs={canUseJs} organizationId={organizationId} organizationContextReady={organizationContextReady} closed={closed} role={role} onRefused={onRefused} />}
        </> : null}
      </View>
    </AdminShell>
  );
}

export default StudentProvisioningScreen;

// ─────────────────────────────────────────────────────────────
// Roster tab
// ─────────────────────────────────────────────────────────────

function RosterTab({ organizationType, canManage, canGuide }: { organizationType?: string | null; canManage: boolean; canGuide: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  const providerOrg = organizationType === "tutorial_centre" || organizationType === "jamb_cafe";
  // Tutorial centres have no class: show their O-level / UTME starting point.
  const stageText = (s: { studentClass?: string | null; studentType?: string | null }) =>
    s.studentClass ||
    ((providerOrg || isJsStage(s.studentType)) && s.studentType ? learnerStageLabel(s.studentType, organizationType) : null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<RosterSummary | null>(null);
  const [mergeCandidates, setMergeCandidates] = useState<ProvisioningMergeCandidate[]>([]);
  const [actioningCandidate, setActioningCandidate] = useState<string | null>(null);
  const { user } = useAuth();
  // Selected student ids, in memory only (never in the URL or device storage).
  // Always read through selectionInView so a filtered-out or removed row can
  // never be acted on.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  // A ref, not state: two taps in the same frame must not both reach the server.
  const deleteInFlight = useRef(false);
  const [removalNotice, setRemovalNotice] = useState<string | null>(null);
  // Focus: the Remove trigger is restored when the dialog closes, Cancel (the
  // safe choice) gets initial focus, and the result notice is focused after the
  // list reloads (the trigger is gone once its selection is). Web only; native
  // screen readers move focus themselves.
  const removeTriggerRef = useRef<View>(null);
  const cancelRef = useRef<View>(null);
  const noticeRef = useRef<View>(null);
  // Pending focus timers, cleared on unmount so none outlives the screen.
  const focusTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const focusSoon = (ref: React.RefObject<View | null>, delayMs = 50) => {
    if (Platform.OS !== "web") return;
    const id = setTimeout(() => {
      focusTimers.current.delete(id);
      (ref.current as unknown as { focus?: () => void } | null)?.focus?.();
    }, delayMs);
    focusTimers.current.add(id);
  };
  useEffect(() => {
    const timers = focusTimers.current;
    return () => {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
    };
  }, []);
  const [consentRequestBusy, setConsentRequestBusy] = useState(false);
  const [consentRequestMessage, setConsentRequestMessage] = useState<string | null>(null);
  // Filter choice is remembered for the session so opening a student and coming
  // back does not lose it.
  const [rosterFilters, setRosterFilters] = useState<RosterFilters>(() => getRememberedRosterFilters());

  // The server never sends a JS-stage row to a non-secondary organisation; this
  // is the matching client-side guard (defence in depth, never the only one).
  const scopeRoster = useCallback(
    (r: RosterSummary): RosterSummary => ({ ...r, students: rosterRowsForOrganization(r.students, organizationType) }),
    [organizationType],
  );

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    Promise.all([
      provisioningData.getRoster(),
      provisioningData.listMergeCandidates().catch(() => [] as ProvisioningMergeCandidate[]),
    ])
      .then(([r, candidates]) => {
        setData(scopeRoster(r));
        setMergeCandidates(candidates.filter((c) => c.status !== "confirmed" && c.status !== "dismissed"));
      })
      .catch((e) => setError(e?.message ?? "Could not load students."))
      .finally(() => setLoading(false));
  }, [scopeRoster]);

  useEffect(() => load(), [load]);

  // A fresh roster is the truth: selected ids that are no longer in it (removed
  // elsewhere, or by a request whose outcome was unknown) leave the selection.
  useEffect(() => {
    if (!data) return;
    setSelectedIds((current) => {
      const next = selectionPresentIn(current, data.students);
      return next.length === current.length ? current : next;
    });
  }, [data]);

  useEffect(() => {
    if (deleteConfirmOpen) focusSoon(cancelRef);
  }, [deleteConfirmOpen]);

  useEffect(() => {
    // After the dialog's fade-out: the modal's focus trap hands focus back to the
    // trigger about 250ms after it closes and would otherwise take it from here.
    if (removalNotice && !loading) focusSoon(noticeRef, 400);
  }, [removalNotice, loading]);

  const closeDialog = () => {
    if (deleteBusy) return;
    setDeleteConfirmOpen(false);
    focusSoon(removeTriggerRef);
  };
  const changeSelection = (next: string[]) => {
    setRemovalNotice(null);
    setSelectedIds(next);
  };

  const resolveMergeCandidate = useCallback(
    async (candidateId: string, action: MergeAction) => {
      setActioningCandidate(`${action}:${candidateId}`);
      try {
        if (action === "confirm") {
          await provisioningData.confirmMergeCandidate(candidateId);
        } else {
          await provisioningData.dismissMergeCandidate(candidateId);
        }
        const [r, candidates] = await Promise.all([
          provisioningData.getRoster(),
          provisioningData.listMergeCandidates().catch(() => [] as ProvisioningMergeCandidate[]),
        ]);
        setData(scopeRoster(r));
        setMergeCandidates(candidates.filter((c) => c.status !== "confirmed" && c.status !== "dismissed"));
      } catch (e) {
        setError((e as Error)?.message ?? "Could not update that merge candidate.");
      } finally {
        setActioningCandidate(null);
      }
    },
    [scopeRoster],
  );

  const deletableStudents = summaryStudents(data);
  const removeSelected = async (ids: string[]) => {
    if (!ids.length || deleteInFlight.current) return;
    deleteInFlight.current = true;
    setDeleteBusy(true);
    setError(null);
    setRemovalNotice(null);
    try {
      // Evaluated here, not inside the client: the guard must throw before any
      // request is sent when the stored session now belongs to someone else.
      const headers = await checkedWriteHeaders(user?.id);
      const deleted = await provisioningData.deleteStudents(ids, headers);
      // Only the removed ids leave the selection; accounts deferred by the batch
      // cap stay selected for the next run.
      if (deleted === ids.length) setSelectedIds((current) => withoutIds(current, ids));
      setDeleteConfirmOpen(false);
      setRemovalNotice(describeRemovalResult(deleted, ids.length).message);
      load();
    } catch (e) {
      setDeleteConfirmOpen(false);
      if (e instanceof SessionChangedError) {
        setRemovalNotice(FINISH_ERROR_SESSION_CHANGED);
      } else {
        const outcome = describeBatchRemovalError(e);
        setRemovalNotice(outcome.message);
        if (outcome.refresh) load();
      }
    } finally {
      deleteInFlight.current = false;
      setDeleteBusy(false);
    }
  };

  const requestConsent = async () => {
    if (consentRequestBusy) return;
    setConsentRequestBusy(true);
    setConsentRequestMessage(null);
    try {
      const result = await provisioningData.requestConsent("progress");
      setConsentRequestMessage(
        result.queued
          ? `Consent request sent to ${result.queued} claimed student${result.queued === 1 ? "" : "s"}. They decide what to share.`
          : "There are no new claimed students to contact. Existing sharing stays unchanged.",
      );
    } catch (e) {
      setConsentRequestMessage((e as Error)?.message ?? "Could not send consent requests.");
    } finally {
      setConsentRequestBusy(false);
    }
  };

  // Opens in a new tab; a failure is said in the same focused notice as a removal.
  const showDocument = (what: string, run: Parameters<typeof documentFailure>[1]) => {
    setRemovalNotice(null);
    void documentFailure(what, run).then((failure) => { if (failure) setRemovalNotice(failure); });
  };

  const noticeNode = (removalNotice ? (
        <View
          ref={noticeRef}
          style={styles.noticeRow}
          {...(Platform.OS === "web" ? ({ tabIndex: -1 } as object) : null)}
        >
          <View style={{ flex: 1, minWidth: 200 }}>
            {isSessionChangedMessage(removalNotice) ? (
              <SessionChangedAlert message={removalNotice} />
            ) : (
              <Text
                testID="roster-removal-notice"
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                style={[styles.privacyNote, { color: colors.text }]}
              >
                {removalNotice}
              </Text>
            )}
          </View>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Dismiss message"
            onPress={() => setRemovalNotice(null)}
            style={[styles.miniBtn, { borderColor: colors.border, minHeight: 44 }]}
          >
            <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      ) : null);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.text} />
      </View>
    );
  }
  if (error) {
    return (
      <View style={styles.center}>
        {/* The outcome of a removal must survive a failed refresh. */}
        {noticeNode}
        <Text style={[styles.emptyBody, { color: colors.textMuted }]}>{error}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Try again"
          onPress={load}
          style={[styles.miniBtn, { borderColor: colors.border, minHeight: 44, marginTop: Spacing.sm }]}
        >
          <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const summary = data ?? {
    students: [],
    totalAffiliated: 0,
    aggregateOnly: 0,
    sharedWithYou: 0,
  };

  // Filters only narrow the rows already loaded; a choice that no longer exists
  // (e.g. after a delete) falls back to "All" without touching stored state.
  const filterGroups = buildRosterFilterGroups(summary.students, rosterFilters, stageText);
  const activeFilters = sanitizeRosterFilters(rosterFilters, filterGroups);
  const shownStudents = applyRosterFilters(summary.students, activeFilters, stageText);
  // The selection is whatever is still on screen: a filter change or a reload
  // silently drops rows that are no longer visible.
  // One display-ordered, de-duplicated list drives both what is rendered and
  // which accounts a capped removal takes first.
  const displayedStudents = displayOrder(shownStudents, stageText);
  // Filter changes and reloads prune selectedIds (changeFilters, the roster
  // effect), so it only ever holds ids that are on screen.
  const viewSelected = selectedIds;
  const selection = summariseSelection(displayedStudents, viewSelected);
  const changeFilters = (next: RosterFilters) => {
    setRosterFilters(next);
    rememberRosterFilters(next);
    setRemovalNotice(null);
    // Drop selected students the new filters hide, for good: they must not
    // come back selected when the filter is changed again.
    setSelectedIds((current) =>
      selectionInView(current, applyRosterFilters(summary.students, sanitizeRosterFilters(next, buildRosterFilterGroups(summary.students, next, stageText)), stageText)),
    );
  };
  const resetFilters = () => changeFilters({ ...EMPTY_ROSTER_FILTERS });

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      {/* Counts */}
      <View style={styles.countRow}>
        {[
          { label: "Affiliated", value: summary.totalAffiliated },
          { label: "Aggregate-only", value: summary.aggregateOnly },
          { label: "Visible to you", value: summary.sharedWithYou },
        ].map((c) => (
          <View
            key={c.label}
            style={[
              styles.countCard,
              { backgroundColor: colors.card, borderColor: colors.border },
              Shadow.xs,
            ]}
          >
            <Text style={[styles.countValue, CompassFonts.displayBold, { color: colors.text }]}>{c.value}</Text>
            <Text style={[styles.countLabel, { color: colors.textMuted }]}>{c.label}</Text>
          </View>
        ))}
      </View>

      {/* Privacy framing */}
      <LocalLegalNotice audience="institution" />
      <Text style={[styles.privacyNote, { color: colors.textMuted }]}>
        You only see students who are provisioned by your school (until they claim
        their account) or who have chosen to share their progress. Everyone else
        is counted in aggregate but stays private. For under-18 students, follow
        the guardian/school safeguarding and consent rules applicable in Nigeria
        and your state; only add records you are authorised to handle.
      </Text>
      {canManage ? <TouchableOpacity
        accessibilityRole="button"
        onPress={() => void requestConsent()}
        disabled={consentRequestBusy}
        style={[styles.miniBtn, { borderColor: colors.border, alignSelf: "flex-start", opacity: consentRequestBusy ? 0.6 : 1 }]}
      >
        <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Request student consent</Text>
      </TouchableOpacity> : (
        <Text style={[styles.privacyNote, CompassFonts.bodyBold, { color: colors.text }]}>
          Your seat can view students but cannot add, change or remove them. Ask the organisation owner if you need that access.
        </Text>
      )}
      {consentRequestMessage ? (
        <Text style={[styles.privacyNote, { color: colors.textMuted }]}>{consentRequestMessage}</Text>
      ) : null}

      {noticeNode}
      {canManage && deletableStudents.length ? (
        <Text style={[styles.privacyNote, { color: colors.textMuted }]}>
          Select students to act on several at once. A wrong, school-created account can be removed only before the
          student claims it and before guidance is saved; claimed or guided accounts are protected by the server.
        </Text>
      ) : null}

      <MergeCandidatesPanel
        candidates={canManage ? mergeCandidates : []}
        actioningCandidate={actioningCandidate}
        onConfirm={(id) => resolveMergeCandidate(id, "confirm")}
        onDismiss={(id) => resolveMergeCandidate(id, "dismiss")}
      />

      {/* Visible students */}
      {summary.students.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={styles.emptyGlyph}>🔒</Text>
          <Text style={[styles.emptyTitle, CompassFonts.displayBold, { color: colors.text }]}>
            No individually-visible students yet
          </Text>
          <Text style={[styles.emptyBody, { color: colors.textMuted }]}>
            When your organisation adds students, or a student shares their
            progress with you, they appear here.{canManage ? " Add students from the “Add students” tab." : ""}
          </Text>
        </View>
      ) : (
        <View style={{ gap: Spacing.sm }}>
          <RosterFilterBar
            groups={buildRosterFilterGroups(summary.students, activeFilters, stageText)}
            filters={activeFilters}
            total={summary.students.length}
            shown={shownStudents.length}
            onChange={changeFilters}
            onReset={resetFilters}
          />
          {shownStudents.length === 0 ? (
            <View
              style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityRole="alert"
            >
              <Text style={[styles.emptyTitle, CompassFonts.displayBold, { color: colors.text }]}>
                No students match these filters
              </Text>
              <Text style={[styles.emptyBody, { color: colors.textMuted }]}>
                Try a different combination, or reset the filters to see everyone you can view.
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={resetFilters}
                style={[styles.miniBtn, { borderColor: colors.border, minHeight: 44, justifyContent: "center" }]}
              >
                <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Reset filters</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          {shownStudents.length ? (
            <RosterBatchWorkspace
              students={displayedStudents}
              selected={viewSelected}
              onSelectedChange={changeSelection}
              stageText={stageText}
              canGuide={canGuideStage}
              canManage={canManage}
              canSaveGuidance={canGuide}
              metaText={(st) => [stageText(st), st.stream ? `${streamLabel(st.stream)} stream` : null].filter(Boolean).join(" · ")}
              onRequestRemoval={() => setDeleteConfirmOpen(true)}
              removalBusy={deleteBusy}
              removeButtonRef={removeTriggerRef}
              onReport={(st) => showDocument("report", (onRefused) => provisioningData.openReportHtml(st.userId, onRefused))}
              onGuide={(st) =>
                router.push(`/(admin)/students/${encodeURIComponent(st.userId)}/guidance?student_class=${encodeURIComponent(st.studentClass ?? "")}&student_type=${encodeURIComponent(st.studentType ?? "")}&stream=${encodeURIComponent(st.stream ?? "")}` as never)
              }
              onOpenClaimCard={(st) => showDocument("claim card", (onRefused) => provisioningData.openLoginCard(st.userId, onRefused))}
            />
          ) : null}
        </View>
      )}
      <Modal visible={deleteConfirmOpen} transparent animationType="fade" onRequestClose={closeDialog}>
        <View style={styles.modalBackdrop}>
          <View
            accessibilityViewIsModal
            style={[styles.confirmCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            {...(Platform.OS === "web" ? ({ role: "alertdialog", "aria-modal": true, "aria-labelledby": "roster-remove-title" } as object) : null)}
          >
            <Text nativeID="roster-remove-title" accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
              {selection.deferred > 0
                ? `Remove the first ${selection.batchIds.length} of ${selection.removable} accounts?`
                : `Remove ${selection.removable} student account${selection.removable === 1 ? "" : "s"}?`}
            </Text>
            <Text style={[styles.lede, { color: colors.textMuted }]}>
              {selection.deferred > 0
                ? `Removing the first ${selection.batchIds.length} of ${selection.removable}, in the order shown; the other ${selection.deferred} stay selected for the next run. `
                : ""}
              This permanently removes {selection.batchIds.length} unclaimed, unguided school-created account{selection.batchIds.length === 1 ? "" : "s"} and
              invalidates the claim code{selection.batchIds.length === 1 ? "" : "s"}. It cannot be undone.
              {selection.protectedCount > 0
                ? ` ${selection.protectedCount} other selected account${selection.protectedCount === 1 ? " is" : "s are"} claimed, shared or guided and will not be touched.`
                : ""}
              {" "}If any account has been claimed or guided since this list loaded, the server removes none of them.
            </Text>
            <View style={styles.cardActions}>
              <TouchableOpacity
                ref={cancelRef as never}
                testID="roster-remove-cancel"
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={deleteBusy}
                onPress={closeDialog}
                style={[styles.btnSecondary, { borderColor: colors.border }]}
              >
                <Text style={[styles.btnSecondaryText, CompassFonts.bodyBold, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="roster-remove-confirm"
                accessibilityRole="button"
                accessibilityLabel={`Remove ${selection.batchIds.length} account${selection.batchIds.length === 1 ? "" : "s"}`}
                disabled={deleteBusy}
                onPress={() => void removeSelected(selection.batchIds)}
                style={[styles.btnPrimary, styles.btnDanger, { backgroundColor: colors.danger, borderColor: colors.danger, opacity: deleteBusy ? 0.6 : 1 }]}
              >
                {deleteBusy ? (
                  <ActivityIndicator color={colors.bg} />
                ) : (
                  <Text style={[styles.btnPrimaryText, CompassFonts.bodyBold, { color: colors.bg }]}>
                    Remove {selection.batchIds.length} account{selection.batchIds.length === 1 ? "" : "s"}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

function summaryStudents(data: RosterSummary | null) {
  return (data?.students ?? []).filter(
    (student) => student.provenance === "provisioned" && student.claimState === "unclaimed" && !student.guidanceComplete,
  );
}

function MergeCandidatesPanel({
  candidates,
  actioningCandidate,
  onConfirm,
  onDismiss,
}: {
  candidates: ProvisioningMergeCandidate[];
  actioningCandidate: string | null;
  onConfirm: (id: string) => void;
  onDismiss: (id: string) => void;
}) {
  const { colors } = useTheme();
  if (!candidates.length) return null;

  return (
    <View
      style={[
        styles.mergePanel,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
        Merge candidates
      </Text>
      <Text style={[styles.lede, { color: colors.textMuted }]}>
        These look like students who claimed or created another account. Confirm
        only when the two records are the same student.
      </Text>

      {candidates.map((candidate) => {
        const score =
          typeof candidate.matchScore === "number"
            ? candidate.matchScore <= 1
              ? `${Math.round(candidate.matchScore * 100)}%`
              : `${Math.round(candidate.matchScore)}%`
            : null;
        const provisionedMeta = [
          candidate.provisionedStudentClass,
          candidate.provisionedStream ? `${streamLabel(candidate.provisionedStream)} stream` : null,
        ].filter(Boolean);

        return (
          <View
            key={candidate.id}
            style={[
              styles.mergeCard,
              { backgroundColor: colors.bg, borderColor: colors.border },
            ]}
          >
            <View style={styles.mergeNames}>
              <View style={styles.mergeNameBlock}>
                <Text style={[styles.mergeLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>
                  Provisioned
                </Text>
                <Text style={[styles.rosterName, CompassFonts.bodyBold, { color: colors.text }]}>
                  {candidate.provisionedFullName || "Unnamed student"}
                </Text>
                {!!provisionedMeta.length && (
                  <Text style={[styles.rosterMeta, { color: colors.textMuted }]}>
                    {provisionedMeta.join(" · ")}
                  </Text>
                )}
              </View>
              <Text style={[styles.mergeArrow, CompassFonts.bodyBold, { color: colors.textMuted }]}>→</Text>
              <View style={styles.mergeNameBlock}>
                <Text style={[styles.mergeLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>
                  Claimed
                </Text>
                <Text style={[styles.rosterName, CompassFonts.bodyBold, { color: colors.text }]}>
                  {candidate.claimedFullName || "Unnamed account"}
                </Text>
                {!!candidate.claimedContact && (
                  <Text style={[styles.rosterMeta, { color: colors.textMuted }]}>
                    {candidate.claimedContact}
                  </Text>
                )}
              </View>
            </View>

            {!!(candidate.reason || score) && (
              <Text style={[styles.mergeReason, { color: colors.textMuted }]}>
                {[score ? `${score} match` : null, candidate.reason].filter(Boolean).join(" · ")}
              </Text>
            )}

            <View style={styles.cardActions}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => onConfirm(candidate.id)}
                disabled={!!actioningCandidate}
                style={[
                  styles.miniBtn,
                  { borderColor: colors.border, opacity: actioningCandidate ? 0.6 : 1 },
                ]}
              >
                <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>
                  {actioningCandidate === `confirm:${candidate.id}` ? "Confirming..." : "Confirm merge"}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => onDismiss(candidate.id)}
                disabled={!!actioningCandidate}
                style={[
                  styles.miniBtn,
                  { borderColor: colors.border, opacity: actioningCandidate ? 0.6 : 1 },
                ]}
              >
                <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>
                  {actioningCandidate === `dismiss:${candidate.id}` ? "Dismissing..." : "Dismiss"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Add students tab — import → review/select → done
// ─────────────────────────────────────────────────────────────

function AddStudentsTab({ initialMode = "school", organizationType, canUseJs, organizationId, organizationContextReady, closed, role, onRefused }: { initialMode?: "school" | "jamb"; organizationType?: string | null; canUseJs: boolean; organizationId?: string; organizationContextReady: boolean; closed?: ClosedStatus; role?: OrgRole | null; onRefused?: () => void }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [stage, setStage] = useState<AddStage>("import");
  const [busy, setBusy] = useState(false);
  const [uploadMenuOpen, setUploadMenuOpen] = useState(false);
  const [manualEntryOnly, setManualEntryOnly] = useState(false);
  // Shown beside what was pressed; `at` is the row of a failed removal. `key`
  // makes the same words new again, so a second failure is announced too.
  const [failure, setFailure] = useState<{ text: string; at?: string; key: number } | null>(null);
  const setError = useCallback((text: string | null, at?: string) => {
    setFailure((last) => (text ? { text, at, key: (last?.key ?? 0) + 1 } : null));
  }, []);
  const refusal = useRef<string | null>(null);
  const noteRefusal = useCallback((e: unknown) => {
    if (errorStatus(e) !== 409) return;
    refusal.current = failureText(e, "");
    onRefused?.();
  }, [onRefused]);
  // It no longer holds once the organisation may add students again.
  useEffect(() => { if (!closed) setFailure((last) => (last && last.text === refusal.current ? null : last)); }, [closed]);
  const [drafts, setDrafts] = useState<ProvisionDraft[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [generated, setGenerated] = useState<GeneratedStudent[]>([]);
  const [resumeHydrated, setResumeHydrated] = useState(false);
  const [localDraftsHydrated, setLocalDraftsHydrated] = useState(false);
  // JS1-JS3 need a confirmed write role as well as a secondary school.
  // They are offered only while learners themselves can use a JS account.
  const offersJs = canUseJs && featureFlags.jsUserTypes;
  const jsPaused = canUseJs && !featureFlags.jsUserTypes;
  const stageOptions = provisioningStageOptions(organizationType, initialMode).filter((option) => offersJs || !isJsStage(option.value));
  // A school's row has no class until one is chosen: it is asked for, never
  // assumed. JAMB rows open on UTME, which the picker shows.
  const stageFallback: ProvisioningStudentType | null = initialMode === "jamb" ? "jamb" : null;
  // A restored draft may hold a stage this organisation cannot (JS outside a
  // secondary school): it is reset rather than shown or submitted.
  const cleanDraft = useCallback(
    (draft: ProvisionDraft): ProvisionDraft => sanitizeDraftForOrg(draft, organizationType, stageFallback),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [organizationType, initialMode],
  );
  const showStream = initialMode === "school";

  useEffect(() => {
    // Always open on the two deliberate actions. A saved task may preserve
    // data locally, but must not drop an administrator straight into a
    // pre-created review/account row when they open Students.
    setStage("import");
    setResumeHydrated(true);
  }, []);

  useEffect(() => {
    if (!user?.id || !resumeHydrated) return;
    void saveAdminTask({
      href: "/(admin)/students",
      label: "Student account creation and roster",
      stage,
      tab: "add",
    }, user.id);
  }, [resumeHydrated, stage, user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setLocalDraftsHydrated(true);
      return;
    }
    getAdminProvisioningDrafts(user.id).then((localDrafts) => {
      if (!localDrafts.length) return;
      setDrafts((current) => {
        const currentIds = new Set(current.map((draft) => draft.id));
        const typed = [
          ...localDrafts.filter((draft) => !currentIds.has(draft.id)).map(cleanDraft),
          ...current.filter((draft) => isLocalDraftId(draft.id)),
        ];
        return withServerDrafts(typed, current.filter((draft) => !isLocalDraftId(draft.id)));
      });
    }).finally(() => setLocalDraftsHydrated(true));
  }, [user?.id, cleanDraft]);

  useEffect(() => {
    if (!user?.id || !localDraftsHydrated) return;
    void saveAdminProvisioningDrafts(
      drafts.filter((draft) => isLocalDraftId(draft.id)),
      user.id,
    );
  }, [drafts, localDraftsHydrated, user?.id]);

  // Load any existing (previously staged) drafts on entry.
  useEffect(() => {
    if (!organizationContextReady) return;
    provisioningData
      .listDrafts(organizationId)
      .then((d) => {
        if (d.length) {
          const staged = d.map((draft) => cleanDraft({
            ...draft,
            studentType: draft.studentType ?? stageFallback,
          }));
          // Rows typed on this device are not on the server: keep them.
          setDrafts((current) => withServerDrafts(current.filter((draft) => isLocalDraftId(draft.id)), staged));
        }
      })
      .catch(() => {});
  }, [cleanDraft, organizationContextReady, organizationId, stageFallback]);

  const clearOnServer = useCallback(async (ids: string[]) => {
    await provisioningData.clearDrafts(ids, organizationId);
    // In turn with a tab that is sending rows, or its ids could be lost. Nobody
    // waits for it: the rows are gone from the server already.
    void inTurnWithOtherTabs(user?.id, () => forgetSentDrafts(user?.id, new Set(ids))).catch(() => undefined);
  }, [organizationId, user?.id]);

  const pickAndExtract = useCallback(async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo access is needed to read a class list or result sheet.");
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      allowsMultipleSelection: true,
      base64: true,
      quality: 0.7,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });
    if (res.canceled) return;
    const images: DraftImage[] = res.assets
      .filter((a) => a.base64)
      .map((a) => ({
        mediaType: a.mimeType ?? "image/jpeg",
        data: a.base64 as string,
      }));
    if (!images.length) {
      setError("Those images couldn't be read. Try again or add students manually.");
      return;
    }
    setBusy(true);
    setManualEntryOnly(false);
    setUploadMenuOpen(false);
    try {
      const staged = await provisioningData.createDrafts({ images, organizationId });
      if (!staged.length) {
        setError("No student names could be read from that file. Try a clearer image or add students manually.");
        return;
      }
      const normalized: ProvisionDraft[] = staged.map((draft) => cleanDraft({
        ...draft,
        studentType: draft.studentType ?? stageFallback,
      }));
      const previousServerIds = drafts.filter((draft) => !isLocalDraftId(draft.id)).map((draft) => draft.id);
      if (previousServerIds.length) await clearOnServer(previousServerIds);
      setDrafts(normalized);
      setSelected({});
      setStage("review");
    } catch (e) {
      noteRefusal(e);
      setError(failureText(e, "Extraction failed. Add students manually."));
    } finally {
      setBusy(false);
    }
  }, [cleanDraft, clearOnServer, drafts, noteRefusal, organizationId, setError, stageFallback]);

  const pickDocumentAndExtract = useCallback(async () => {
    if (Platform.OS !== "web" || typeof document === "undefined") {
      setError("Document upload is available in the web dashboard. On mobile, upload a clear photo instead.");
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/pdf,image/*";
    input.multiple = true;
    const files = await new Promise<File[]>((resolve) => {
      input.onchange = () => resolve(Array.from(input.files ?? []));
      input.click();
    });
    if (!files.length) return;

    setBusy(true);
    setManualEntryOnly(false);
    setError(null);
    setUploadMenuOpen(false);
    try {
      const images: DraftImage[] = await Promise.all(files.slice(0, 15).map((file) => new Promise<DraftImage>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const encoded = String(reader.result ?? "");
          const comma = encoded.indexOf(",");
          resolve({
            mediaType: file.type || "application/octet-stream",
            data: comma >= 0 ? encoded.slice(comma + 1) : encoded,
          });
        };
        reader.onerror = () => reject(new Error("The selected document could not be read."));
        reader.readAsDataURL(file);
      })));
      const staged = await provisioningData.createDrafts({ images, organizationId });
      if (!staged.length) {
        setError("No student names could be read from that document. Try another file or add students manually.");
        return;
      }
      const previousServerIds = drafts.filter((draft) => !isLocalDraftId(draft.id)).map((draft) => draft.id);
      if (previousServerIds.length) await clearOnServer(previousServerIds);
      setDrafts(staged.map((draft) => cleanDraft({
        ...draft,
        studentType: draft.studentType ?? stageFallback,
      })));
      setSelected({});
      setStage("review");
    } catch (e) {
      noteRefusal(e);
      setError(failureText(e, "The document could not be read. Add students manually."));
    } finally {
      setBusy(false);
    }
  }, [cleanDraft, clearOnServer, drafts, noteRefusal, organizationId, setError, stageFallback]);

  const addManualRow = useCallback(async () => {
    setError(null);
    if (stage === "import" && drafts.length) {
      const previousServerIds = drafts.filter((draft) => !isLocalDraftId(draft.id)).map((draft) => draft.id);
      try {
        if (previousServerIds.length) await clearOnServer(previousServerIds);
      } catch (e) {
        setError(failureText(e, "Could not reset the previous account list."));
        return;
      }
      setDrafts([]);
    }
    setManualEntryOnly(true);
    // Keep manual entry local until the administrator confirms account creation.
    // This prevents an empty row from triggering the slow document-staging path.
    setDrafts((prev) => stage === "import"
      ? [makeLocalDraft(stageFallback)]
      : prev.concat(makeLocalDraft(stageFallback)));
    // Adding a row keeps the ticks of the others; a new list starts without any.
    if (stage === "import") setSelected({});
    setStage("review");
  }, [clearOnServer, drafts, organizationId, setError, stage, stageFallback]);

  // A new entry or upload replaces the rows in the grid, so it asks first.
  const [discardThen, setDiscardThen] = useState<{ run: () => void } | null>(null);
  const startedCount = drafts.filter(isStartedDraft).length;
  // The answer would start a list that cannot be made now.
  useEffect(() => { if (closed) setDiscardThen(null); }, [closed]);
  const askBeforeDiscarding = (run: () => void) => {
    if (startedCount) setDiscardThen({ run });
    else run();
  };

  const patchDraft = useCallback(
    (id: string, patch: Partial<ProvisionDraft>) => {
      setDrafts((prev) => prev.map((d) => {
        if (d.id !== id) return d;
        const next = { ...d, ...patch };
        return Object.prototype.hasOwnProperty.call(patch, "fullName")
          ? { ...next, needsReview: !(next.fullName ?? "").trim() }
          : next;
      }));
    },
    [],
  );

  const saveDraft = useCallback(
    (d: ProvisionDraft) => provisioningData.updateDraft(d.id, {
      fullName: d.fullName ?? "",
      studentClass: d.studentClass ?? undefined,
      stream: showStream ? d.stream ?? undefined : undefined,
      studentType: d.studentType ?? stageFallback ?? undefined,
      guardianConsent: d.guardianConsent,
      guardianName: d.guardianName ?? undefined,
    }, organizationId),
    [organizationId, showStream, stageFallback],
  );

  const commitDraft = useCallback(
    async (d: ProvisionDraft) => {
      if (isLocalDraftId(d.id)) return;
      try {
        // The reply is not copied back: the person may have typed or chosen
        // something else by the time it arrives.
        await saveDraft(d);
      } catch {
        /* the edit stays here, and is sent again before the account is made */
      }
    },
    [saveDraft],
  );

  // `busy` only disables the button on the next render; two quick presses
  // arrive before that.
  const creating = useRef(false);
  const generate = useCallback(async () => {
    if (creating.current) return;
    const chosenIds = new Set(selectedProvisioningDraftIds(drafts, selected));
    if (!chosenIds.size) {
      setError("Select at least one named student to create accounts.");
      return;
    }
    creating.current = true;
    setBusy(true);
    setError(null);
    let working = drafts;
    let writeHeaders: Awaited<ReturnType<typeof checkedWriteHeaders>>;
    /** Sign-out clears the list of sent rows: an answer that comes later does not write it again. */
    const noteSent = async (sent: ReadonlyMap<string, string>) => {
      const now = await checkedWriteHeaders(user?.id).catch(() => null);
      if (now === null || (writeHeaders && !now)) return;
      await noteSentDrafts(user?.id, sent);
    };
    /** Rows typed here become the server's drafts; their ticks go with them. */
    const takeServerIds = async (pairs: Map<string, Pick<ProvisionDraft, "id">>) => {
      const ids = [...pairs].map(([local, draft]) => [local, draft.id] as [string, string]);
      working = adoptSentDrafts(working, pairs);
      for (const [local, id] of ids) if (chosenIds.delete(local)) chosenIds.add(id);
      setDrafts((current) => adoptSentDrafts(current, pairs));
      setSelected((current) => moveTicks(current, ids));
      await noteSent(new Map(ids));
    };
    const chosen = () => working.filter((d) => chosenIds.has(d.id));
    try {
      if (jsPaused && chosen().some(isJsDraft)) {
        throw new Error("JS1, JS2 and JS3 accounts cannot be added at the moment. Untick or remove those students to create the others.");
      }
      if (showStream && chosen().some((d) => !d.studentType)) {
        throw new Error("Choose a class for each selected student.");
      }
      // The picker never offers a stage this organisation may not use; this
      // also stops a stale or restored row (the server would refuse it anyway).
      if (chosen().some((d) => !isStageAllowedForOrg(organizationType, d.studentType ?? stageFallback))) {
        throw new Error("One or more selected students have a class this organisation cannot create. Choose the class again.");
      }
      if (showStream && chosen().some((d) => stageNeedsStream(d.studentType) && !d.stream)) {
        throw new Error("Choose a stream for every selected student before creating accounts.");
      }
      // Evaluated here, before any request: when the stored session now belongs
      // to someone else this throws SessionChangedError and nothing is sent.
      writeHeaders = await checkedWriteHeaders(user?.id);
      await inTurnWithOtherTabs(user?.id, async () => {
        // Another tab showing the same typed rows may have sent them. A row it has
        // the server's id for is that draft; one it only sent is looked for below.
        const sentBefore = await readSentDrafts(user?.id);
        const typedHere = chosen().filter((d) => isLocalDraftId(d.id) && d.id in sentBefore);
        const known = typedHere.filter((d) => sentBefore[d.id]);
        if (known.length) await takeServerIds(new Map(known.map((d) => [d.id, { id: sentBefore[d.id] }])));
        working = markSent(working, new Set(typedHere.filter((d) => !sentBefore[d.id] && !d.sentAs).map((d) => d.id)));
        // An earlier try had no answer: the server may hold these rows already.
        if (chosen().some((d) => isLocalDraftId(d.id) && d.sentAs)) {
          const pairs = matchSentDrafts(chosen(), (await provisioningData.listDrafts(organizationId)).filter((d) => !working.some((row) => row.id === d.id)));
          if (pairs.size) await takeServerIds(pairs);
        }
        const typed = chosen().filter((d) => isLocalDraftId(d.id));
        if (typed.length) {
          const typedIds = new Set(typed.map((d) => d.id));
          setDrafts((current) => markSent(current, typedIds));
          await noteSent(new Map(typed.map((d) => [d.id, ""])));
          let staged: ProvisionDraft[];
          try {
            staged = await provisioningData.createDrafts({
              organizationId,
              headers: writeHeaders,
              manualRows: typed.map((d) => ({
                fullName: d.fullName ?? "",
                studentClass: d.studentClass ?? undefined,
                stream: showStream ? d.stream ?? undefined : undefined,
                studentType: d.studentType ?? stageFallback ?? undefined,
                guardianConsent: d.guardianConsent,
                guardianName: d.guardianName ?? undefined,
              })),
            });
          } catch (e) {
            // A refusal is an answer: nothing was stored.
            const status = errorStatus(e);
            if (e instanceof SessionChangedError || (status >= 400 && status < 500)) {
              setDrafts((current) => clearSent(current, typedIds));
              await forgetSentDrafts(user?.id, typedIds);
            }
            throw e;
          }
          if (staged.length !== typed.length) {
            throw new Error("Could not stage the manually entered students. Please try again.");
          }
          await takeServerIds(new Map(typed.map((d, index) => [d.id, staged[index]])));
        }
      });
      // Send the corrections made here first. A row the server no longer has as
      // a draft is left to the next step, which reports it.
      await Promise.all(chosen().map((d) => saveDraft(d).catch((e) => {
        if (errorStatus(e) !== 404) throw e;
      })));
      const rows = chosen();
      const result = await provisioningData.generate(rows.map((d) => ({
        draftId: d.id,
        stream: showStream && stageNeedsStream(d.studentType) ? d.stream ?? undefined : undefined,
        studentType: d.studentType ?? stageFallback ?? undefined,
      })), organizationId, writeHeaders);

      // The server makes an account only for a row that is still a draft, and
      // its reply does not say which rows those were. Ask, so that no row is
      // dropped silently or offered a second time.
      let waiting = new Set<string>();
      let checked = true;
      if (result.length < rows.length) {
        const left = await provisioningData.listDrafts(organizationId).catch(() => null);
        checked = Boolean(left);
        waiting = new Set(left ? left.map((d) => d.id) : rows.map((d) => d.id));
      }
      const finished = new Set(rows.filter((d) => !waiting.has(d.id)).map((d) => d.id));
      const remaining = working.filter((d) => !finished.has(d.id) && (!isLocalDraftId(d.id) || isStartedDraft(d)));
      const remainingIds = new Set(remaining.map((d) => d.id));
      setDrafts((current) => current.filter((d) => remainingIds.has(d.id)));
      setSelected((current) => Object.fromEntries(Object.entries(current).filter(([id]) => remainingIds.has(id))));
      setGenerated(result);
      setStage(result.length ? "done" : remaining.length ? "review" : "import");
      const missing = rows.length - result.length;
      if (missing > 0) {
        setError(
          !checked
            ? `${missing} of these students ${missing === 1 ? "was" : "were"} not created now, and we could not check why. Look in the Students tab before you try again.`
            : rows.some((d) => waiting.has(d.id))
              ? `${missing} of these students ${missing === 1 ? "was" : "were"} not created. Check the rows that are left, then try again.`
              : `${missing} of these students ${missing === 1 ? "was" : "were"} not created now. They may already have an account from an earlier try: check the Students tab before adding them again.`,
        );
      }
    } catch (e) {
      noteRefusal(e);
      setError(e instanceof SessionChangedError ? FINISH_ERROR_SESSION_CHANGED : failureText(e, "Account creation failed."));
    } finally {
      creating.current = false;
      setBusy(false);
    }
  }, [drafts, noteRefusal, organizationId, organizationType, selected, saveDraft, setError, jsPaused, showStream, stageFallback, user?.id]);

  const clearSelectedRows = useCallback(async () => {
    const cleared = new Set(drafts.filter((d) => isDraftTicked(d, selected)).map((d) => d.id));
    if (!cleared.size) return;
    const onServer = [...cleared].filter((id) => !isLocalDraftId(id));
    setBusy(true);
    setManualEntryOnly(false);
    setError(null);
    try {
      if (onServer.length) await clearOnServer(onServer);
      setDrafts((current) => current.filter((d) => !cleared.has(d.id)));
      setSelected((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !cleared.has(id))));
      if (drafts.every((d) => cleared.has(d.id))) setStage("import");
    } catch (e) {
      setError(failureText(e, "Could not clear the selected rows."));
    } finally {
      setBusy(false);
    }
  }, [clearOnServer, drafts, selected, setError]);

  const removeDraft = useCallback(async (draftId: string) => {
    const target = drafts.find((draft) => draft.id === draftId);
    if (!target) return;
    try {
      if (!isLocalDraftId(target.id)) await clearOnServer([target.id]);
      setDrafts((current) => current.filter((draft) => draft.id !== draftId));
      setSelected((current) => {
        const next = { ...current };
        delete next[draftId];
        return next;
      });
      if (drafts.length === 1) setStage("import");
      setError(null);
    } catch (e) {
      setError(failureText(e, "Could not remove this account row."), draftId);
    }
  }, [clearOnServer, drafts, setError]);

  const showTicks = provisioningDraftsNeedTicks(drafts);
  const tickedCount = showTicks ? drafts.filter((d) => isDraftTicked(d, selected)).length : 0;
  const createCount = selectedProvisioningDraftIds(drafts, selected).length;
  const failureNode = failure ? (
    <Text key={failure.key} accessibilityRole="alert" style={[styles.errorText, CompassFonts.bodyBold, { color: colors.danger }]}>
      {failure.text}
    </Text>
  ) : null;

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {closed ? <ClosedOrganizationNotice status={closed} role={role} /> : null}
      {stage === "import" && (
        <View style={{ gap: Spacing.md }}>
          <LocalLegalNotice audience="institution" />
          {closed ? null : <Text style={[styles.lede, { color: colors.textMuted }]}>
            Upload a photo of your attendance sheet, result sheet, or class list.
            We read the names into a grid you can correct — nothing is created
            until you review and confirm. The document itself is never stored.
          </Text>}
          {jsPaused ? (
            <Text testID="js-paused-note" style={[styles.lede, { color: colors.text }]}>
              JS1, JS2 and JS3 accounts cannot be added at the moment. If your
              list includes JS students, leave them out for now. JS students you
              have already added stay in the Students tab, where you can still
              open their claim cards.
            </Text>
          ) : null}
          {closed ? null : <><PrimaryButton
            label={uploadMenuOpen ? "Close upload options" : "Upload a class list or result"}
            onPress={() => setUploadMenuOpen((open) => !open)}
            busy={busy}
          />
          {uploadMenuOpen ? (
            <View style={{ gap: Spacing.sm }}>
              <SecondaryButton label="Choose photo or image" onPress={() => askBeforeDiscarding(() => void pickAndExtract())} />
              <SecondaryButton label="Choose PDF or document" onPress={() => askBeforeDiscarding(() => void pickDocumentAndExtract())} />
              <Text style={[styles.cardHint, { color: colors.textMuted }]}>You can return here before selecting a file.</Text>
            </View>
          ) : null}
          <PrimaryButton label="Create student account" onPress={() => askBeforeDiscarding(() => void addManualRow())} /></>}
          {failureNode}
          {drafts.length ? (
            <SecondaryButton
              label="Resume review"
              onPress={() => {
                setError(null);
                setStage("review");
              }}
            />
          ) : null}
        </View>
      )}

      {stage === "review" && (
        <View style={{ gap: Spacing.md }}>
          <LocalLegalNotice audience="institution" />
          <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
            Review &amp; select
          </Text>
          {closed ? null : <Text style={[styles.lede, { color: colors.textMuted }]}>
            Correct any unclear names, tick the students you want to create
            accounts for, then create. Ticked rows with a name become accounts.
          </Text>}
          {drafts.some((d) => isLocalDraftId(d.id)) ? (
            <Text testID="local-rows-note" style={[styles.cardHint, styles.localRowsNote, { color: colors.textMuted }]}>
              Rows you add by hand are only on this device until you create the accounts. They are removed if you sign out. If your session ends while you are away, they are removed the next time Sifter opens online on this device.
            </Text>
          ) : null}
           <Text style={[styles.cardHint, { color: colors.textMuted }]}>{showStream ? (stageOptions.some((o) => isJsStage(o.value)) ? "Choose the class (JS1-JS3 or SS1-SS3) separately for each student below. SS students also need a stream; JS students do not." : "Choose the class and stream separately for each student below.") : "Choose O-level or UTME separately for each student. These accounts do not have a secondary-school stream."}</Text>

          {drafts.map((d, index) => {
            const who = d.fullName?.trim() || `student ${index + 1}`;
            const ticked = isDraftTicked(d, selected);
            return (
            <View
              key={d.id}
              style={[
                styles.gridRow,
                { backgroundColor: colors.card, borderColor: colors.border },
                d.needsReview && { borderColor: colors.warning ?? "#e0a106" },
              ]}
            >
              {showTicks ? <SelectCheckbox
                checked={ticked}
                label={`Create an account for ${who}`}
                onToggle={() => setSelected((s) => ({ ...s, [d.id]: !ticked }))}
              /> : null}
              <View style={{ flex: 1, gap: Spacing.xs }}>
                <View style={styles.inputWithClear}>
                  <TextInput
                    value={d.fullName ?? ""}
                    onChangeText={(t) => patchDraft(d.id, { fullName: t })}
                    onBlur={() => commitDraft(d)}
                    accessibilityLabel={`Name of student ${index + 1}`}
                    placeholder="Student name"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, d.fullName ? styles.clearableInput : null, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg }]}
                  />
                  {d.fullName ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Clear name of student ${index + 1}`} onPress={() => { patchDraft(d.id, { fullName: "" }); void commitDraft({ ...d, fullName: "" }); }} style={styles.clearButton}><Text style={[styles.clearButtonText, { color: colors.textMuted }]}>Clear</Text></TouchableOpacity> : null}
                </View>
                <PillPicker
                  hint={showStream ? "Choose a class" : "Choose a starting point"}
                  label={showStream ? "Class" : "Starting point"}
                  who={who}
                  value={d.studentType ?? stageFallback}
                  options={stageOptions}
                  onChange={(studentType) => {
                    const studentClass = showStream ? classLabelForStage(studentType) : undefined;
                    // JS students carry no stream: clear one chosen for an earlier SS stage.
                    const stream = stageNeedsStream(studentType) ? d.stream : null;
                    const updated = { ...d, studentType, studentClass, stream };
                    patchDraft(d.id, { studentType, studentClass, stream });
                    commitDraft(updated);
                  }}
                />
                {jsPaused && isJsDraft(d) ? (
                  <Text style={[styles.lede, { color: colors.text }]}>
                    This row is for {d.studentClass || classLabelForStage(d.studentType ?? "")}. JS1, JS2 and JS3 accounts cannot be added at the moment, so leave it out.
                  </Text>
                ) : null}
                {showStream && stageNeedsStream(d.studentType ?? stageFallback) ? <PillPicker
                  options={STREAMS}
                  label="Stream"
                  who={who}
                  compact
                  value={d.stream ?? undefined}
                  onChange={(stream) => {
                    const updated = { ...d, stream };
                    patchDraft(d.id, { stream });
                    commitDraft(updated);
                  }}
                /> : null}
                {showStream ? (
                  <View style={{ gap: Spacing.xs }}>
                    <SelectCheckbox
                      checked={Boolean(d.guardianConsent)}
                      label={`Record guardian consent (optional) for ${who}`}
                      text="Record guardian consent (optional)"
                      onToggle={() => {
                        const updated = { ...d, guardianConsent: !d.guardianConsent };
                        patchDraft(d.id, { guardianConsent: updated.guardianConsent });
                        void commitDraft(updated);
                      }}
                    />
                    {d.guardianConsent ? (
                      <TextInput
                        value={d.guardianName ?? ""}
                        onChangeText={(guardianName) => patchDraft(d.id, { guardianName })}
                        onBlur={() => void commitDraft({ ...d, guardianName: d.guardianName ?? "" })}
                        accessibilityLabel={`Guardian name for ${who}`}
                        placeholder="Guardian name"
                        placeholderTextColor={colors.textMuted}
                        style={[styles.inputSmall, { color: colors.text, borderColor: colors.border, backgroundColor: colors.bg, maxWidth: undefined }]}
                      />
                    ) : (
                      <Text style={[styles.cardHint, { color: colors.textMuted }]}>Consent is not required to create the account.</Text>
                    )}
                  </View>
                ) : null}
                <View style={styles.rowFooter}>
                  {d.needsReview ? <Text style={[styles.reviewFlag, CompassFonts.bodyBold, { color: colors.warning ?? "#e0a106" }]}>Details need confirmation</Text> : <View />}
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove ${d.fullName || "student"} from this account list`} onPress={() => void removeDraft(d.id)} style={styles.rowRemove}>
                    <Text style={[styles.cardHint, { color: colors.danger }]}>Remove</Text>
                  </TouchableOpacity>
                </View>
                {failure?.at === d.id ? failureNode : null}
              </View>
            </View>
            );
          })}

          <View style={{ flexDirection: "row", gap: Spacing.sm, flexWrap: "wrap" }}>
            {!manualEntryOnly ? <SecondaryButton
              label="Back to upload options"
              onPress={() => {
                setError(null);
                setManualEntryOnly(false);
                setUploadMenuOpen(false);
                setStage("import");
              }}
            /> : null}
            {closed ? null : <SecondaryButton label="+ Add another" onPress={addManualRow} />}
            {tickedCount ? <SecondaryButton label={`Clear selected (${tickedCount})`} onPress={() => void clearSelectedRows()} /> : null}
            {!manualEntryOnly && !closed ? <SecondaryButton
              label={uploadMenuOpen ? "Close upload options" : "Upload more"}
              onPress={() => setUploadMenuOpen((open) => !open)}
            /> : null}
          </View>
           {!manualEntryOnly && !closed && uploadMenuOpen ? (
            <View style={{ gap: Spacing.sm }}>
              <SecondaryButton label="Choose photo or image" onPress={() => askBeforeDiscarding(() => void pickAndExtract())} />
              <SecondaryButton label="Choose PDF or document" onPress={() => askBeforeDiscarding(() => void pickDocumentAndExtract())} />
            </View>
          ) : null}

          {closed ? failure ? null : <Text style={[styles.cardHint, { color: colors.textMuted }]}>Your rows are kept. New accounts cannot be created now: the reason is at the top of this page.</Text> : <PrimaryButton
            label={createCount ? `Create ${createCount} account${createCount === 1 ? "" : "s"}` : "Create selected accounts"}
            onPress={generate}
            busy={busy}
          />}
          {failure?.at && drafts.some((d) => d.id === failure.at) ? null : failureNode}
        </View>
      )}

      {stage === "done" ? failureNode : null}
      {stage === "done" && (
        <GeneratedCards
          generated={generated}
          onDone={() => {
            setGenerated([]);
            setError(null);
            setStage(drafts.length ? "review" : "import");
          }}
        />
      )}

      <Modal visible={Boolean(discardThen)} transparent animationType="fade" onRequestClose={() => setDiscardThen(null)}>
        <View style={styles.modalBackdrop}>
          <View
            accessibilityViewIsModal
            style={[styles.confirmCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            {...(Platform.OS === "web" ? ({ role: "alertdialog", "aria-modal": true, "aria-labelledby": "drafts-discard-title" } as object) : null)}
          >
            <Text nativeID="drafts-discard-title" accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
              Discard {startedCount} unfinished row{startedCount === 1 ? "" : "s"}?
            </Text>
            <Text style={[styles.lede, { color: colors.textMuted }]}>
              You have not created {startedCount === 1 ? "this account" : "these accounts"} yet. Starting a new list replaces what you entered, and it cannot be brought back.
            </Text>
            <View style={styles.cardActions}>
              <SecondaryButton label="Keep these rows" onPress={() => { setDiscardThen(null); setError(null); setStage("review"); }} />
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => { const run = discardThen?.run; setDiscardThen(null); run?.(); }}
                style={[styles.btnPrimary, styles.btnDanger, { backgroundColor: colors.danger, borderColor: colors.danger }]}
              >
                <Text style={[styles.btnPrimaryText, CompassFonts.bodyBold, { color: colors.bg }]}>Discard and continue</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

// ─────────────────────────────────────────────────────────────
// Generated login cards (printable / shareable claim codes)
// ─────────────────────────────────────────────────────────────

function GeneratedCards({
  generated,
  onDone,
}: {
  generated: GeneratedStudent[];
  onDone: () => void;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const [copied, setCopied] = useState<string | null>(null);
  const [savedPathLabels, setSavedPathLabels] = useState<Record<string, string>>({});
  const [cardFailure, setCardFailure] = useState<{ userId: string; message: string } | null>(null);
  const runCard = (userId: string, run: Parameters<typeof documentFailure>[1]) => {
    setCardFailure(null);
    void documentFailure("claim card", run).then((message) => { if (message) setCardFailure({ userId, message }); });
  };

  useEffect(() => {
    let active = true;
    const complete = generated.filter((student) => student.guidanceComplete);
    if (!complete.length) {
      setSavedPathLabels({});
      return () => { active = false; };
    }
    void Promise.all(complete.map(async (student) => {
      try {
        const saved = await provisioningData.getGuidancePath(student.userId);
        return [student.userId, savedGuidancePathLabel(saved?.path ?? {})] as const;
      } catch {
        return [student.userId, ""] as const;
      }
    })).then((entries) => {
      if (active) setSavedPathLabels(Object.fromEntries(entries));
    });
    return () => { active = false; };
  }, [generated]);

  const copyAll = useCallback(async () => {
    const text = generated
      .map(
        (g) =>
          `${g.fullName}${g.studentClass ? ` (${g.studentClass})` : ""} — claim code: ${g.claimCode}`,
      )
      .join("\n");
    await Clipboard.setStringAsync(text);
    setCopied("all");
    setTimeout(() => setCopied(null), 1500);
  }, [generated]);

  return (
    <View style={{ gap: Spacing.md }}>
      <LocalLegalNotice audience="institution" />
      <Text style={[styles.sectionTitle, CompassFonts.displayBold, { color: colors.text }]}>
        {generated.length} account{generated.length === 1 ? "" : "s"} created
      </Text>
      <Text style={[styles.lede, { color: colors.textMuted }]}>
        Give each student their claim code — printed on a card, or shared by email
        or WhatsApp. They redeem it in the app to own their account. Codes are
        single-use. If a card is lost, choose Claim card beside that student in
        the Students tab to print it again, until the account is claimed.
      </Text>

      {generated.map((g) => (
        <View
          key={g.userId}
          style={[
            styles.cardOut,
            { backgroundColor: colors.card, borderColor: colors.border },
            Shadow.xs,
          ]}
        >
          <Text style={[styles.cardName, CompassFonts.bodyBold, { color: colors.text }]}>
            {g.fullName}
            {g.studentClass ? `  ·  ${g.studentClass}` : ""}
          </Text>
          <Text style={[styles.cardCodeLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>
            CLAIM CODE
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Copy claim code ${g.claimCode} for ${g.fullName}`}
            style={styles.cardCodeButton}
            onPress={async () => {
              await Clipboard.setStringAsync(g.claimCode);
              setCopied(g.userId);
              setTimeout(() => setCopied(null), 1500);
            }}
          >
            <Text style={[styles.cardCode, CompassFonts.displayBold, { color: colors.text }]}>
              {g.claimCode}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.cardHint, { color: colors.textMuted }]}>
            {copied === g.userId ? "Copied!" : "Tap the code to copy"}
          </Text>
          {!g.guidanceComplete && canGuideStage(g) ? (
            <Text style={[styles.guidancePending, { color: colors.warning ?? colors.textMuted }]}>Guide this student before printing a report.</Text>
          ) : null}
          {g.guidanceComplete ? (
            <Text style={[styles.guidancePath, { color: colors.textMuted }]}>Report context: {savedPathLabels[g.userId] || "Saved guidance path details are loading."}</Text>
          ) : null}
          <View style={styles.cardActions}>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => runCard(g.userId, (onRefused) => provisioningData.openLoginCard(g.userId, onRefused))}
              style={[styles.miniBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>⎙ Print card</Text>
             </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => runCard(g.userId, (onRefused) => provisioningData.downloadLoginCard(g.userId, `login_card_${g.fullName.replace(/\s+/g, "_")}.html`, onRefused))}
              style={[styles.miniBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>⇩ Download card</Text>
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => runCard(g.userId, (onRefused) => provisioningData.shareLoginCard(g.userId, g.fullName, g.claimCode, onRefused))}
              style={[styles.miniBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>↗ Share card</Text>
            </TouchableOpacity>
            {!g.guidanceComplete && canGuideStage(g) ? (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => router.push(`/(admin)/students/${encodeURIComponent(g.userId)}/guidance?student_class=${encodeURIComponent(g.studentClass ?? "")}&student_type=${encodeURIComponent(g.studentType ?? "")}&stream=${encodeURIComponent(g.stream ?? "")}` as never)}
                style={[styles.miniBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>Guide student</Text>
              </TouchableOpacity>
            ) : null}
            {g.guidanceComplete ? (
              <>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() =>
                    provisioningData.downloadReportDocx(
                      g.userId,
                      `career_report_${g.fullName.replace(/\s+/g, "_")}.docx`,
                    )
                  }
                  style={[styles.miniBtn, { borderColor: colors.border }]}
                >
                  <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>⇩ Download Word plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => provisioningData.shareReportDocx(g.userId, g.fullName)}
                  style={[styles.miniBtn, { borderColor: colors.border }]}
                >
                  <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>↗ Share Word plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => provisioningData.openReportHtml(g.userId)}
                  style={[styles.miniBtn, { borderColor: colors.border }]}
                >
                  <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>⎙ Print / save PDF plan</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => provisioningData.shareReportHtml(g.userId, g.fullName)}
                  style={[styles.miniBtn, { borderColor: colors.border }]}
                >
                  <Text style={[styles.miniBtnText, CompassFonts.bodyBold, { color: colors.text }]}>↗ Share PDF plan</Text>
                </TouchableOpacity>
              </>
            ) : null}
          </View>
          {cardFailure?.userId === g.userId ? (
            <Text accessibilityRole="alert" style={[styles.errorText, CompassFonts.bodyBold, { color: colors.danger, textAlign: "center" }]}>
              {cardFailure.message}
            </Text>
          ) : null}
        </View>
      ))}

      <PrimaryButton
        label={copied === "all" ? "Copied all codes!" : "Copy all codes"}
        onPress={copyAll}
      />
      <SecondaryButton label="Done" onPress={onDone} />
    </View>
  );
}

// ─────────────────────────────────────────────────────────────
// Small button primitives (match admin chrome tokens)
// ─────────────────────────────────────────────────────────────

/** One choice out of a few, as a row of pills. `who` is in the group's name: every row has the same choices. */
function PillPicker<T extends string>({
  label,
  hint,
  who,
  value,
  options,
  onChange,
  compact,
}: {
  label: string;
  hint?: string;
  who: string;
  value?: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const { colors } = useTheme();
  const chosen = options.findIndex((option) => option.value === value);
  return (
    <View style={[styles.streamPicker, compact && styles.streamPickerCompact]}>
      <Text style={[styles.streamPickerLabel, CompassFonts.bodyBold, { color: colors.textMuted }]}>{label}</Text>
      {hint && chosen < 0 ? <Text style={[styles.cardHint, { color: colors.textMuted }]}>{hint}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={`${label} for ${who}`} style={styles.streamPills} {...radioGroupKeys()}>
        {options.map((option, index) => {
          const active = option.value === value;
          return (
            <SpacePressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              {...a11yState({ checked: active })}
              {...(index === Math.max(chosen, 0) ? null : webNoTabStop())}
              onPress={() => onChange(option.value)}
              style={[
                styles.streamPill,
                {
                  borderColor: active ? colors.text : colors.border,
                  backgroundColor: active ? colors.text : colors.bg,
                },
              ]}
            >
              <Text
                style={[
                  styles.streamPillText,
                  CompassFonts.bodyBold,
                  { color: active ? colors.bg : colors.text },
                ]}
              >
                {option.label}
              </Text>
            </SpacePressable>
          );
        })}
      </View>
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  busy,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      disabled={busy}
      style={[styles.btnPrimary, { backgroundColor: colors.text, opacity: busy ? 0.6 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={colors.bg} />
      ) : (
        <Text style={[styles.btnPrimaryText, CompassFonts.bodyBold, { color: colors.bg }]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}

function SecondaryButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.btnSecondary, { borderColor: colors.border }]}
    >
      <Text style={[styles.btnSecondaryText, CompassFonts.bodyBold, { color: colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.xl },
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
    flexGrow: 1,
  },

  countRow: { flexDirection: "row", gap: Spacing.sm, flexWrap: "wrap" },
  countCard: {
    flex: 1,
    minWidth: 100,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    alignItems: "center",
    gap: Spacing.xs,
  },
  countValue: { fontSize: FontSize.xxl },
  countLabel: { fontSize: FontSize.xs, textAlign: "center" },
  privacyNote: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },

  emptyCard: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xxl,
    alignItems: "center",
    gap: Spacing.sm,
  },
  emptyGlyph: { fontSize: 30 },
  emptyTitle: { fontSize: FontSize.lg, textAlign: "center" },
  emptyBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.6, textAlign: "center", maxWidth: 440 },

  rosterRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  rosterName: { fontSize: FontSize.md },
  rosterMeta: { fontSize: FontSize.sm },
  badge: {
    fontSize: FontSize.xs,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    overflow: "hidden",
  },
  mergePanel: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  mergeCard: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  mergeNames: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flexWrap: "wrap",
  },
  mergeNameBlock: { flex: 1, minWidth: 180, gap: 2 },
  mergeLabel: {
    fontSize: FontSize.xs,
    textTransform: "uppercase",
  },
  mergeArrow: { fontSize: FontSize.lg },
  mergeReason: { fontSize: FontSize.xs },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  miniBtn: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 34,
  },
  miniBtnText: {
    fontSize: FontSize.xs,
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  confirmCard: {
    width: "100%",
    maxWidth: 520,
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    gap: Spacing.md,
  },

  lede: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  sectionTitle: { fontSize: FontSize.lg },
  errorText: { fontSize: FontSize.sm },

  gridRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderWidth: 2,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  checkmark: { color: "#fff", fontSize: 14 },
  input: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === "ios" ? Spacing.sm : Spacing.xs,
    fontSize: FontSize.md,
  },
  inputSmall: {
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Platform.OS === "ios" ? Spacing.xs : 2,
    fontSize: FontSize.sm,
    maxWidth: 160,
  },
  inputWithClear: {
    position: "relative",
    width: "100%",
  },
  clearableInput: { flex: 1, paddingRight: Spacing.xl * 2 },
  clearButton: {
    position: "absolute",
    right: Spacing.xs,
    top: 0,
    bottom: 0,
    paddingHorizontal: Spacing.xs,
    justifyContent: "center",
  },
  clearButtonText: { fontSize: FontSize.xs, fontWeight: "700" },
  reviewFlag: { fontSize: FontSize.xs, flexShrink: 1 },
  rowFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  rowRemove: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },

  cardOut: {
    borderWidth: 1,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    alignItems: "center",
    gap: Spacing.xs,
  },
  cardName: { fontSize: FontSize.md },
  cardCodeLabel: { fontSize: FontSize.xs, letterSpacing: 1.2, marginTop: Spacing.sm },
  // The code is up to 40 characters: on a phone it wraps inside the card.
  cardCodeButton: { maxWidth: "100%" },
  cardCode: { fontSize: FontSize.xxxl, lineHeight: FontSize.xxxl * 1.4, letterSpacing: 1, textAlign: "center" },
  cardHint: { fontSize: FontSize.xs },
  localRowsNote: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  guidancePending: { fontSize: FontSize.xs, textAlign: "center" },
  guidancePath: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.45, textAlign: "center" },
  streamPicker: { gap: Spacing.xs },
  streamPickerCompact: { flex: 1, minWidth: 180 },
  streamPickerLabel: {
    fontSize: FontSize.xs,
    textTransform: "uppercase",
  },
  streamPills: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  streamPill: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    minHeight: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  streamPillText: {
    fontSize: FontSize.xs,
  },

  btnPrimary: {
    borderRadius: Radius.full,
    paddingVertical: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  btnPrimaryText: { fontSize: FontSize.md },
  // Destructive confirm: danger fill, a border for forced-colors, and the same
  // 44px+ target as the other dialog button.
  btnDanger: { borderWidth: 2, paddingHorizontal: Spacing.lg, minHeight: 44 },
  noticeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm },
  btnSecondary: {
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    alignItems: "center",
  },
  btnSecondaryText: { fontSize: FontSize.sm },
});
