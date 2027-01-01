import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams, usePathname, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { DetailScaffold, RouteLine } from "@/components/careerIntelligence";
import { hasGuidanceReportContextForRoute, isGuidanceReportReadyForRoute } from "@/components/careerIntelligence/GuidanceReportButton";
import { careerData, PATH_SET_ASIDE_NOTICE, type GuidanceDomainSelection, type GuidanceReportPath } from "@/lib/careerData";
import { connectionLabel } from "@/lib/words";
import { HELD_ON_DEVICE } from "@/lib/heldOnDevice";
import { useAuth } from "@/hooks/useAuth";
import { isSessionChangedMessage, trayStatusMessage } from "@/lib/sessionChangedNotice";
import { SessionChangedAlert } from "@/components/careerIntelligence/SessionChangedAlert";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import { otherProgramme } from "@/lib/guidanceRecords";
import { changeGuidancePath, focusKey, forProgramme, lookUpProgrammeName, markKept, newSnapshotId, sameChoices, sameProgramme, savedRoute, SEAT_REFUSED, versionToReplace, withPageChanges } from "@/lib/guidanceSave";
import { ReplaceVersionPrompt } from "@/components/careerIntelligence/ReplaceVersionPrompt";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { learningInterestTypeForItem, recordLearningInterest, routeItemRemovalEvents } from "@/lib/learningInterest";
import { openStudentDocument, provisioningData, shareTextSummary } from "@/lib/provisioningData";
import { useExploreNav } from "@/lib/exploreNav";
import { guidanceContextQuery, type GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { careerRoleTierLabel, compareCareerRoles } from "@/lib/careerRoleOrdering";
import { rolesForArea, type AreaRoleOption } from "@/lib/areaRoleOptions";
import { currentAreaRoleSelections, studentDomainAreas } from "@/lib/studentDomainAreas";
import { studentSummary } from "@/lib/careerLabels";
import { isD078Snapshot, splitD078Part } from "@/lib/d078SnapshotShape";
import { loadD078Runtime, peekD078Runtime, type D078Runtime } from "@/lib/d078RuntimeAccess";
import { useD078Runtime } from "@/hooks/useD078Runtime";
import { useSetAsidePath } from "./useSetAsidePath";
import { queuedWork, waitingGuidancePath, whileChoosing } from "@/lib/careerCache";
import { useHearPlan } from "@/lib/useHearPlan";
import { useWaitingSave } from "./useWaitingSave";
import { serializeD078RouteStacks } from "@/lib/d078RouteStacks";
import { contextItemsToLearningCandidates } from "@/lib/guidedLearningPlanAdapter";
import { addToLearningPlan, buildLearningPlanStackSet, createLearningPlanReportSnapshot, learningPlanRouteKey, multiRouteWarnings, reorderLearningPlan, replaceAlternativeChoice, type LearningPlanCandidate, type LearningPlanRoute, type LearningPlanRouteSelection, type LearningPlanSnapshot } from "@/lib/guidedLearningPlan";
import type { LearningPlanShareCopy, LearningPlanShareInput } from "@/lib/learningPlanShare";
import { GuidedLearningTray } from "@/components/careerIntelligence/GuidedLearningTray";
import { usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { LearningPlanShareSheet } from "@/components/careerIntelligence/LearningPlanShareSheet";
import { comingSoon, pending, real, type DataState, type DomainMatchType, type DomainRoleSummary, type DomainRoleV2, type DomainV2, type GuidanceEvidence, type GuidanceEvidenceState } from "@/types/career";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, type ColorPalette } from "@/theme";
import { a11yToggle } from "@/components/onboarding/a11y";

const SAVED_TO_MY_WORLD = "Saved to My World.";
const SAVED_FOR_STUDENT = "Saved to this student’s guidance path.";
const OPENING_SAVED_ROUTE = "Opening your Social Sciences route…";

type Step = "domains" | "subgroups" | "roles" | "review";
type Snapshot = Record<string, unknown>;
type RoleEntry = { domain: DomainV2; subgroup?: DomainV2["subgroups"][number]; directOnly?: boolean };

function learningFocusId(entry: NonNullable<GuidanceReportPath["path"]["learningFocus"]>[number]): string {
  const layer = entry.contextLevel === "subgroup" ? "area" : entry.contextLevel;
  return `${layer}:${entry.contextKey}:${entry.itemType}:${entry.itemKey}`;
}

type LearningFocusEntry = NonNullable<GuidanceReportPath["path"]["learningFocus"]>[number];

function entryRouteKeys(entry: LearningFocusEntry): string[] {
  return Array.isArray(entry.routeKeys) ? [...new Set(entry.routeKeys.filter(Boolean))] : [];
}

function removeEntryFromRoute(entry: LearningFocusEntry, routeKey: string, allRouteKeys: string[]): LearningFocusEntry | null {
  const keys = entryRouteKeys(entry);
  // Entries created before route-local membership existed were global. Convert
  // them to explicit membership before removing only the current route.
  const remaining = (keys.length ? keys : allRouteKeys).filter((key) => key !== routeKey);
  return remaining.length ? { ...entry, routeKeys: [...new Set(remaining)] } : null;
}

function addEntryToRoute(entry: LearningFocusEntry, routeKey: string): LearningFocusEntry {
  const keys = entryRouteKeys(entry);
  // A legacy/global choice remains global when it is selected again.
  return keys.length ? { ...entry, routeKeys: [...new Set([...keys, routeKey])] } : entry;
}

function routeFor(domainId: string, subgroupId?: string, roleId?: string, programmeId?: string): LearningPlanRoute {
  return { programmeId, domainId, ...(subgroupId ? { areaId: subgroupId } : {}), ...(roleId ? { roleId } : {}) };
}

function item(id: string, name: string, extra: Snapshot = {}): Snapshot {
  return { id, name, ...extra };
}

function domainItem(id: string, name: string, extra: Partial<GuidanceDomainSelection> = {}): GuidanceDomainSelection {
  return { id, name, ...extra };
}

function relationLabel(matchType?: DomainMatchType): string {
  return connectionLabel(matchType);
}

function evidenceLabel(state: GuidanceEvidenceState): string {
  if (state === "source_backed") return "Based on a named source";
  if (state === "context_only") return "Context available";
  if (state === "limited") return "Limited information";
  if (state === "pending") return "Being reviewed";
  return "Not available";
}

function EvidenceSummary({ colors, evidence }: { colors: ColorPalette; evidence?: GuidanceEvidence }) {
  if (!evidence) return null;
  return <View accessibilityLabel="Guidance coverage" style={styles.evidenceSummary}>
    <Text style={[styles.evidenceTitle, { color: colors.textRole.muted }]}>Where this guidance applies</Text>
    <View style={styles.evidenceItems}>
      {[{ label: "Nigeria", lens: evidence.nigeria }, { label: "Remote", lens: evidence.remote }, { label: "Global", lens: evidence.global }].map(({ label, lens }) => <View key={label} style={[styles.evidenceItem, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        <Text style={[styles.evidenceLabel, { color: colors.textRole.primary }]}>{label}</Text>
        <Text style={[styles.evidenceState, { color: colors.textRole.muted }]}>{evidenceLabel(lens.state)}</Text>
      </View>)}
    </View>
  </View>;
}

export default function GuidedFieldSelectionScreen() {
  const params = useLocalSearchParams<{
    programme_id?: string;
    domain_id?: string;
    area_id?: string;
    role_id?: string;
    jamb_programme_id?: string;
    school_id?: string;
    user_type?: string;
    journey_mode?: string;
    guidance_student_id?: string;
    focus?: string;
    open_tray?: string;
    guidance_target?: string;
    snapshot_id?: string;
  }>();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const persistentDock = usePersistentLearningPlanDock();
  const { colors } = useTheme();
  const targetStudentId = params.guidance_student_id ? String(params.guidance_student_id) : undefined;
  const programmeId = params.jamb_programme_id ? String(params.jamb_programme_id) : params.programme_id ? String(params.programme_id) : undefined;
  const guidanceContext: GuidanceRouteContext = {
    programmeId,
    domainId: params.domain_id ? String(params.domain_id) : undefined,
    areaId: params.area_id ? String(params.area_id) : undefined,
    roleId: params.role_id ? String(params.role_id) : undefined,
    jambProgrammeId: params.jamb_programme_id ? String(params.jamb_programme_id) : undefined,
    schoolId: params.school_id ? String(params.school_id) : undefined,
    userType: params.user_type ? String(params.user_type) : undefined,
    journeyMode: params.journey_mode ? String(params.journey_mode) : undefined,
    guidanceTarget: params.guidance_target ? String(params.guidance_target) : undefined,
    guidanceStudentId: targetStudentId,
    focused: params.focus === "guidance",
  };
  const sessionOnlyGuidance = Boolean(
    guidanceContext.guidanceTarget && guidanceContext.guidanceTarget !== "authorised_student",
  );
  const [state, setState] = useState<DataState<DomainV2[]>>(() => pending("Loading the fields connected to this programme..."));
  const [path, setPath] = useState<GuidanceReportPath["path"]>({});
  const [step, setStep] = useState<Step>("domains");
  const [saving, setSaving] = useState(false);
  const [trayMode, setTrayMode] = useState<"icon" | "compact" | "mid" | "full">(params.open_tray === "1" ? "mid" : "icon");
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const [notice, setNotice] = useState<string | null>(null);
  // What the last save said, if it did not go through. A later save that does
  // takes away only this, never a message about something else.
  const saveNotice = useRef<string | null>(null);
  const forgetFailedSave = () => {
    const untrue = saveNotice.current;
    saveNotice.current = null;
    setNotice((current) => (current === untrue ? null : current));
  };
  const saveWaits = useWaitingSave(setNotice, (landed) => {
    // The account has it now, so nothing from before it counts.
    if (landed) heldBefore.current = false;
    if (landed && heldRef.current) knownRef.current = knownRef.current.slice(knownRef.current.lastIndexOf(heldRef.current));
  });
  const [setAside, setSetAside] = useState(false);
  const [shareSheetVisible, setShareSheetVisible] = useState(false);
  const [shareInput, setShareInput] = useState<LearningPlanShareInput>({});
  const [roleDetails, setRoleDetails] = useState<Record<string, DomainRoleV2>>({});
  const [retryKey, setRetryKey] = useState(0);
  const saveSequence = useRef(0);
  const pathRef = useRef<GuidanceReportPath["path"]>({});
  // The path this page's choices were made on, and the route's ids: the one it
  // showed first and this page's own saves of it.
  const baseRef = useRef<GuidanceReportPath["path"]>({});
  /** What this page has sent since then without an answer that it arrived. */
  const unsureRef = useRef<GuidanceReportPath["path"][]>([]);
  /**
   * What the learner's choices are compared with, to say whether any is unsaved:
   * the path the page opened with or last saved, then every one sent or held
   * since that the account may have instead.
   */
  const knownRef = useRef<GuidanceReportPath["path"][]>([{}]);
  /** Learning items the page took out by itself, because they are no longer offered. */
  const notOfferedRef = useRef(new Set<string>());
  /** The last save that waits on this device. */
  const heldRef = useRef<GuidanceReportPath["path"] | null>(null);
  /** Choices from an earlier visit still wait on this device, so the page opened with them. */
  const heldBefore = useRef(false);
  const settled = (at: GuidanceReportPath["path"]) => {
    knownRef.current = [at];
    notOfferedRef.current = new Set();
    heldRef.current = null;
    heldBefore.current = false;
  };
  const routeIds = useRef<string[]>([]);
  const shownRef = useRef<GuidanceReportPath["path"]>({});
  const showPath = (shown: GuidanceReportPath["path"], stored = shown) => {
    baseRef.current = stored;
    unsureRef.current = [];
    settled(shown);
    // What an earlier save said, or still has to say, is about choices that are no longer here.
    saveSequence.current += 1;
    setSaving(false);
    setRetrySave(null);
    forgetFailedSave();
    pathRef.current = shown;
    shownRef.current = shown;
    routeIds.current = typeof shown.learningPlanSnapshot?.snapshotId === "string" ? [shown.learningPlanSnapshot.snapshotId] : [];
    setPath(shown);
  };
  /** The choices on screen are not saved. Without `run`, trying again does not help. `review`: they are, but the review is not. */
  const [retrySave, setRetrySave] = useState<{ run?: () => void; review?: boolean } | null>(null);
  const [cleared, setCleared] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<{ version: Snapshot; run: () => void } | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const pathname = usePathname();
  const beginChoice = useSetAsidePath(!targetStudentId && !sessionOnlyGuidance, user?.id, pathname, (accountPath, waitingForChoice) => {
    setSetAside(waitingForChoice);
    if (!accountPath) return;
    showPath(accountPath);
    persistentDock?.dismiss(); // it shows the old path; a plan in the new one opens it again
    setNotice(null);
  });

  // A field, area or role page opened from here can change the plan. While this
  // page shows the stored one, with nothing unsaved, it follows.
  const planPage = useRef({}).current;
  useHearPlan(sessionOnlyGuidance ? undefined : targetStudentId ?? user?.id, !targetStudentId, planPage, (stored) => {
    if (!stored || pathRef.current !== baseRef.current || unsureRef.current.length) return;
    if ((stored.programme || pathRef.current.programme) && !sameProgramme(stored.programme, pathRef.current.programme)) return;
    const waits = saveNotice.current;
    showPath(stored);
    if (!waits) return;
    heldBefore.current = true;
    saveNotice.current = waits;
    setNotice(waits);
  });

  useEffect(() => {
    let active = true;
    setState(pending("Loading the fields connected to this programme..."));
    void (async () => {
       let savedPath: GuidanceReportPath["path"] = {};
       if (targetStudentId) {
         const saved = await provisioningData.getGuidancePath(targetStudentId).catch(() => null);
         if (!saved) {
           if (active) setState(comingSoon("This student’s saved guidance could not be loaded. Try again."));
           return;
         }
         savedPath = (saved?.path ?? {}) as GuidanceReportPath["path"];
       } else if (!sessionOnlyGuidance) {
         const saved = await careerData.getGuidancePath();
         if (saved.status !== "real" && user && user.auth_provider !== "guest") {
           // Not an empty path: choosing on one would replace what is saved.
           if (active) setState(comingSoon(saved.meta?.notice ?? "Your saved guidance path is temporarily unavailable."));
           return;
         }
         savedPath = saved.status === "real" && saved.data ? saved.data.path : {};
       }
      const storedPath = savedPath;
      const selectedSnapshot = savedRoute(savedPath, params.snapshot_id ? String(params.snapshot_id) : undefined);
      const savedContext = selectedSnapshot?.reportPathContext;
      if (savedContext && typeof savedContext === "object") {
        savedPath = {
          // What this version does not say is not taken from choices made for another programme.
          ...(selectedSnapshot && otherProgramme(selectedSnapshot, savedPath) ? forProgramme(savedPath, (savedContext as Snapshot).programme as Snapshot) : savedPath),
          ...(savedContext as Partial<GuidanceReportPath["path"]>),
          learningPlanSnapshot: selectedSnapshot,
          resume: { ...(savedPath.resume ?? {}), stage: "review", status: "in_progress", mode: "guided" },
        };
      }
      // This page is for another programme than the saved choices: it starts
      // without them. Nothing changes on the account until a choice is made.
      const pageProgramme = { id: params.programme_id, jambProgrammeId: params.jamb_programme_id };
      if (programmeId && savedPath.programme && !sameProgramme(savedPath.programme, pageProgramme)) {
        const name = await lookUpProgrammeName(programmeId, guidanceContext.jambProgrammeId);
        if (name) savedPath = forProgramme(savedPath, { id: programmeId, name });
      }
      const waits = !targetStudentId && !sessionOnlyGuidance && Boolean((await queuedWork())?.guidance && await waitingGuidancePath());
      if (active) {
        showPath(savedPath, storedPath);
        if (waits) {
          heldBefore.current = true;
          saveNotice.current = HELD_ON_DEVICE;
          setNotice(HELD_ON_DEVICE);
          saveWaits({ said: HELD_ON_DEVICE, then: null });
        }
        const savedStage = String((savedPath.resume as Snapshot | undefined)?.stage ?? "");
        if (["domains", "subgroups", "roles", "review"].includes(savedStage)) setStep(savedStage as Step);
      }

      let domains: DomainV2[] = [];
      const loadLinkedDomains = async (links: { domainId: string; matchType?: DomainMatchType }[]) => {
        const matchById = new Map(links.map((link) => [link.domainId, link.matchType]));
        const loaded = await Promise.all(links.map((link) => careerData.getDomainV2ForStudent(link.domainId)));
        return loaded
          .filter((entry): entry is DataState<DomainV2> & { data: DomainV2 } => Boolean(entry.data))
          .map((entry) => ({ ...entry.data, programmeMatchType: matchById.get(entry.data.id) }));
      };
      if (programmeId) {
        if (params.jamb_programme_id) {
          const linked = await careerData.getJambProgrammeDomains(programmeId);
          if (linked.status !== "real") {
            if (active) setState({ status: linked.status, data: null, meta: linked.meta });
            return;
          }
          const links = linked.status === "real" && linked.data ? linked.data.domains : [];
        domains = (await loadLinkedDomains(links)).map((domain) => ({ ...domain, subgroups: studentDomainAreas(domain) }));
        } else {
          const programme = await careerData.getProgrammeForStudent(programmeId);
          if (programme.status !== "real") {
            if (active) setState({ status: programme.status, data: null, meta: programme.meta });
            return;
          }
          const links = programme.status === "real" && programme.data ? programme.data.domains ?? [] : [];
          domains = await loadLinkedDomains(links);
        }
        // A programme route must remain programme-scoped. Do not replace an
        // empty or partially unavailable mapping with the entire domain
        // catalogue: that would present unrelated domains as valid guidance.
        if (active) {
          setState(domains.length ? real(domains) : comingSoon("No mapped fields are available for this programme yet."));
        }
        return;
      }
      if (!domains.length) {
        const clusters = await careerData.getDomainClusters();
        if (clusters.status !== "real") {
          if (active) setState({ status: clusters.status, data: null, meta: clusters.meta });
          return;
        }
        const links = clusters.status === "real" && clusters.data ? clusters.data.flatMap((group) => group.domains) : [];
        const loaded = await Promise.all(links.map((link) => careerData.getDomainV2ForStudent(link.id)));
        domains = loaded.filter((entry): entry is DataState<DomainV2> & { data: DomainV2 } => Boolean(entry.data)).map((entry) => ({ ...entry.data, subgroups: studentDomainAreas(entry.data) }));
      }
      if (active) {
        setState(domains.length ? real(domains) : comingSoon("No fields are available yet."));
      }
    })();
    return () => { active = false; };
  }, [params.jamb_programme_id, params.snapshot_id, programmeId, targetStudentId, retryKey]);

  const domains = state.data ?? [];
  /** Nothing the learner chose is missing from the account, as far as this page can know. */
  const nothingUnsaved = (at: GuidanceReportPath["path"]) => {
    const current = (of: GuidanceReportPath["path"]) => ({ ...of, roles: currentAreaRoleSelections(of.roles ?? [], domains) });
    return knownRef.current.every((known) => sameChoices(current(known), current(at), notOfferedRef.current));
  };
  useEffect(() => {
    let active = true;
    const selectedRoleEntries = currentAreaRoleSelections(path.roles ?? [], domains);
    const roleKeys = [...new Set(selectedRoleEntries.map((entry) => String(entry.id ?? "")).filter(Boolean))];
    if (!roleKeys.length) {
      // Functional update: `domains` is a fresh [] on every render while loading,
      // so a new `{}` each time would re-render without end.
      setRoleDetails((previous) => (Object.keys(previous).length ? {} : previous));
      return () => { active = false; };
    }
    void Promise.all(roleKeys.map(async (roleKey) => {
      const selection = selectedRoleEntries.find((entry) => String(entry.id ?? "") === roleKey);
      const areaId = selection?.subgroupId ? String(selection.subgroupId) : undefined;
      const loaded = await careerData.getRoleV2ForStudent(roleKey, programmeId, areaId);
      return loaded.status === "real" && loaded.data ? [roleKey, loaded.data] as const : null;
    })).then((entries) => {
      if (!active) return;
      setRoleDetails(Object.fromEntries(entries.filter((entry): entry is readonly [string, DomainRoleV2] => Boolean(entry))));
    });
    return () => { active = false; };
  }, [domains, path.roles, programmeId]);
  const selectedDomainIds = useMemo(() => new Set((path.domains ?? []).map((entry) => String(entry.id ?? ""))), [path.domains]);
  const selectedSubgroupIds = useMemo(() => new Set((path.subgroups ?? []).map((entry) => String(entry.id ?? ""))), [path.subgroups]);
  const selectedRoleSelections = useMemo(() => currentAreaRoleSelections(path.roles ?? [], domains), [domains, path.roles]);
  const selectedRoleIds = useMemo(() => new Set(selectedRoleSelections.map((entry) => String(entry.id ?? ""))), [selectedRoleSelections]);
  const hasSavedD078Route = isD078Snapshot(path.learningPlanSnapshot);
  useD078Runtime(hasSavedD078Route);
  // Set while a saved D078 route waits for its data; cleared on leaving.
  const waitingAtPath = useRef<string | null>(null);
  const stopWaiting = useCallback(() => {
    waitingAtPath.current = null;
    setNotice((current) => current === OPENING_SAVED_ROUTE ? null : current);
  }, []);
  useEffect(() => stopWaiting, [pathname, stopWaiting]);
  const openDomain = (domain: DomainV2, d078: D078Runtime | null) => {
    const snapshot = path.learningPlanSnapshot as Snapshot | undefined;
    const savedD078 = d078?.d078SelectionFromSnapshot(snapshot, programmeId);
    const savedD078Stacks = d078?.d078RouteStacksFromSnapshot(snapshot, programmeId);
    // Reopening a route is navigation, not a save action. Carry the selected
    // route in the URL so the destination can render it immediately; never
    // wait for a guidance-path write before opening the domain page.
    const contextQuery = guidanceContextQuery({ ...guidanceContext, focused: true, openedFrom: "guidance" }, { includeProgrammeId: true });
    const query = [
      contextQuery,
      domain.id === "D078" && savedD078 ? `d078_selection=${encodeURIComponent(JSON.stringify(savedD078))}` : "",
      domain.id === "D078" && routeIds.current.length ? `snapshot_id=${encodeURIComponent(routeIds.current.at(-1)!)}` : "",
      domain.id === "D078" && savedD078Stacks ? `d078_route_stacks=${encodeURIComponent(serializeD078RouteStacks(savedD078Stacks))}` : "",
    ]
      .filter(Boolean).join("&");
    router.push(`${exploreNav.base}/domain/${domain.id}${query ? `?${query}` : ""}` as never);
  };
  const viewDomain = (domain: DomainV2) => {
    const runtime = peekD078Runtime();
    if (runtime || domain.id !== "D078" || !hasSavedD078Route) {
      stopWaiting();
      openDomain(domain, runtime);
      return;
    }
    // Web only: the saved route cannot be checked until the D078 data arrives.
    if (waitingAtPath.current === pathname) return;
    waitingAtPath.current = pathname;
    setNotice(OPENING_SAVED_ROUTE);
    loadD078Runtime().then(
      (loaded) => {
        if (waitingAtPath.current !== pathname) return;
        waitingAtPath.current = null;
        setNotice(null);
        openDomain(domain, loaded);
      },
      () => {
        if (waitingAtPath.current !== pathname) return;
        waitingAtPath.current = null;
        setNotice("We couldn’t load your Social Sciences route. Check your connection, then try again or reload the page.");
      },
    );
  };
  const primaryDomainId = String(path.domains?.find((entry) => entry.intent === "primary")?.id ?? path.domains?.[0]?.id ?? "");
  const selectionsOf = (of: GuidanceReportPath["path"]) => {
    const has = (entries: { id?: unknown }[] | undefined, id: string) => (entries ?? []).some((entry) => String(entry.id ?? "") === id);
    const selectedDomains = domains.filter((domain) => has(of.domains, domain.id));
    const selectedSubgroups = selectedDomains.flatMap((domain) => studentDomainAreas(domain).filter((subgroup) => has(of.subgroups, subgroup.id)).map((subgroup) => ({ domain, subgroup })));
    return { selectedDomains, selectedSubgroups, selectedRoleSelections: currentAreaRoleSelections(of.roles ?? [], domains) };
  };
  const { selectedDomains, selectedSubgroups } = selectionsOf(path);
  const directRoleDomains = selectedDomains.filter((domain) => domain.id !== "D078" && domain.roles.some((role) =>
    role.guidanceAvailable !== false && (domain.id === "D078" ? !(role.areaIds?.length) : !role.subgroupId)
  ));
  const showSubgroupStep = selectedDomains.length === 0 || selectedDomains.some((domain) => studentDomainAreas(domain).length > 0);
  const displayedStep: Step = !showSubgroupStep && step === "subgroups" ? "roles" : step;
  const reportContextReady = hasGuidanceReportContextForRoute(path as Record<string, unknown>, {
    programmeId: guidanceContext.programmeId,
    schoolId: guidanceContext.schoolId,
  });
  const reviewComplete = isGuidanceReportReadyForRoute(path as Record<string, unknown>, {
    programmeId: guidanceContext.programmeId,
    schoolId: guidanceContext.schoolId,
  });
  const reportDocumentPath = targetStudentId
    ? `/api/provisioning/students/${encodeURIComponent(targetStudentId)}/report.html`
    : "/api/student/report.html";
  const roleEntries: RoleEntry[] = [
    ...selectedSubgroups,
    ...directRoleDomains.map((domain) => ({ domain, directOnly: studentDomainAreas(domain).length > 0 })),
  ];
  const visibleSteps: Step[] = showSubgroupStep ? ["domains", "subgroups", "roles", "review"] : ["domains", "roles", "review"];

  /**
   * Build the live route preview from reviewed contextual records already
   * returned by the domain API. Empty/review-only records stay out of the
   * stack; the tray may still show area names as advisory options at the
   * domain stop point.
   */
  const planFor = (path: GuidanceReportPath["path"], roleDetails: Record<string, DomainRoleV2>) => {
    const { selectedDomains, selectedSubgroups, selectedRoleSelections } = selectionsOf(path);
    const contextItems = [
      ...selectedDomains.flatMap((domain) => domain.contextItems ?? []),
      ...selectedSubgroups.flatMap(({ subgroup }) => subgroup.contextItems ?? []),
      ...Object.values(roleDetails).flatMap((role) => role.contextItems ?? []),
    ];
    const candidates = contextItemsToLearningCandidates(contextItems);
    const selectedIds = (path.learningFocus ?? []).map(learningFocusId);
    const focusEntries = path.learningFocus ?? [];
    const routes: LearningPlanRouteSelection[] = [];
    const routeLabels: Record<string, { programme?: string; domain?: string; area?: string; role?: string }> = {};
    const advisoryAreaLabels: Record<string, string[]> = {};
    const addRoute = (route: LearningPlanRoute, labels: { domain: string; area?: string; role?: string }, advisoryAreas: string[] = []) => {
      const key = learningPlanRouteKey(route);
      const routeSelectedIds = focusEntries
        .filter((entry) => {
          const keys = entryRouteKeys(entry);
          return !keys.length || keys.includes(key);
        })
        .map(learningFocusId);
      routes.push({
        route,
        selectedIds: routeSelectedIds,
        removedIds: path.learningPlanRemovedIdsByRoute?.[key] ?? [],
        order: path.learningPlanOrderByRoute?.[key] ?? routeSelectedIds,
      });
      routeLabels[key] = { programme: String((path.programme as Snapshot | undefined)?.name ?? "Programme"), ...labels };
      if (advisoryAreas.length) advisoryAreaLabels[key] = advisoryAreas;
    };

    selectedDomains.forEach((domain) => {
      const areas = selectedSubgroups.filter(({ domain: selectedDomain }) => selectedDomain.id === domain.id);
      const domainRoles = selectedRoleSelections.filter((entry) => String(entry.domainId ?? "") === domain.id);
      if (areas.length) {
        areas.forEach(({ subgroup }) => {
          const areaRoles = domainRoles.filter((entry) => String(entry.subgroupId ?? "") === subgroup.id);
          if (areaRoles.length) {
            areaRoles.forEach((entry) => addRoute(routeFor(domain.id, subgroup.id, String(entry.id ?? ""), programmeId), { domain: domain.name, area: subgroup.name, role: String(entry.name ?? "Job") }));
          } else {
            addRoute(routeFor(domain.id, subgroup.id, undefined, programmeId), { domain: domain.name, area: subgroup.name });
          }
        });
      } else {
        const directRoles = domainRoles.filter((entry) => !entry.subgroupId);
        if (directRoles.length) {
          directRoles.forEach((entry) => addRoute(routeFor(domain.id, undefined, String(entry.id ?? ""), programmeId), { domain: domain.name, role: String(entry.name ?? "Job") }));
        } else {
          addRoute(routeFor(domain.id, undefined, undefined, programmeId), { domain: domain.name }, domain.subgroups.map((subgroup) => subgroup.name));
        }
      }
    });

    return {
      stackSet: buildLearningPlanStackSet({
        routes,
        domainItems: candidates.filter((candidate) => candidate.layer === "domain"),
        areaItems: candidates.filter((candidate) => candidate.layer === "area"),
        roleItems: candidates.filter((candidate) => candidate.layer === "role"),
      }),
      routeLabels,
      advisoryAreaLabels,
      routeSelections: routes,
      selectedIds,
      candidates,
      candidateSources: Object.fromEntries(candidates.flatMap((candidate) => {
        const source = contextItems.find((contextItem) => {
          const layer = contextItem.contextLevel === "subgroup" ? "area" : contextItem.contextLevel;
          return `${layer}:${contextItem.contextKey}:${contextItem.itemType}:${contextItem.itemKey}` === candidate.id;
        });
        return source ? [[candidate.id, source] as const] : [];
      })),
    };
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- planFor reads only these
  const guidedPlan = useMemo(() => planFor(path, roleDetails), [path, domains, programmeId, roleDetails]);

  const analyticsRouteLabel = (routeKey: string) => {
    const route = guidedPlan.routeLabels[routeKey];
    return [
      String((pathRef.current.programme as Snapshot | undefined)?.name ?? ""),
      route?.domain,
      route?.area,
      route?.role,
    ].filter(Boolean).join(" → ").slice(0, 420);
  };

  const recordFocusRemovalsForRoutes = (currentPath: GuidanceReportPath["path"], routeKeys: string[]) => {
    const events = routeItemRemovalEvents(currentPath.learningFocus ?? [], routeKeys, (routeKey) => {
      const route = guidedPlan.stackSet.stacks.find((stack) => learningPlanRouteKey(stack.route) === routeKey)?.route;
      return {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String(route?.programmeId ?? (currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: route?.domainId,
        area_id: route?.areaId,
        role_id: route?.roleId,
        route_label: analyticsRouteLabel(routeKey),
      };
    });
    for (const event of events) {
      recordLearningInterest(user?.id, event.action, event.entity_type, event.entity_id, event.entity_label, event.context);
    }
  };

  const removeLearningFocus = (routeKey: string, itemId: string) => {
    const currentPath = pathRef.current;
    const allRouteKeys = guidedPlan.stackSet.stacks.map((stack) => learningPlanRouteKey(stack.route));
    const removedEntry = (currentPath.learningFocus ?? []).find((entry) => learningFocusId(entry) === itemId);
    if (removedEntry) {
      recordLearningInterest(user?.id, "selection_removed", learningInterestTypeForItem(removedEntry.itemType), removedEntry.itemKey, removedEntry.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: removedEntry.domainId || guidedPlan.stackSet.stacks.find((entry) => learningPlanRouteKey(entry.route) === routeKey)?.route.domainId,
        route_label: analyticsRouteLabel(routeKey),
        selection_scope_id: routeKey,
        area_id: removedEntry.contextLevel === "subgroup" ? removedEntry.contextKey : undefined,
        role_id: removedEntry.contextLevel === "role" ? removedEntry.contextKey : undefined,
      });
    }
    const nextFocus = (currentPath.learningFocus ?? []).flatMap((entry) => {
      if (learningFocusId(entry) !== itemId) return [entry];
      const remaining = removeEntryFromRoute(entry, routeKey, allRouteKeys);
      return remaining ? [remaining] : [];
    });
    const removedIds = [...new Set([...(currentPath.learningPlanRemovedIds ?? []), itemId])];
    const removedByRoute = { ...(currentPath.learningPlanRemovedIdsByRoute ?? {}) };
    removedByRoute[routeKey] = [...new Set([...(removedByRoute[routeKey] ?? []), itemId])];
    updateDraft({ ...currentPath, learningFocus: nextFocus, learningPlanRemovedIds: removedIds, learningPlanRemovedIdsByRoute: removedByRoute });
    setNotice(`Removed from the ${routeKey} learning focus.`);
  };

  const selectLearningFocus = (routeKey: string, candidate: LearningPlanCandidate) => {
    const stack = guidedPlan.stackSet.stacks.find((entry) => learningPlanRouteKey(entry.route) === routeKey);
    const source = guidedPlan.candidateSources[candidate.id];
    if (!stack || !source) {
      setNotice("This learning item is not available in the current reviewed route.");
      return;
    }
    const result = addToLearningPlan({ route: stack.route, selectedIds: stack.selectedIds }, candidate, guidedPlan.candidates);
    if (result.conflicts.length) {
      setNotice(`${candidate.name} is an alternative to another selected item. Use Compare options to choose one.`);
      return;
    }
    if (result.blockedByPrerequisites.length) {
      const prerequisiteNames = result.blockedByPrerequisites
        .map((id) => guidedPlan.candidates.find((item) => item.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      setNotice(`Choose the prerequisite first${prerequisiteNames ? `: ${prerequisiteNames}` : ""}.`);
      return;
    }
    const currentPath = pathRef.current;
    const currentFocus = currentPath.learningFocus ?? [];
    const existing = currentFocus.find((entry) => learningFocusId(entry) === candidate.id);
    const nextEntry: LearningFocusEntry = existing ?? {
      id: candidate.id,
      name: source.name,
      contextLevel: source.contextLevel,
      contextKey: source.contextKey,
      itemType: source.itemType,
      itemKey: source.itemKey,
      domainId: source.domainId,
      routeKeys: [routeKey],
      ...(source.contextLevel === "subgroup" ? { subgroupId: source.contextKey } : {}),
    };
    const nextFocus = existing
      ? currentFocus.map((entry) => learningFocusId(entry) === candidate.id ? addEntryToRoute(entry, routeKey) : entry)
      : [...currentFocus, nextEntry];
    if (!existing || !entryRouteKeys(existing).includes(routeKey)) {
      recordLearningInterest(user?.id, "selection_added", learningInterestTypeForItem(source.itemType), source.itemKey, source.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String(stack.route.programmeId ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: source.domainId || stack.route.domainId,
        area_id: source.contextLevel === "subgroup" ? source.contextKey : stack.route.areaId,
        role_id: source.contextLevel === "role" ? source.contextKey : stack.route.roleId,
        route_label: analyticsRouteLabel(routeKey),
        selection_scope_id: routeKey,
      });
    }
    const removedByRoute = { ...(currentPath.learningPlanRemovedIdsByRoute ?? {}) };
    removedByRoute[routeKey] = (removedByRoute[routeKey] ?? []).filter((id) => id !== candidate.id);
    updateDraft({
      ...currentPath,
      learningFocus: nextFocus,
      learningPlanRemovedIds: (currentPath.learningPlanRemovedIds ?? []).filter((id) => id !== candidate.id),
      learningPlanRemovedIdsByRoute: removedByRoute,
    });
    setNotice(`Added ${source.name} to this route.`);
  };

  const selectAlternative = (routeKey: string, group: string, candidate: LearningPlanCandidate) => {
    const stack = guidedPlan.stackSet.stacks.find((entry) => learningPlanRouteKey(entry.route) === routeKey);
    const comparison = stack?.alternatives.find((entry) => entry.group === group);
    const source = guidedPlan.candidateSources[candidate.id];
    if (!stack || !comparison || candidate.alternativeGroup !== group
      || !comparison.options.some((option) => option.id === candidate.id) || !source) {
      setNotice("This option is not available in the current reviewed route.");
      return;
    }
    const currentPath = pathRef.current;
    const currentFocus = currentPath.learningFocus ?? [];
    const competingIds = new Set(comparison.options.map((option) => option.id).filter((id) => id !== candidate.id));
    const replacement = replaceAlternativeChoice(
      { route: stack.route, selectedIds: stack.selectedIds },
      candidate,
      guidedPlan.candidates,
    );
    if (!replacement.selection.selectedIds.includes(candidate.id)) {
      const prerequisiteNames = replacement.blockedByPrerequisites
        .map((id) => guidedPlan.candidates.find((item) => item.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      setNotice(replacement.blockedByPrerequisites.length
        ? `Choose the prerequisite first${prerequisiteNames ? `: ${prerequisiteNames}` : ""}. Your current option is unchanged.`
        : "This option is not available for personal selection on the current route.");
      return;
    }
    const allRouteKeys = guidedPlan.stackSet.stacks.map((stack) => learningPlanRouteKey(stack.route));
    const nextFocusWithoutCompeting = currentFocus.flatMap((entry) => {
      if (!competingIds.has(learningFocusId(entry))) return [entry];
      const remaining = removeEntryFromRoute(entry, routeKey, allRouteKeys);
      return remaining ? [remaining] : [];
    });
    const existing = currentFocus.find((entry) => learningFocusId(entry) === candidate.id);
    const nextEntry: LearningFocusEntry = existing ?? {
      id: candidate.id,
      name: source.name,
      contextLevel: source.contextLevel,
      contextKey: source.contextKey,
      itemType: source.itemType,
      itemKey: source.itemKey,
      domainId: source.domainId,
      routeKeys: [routeKey],
      ...(source.contextLevel === "subgroup" ? { subgroupId: source.contextKey } : {}),
    };
    const nextFocus = existing
      ? nextFocusWithoutCompeting.map((entry) => learningFocusId(entry) === candidate.id ? addEntryToRoute(entry, routeKey) : entry)
      : [...nextFocusWithoutCompeting, nextEntry];
    for (const entry of currentFocus.filter((choice) => competingIds.has(learningFocusId(choice))
      && entryRouteKeys(choice).includes(routeKey))) {
      recordLearningInterest(user?.id, "selection_removed", learningInterestTypeForItem(entry.itemType), entry.itemKey, entry.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String(stack.route.programmeId ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: entry.domainId || stack.route.domainId,
        area_id: entry.contextLevel === "subgroup" ? entry.contextKey : stack.route.areaId,
        role_id: entry.contextLevel === "role" ? entry.contextKey : stack.route.roleId,
        route_label: analyticsRouteLabel(routeKey),
        selection_scope_id: routeKey,
      });
    }
    if (!existing || !entryRouteKeys(existing).includes(routeKey)) {
      recordLearningInterest(user?.id, "selection_added", learningInterestTypeForItem(source.itemType), source.itemKey, source.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String(stack.route.programmeId ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: source.domainId || stack.route.domainId,
        area_id: source.contextLevel === "subgroup" ? source.contextKey : stack.route.areaId,
        role_id: source.contextLevel === "role" ? source.contextKey : stack.route.roleId,
        route_label: analyticsRouteLabel(routeKey),
        selection_scope_id: routeKey,
      });
    }
    const removedByRoute = { ...(currentPath.learningPlanRemovedIdsByRoute ?? {}) };
    removedByRoute[routeKey] = (removedByRoute[routeKey] ?? []).filter((id) => id !== candidate.id && !competingIds.has(id));
    updateDraft({
      ...currentPath,
      learningFocus: nextFocus,
      learningPlanRemovedIds: (currentPath.learningPlanRemovedIds ?? []).filter((id) => id !== candidate.id && !competingIds.has(id)),
      learningPlanRemovedIdsByRoute: removedByRoute,
    });
    setNotice(`Selected ${source.name} in the ${group} comparison. The other options remain available to compare.`);
  };

  const reorderLearningFocus = (routeKey: string, itemId: string, beforeId?: string) => {
    const stack = guidedPlan.stackSet.stacks.find((entry) => learningPlanRouteKey(entry.route) === routeKey);
    if (!stack) return;
    const currentOrder = stack.selectedIds;
    const result = reorderLearningPlan(
      { route: stack.route, selectedIds: currentOrder },
      currentOrder,
      itemId,
      beforeId,
      guidedPlan.candidates,
    );
    if (result.blockedByPrerequisites.length) {
      const names = result.blockedByPrerequisites
        .map((id) => guidedPlan.candidates.find((candidate) => candidate.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      setNotice(`That order would put a prerequisite after the item that needs it${names ? `: ${names}` : ""}.`);
      return;
    }
    updateDraft({
      ...pathRef.current,
      learningPlanOrderByRoute: {
        ...(pathRef.current.learningPlanOrderByRoute ?? {}),
        [routeKey]: result.order,
      },
      resume: { ...(pathRef.current.resume ?? {}), status: "in_progress" },
    });
    setNotice("Updated the order for this route. Prerequisites remain first.");
  };

  /** The plan for exactly these choices, which can include some from another device. */
  const planOf = async (saving: GuidanceReportPath["path"]) => {
    const details = { ...roleDetails };
    await Promise.all(currentAreaRoleSelections(saving.roles ?? [], domains).map(async (entry) => {
      const id = String(entry.id ?? "");
      if (!id || details[id]) return;
      const loaded = await careerData.getRoleV2ForStudent(id, programmeId, entry.subgroupId ? String(entry.subgroupId) : undefined).catch(() => null);
      if (loaded?.status === "real" && loaded.data) details[id] = loaded.data;
    }));
    return planFor(saving, details);
  };
  const planOfRef = useRef(planOf);
  planOfRef.current = planOf;

  /** The route as it is saved: what the tray shows, with the choices it belongs to. */
  const routeToSave = async (nextPath: GuidanceReportPath["path"], previous: Snapshot | null | undefined, kept: boolean): Promise<Snapshot | null | undefined> => {
    const plan = await planOfRef.current(nextPath);
    const stackByRoute = new Map(plan.stackSet.stacks.map((stack) => [learningPlanRouteKey(stack.route), stack]));
    const selections = plan.routeSelections.map((selection) => {
      const key = learningPlanRouteKey(selection.route);
      const stack = stackByRoute.get(key);
      return {
        ...selection,
        selectedIds: stack?.selectedIds ?? [],
        order: stack?.selectedIds ?? [],
        removedIds: nextPath.learningPlanRemovedIdsByRoute?.[key] ?? selection.removedIds ?? [],
      };
    });
    const takenAway = (id: string, from?: GuidanceReportPath["path"]) => domains.some((domain) => domain.id === id)
      && !(nextPath.domains ?? []).some((entry) => String(entry.id ?? "") === id)
      && (!from || (from.domains ?? []).some((entry) => String(entry.id ?? "") === id));
    // Without its last field the route is empty. Any other time there is nothing here to put in place of the stored one.
    // The field can be one whose save seemed to fail, so those count too, also when this device's copy has no route yet.
    const emptied = previous
      ? !nextPath.domains?.length && [baseRef.current, ...unsureRef.current].some((path) => path.domains?.length)
      : unsureRef.current.some((path) => domains.some((domain) => takenAway(domain.id, path)));
    // The account can also have fields this page does not list. Their part stays, without the fields taken away here.
    const stacks = (Array.isArray(previous?.stacks) ? previous.stacks : []) as LearningPlanSnapshot[];
    const left = stacks.filter((stack) => !takenAway(String(stack.route?.domainId ?? "")));
    if (!selections.length && !emptied && left.length === stacks.length) return previous;
    const warnings = multiRouteWarnings(left.flatMap((stack) => (stack.route ? [stack.route] : [])));
    const now = new Date().toISOString();
    const snapshotId = newSnapshotId(`guided-${programmeId ?? "route"}`);
    // The Social Sciences pages keep their part of the route here.
    const { d078, others } = splitD078Part(previous);
    return markKept({
      ...(!selections.length && !emptied ? { ...others, snapshotId, createdAt: now, updatedAt: now, stacks: left.map((stack) => ({ ...stack, routeWarnings: warnings })), routeWarnings: warnings } : createLearningPlanReportSnapshot({
        snapshotId,
        selections,
        ordersByRoute: nextPath.learningPlanOrderByRoute,
        items: plan.candidates,
        dataVersion: "guided-experience-d078-v1",
      })),
      ...(isD078Snapshot(previous) && !droppedD078(nextPath) ? d078 : {}),
      reportPathContext: {
        academicContext: nextPath.academicContext,
        subjects: nextPath.subjects,
        programme: nextPath.programme,
        programmes: nextPath.programmes,
        university: nextPath.university ?? null, // none is said too: see own_context in guidance_path.py
        requirements: nextPath.requirements,
        universityRequirements: nextPath.universityRequirements,
        subjectMatch: nextPath.subjectMatch,
        domains: nextPath.domains,
        subgroups: nextPath.subgroups,
        roles: nextPath.roles,
        learningFocus: nextPath.learningFocus,
        learningPlanRemovedIds: nextPath.learningPlanRemovedIds,
        learningPlanRemovedIdsByRoute: nextPath.learningPlanRemovedIdsByRoute,
        learningPlanOrderByRoute: nextPath.learningPlanOrderByRoute,
        notes: nextPath.notes,
      },
    } as Snapshot, kept);
  };
  const hasD078 = (value: GuidanceReportPath["path"]) => (value.domains ?? []).some((entry) => String(entry.id ?? "") === "D078");
  const droppedD078 = (nextPath: GuidanceReportPath["path"]) => hasD078(baseRef.current) && !hasD078(nextPath);

  /**
   * Show the choices first, then save them in the background. `quiet`: a choice
   * on the page, which never shows a spinner. `kept`: Complete review, which also
   * adds a version to My World.
   */
  const save = (nextPath: GuidanceReportPath["path"], options: { quiet?: boolean; kept?: boolean; replacing?: unknown } = {}) => {
    const { quiet = false, kept = false } = options;
    const sequence = ++saveSequence.current;
    const isLatest = () => sequence === saveSequence.current;
    const madeOn = shownRef.current;
    const stillCurrent = beginChoice();
    setRetrySave(null);
    if (!quiet) {
      setSaving(true);
      setNotice(kept ? "Saving your guidance route to My World…" : null);
      // Save only the items the tray can show: one that is no longer approved
      // must not reach a report because it was in an older draft.
      const shownIds = new Set(guidedPlan.stackSet.stacks.flatMap((stack) => stack.selectedIds));
      if (guidedPlan.routeSelections.length) {
        const focus = nextPath.learningFocus ?? [];
        focus.filter((entry) => !shownIds.has(learningFocusId(entry))).forEach((entry) => notOfferedRef.current.add(focusKey(entry)));
        nextPath = { ...nextPath, learningFocus: focus.filter((entry) => shownIds.has(learningFocusId(entry))) };
      }
    }
    // It was about the choices before this one.
    if (quiet) setNotice((current) => (current === SAVED_TO_MY_WORLD || current === SAVED_FOR_STUDENT ? null : current));
    pathRef.current = nextPath;
    setPath(nextPath);
    // A review that is not saved is not complete: printing would give the older route.
    const reviewStays = () => {
      if (!kept) return;
      pathRef.current = { ...nextPath, resume: { ...(nextPath.resume ?? {}), status: "in_progress" } };
      setPath(pathRef.current);
    };
    const saveDidNotGo = (message: string) => {
      saveNotice.current = message;
      setNotice(message);
    };
    const failed = (message: string, canRetry = true) => {
      // Only the step was not saved, or the choice was taken back before a save of it could arrive.
      if (!kept && nothingUnsaved(nextPath)) return forgetFailedSave();
      reviewStays();
      saveDidNotGo(message);
      const review = kept && nothingUnsaved(nextPath);
      if (!canRetry) setRetrySave({ review });
      else if (user && user.auth_provider !== "guest") setRetrySave({ run: () => save(nextPath, options), review });
    };
    // Without a choice on the page there is none to call saved.
    const chosen = (saved: GuidanceReportPath["path"], message: string) => (kept || selectionsOf(saved).selectedDomains.length ? message : null);
    // One at a time, so an older save cannot follow a newer one.
    const before = saveQueue.current.catch(() => undefined);
    const isChoice = quiet || kept || !nothingUnsaved(nextPath);
    saveQueue.current = whileChoosing(isChoice && !targetStudentId && !sessionOnlyGuidance, () => before.then(async () => {
      try {
        if (sessionOnlyGuidance) {
          if (isLatest()) setNotice(chosen(nextPath, "Held for this guidance session."));
          return;
        }
        if (!targetStudentId && !(await stillCurrent())) return;
        let replaces: Snapshot | null = null;
        let sentNow = false;
        const result = await changeGuidancePath({
          userId: user?.id,
          studentId: targetStudentId,
          page: planPage,
          notAChoice: !isChoice,
          edit: async (stored) => {
            replaces = kept ? versionToReplace(stored) : null;
            if (replaces && replaces.snapshotId !== options.replacing) return null;
            // A save that failed can still have arrived, so what was changed since each of those counts too.
            const merged = [...unsureRef.current, baseRef.current].reduce((path, base) => withPageChanges(path, base, nextPath), stored);
            // Another page may have saved this route since, unless an older version is open here.
            const opened = nextPath.learningPlanSnapshot;
            const previous = opened?.snapshotId === baseRef.current.learningPlanSnapshot?.snapshotId ? merged.learningPlanSnapshot : opened;
            const route = await routeToSave(merged, previous, kept);
            const continues = droppedD078(nextPath) ? [] : [...routeIds.current];
            if (route && route !== previous) routeIds.current = [...routeIds.current, String(route.snapshotId)];
            if (shownRef.current === madeOn && unsureRef.current.at(-1) !== nextPath) {
              sentNow = true;
              unsureRef.current = [...unsureRef.current, nextPath];
              knownRef.current = [...knownRef.current, nextPath];
            }
            return {
              continues,
              path: {
                ...merged,
                ...(route === undefined ? {} : { learningPlanSnapshot: route }),
                ...(kept && route ? { learningPlanSnapshots: [...(merged.learningPlanSnapshots ?? []), route] } : {}),
              },
            };
          },
        });
        if (shownRef.current !== madeOn) return; // the page has another path now
        if (result.status === "saved" || result.status === "pending") {
          baseRef.current = isLatest() ? result.path : nextPath;
          unsureRef.current = [];
          if (isLatest()) {
            pathRef.current = result.path;
            setPath(result.path);
            const routeId = result.path.learningPlanSnapshot?.snapshotId;
            if (typeof routeId === "string" && !routeIds.current.includes(routeId)) routeIds.current.push(routeId);
          }
          if (result.status === "saved") settled(baseRef.current);
          else heldRef.current = nextPath;
          if (result.cleared) setCleared(result.cleared);
        } else if (result.status === "failed" && result.refused && sentNow) {
          unsureRef.current = unsureRef.current.filter((sent) => sent !== nextPath);
          knownRef.current = knownRef.current.filter((sent) => sent !== nextPath);
        }
        if (!isLatest()) return;
        if (result.status === "saved") {
          saveWaits(null);
          forgetFailedSave();
          if (!quiet) setNotice(chosen(result.path, targetStudentId ? SAVED_FOR_STUDENT : SAVED_TO_MY_WORLD));
        } else if (result.status === "pending") {
          const said = (!quiet && result.notice) || HELD_ON_DEVICE;
          if (!kept && !heldBefore.current && nothingUnsaved(nextPath)) forgetFailedSave();
          else saveDidNotGo(said);
          saveWaits({ said, then: quiet ? null : chosen(result.path, SAVED_TO_MY_WORLD) });
        } else if (result.status === "failed") {
          failed(result.notice, result.notice !== SEAT_REFUSED);
        } else if (replaces) {
          const version = replaces as Snapshot;
          reviewStays();
          setNotice(null);
          setReplacing({ version, run: () => save(nextPath, { ...options, replacing: version.snapshotId }) });
        }
      } catch (error) {
        if (!isLatest()) return;
        if (error instanceof SessionChangedError) saveDidNotGo(FINISH_ERROR_SESSION_CHANGED);
        else failed(targetStudentId ? "Could not save this student’s guidance yet." : "Could not save your choices. Try again.");
      } finally {
        if (isLatest()) setSaving(false);
      }
    }));
  };

  const updateDraft = (nextPath: GuidanceReportPath["path"]) => {
    save(nextPath, { quiet: true });
    // On a phone an open plan covers the choices, so only the learner opens it.
    setTrayMode(width < 768 ? "icon" : "compact");
  };

  const updateStep = (next: Step) => {
    setStep(next);
    const currentPath = pathRef.current;
    // Looking through an older route, or one for another programme, is not a
    // choice: saving here would put it in the place of the current one.
    if (currentPath === shownRef.current && currentPath.learningPlanSnapshot?.snapshotId !== baseRef.current.learningPlanSnapshot?.snapshotId) return;
    save({ ...currentPath, resume: { ...(currentPath.resume ?? {}), stage: next, status: "in_progress" } });
  };

  const toggleDomain = (domain: DomainV2) => {
    const currentPath = pathRef.current;
    const selected = (currentPath.domains ?? []).some((entry) => String(entry.id ?? "") === domain.id);
    recordLearningInterest(user?.id, selected ? "selection_removed" : "selection_added", "domain", domain.id, domain.name, {
      learner_stage: guidanceContext.className || guidanceContext.userType,
      programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
      institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
      domain_id: domain.id,
      route_label: `${domain.name}`,
        selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:domain:${domain.id}`,
    });
    if (selected) {
      recordFocusRemovalsForRoutes(
        currentPath,
        guidedPlan.stackSet.stacks
          .filter((stack) => stack.route.domainId === domain.id)
          .map((stack) => learningPlanRouteKey(stack.route)),
      );
      for (const area of currentPath.subgroups ?? []) {
        if (String(area.domainId ?? "") !== domain.id) continue;
        recordLearningInterest(user?.id, "selection_removed", "area", String(area.id ?? ""), String(area.name ?? "Specialisation"), {
          learner_stage: guidanceContext.className || guidanceContext.userType,
          programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
          institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
          domain_id: domain.id,
          area_id: String(area.id ?? ""),
          route_label: `${domain.name} → ${String(area.name ?? "Specialisation")}`,
          selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:area:${domain.id}:${String(area.id ?? "")}`,
        });
      }
      for (const role of currentPath.roles ?? []) {
        if (String(role.domainId ?? "") !== domain.id) continue;
        recordLearningInterest(user?.id, "selection_removed", "role", String(role.id ?? ""), String(role.name ?? "Job"), {
          learner_stage: guidanceContext.className || guidanceContext.userType,
          programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
          institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
          domain_id: domain.id,
          area_id: role.subgroupId ? String(role.subgroupId) : undefined,
          role_id: String(role.id ?? ""),
          route_label: `${domain.name}${role.subgroupName ? ` → ${role.subgroupName}` : ""} → ${String(role.name ?? "Job")}`,
          selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:role:${domain.id}:${String(role.subgroupId ?? "")}:${String(role.id ?? "")}`,
        });
      }
    }
    const nextDomains = selected
      ? (currentPath.domains ?? []).filter((entry) => String(entry.id ?? "") !== domain.id)
      : [...(currentPath.domains ?? []), domainItem(domain.id, domain.name, {
        matchType: domain.programmeMatchType,
        intent: (currentPath.domains ?? []).length ? "secondary" : "primary",
        sequence: (currentPath.domains ?? []).length + 1,
      })];
    const normalizedDomains = nextDomains.map((entry, index) => ({
      ...entry,
      intent: entry.intent ?? (index === 0 ? "primary" as const : "secondary" as const),
      sequence: index + 1,
    }));
    if (selected && normalizedDomains.length && !normalizedDomains.some((entry) => entry.intent === "primary")) {
      normalizedDomains[0] = { ...normalizedDomains[0], intent: "primary" };
    }
    const removedSubgroups = selected ? (currentPath.subgroups ?? []).filter((entry) => String(entry.domainId ?? "") !== domain.id) : currentPath.subgroups ?? [];
    const removedRoles = selected ? (currentPath.roles ?? []).filter((entry) => String(entry.domainId ?? "") !== domain.id) : currentPath.roles ?? [];
    updateDraft({ ...currentPath, domains: normalizedDomains, subgroups: removedSubgroups, roles: removedRoles, resume: { ...(currentPath.resume ?? {}), stage: "domains", status: "in_progress" } });
  };

  const setPrimaryDomain = (domain: DomainV2) => {
    const currentPath = pathRef.current;
    const current = currentPath.domains ?? [];
    const selected = current.some((entry) => String(entry.id ?? "") === domain.id);
    const withDomain = selected ? current : [...current, domainItem(domain.id, domain.name, { matchType: domain.programmeMatchType })];
    const ordered = [withDomain.find((entry) => String(entry.id ?? "") === domain.id)!, ...withDomain.filter((entry) => String(entry.id ?? "") !== domain.id)];
    const nextDomains = ordered.map((entry, index) => ({
      ...entry,
      intent: String(entry.id ?? "") === domain.id ? "primary" as const : "secondary" as const,
      sequence: String(entry.id ?? "") === domain.id ? 1 : index + 2,
    }));
    updateDraft({ ...currentPath, domains: nextDomains, resume: { ...(currentPath.resume ?? {}), stage: "domains", status: "in_progress" } });
  };

  const toggleSubgroup = (domain: DomainV2, subgroup: DomainV2["subgroups"][number]) => {
    const currentPath = pathRef.current;
    const selected = (currentPath.subgroups ?? []).some((entry) => String(entry.id ?? "") === subgroup.id);
    const domainSelected = (currentPath.domains ?? []).some((entry) => String(entry.id ?? "") === domain.id);
    if (!selected && !domainSelected) {
      recordLearningInterest(user?.id, "selection_added", "domain", domain.id, domain.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: domain.id,
        route_label: `${String((currentPath.programme as Snapshot | undefined)?.name ?? "Programme")} → ${domain.name}`,
        selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:domain:${domain.id}`,
      });
    }
    recordLearningInterest(user?.id, selected ? "selection_removed" : "selection_added", "area", subgroup.id, subgroup.name, {
      learner_stage: guidanceContext.className || guidanceContext.userType,
      programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
      institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
      domain_id: domain.id,
      area_id: subgroup.id,
      route_label: `${domain.name} → ${subgroup.name}`,
      selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:area:${domain.id}:${subgroup.id}`,
    });
    if (selected) {
      recordFocusRemovalsForRoutes(
        currentPath,
        guidedPlan.stackSet.stacks
          .filter((stack) => stack.route.domainId === domain.id && stack.route.areaId === subgroup.id)
          .map((stack) => learningPlanRouteKey(stack.route)),
      );
      for (const role of currentPath.roles ?? []) {
        if (String(role.subgroupId ?? "") !== subgroup.id) continue;
        recordLearningInterest(user?.id, "selection_removed", "role", String(role.id ?? ""), String(role.name ?? "Job"), {
          learner_stage: guidanceContext.className || guidanceContext.userType,
          programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
          institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
          domain_id: domain.id,
          area_id: subgroup.id,
          role_id: String(role.id ?? ""),
          route_label: `${domain.name} → ${subgroup.name} → ${String(role.name ?? "Job")}`,
          selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:role:${domain.id}:${subgroup.id}:${String(role.id ?? "")}`,
        });
      }
    }
    const nextSubgroups = selected
      ? (currentPath.subgroups ?? []).filter((entry) => String(entry.id ?? "") !== subgroup.id)
      : [...(currentPath.subgroups ?? []), item(subgroup.id, subgroup.name, { domainId: domain.id, domainName: domain.name })];
    const nextRoles = selected ? (currentPath.roles ?? []).filter((entry) => String(entry.subgroupId ?? "") !== subgroup.id) : currentPath.roles ?? [];
    const nextDomains = (currentPath.domains ?? []).some((entry) => String(entry.id ?? "") === domain.id) ? currentPath.domains ?? [] : [...(currentPath.domains ?? []), domainItem(domain.id, domain.name, { matchType: domain.programmeMatchType, intent: (currentPath.domains ?? []).length ? "secondary" : "primary", sequence: (currentPath.domains ?? []).length + 1 })];
    updateDraft({ ...currentPath, domains: nextDomains, subgroups: nextSubgroups, roles: nextRoles, resume: { ...(currentPath.resume ?? {}), stage: "subgroups", status: "in_progress" } });
  };

  const toggleRole = (domain: DomainV2, subgroup: DomainV2["subgroups"][number] | undefined, role: DomainRoleSummary) => {
    const currentPath = pathRef.current;
    const selected = (currentPath.roles ?? []).some((entry) => String(entry.id ?? "") === role.key);
    const domainSelected = (currentPath.domains ?? []).some((entry) => String(entry.id ?? "") === domain.id);
    if (!selected && !domainSelected) {
      recordLearningInterest(user?.id, "selection_added", "domain", domain.id, domain.name, {
        learner_stage: guidanceContext.className || guidanceContext.userType,
        programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
        institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
        domain_id: domain.id,
        route_label: `${String((currentPath.programme as Snapshot | undefined)?.name ?? "Programme")} → ${domain.name}`,
        selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:domain:${domain.id}`,
      });
    }
    if (selected) {
      recordFocusRemovalsForRoutes(
        currentPath,
        guidedPlan.stackSet.stacks
          .filter((stack) => stack.route.domainId === domain.id && stack.route.roleId === role.key)
          .map((stack) => learningPlanRouteKey(stack.route)),
      );
    }
    recordLearningInterest(user?.id, selected ? "selection_removed" : "selection_added", "role", role.key, role.name, {
      learner_stage: guidanceContext.className || guidanceContext.userType,
      programme_id: String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? ""),
      institution_id: String((currentPath.university as Snapshot | undefined)?.id ?? guidanceContext.schoolId ?? ""),
      domain_id: domain.id,
      area_id: subgroup?.id,
      role_id: role.key,
      route_label: `${domain.name}${subgroup ? ` → ${subgroup.name}` : ""} → ${role.name}`,
      selection_scope_id: `guided:${String((currentPath.programme as Snapshot | undefined)?.id ?? programmeId ?? "")}:role:${domain.id}:${String(subgroup?.id ?? "")}:${role.key}`,
    });
    const nextRoles = selected
      ? (currentPath.roles ?? []).filter((entry) => String(entry.id ?? "") !== role.key)
      : [...(currentPath.roles ?? []), item(role.key, role.name, {
        domainId: domain.id,
        domainName: domain.name,
        ...(subgroup ? { subgroupId: subgroup.id, subgroupName: subgroup.name } : {}),
      })];
    updateDraft({ ...currentPath, roles: nextRoles, resume: { ...(currentPath.resume ?? {}), stage: "roles", status: "in_progress" } });
  };

  const completeReview = () => {
    if (!reportContextReady) {
      setNotice("Choose a programme and university before completing Review.");
      return;
    }
    const currentPath = pathRef.current;
    save({
      ...currentPath,
      roles: currentAreaRoleSelections(currentPath.roles ?? [], domains),
      resume: { ...(currentPath.resume ?? {}), stage: "review", status: "complete" },
    }, { kept: true });
  };

  const printLearningPlan = () => {
    if (!reviewComplete || saving) {
      setNotice("Complete Review before printing or downloading the learning plan.");
      return;
    }
    void openStudentDocument(reportDocumentPath).then((opened) => {
      setNotice(opened
        ? "Your learning plan report is ready to print or download."
        : "The report could not be opened. Check your connection and sign-in, then try again.");
    });
  };

  const shareLearningPlan = () => {
    if (!reviewComplete || saving) {
      setNotice("Complete Review before sharing the learning plan.");
      return;
    }
    const routeLabels = guidedPlan.stackSet.stacks.map((stack) => {
        const key = learningPlanRouteKey(stack.route);
        const routeLabel = guidedPlan.routeLabels[key];
        return [routeLabel?.programme, routeLabel?.domain, routeLabel?.area, routeLabel?.role]
          .filter(Boolean)
          .join(" → ");
      }).filter(Boolean).join(" / ");
    const focusNames = guidedPlan.stackSet.stacks.flatMap((stack) => stack.selectedIds
      .map((id) => guidedPlan.candidates.find((candidate) => candidate.id === id)?.name)
      .filter((name): name is string => Boolean(name)));
    setShareInput({ routeLabel: routeLabels, focusNames });
    setShareSheetVisible(true);
  };

  const shareSelectedCopy = (copy: LearningPlanShareCopy) => {
    setShareSheetVisible(false);
    void shareTextSummary(copy.title, copy.message).then((shared) => {
      if (!shared) setNotice("The report could not be shared. You can still print or download it.");
      else setNotice("Your platform-specific message is ready in the share options.");
    });
  };

  const copySelectedShareCopy = (copy: LearningPlanShareCopy) => {
    setShareSheetVisible(false);
    void Clipboard.setStringAsync(copy.message).then(() => {
      setNotice("Platform-specific message copied. Paste it into your social post or email.");
    }).catch(() => {
      setNotice("Could not copy the message. Reopen share options to try again.");
    });
  };

  const unsaved = Boolean(retrySave);
  // The line above the steps already says it.
  const shownNotice = setAside && notice === PATH_SET_ASIDE_NOTICE ? null : notice;
  const trayStatus = trayStatusMessage(shownNotice);
  // Without a choice on the page there is a plan only to say that taking one away is not saved.
  const learningTray = guidedPlan.stackSet.stacks.length || (state.status === "real" && unsaved && !retrySave?.review) ? <GuidedLearningTray
    stackSet={guidedPlan.stackSet}
    initialMode={trayMode}
    dropKey={guidedPlan.selectedIds.join("|")}
    closedLabel={unsaved ? "Not saved yet" : undefined}
    pendingDropLabel={guidedPlan.selectedIds.length ? "Updated learning plan" : null}
    routeLabels={guidedPlan.routeLabels}
    advisoryAreaLabels={guidedPlan.advisoryAreaLabels}
    onRemove={removeLearningFocus}
    onReorder={reorderLearningFocus}
    onSelectCandidate={selectLearningFocus}
    onSelectAlternative={selectAlternative}
    onSave={reportContextReady ? completeReview : undefined}
    onPrint={reviewComplete && !saving ? printLearningPlan : undefined}
    onShare={reviewComplete && !saving ? shareLearningPlan : undefined}
    onDismiss={persistentDock?.dismiss}
    // The session-changed alert is announced once, by the page (or Review step).
    statusMessage={trayStatus}
  /> : null;
  const learningTrayRef = useRef(learningTray);
  learningTrayRef.current = learningTray;
  const trayActivationKey = [
    programmeId ?? "no-programme",
    [...selectedDomainIds].sort().join(","),
    [...selectedSubgroupIds].sort().join(","),
    [...selectedRoleIds].sort().join(","),
    guidedPlan.selectedIds.join(","),
  ].join("|");
  // The dock draws the tray again only when it is given a new function.
  const renderLearningTray = useCallback(
    () => learningTrayRef.current ? <View pointerEvents="box-none" style={styles.learningPlanDock}>{learningTrayRef.current}</View> : null,
    [unsaved, trayStatus, trayActivationKey, Boolean(learningTray)],
  );
  const docked = useRef<{ render: typeof renderLearningTray; plan: boolean } | null>(null);
  const ownPathname = useRef(pathname);
  const inFront = pathname === ownPathname.current;
  const loading = state.status === "pending";
  useLayoutEffect(() => {
    const last = docked.current;
    const replaced = Boolean(last && persistentDock && !persistentDock.holds(last.render));
    // Another page's tray stays there after Back until this page puts its own in its place.
    if (!persistentDock || (last?.render === renderLearningTray && !replaced)) return;
    // Without a choice on the page, only take down the tray it put there.
    if (!learningTray && (!last || loading || (!last.plan && replaced))) return;
    // Another page is in front and has put its own tray there: wait until this one is in front again.
    if (replaced && !inFront) return;
    docked.current = { render: renderLearningTray, plan: Boolean(learningTray) };
    persistentDock.register(renderLearningTray, `guided-field:${trayActivationKey}`);
  }, [persistentDock?.register, renderLearningTray, trayActivationKey, Boolean(learningTray), loading, inFront]);

  return (
    <DetailScaffold
      eyebrow="GUIDANCE"
      title="Build your guidance route"
      backLabel="Back to programme"
      pdf={reviewComplete && !saving}
      pdfPath={reviewComplete && !saving ? (targetStudentId ? `/api/provisioning/students/${encodeURIComponent(targetStudentId)}/report.html` : "/api/student/report.html") : undefined}
      reportActionsEnabled={reviewComplete && !saving}
      state={state}
      onRetry={() => setRetryKey((value) => value + 1)}
      disclaimer={false}
    >
      {() => (
        <View style={styles.body}>
           <Text style={[styles.lead, { color: colors.textRole.secondary }]}>Start with the fields connected to your programme. Choose one primary route; add a secondary field only when you want to compare or plan a pivot. Ticks change your selections on this screen. Your route is saved when you continue or complete Review.</Text>
           <RouteLine variant="spine" stations={showSubgroupStep ? [{ state: displayedStep === "domains" ? "you" : "bridge", label: "Fields" }, { state: displayedStep === "subgroups" ? "you" : displayedStep === "domains" ? "target" : "bridge", label: "Specialisations" }, { state: displayedStep === "roles" ? "you" : displayedStep === "review" ? "bridge" : "target", label: "Jobs" }, { state: displayedStep === "review" ? "you" : "target", label: "Review" }] : [{ state: displayedStep === "domains" ? "you" : "bridge", label: "Fields" }, { state: displayedStep === "roles" ? "you" : displayedStep === "review" ? "bridge" : "target", label: "Jobs" }, { state: displayedStep === "review" ? "you" : "target", label: "Review" }]} edges={showSubgroupStep ? ["solid", "dashed", "dashed"] : ["solid", "dashed"]} style={styles.route} />
           <View style={styles.steps}>{visibleSteps.map((name, index) => <TouchableOpacity key={name} accessibilityRole="button" {...a11yToggle(displayedStep === name)} onPress={() => index === 0 || selectedDomainIds.size > 0 ? updateStep(name) : undefined} style={[styles.step, { borderColor: displayedStep === name ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: displayedStep === name ? colors.surface.subtle : colors.surface.raised }]}><Text style={[styles.stepNumber, { color: colors.accentRole.action }]}>{index + 1}</Text><Text style={[styles.stepText, { color: colors.textRole.primary }]}>{name === "domains" ? "Fields" : name === "subgroups" ? "Specialisations" : name === "roles" ? "Jobs" : "Review"}</Text></TouchableOpacity>)}</View>
           {!persistentDock ? learningTray : null}
           {cleared ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.textRole.primary }]}>{cleared}</Text> : null}
           {setAside ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.textRole.primary }]}>{PATH_SET_ASIDE_NOTICE}</Text> : null}
           {retrySave?.run ? <>
             <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.textRole.primary }]}>{retrySave.review ? "Your review is not saved yet." : "Your last choices are not saved yet."}</Text>
             <RouteButton label="Try again" accessibilityLabel="Try saving your choices again" variant="secondary" onPress={retrySave.run} />
           </> : null}
           <LearningPlanShareSheet
             visible={shareSheetVisible}
             input={shareInput}
             onClose={() => setShareSheetVisible(false)}
             onShare={shareSelectedCopy}
             onCopy={copySelectedShareCopy}
           />
            {displayedStep === "domains" ? <DomainStepRefined colors={colors} domains={domains} selected={selectedDomainIds} primaryId={primaryDomainId} onToggle={toggleDomain} onSetPrimary={setPrimaryDomain} onView={viewDomain} onNext={() => updateStep(showSubgroupStep ? "subgroups" : "roles")} onBack={() => { if (router.canGoBack()) router.back(); else router.replace("/(tabs)/explore" as never); }} nextLabel={showSubgroupStep ? "Review specialisations" : "Choose jobs"} /> : null}
           {displayedStep === "subgroups" ? <SubgroupStepRefined colors={colors} domains={selectedDomains} primaryId={primaryDomainId} selected={selectedSubgroupIds} onToggle={toggleSubgroup} onView={(domain, subgroup) => exploreNav.subgroup(router, domain.id, subgroup.id, { ...guidanceContext, focused: true })} onNext={() => updateStep("roles")} onBack={() => updateStep("domains")} /> : null}
             {displayedStep === "roles" ? <RoleStepRefined colors={colors} entries={roleEntries} selected={selectedRoleIds} onToggle={toggleRole} onView={(role, areaId) => exploreNav.role(router, role.key, { ...guidanceContext, ...(areaId ? { areaId } : {}), focused: true })} onNext={() => updateStep("review")} onBack={() => updateStep(showSubgroupStep ? "subgroups" : "domains")} /> : null}
            {displayedStep === "review" ? <ReviewStep colors={colors} domains={selectedDomains} primaryId={primaryDomainId} programmeName={String((path.programme as Snapshot | undefined)?.name ?? "")} universityName={String((path.university as Snapshot | undefined)?.name ?? "")} subgroups={selectedSubgroups} roles={selectedRoleSelections} saving={saving} notice={shownNotice} reviewComplete={reviewComplete} canComplete={reportContextReady} onComplete={completeReview} onBack={() => updateStep("roles")} /> : null}
           {displayedStep !== "review" && shownNotice
            ? (isSessionChangedMessage(shownNotice)
              ? <SessionChangedAlert message={shownNotice} />
              : <Text style={[styles.notice, { color: colors.textRole.muted }]}>{shownNotice}</Text>)
            : null}
          <ReplaceVersionPrompt
            version={replacing?.version ?? null}
            onCancel={() => { setReplacing(null); setNotice("Review not completed. Nothing was replaced."); }}
            onReplace={() => { const again = replacing; setReplacing(null); again?.run(); }}
          />
          {saving ? <ActivityIndicator size="small" color={colors.accentRole.action} /> : null}
        </View>
      )}
    </DetailScaffold>
  );
}

/* Legacy step implementations retained in history; the rendered route uses
 * the refined versions below. */
/*
function DomainStep({ colors, domains, selected, onToggle, onNext }: { colors: ColorPalette; domains: DomainV2[]; selected: Set<string>; onToggle: (domain: DomainV2) => void; onNext: () => void }) {
  return <View style={styles.section}><Text style={[styles.heading, { color: colors.textRole.primary }]}>First, understand the domains</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>Each domain is a broad area of work. Open a domain’s details before deciding whether it belongs in your route.</Text><View style={styles.cards}>{domains.map((domain) => <TouchableOpacity key={domain.id} onPress={() => onToggle(domain)} style={[styles.card, { borderColor: selected.has(domain.id) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(domain.id) ? colors.surface.subtle : colors.surface.raised }]}><View style={styles.cardText}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{domain.name}</Text><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>{domain.description || "See what people do in this domain, the skills it uses, and the areas inside it."}</Text><Text style={[styles.link, { color: colors.accentRole.action }]}>{selected.has(domain.id) ? "Selected · View domain" : "View domain and select"}</Text></View><Feather name={selected.has(domain.id) ? "check" : "chevron-right"} size={18} color={colors.accentRole.action} /></TouchableOpacity>)}</View><ActionRow colors={colors} onBack={() => undefined} onNext={onNext} nextLabel="Review areas" disabled={!selected.size} /></View>;
}

  return <View style={styles.section}><Text style={[styles.heading, { color: colors.textRole.primary }]}>Now review the areas</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>A domain can contain several areas of work. Choose one or more that you want to understand better.</Text>{domains.map((domain) => <View key={domain.id} style={styles.group}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{domain.name}</Text>{domain.subgroups.length ? domain.subgroups.map((subgroup) => <TouchableOpacity key={subgroup.id} onPress={() => onToggle(domain, subgroup)} style={[styles.card, { borderColor: selected.has(subgroup.id) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(subgroup.id) ? colors.surface.subtle : colors.surface.raised }]}><View style={styles.cardText}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{subgroup.name}</Text><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>{subgroup.description || "View the capabilities, resources and roles connected to this area."}</Text><Text style={[styles.link, { color: colors.accentRole.action }]}>{selected.has(subgroup.id) ? "Selected · View area" : "View area and select"}</Text></View><Feather name={selected.has(subgroup.id) ? "check" : "chevron-right"} size={18} color={colors.accentRole.action} /></TouchableOpacity>) : <Text style={[styles.copy, { color: colors.textRole.muted }]}>{domain.id === "D078" ? "No current areas were returned for this field. This response may be incomplete; it does not mean the field has no areas." : "No areas were returned for this field. The available response may be incomplete."}</Text>}</View>)}<ActionRow colors={colors} onBack={onBack} onNext={onNext} nextLabel="Choose roles" disabled={!selected.size} /></View>;
}

  return <View style={styles.section}><Text style={[styles.heading, { color: colors.textRole.primary }]}>Choose roles within your selected areas</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>Roles are grouped under their area. Choose one or more roles for your report.</Text>{entries.map(({ domain, subgroup }) => { const roles = domain.roles.filter((role) => role.guidanceAvailable !== false && role.subgroupId === subgroup.id); return <View key={subgroup.id} style={styles.group}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{subgroup.name}</Text>{roles.length ? roles.map((role) => <TouchableOpacity key={role.key} onPress={() => onToggle(domain, subgroup, role)} style={[styles.card, { borderColor: selected.has(role.key) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(role.key) ? colors.surface.subtle : colors.surface.raised }]}><View style={styles.cardText}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{role.name}</Text><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>View what this role involves and the skills connected to it.</Text></View><Feather name={selected.has(role.key) ? "check" : "plus"} size={18} color={colors.accentRole.action} /></TouchableOpacity>) : <Text style={[styles.copy, { color: colors.textRole.muted }]}>Roles for this area are not available yet.</Text>}</View>; })}<ActionRow colors={colors} onBack={onBack} onNext={onNext} nextLabel="Review my selections" disabled={!selected.size} /></View>;
}

*/
function DomainStepRefined({ colors, domains, selected, primaryId, onToggle, onSetPrimary, onView, onNext, onBack, nextLabel }: { colors: ColorPalette; domains: DomainV2[]; selected: Set<string>; primaryId: string; onToggle: (domain: DomainV2) => void; onSetPrimary: (domain: DomainV2) => void; onView: (domain: DomainV2) => void; onNext: () => void; onBack: () => void; nextLabel: string }) {
  const groups: { label: string; items: DomainV2[] }[] = [
    { label: connectionLabel("direct"), items: domains.filter((domain) => domain.programmeMatchType === "direct") },
    { label: connectionLabel("functional"), items: domains.filter((domain) => domain.programmeMatchType === "functional") },
    { label: connectionLabel("adjacent"), items: domains.filter((domain) => domain.programmeMatchType === "adjacent") },
    { label: "Other available fields", items: domains.filter((domain) => !domain.programmeMatchType) },
  ].filter((group) => group.items.length);
  return <View style={styles.section}>
    <Text style={[styles.heading, { color: colors.textRole.primary }]}>First, understand the fields</Text>
    <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Open a field to understand what it covers. Choose one primary route for active guidance, then add secondary fields if you want to compare or plan a future pivot.</Text>
    {primaryId && selected.has(primaryId) && domains.find((domain) => domain.id === primaryId)?.programmeMatchType === "direct" ? <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Your programme has a close connection to this field. Read the field details to see what it covers and what you may want to build next.</Text> : null}
    {groups.map((group) => <View key={group.label} style={styles.group}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{group.label}</Text>{group.items.map((domain) => <View key={domain.id} style={[styles.card, { borderColor: selected.has(domain.id) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(domain.id) ? colors.surface.subtle : colors.surface.raised }]}>
      <View style={styles.cardText}><View style={styles.cardHeading}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{domain.name}</Text><Text style={[styles.relation, { color: colors.textRole.muted }]}>{relationLabel(domain.programmeMatchType)}</Text></View><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: domain.studentOrientation?.shortIntro, short_intro: domain.studentOrientation?.short_intro, whatPeopleDo: domain.studentOrientation?.whatPeopleDo, what_people_do: domain.studentOrientation?.what_people_do, whatItStudies: domain.studentOrientation?.whatItStudies, what_it_studies: domain.studentOrientation?.what_it_studies, description: domain.description, fallback: "A student-friendly summary is not available yet." })}</Text>{domain.programmeConnection?.explanation ? <Text style={[styles.copy, { color: colors.textRole.muted }]}>Programme connection: {domain.programmeConnection.explanation}</Text> : null}<EvidenceSummary colors={colors} evidence={domain.guidanceEvidence} /><View style={styles.cardActions}><TouchableOpacity accessibilityRole="button" onPress={() => onView(domain)}><Text style={[styles.link, { color: colors.accentRole.action }]}>View field</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={() => onToggle(domain)}><Text style={[styles.link, { color: colors.accentRole.action }]}>{selected.has(domain.id) ? "Remove" : "Add secondary"}</Text></TouchableOpacity>{selected.has(domain.id) && primaryId !== domain.id ? <TouchableOpacity accessibilityRole="button" onPress={() => onSetPrimary(domain)}><Text style={[styles.link, { color: colors.accentRole.action }]}>Make primary</Text></TouchableOpacity> : null}{primaryId === domain.id ? <Text style={[styles.primaryLabel, { color: colors.accentRole.action }]}>Primary route</Text> : null}</View></View><Feather name={selected.has(domain.id) ? "check" : "circle"} size={18} color={colors.accentRole.action} />
    </View>)}</View>)}
    <ActionRow colors={colors} onBack={onBack} onNext={onNext} nextLabel={nextLabel} disabled={!selected.size} />
  </View>;
}

function SubgroupStepRefined({ colors, domains, primaryId, selected, onToggle, onView, onNext, onBack }: { colors: ColorPalette; domains: DomainV2[]; primaryId: string; selected: Set<string>; onToggle: (domain: DomainV2, subgroup: DomainV2["subgroups"][number]) => void; onView: (domain: DomainV2, subgroup: DomainV2["subgroups"][number]) => void; onNext: () => void; onBack: () => void }) {
  return <View style={styles.section}>
    <Text style={[styles.heading, { color: colors.textRole.primary }]}>Now choose areas of work</Text>
    <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Your field foundation stays portable. These are the additional capabilities to build as you narrow into an area of work.</Text>
    {!selected.size ? <Text style={[styles.copy, { color: colors.textRole.muted }]}>You can continue without choosing a specialisation. We will keep these specialisations as suggestions, and add specialisation-specific learning only after you choose one.</Text> : null}
    {domains.map((domain) => <View key={domain.id} style={styles.group}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{domain.name} <Text style={[styles.relation, { color: colors.textRole.muted }]}>{domain.id === primaryId ? "· Primary route" : "· Secondary route"}</Text></Text>{domain.id !== primaryId && (domain.programmeMatchType === "functional" || domain.programmeMatchType === "adjacent") ? <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{domain.programmeMatchType === "adjacent" ? "This is a possible direction outside your programme. Read the field details to see what further learning may be needed." : "This field uses some ideas from your programme in a different setting. Read the details to see the connection."}</Text> : null}{domain.subgroups.length ? domain.subgroups.map((subgroup) => <View key={subgroup.id} style={[styles.card, { borderColor: selected.has(subgroup.id) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(subgroup.id) ? colors.surface.subtle : colors.surface.raised }]}>
        <View style={styles.cardText}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{subgroup.name}</Text><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: subgroup.studentOrientation?.shortIntro, short_intro: subgroup.studentOrientation?.short_intro, whatPeopleDo: subgroup.studentOrientation?.whatPeopleDo || subgroup.studentOrientation?.what_people_do || subgroup.whatPeopleDo, what_people_do: subgroup.studentOrientation?.what_people_do, whatItStudies: subgroup.studentOrientation?.whatItStudies, what_it_studies: subgroup.studentOrientation?.what_it_studies, description: subgroup.description, fallback: "A student-friendly summary is not available yet." })}</Text><EvidenceSummary colors={colors} evidence={subgroup.guidanceEvidence} /><View style={styles.cardActions}><TouchableOpacity accessibilityRole="button" onPress={() => onView(domain, subgroup)}><Text style={[styles.link, { color: colors.accentRole.action }]}>View specialisation</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={() => onToggle(domain, subgroup)}><Text style={[styles.link, { color: colors.accentRole.action }]}>{selected.has(subgroup.id) ? "Remove" : "Select specialisation"}</Text></TouchableOpacity></View></View><Feather name={selected.has(subgroup.id) ? "check" : "circle"} size={18} color={colors.accentRole.action} />
      </View>) : <Text style={[styles.copy, { color: colors.textRole.muted }]}>This field does not use a separate specialisation structure here, so we’ll take you directly to its jobs.</Text>}</View>)}
    <ActionRow colors={colors} onBack={onBack} onNext={onNext} nextLabel="Choose jobs" />
  </View>;
}

function RoleStepRefined({ colors, entries, selected, onToggle, onView, onNext, onBack }: { colors: ColorPalette; entries: RoleEntry[]; selected: Set<string>; onToggle: (domain: DomainV2, subgroup: DomainV2["subgroups"][number] | undefined, role: DomainRoleSummary) => void; onView: (role: DomainRoleSummary, areaId?: string) => void; onNext: () => void; onBack: () => void }) {
  return <View style={styles.section}>
    <Text style={[styles.heading, { color: colors.textRole.primary }]}>Choose jobs along your route</Text>
    <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Choose a job to see the skills, tools, credentials and proof that matter for that route. Select one or more jobs for your report. Entry-level jobs appear first so you can see a realistic starting point.</Text>
    {!entries.length ? <Text style={[styles.copy, { color: colors.textRole.muted }]}>No specialisation or direct-field route is selected yet. You can review the portable field foundation now and return to add a specialisation later.</Text> : null}
    {entries.map(({ domain, subgroup, directOnly }) => {
      const roles: AreaRoleOption[] = subgroup
        ? rolesForArea(domain.id, subgroup, domain.roles)
        : domain.roles.filter((role) => role.guidanceAvailable !== false
          && (directOnly ? domain.id === "D078" ? !(role.areaIds?.length) : !role.subgroupId : true)).sort(compareCareerRoles);
      const tiers = ["entry", "mid", "senior", "unknown"] as const;
      const areaKey = subgroup?.id ?? domain.id;
      return <View key={areaKey} style={styles.group}>
        <Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{subgroup?.name ?? (directOnly ? `${domain.name} direct jobs` : `${domain.name} jobs`)}</Text>
        {roles.length ? tiers.map((tier) => {
          const tierRoles = roles.filter((role) => tier === "unknown" ? !role.tier : role.tier === tier);
          if (!tierRoles.length) return null;
           return <View key={`${areaKey}-${tier}`} style={styles.group}>
            <Text style={[styles.cardBody, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>{careerRoleTierLabel(tier === "unknown" ? undefined : tier)}</Text>
            {tierRoles.map((role) => {
              const areaRoute = subgroup ? (role.areaRoutes?.find((route) => route.areaId === subgroup.id) ?? (role.areaRouteStatus ? {
                status: role.areaRouteStatus,
                condition: role.areaRouteCondition,
                positiveTaskEvidence: role.areaTaskEvidence,
              } : undefined)) : undefined;
              return <View key={role.key} style={[styles.card, { borderColor: selected.has(role.key) ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected.has(role.key) ? colors.surface.subtle : colors.surface.raised }]}>
               <View style={styles.cardText}><Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{role.name}</Text><Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: role.studentOrientation?.shortIntro, short_intro: role.studentOrientation?.short_intro, whatPeopleDo: role.studentOrientation?.whatPeopleDo, what_people_do: role.studentOrientation?.what_people_do, whatItStudies: role.studentOrientation?.whatItStudies, what_it_studies: role.studentOrientation?.what_it_studies, description: role.description, fallback: "A student-friendly summary is not available yet." })}</Text>
               {areaRoute?.status === "reviewed_conditional" ? <Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>This job fits this specialisation in a specific context{areaRoute.condition ? `: ${areaRoute.condition}` : "."}</Text> : null}
               <View style={styles.cardActions}><TouchableOpacity accessibilityRole="button" onPress={() => onView(role, subgroup?.id)}><Text style={[styles.link, { color: colors.accentRole.action }]}>View more</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={() => onToggle(domain, subgroup, role)}><Text style={[styles.link, { color: colors.accentRole.action }]}>{selected.has(role.key) ? "Remove" : "Select job"}</Text></TouchableOpacity></View></View><Feather name={selected.has(role.key) ? "check" : "circle"} size={18} color={colors.accentRole.action} />
            </View>;
            })}
          </View>;
        }) : <Text accessibilityLabel={`Job routes not returned for ${subgroup?.name ?? domain.name}`} style={[styles.copy, { color: colors.textRole.muted }]}>No reviewed job routes were returned for this specialisation. This response may be incomplete; it does not mean that no jobs fit. You can continue with your selected specialisation and return to jobs later.</Text>}
      </View>;
    })}
    <ActionRow colors={colors} onBack={onBack} onNext={onNext} nextLabel={selected.size ? "Review my selections" : "Review field route"} />
  </View>;
}

export function ReviewStep({ colors, domains, primaryId, programmeName, universityName, subgroups, roles, saving, notice, reviewComplete, canComplete, onComplete, onBack }: { colors: ColorPalette; domains: DomainV2[]; primaryId: string; programmeName: string; universityName: string; subgroups: { domain: DomainV2; subgroup: DomainV2["subgroups"][number] }[]; roles: Snapshot[]; saving: boolean; notice: string | null; reviewComplete: boolean; canComplete: boolean; onComplete: () => void; onBack: () => void }) {
  const primary = domains.find((domain) => domain.id === primaryId);
  const secondary = domains.filter((domain) => domain.id !== primaryId);
  const advisoryAreas = subgroups.length ? [] : domains.flatMap((domain) => domain.subgroups.map((subgroup) => `${domain.name} · ${subgroup.name}`));
  return <View style={styles.section}><Text style={[styles.heading, { color: colors.textRole.primary }]}>Review your guidance route</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{reviewComplete ? "Your completed route is ready to become a report. The report keeps the academic context and selected downstream path together." : roles.length ? "Check your primary route, selected specialisations and jobs. Complete this Review step when the route is correct." : "Check your field route. You can add specialisations and jobs now or complete the review with the field foundation."}</Text><PrioritySummary colors={colors} /><SummaryList colors={colors} title="Programme" values={programmeName ? [programmeName] : []} /><SummaryList colors={colors} title="University" values={universityName ? [universityName] : []} /><SummaryList colors={colors} title="Primary field" values={primary ? [primary.name] : []} /><SummaryList colors={colors} title="Secondary fields" values={secondary.map((domain) => `${domain.name} · ${relationLabel(domain.programmeMatchType)}`)} /><SummaryList colors={colors} title="Specialisations" values={subgroups.map(({ subgroup }) => subgroup.name)} />{advisoryAreas.length ? <View style={[styles.summary, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>Specialisations you can explore later</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>These are advisory options, not selected requirements. Choose a specialisation before its learning items are added to your plan.</Text>{advisoryAreas.map((area) => <Text key={area} style={[styles.copy, { color: colors.textRole.muted }]}>· {area}</Text>)}</View> : null}<SummaryList colors={colors} title="Jobs" values={roles.map((role) => String(role.name ?? "Job"))} />{isSessionChangedMessage(notice) && !saving ? <SessionChangedAlert message={notice} /> : <Text style={[styles.copy, { color: colors.textRole.muted }]}>{saving ? "Saving your draft…" : notice || (reviewComplete ? "Review complete. Print, download and share are now available above." : canComplete ? "Complete Review to unlock the report actions." : "Choose a programme and university before completing Review.")}</Text>}<ActionRow colors={colors} onBack={onBack} onNext={onComplete} nextLabel={reviewComplete ? "Review complete" : "Complete review"} disabled={reviewComplete || saving || !canComplete} /></View>;
}

function PrioritySummary({ colors }: { colors: ColorPalette }) {
  return <View style={[styles.summary, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
    <Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>How your route is organized</Text>
    <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Your guide connects the programme context to the field foundation, then to any specialisation or job routes you choose. Each selected specialisation adds its own focus; a job adds optional, job-specific learning.</Text>
    <Text style={[styles.copy, { color: colors.textRole.muted }]}>This broad-to-specific layout does not make every item in an earlier layer a prerequisite for every later one. Only an explicitly reviewed prerequisite for your selected route can constrain the learning order.</Text>
  </View>;
}

function SummaryList({ colors, title, values }: { colors: ColorPalette; title: string; values: string[] }) {
  return <View style={[styles.summary, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><Text style={[styles.groupTitle, { color: colors.textRole.primary }]}>{title} ({values.length})</Text>{values.length ? values.map((value) => <Text key={value} style={[styles.copy, { color: colors.textRole.secondary }]}>• {value}</Text>) : <Text style={[styles.copy, { color: colors.textRole.muted }]}>None selected</Text>}</View>;
}

function ActionRow({ colors, onBack, onNext, nextLabel, disabled }: { colors: ColorPalette; onBack: () => void; onNext: () => void; nextLabel: string; disabled?: boolean }) {
  return <View style={styles.actions}><TouchableOpacity accessibilityRole="button" onPress={onBack} style={[styles.secondary, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.actionText, { color: colors.textRole.primary }]}>Back</Text></TouchableOpacity><TouchableOpacity accessibilityRole="button" onPress={onNext} disabled={disabled} style={[styles.primary, { backgroundColor: disabled ? colors.borderRole.subtle : colors.accentRole.action }]}><Text style={styles.primaryText}>{nextLabel}</Text></TouchableOpacity></View>;
}

const styles = StyleSheet.create({
  body: { gap: Spacing.lg, paddingBottom: Spacing.xxl },
  learningPlanDock: { width: "100%", maxWidth: 420, alignItems: "flex-end" },
  lead: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  route: { marginVertical: Spacing.xs },
  steps: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  step: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs },
  stepNumber: { fontSize: FontSize.xs, fontWeight: "800" },
  stepText: { fontSize: FontSize.xs, fontWeight: "700" },
  section: { gap: Spacing.md },
  heading: { fontSize: FontSize.xl, lineHeight: FontSize.xl * 1.25, ...CompassFonts.displayBold },
  copy: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  cards: { gap: Spacing.sm },
  card: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md },
  cardText: { flex: 1, gap: 4 },
  cardHeading: { gap: Spacing.xs },
  cardActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md, marginTop: Spacing.xs },
  cardTitle: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.25 },
  cardBody: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  link: { fontSize: FontSize.xs, fontWeight: "700" },
  relation: { fontSize: FontSize.xs, fontWeight: "600" },
  primaryLabel: { fontSize: FontSize.xs, fontWeight: "800" },
  group: { gap: Spacing.sm },
  groupTitle: { fontSize: FontSize.md, fontWeight: "800" },
  evidenceSummary: { gap: 4, marginTop: Spacing.xs },
  evidenceTitle: { fontSize: FontSize.xs, fontWeight: "700" },
  evidenceItems: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  evidenceItem: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.sm, paddingHorizontal: Spacing.xs, paddingVertical: 3, gap: 1 },
  evidenceLabel: { fontSize: FontSize.xs, fontWeight: "700" },
  evidenceState: { fontSize: 10, lineHeight: 12 },
  actions: { flexDirection: "row", justifyContent: "space-between", gap: Spacing.sm, marginTop: Spacing.sm },
  secondary: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  primary: { borderRadius: Radius.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  actionText: { fontSize: FontSize.sm, fontWeight: "700" },
  primaryText: { color: "#fff", fontSize: FontSize.sm, fontWeight: "800" },
  summary: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  notice: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
});
