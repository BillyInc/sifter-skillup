/**
 * Shared student/admin programme detail surface.
 *
 * The academic choice is resolved first. Admission information belongs to the
 * requirements/university context; career guidance is the programme-to-domain
 * hand-off. Employment and a standalone Admission tab are deliberately not
 * user-facing concepts here.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter, type Router } from "expo-router";
import {
  DataSourceBadge,
  ContextualItemList,
  DegreeSkills,
  ProgrammeBooksLink,
  DetailScaffold,
  SectionLabel,
  TextTabs,
  invalidateGuidancePathCache,
  ExternalLinkGuard,
  ProgrammeTrustPanel,
} from "@/components/careerIntelligence";
import { useTellGuidanceButtons } from "@/components/careerIntelligence/GuidanceReportButton";
import { lastKnownGuidance } from "@/lib/careerCache";
import { connectionLabel } from "@/lib/words";
import { HELD_ON_DEVICE, REMOVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { careerData, PATH_SET_ASIDE_NOTICE, type GuidanceReportPath, type JambProgrammeRequirements, type JambProgrammeSchool, type JambProgrammeSuggestion } from "@/lib/careerData";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders } from "@/lib/onboardingDraft";
import { isJsUserType } from "@/lib/juniorSecondary";
import { getStartingPoint } from "@/lib/startingPoint";
import { listedSchoolId, useListedSchoolIds } from "@/lib/listedSchoolId";
import { changeGuidancePath, forProgramme, SEAT_REFUSED, undoProgramme, type GuidancePath, type ProgrammeChange } from "@/lib/guidanceSave";
import { inGuidedSession, NOT_THIS_STUDENTS_PAGE, NOTHING_SAVED_IN_SESSION } from "@/lib/guidedSession";
import { provisioningData } from "@/lib/provisioningData";
import { planState } from "@/lib/planTurns";
import { useProgrammePlan } from "./useProgrammePlan";
import { useWaitingSave } from "./useWaitingSave";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { isSessionChangedMessage, trayStatusMessage } from "@/lib/sessionChangedNotice";
import { SessionChangedAlert } from "@/components/careerIntelligence/SessionChangedAlert";
import { recordLearningInterest } from "@/lib/learningInterest";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { filterUniversityOfferingsBySubjectMatch, withGuidanceContext, type GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { useAuth } from "@/hooks/useAuth";
import { findJambProgramme, programmeOwnName, sameNameDistinction } from "@/lib/programmeIdentity";
import { JambProgrammeChoiceIntro, JambProgrammeChoiceRow } from "@/components/onboarding/JambProgrammeChoice";
import { programmeTrust } from "@/lib/programmeTrust";
import { awardLine } from "@/lib/programmeAward";
import { hasStudentDisplayableProgrammeLearning, programmePreviewExplanation, programmePreviewSections, programmePreviewUnavailableMessage } from "@/lib/programmePreview";
import { programmeCurriculumForDisplay, programmeDomainsForDisplay } from "@/lib/sociologyCurriculumPreview";
import type { RequirementField } from "@/lib/sanitizeRequirementText";
import { displayRequirement, generalSourceRows, universityRequirementText } from "@/lib/universityRequirement";
import { UNIVERSITY_STEP, jsStageOf } from "@/lib/jsUniversityStep";
import type { JsStage } from "@/lib/beforeYouChoose";
import { featureFlags } from "@/lib/featureFlags";
import { UniversityDifferences } from "@/components/careerIntelligence/UniversityDifferences";
import { ConsideringList, ConsideringToggle, UniversityShortlistProvider } from "@/components/careerIntelligence/UniversityShortlist";
import { comingSoon, error, pending, real, type DataState, type DomainLink, type Programme } from "@/types/career";
import type { StartingPointProfile } from "@/types/onboarding";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, type ColorPalette } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";
import { GuidedLearningTray, type D078TrayContext, type GuidedLearningTrayMode } from "@/components/careerIntelligence/GuidedLearningTray";
import { useDetailViewportOverlay } from "@/components/careerIntelligence/DetailScrollContext";
import { PROGRAMME_PLAN, usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { buildLearningPlanStackSet } from "@/lib/guidedLearningPlan";
import { useUniversityComparison } from "@/lib/universityComparison";
import { useStoredPlanRows } from "@/lib/storedPlanRows";
import { currentRouteRows, type RouteRow } from "@/lib/currentRoute";
import { CHOOSE_UNIVERSITY, NO_CONNECTION, OPENING_SAVES_NOTHING, replacedProgramme, UniversityChoice } from "./UniversityChoice";

export interface ProgrammeDetailRefinedScreenProps {
  programmeId: string;
  /** A JAMB identity selected from admission matching. When present, do not
   * resolve through the broader canonical programme because that can merge
   * several distinct JAMB names and their teaching profiles. */
  jambProgrammeId?: string;
  initialSchoolId?: string;
  userType?: string;
  guidanceStudentId?: string;
  guidanceTarget?: string;
  guidanceEntry?: string;
  viewOnly?: boolean;
  journeyMode?: string;
}

/** Height of the collapsed learning-plan dock (56px icon button plus its 2 x 16px margin). */
const DOCK_CLEARANCE = 88;

type ProgrammeTab = "overview" | "requirements" | "schools";

const EXAM_NAMES: Record<string, string> = { utme: "UTME", olevel: "O-level" };
/** The exam a stored rule is about, as people write it. */
const examName = (examType: string | null | undefined, otherwise: string) =>
  !examType ? otherwise : EXAM_NAMES[examType.toLowerCase()] ?? examType;

/** Trying again cannot help: the seat may not save, or this page is not about a student being guided. */
const isFinal = (notice: string | null) => notice === SEAT_REFUSED || notice === NOT_THIS_STUDENTS_PAGE || notice === NOTHING_SAVED_IN_SESSION;
const LOAD_FAILED = "We could not load this programme. Check your connection and try again.";
const SEARCH_WAIT_MS = 300;

function universitySubjectPoolText(school: JambProgrammeSchool, examType: "utme" | "olevel"): string | null {
  const pools = (school.universityStructuredSubjectRules ?? [])
    .filter((rule) => rule.examType === examType && rule.subjectPool?.length)
    .map((rule) => rule.subjectPool ?? [])
    .flat();
  const uniquePools = Array.from(new Set(pools.map((subject) => subject.trim()).filter(Boolean)));
  return uniquePools.length ? `When the rule says choose from a subject group, the recorded options are: ${uniquePools.join(", ")}.` : null;
}

function relationshipCopy(link: DomainLink): string {
  if (link.explanation?.trim()) return link.explanation.trim();
  const anchorNames = (link.courseAnchors ?? []).slice(0, 2).map((anchor) => anchor.title).filter(Boolean);
  const anchorText = anchorNames.length ? ` Your programme records this through ${anchorNames.join(" and ")}.` : "";
  switch (link.matchType) {
    case "direct":
      return `This programme teaches ideas and ways of working that are closely used in ${link.domainName}.${anchorText}`;
    case "functional":
      return `Some of what you learn here can be used in ${link.domainName}, even though the work is different.${anchorText}`;
    case "adjacent":
      return `This is a related direction near ${link.domainName}, but you may need extra learning before moving into it.${anchorText}`;
    default:
      return `Some recorded course outcomes connect this specialisation to your programme.${anchorText}`;
  }
}

function parseListParam(value?: string | string[]): string[] {
  return (Array.isArray(value) ? value[0] ?? "" : value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function institutionLabel(school: JambProgrammeSchool): string {
  const full = school.officialName?.trim();
  const short = school.shortName?.trim();
  const stored = school.schoolName?.trim() || "University";
  if (full && short && full.toLowerCase() !== short.toLowerCase()) return `${full} (${short})`;
  return full || stored;
}

function institutionLocation(school: JambProgrammeSchool): string | null {
  return school.address?.trim() || [school.city, school.state, school.country].filter(Boolean).join(", ").trim() || null;
}

function relationshipLabel(matchType: DomainLink["matchType"]): string {
  return connectionLabel(matchType, false);
}

function relationshipOrder(matchType: DomainLink["matchType"]): number {
  return matchType === "direct" ? 0 : matchType === "functional" ? 1 : 2;
}

const DOMAIN_CONNECTIONS: DomainLink["matchType"][] = ["direct", "functional", "adjacent"];

function connectionHeading(matchType: DomainLink["matchType"]): string {
  return connectionLabel(matchType, false);
}

function connectionGroupLabel(matchType: DomainLink["matchType"]): string {
  if (matchType === "direct") return "closest course connections";
  if (matchType === "functional") return "fields that use things this programme teaches";
  return "possible new directions";
}

function connectionExplanation(matchType: DomainLink["matchType"]): string {
  if (matchType === "direct") return "What you study covers ideas and ways of working that this field also uses. That is why the programme can continue into the field. The connection is about your studies. It does not mean you are ready for every job.";
  if (matchType === "functional") return "Some of what the programme helps you develop is used in parts of this field. You would still have more to learn about the field itself.";
  return "This field is a step further from the main work of the programme. You can carry a related idea into a new setting, and you would have more to learn.";
}

function ProgrammeDomainTransition({
  domains,
  colors,
  noUniversity = false,
  noSubjects = false,
  onOpenDomain,
}: {
  domains: DomainLink[];
  colors: ColorPalette;
  noUniversity?: boolean;
  /** This page shows no admission subjects, so it must not point to them. */
  noSubjects?: boolean;
  onOpenDomain: (domain: DomainLink) => void;
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const groups = DOMAIN_CONNECTIONS.map((matchType) => ({
    matchType,
    links: domains.filter((link) => link.matchType === matchType),
  })).filter((group) => group.links.length);

  return <View style={styles.block}>
    <SectionLabel>What this programme can lead to</SectionLabel>
    <Text style={[styles.body, { color: colors.textRole.secondary }]}>What your programme covers is what you can carry into a field. A closer group means more of your studies already belong in that field. None of these groups means you already qualify for a job.</Text>
    {groups.length ? groups.map(({ matchType, links }) => {
      const isExpanded = Boolean(expanded[matchType]);
      const visible = isExpanded ? links : links.slice(0, 3);
      return <View key={matchType} style={styles.connectionGroup}>
        <Text style={[styles.connectionTitle, { color: colors.textRole.primary }]}>{connectionHeading(matchType)} <Text style={[styles.connectionCount, { color: colors.textRole.muted }]}>({links.length})</Text></Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{connectionExplanation(matchType)}</Text>
        <View style={styles.connectionGrid}>
          {visible.map((link) => <TouchableOpacity accessibilityRole="button" accessibilityLabel={link.domainId === "D078" ? "See how Sociology continues in this field" : `Open ${link.domainName}`} key={link.domainId} onPress={() => onOpenDomain(link)} style={[styles.preview, { borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.previewName, { color: colors.textRole.primary }]}>{link.domainName}</Text>
            <Text style={[styles.previewType, { color: colors.accentRole.action }]}>{relationshipLabel(link.matchType)}</Text>
            {link.domainDescription ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{link.domainDescription}</Text> : null}
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>Why this field is listed</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{link.explanation?.trim() || relationshipCopy(link)}</Text>
            <Text style={[styles.link, { color: colors.accentRole.action }]}>{link.domainId === "D078" ? "See how Sociology continues in this field" : "Open field"}</Text>
          </TouchableOpacity>)}
        </View>
        {links.length > 3 ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={isExpanded ? `Show fewer ${connectionGroupLabel(matchType)}` : `See all ${links.length} ${connectionGroupLabel(matchType)}`} accessibilityState={{ expanded: isExpanded }} onPress={() => setExpanded((current) => ({ ...current, [matchType]: !current[matchType] }))} style={[styles.moreButton, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.moreButtonText, { color: colors.accentRole.action }]}>{isExpanded ? `Show fewer ${connectionGroupLabel(matchType)}` : `See all ${links.length} ${connectionGroupLabel(matchType)}`}</Text></TouchableOpacity> : null}
      </View>;
    }) : <Text style={[styles.body, { color: colors.textRole.muted }]}>No reviewed field path is stored for this programme yet.{noSubjects ? "" : noUniversity ? " You can still read the subjects it asks for." : " You can still read this university's subject requirements."}</Text>}
  </View>;
}

function appendProgrammeChoice(
  path: GuidanceReportPath["path"],
  selection: Partial<GuidanceReportPath["path"]> & { programme: Record<string, unknown> },
): GuidanceReportPath["path"] {
  const previous = path.programmes?.length
    ? path.programmes
    : path.programme
      ? [{ programme: path.programme, university: path.university, requirements: path.requirements, universityRequirements: path.universityRequirements }]
      : [];
  const programme = selection.programme;
  const university = selection.university ?? {};
  const programmeId = String(programme.id ?? "");
  const universityId = String(university.id ?? "");
  const next = previous.filter((choice) => {
    const savedProgramme = (choice.programme ?? {}) as Record<string, unknown>;
    const savedUniversity = (choice.university ?? {}) as Record<string, unknown>;
    const sameProgramme = String(savedProgramme.id ?? "") === programmeId;
    const sameUniversity = String(savedUniversity.id ?? "") === universityId;
    const savedIsPlaceholder = !String(savedUniversity.id ?? "");
    return !(sameProgramme && (sameUniversity || (savedIsPlaceholder && universityId)));
  });
  return {
    // Choices made for another programme do not come along.
    ...forProgramme(path, programme),
    ...selection,
    programmes: [...next, { programme, university, requirements: selection.requirements ?? {}, universityRequirements: selection.universityRequirements ?? {} }],
  };
}

const isProgramme = (programme: unknown, programmeId: string) => String((programme as Record<string, unknown> | undefined)?.id ?? "") === programmeId;
/** A plan is for one programme. `programmes` is only in a path that this device has not sent yet: the account does not keep that list. */
const hasProgramme = (path: GuidanceReportPath["path"], programmeId: string) => isProgramme(path.programme, programmeId);

const sameName = (a?: unknown, b?: unknown) => Boolean(a) && String(a).trim().toLowerCase() === String(b ?? "").trim().toLowerCase();

/** The id this path already holds the programme under. A programme has a JAMB id and a curriculum id, and two searches open it with different ones. */
function idInPath(path: GuidanceReportPath["path"], programmeId: string, otherId: string | undefined, name: string): string {
  if (!otherId || hasProgramme(path, programmeId)) return programmeId;
  return hasProgramme(path, otherId) && sameName(path.programme?.name, name) ? otherId : programmeId;
}

/** What the page says about this programme and the plan, and what each sentence claims. */
const isInPlan = (name: string) => `${name} is in your learning plan.`;
const changedInPlan = (name: string, added: boolean) => `${name} ${added ? "added to" : "removed from"} your learning plan.`;
const notInPlan = (name: string) => `${name} is not in your learning plan.`;
const NOTHING_CHANGED = "Nothing was changed in your learning plan.";
const [ADDING, UPDATING] = ["Adding to your learning plan…", "Updating your learning plan…"];
const COULD_NOT_SAVE = "Could not save this programme. Try again.";
/** Whether a sentence says that the programme is in the plan, or undefined when it says neither. */
function claimOf(sentence: string, name: string): boolean | undefined {
  if (sentence === isInPlan(name) || sentence === changedInPlan(name, true)) return true;
  return sentence === notInPlan(name) || sentence === changedInPlan(name, false) || sentence === NOTHING_CHANGED || sentence === REMOVED_ON_DEVICE ? false : undefined;
}
const UNIVERSITY_SAVED = " is saved in your guidance path.";

const NO_IDS: string[] = [];

/**
 * The universities the app's own university search finds for this text: it knows
 * short names ("unilag"), earlier names and small spelling mistakes, which are
 * not in this programme's list.
 */
function useUniversitySearch(typed: string): { ids: string[]; state: "done" | "searching" | "failed"; retry: () => void } {
  const query = typed.trim();
  const [answer, setAnswer] = useState<{ query: string; ids: string[] | null }>({ query: "", ids: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (query.length < 2) return;
    let active = true;
    const timer = setTimeout(() => {
      void careerData.searchAdmissionSchools(query)
        .then((found) => (found.status === "real" ? (found.data ?? []).map((school) => school.id) : null), () => null)
        .then((ids) => { if (active) setAnswer({ query, ids }); });
    }, SEARCH_WAIT_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [attempt, query]);
  const answered = answer.query === query;
  return {
    ids: (answered && answer.ids) || NO_IDS,
    state: query.length < 2 ? "done" : !answered ? "searching" : answer.ids ? "done" : "failed",
    retry: () => { setAnswer({ query: "", ids: null }); setAttempt((count) => count + 1); },
  };
}

/** Its university, requirements and choices go with it. */
function withoutProgramme(path: GuidanceReportPath["path"], programmeId: string): GuidanceReportPath["path"] {
  const programmes = (path.programmes ?? []).filter((entry) => !isProgramme(entry.programme, programmeId));
  return { ...(isProgramme(path.programme, programmeId) ? forProgramme(path, undefined) : path), programmes };
}

/** A university choice that was not saved, for the page that opens next: it says so and offers the retry, unless the save was refused. */
let unsavedSchool: { userId?: string; studentId?: string; programmeId: string; schoolId: string; refused?: string } | null = null;

/** Another programme, student or account is another plan to tell about: nothing on the page, and no answer still under way, is carried over. */
export default function ProgrammeDetailRefinedScreen(props: ProgrammeDetailRefinedScreenProps) {
  const { user } = useAuth();
  return <ProgrammePage key={[props.programmeId, props.jambProgrammeId, props.guidanceStudentId, user?.id].join(":")} {...props} />;
}

function ProgrammePage({ programmeId, jambProgrammeId: routeJambProgrammeId, initialSchoolId, userType, guidanceStudentId, guidanceTarget, guidanceEntry, viewOnly, journeyMode }: ProgrammeDetailRefinedScreenProps) {
  const router = useRouter();
  const persistentDock = usePersistentLearningPlanDock();
  const routeParams = useLocalSearchParams<{ focus?: string | string[]; guidance_target?: string | string[]; guidance_entry?: string | string[]; view_only?: string | string[]; journey_mode?: string | string[]; resume?: string | string[]; user_type?: string | string[]; class_name?: string | string[]; stream?: string | string[]; olevel_subjects?: string | string[]; subjects?: string | string[]; university_match_ids?: string | string[]; university_match_filter?: string | string[]; subject_match_basis?: string | string[]; opened_from?: string | string[] }>();
  const routeUserType = Array.isArray(routeParams.user_type) ? routeParams.user_type[0] : routeParams.user_type;
  const exploreNav = useExploreNav();
  const { user } = useAuth();
  const activeGuidanceTarget = guidanceTarget || (Array.isArray(routeParams.guidance_target) ? routeParams.guidance_target[0] : routeParams.guidance_target) || undefined;
  // Search, saved items and shared links open this page without saying who is
  // reading. The reader's own saved starting point says it then; never for a
  // page an administrator opens for someone else.
  const readerId = !userType && !routeUserType && !guidanceStudentId && !activeGuidanceTarget
    && exploreNav.base !== ADMIN_EXPLORE_BASE && user?.auth_provider !== "guest" ? user?.id : undefined;
  const [reader, setReader] = useState<{ id: string; profile: StartingPointProfile | null }>();
  useEffect(() => {
    if (!readerId) return;
    let active = true;
    void checkedWriteHeaders(readerId)
      .then((headers) => getStartingPoint(readerId, headers))
      .catch(() => null)
      .then((profile) => { if (active) setReader({ id: readerId, profile }); });
    return () => { active = false; };
  }, [readerId]);
  const readerProfile = readerId && reader?.id === readerId ? reader.profile : undefined;
  const waitingForReader = Boolean(readerId) && readerProfile === undefined;
  const activeUserType = userType || routeUserType || readerProfile?.userType;
  const routeClassName = (Array.isArray(routeParams.class_name) ? routeParams.class_name[0] : routeParams.class_name) || readerProfile?.ssClass;
  const routeStream = (Array.isArray(routeParams.stream) ? routeParams.stream[0] : routeParams.stream) || readerProfile?.stream;
  // JS1 to JS3 look at programmes the way SS1 and SS2 do: nothing they open is a commitment.
  const earlySecondary = isJsUserType(activeUserType)
    || (activeUserType === "senior_secondary" && (!routeClassName || routeClassName === "ss1" || routeClassName === "ss2"));
  // A JS student reading for themselves, never an administrator guiding one.
  const jsReader = guidanceStudentId || activeGuidanceTarget || exploreNav.base === ADMIN_EXPLORE_BASE
    ? null : jsStageOf(activeUserType, routeClassName);
  // The optional university step ships with the JS user types.
  const jsStage = featureFlags.jsUserTypes ? jsReader : null;
  const focusedGuidance = (Array.isArray(routeParams.focus) ? routeParams.focus[0] : routeParams.focus) === "guidance";
  const routeViewOnly = (Array.isArray(routeParams.view_only) ? routeParams.view_only[0] : routeParams.view_only) === "1";
  const isViewOnly = Boolean(viewOnly || routeViewOnly);
  const activeJourneyMode = journeyMode || (Array.isArray(routeParams.journey_mode) ? routeParams.journey_mode[0] : routeParams.journey_mode) || "";
  const activeGuidanceEntry = guidanceEntry || (Array.isArray(routeParams.guidance_entry) ? routeParams.guidance_entry[0] : routeParams.guidance_entry) || undefined;
  const openedFrom = Array.isArray(routeParams.opened_from) ? routeParams.opened_from[0] : routeParams.opened_from;
  const activeResumeStage = Array.isArray(routeParams.resume) ? routeParams.resume[0] : routeParams.resume;
  const subjectMatchOlevel = parseListParam(routeParams.olevel_subjects);
  const subjectMatchUtme = parseListParam(routeParams.subjects);
  const subjectMatchSchoolIds = parseListParam(routeParams.university_match_ids);
  const subjectMatchScopeApplied = (Array.isArray(routeParams.university_match_filter) ? routeParams.university_match_filter[0] : routeParams.university_match_filter) === "1";
  const hasSubjectMatchContext = subjectMatchOlevel.length > 0 || subjectMatchUtme.length > 0;
  const universityOptionsOnly = activeJourneyMode === "universities_only";
  // A graduate follows the programme they completed: same structure as the
  // undergraduate view (no university picker), but its own wording.
  const graduateContext = activeUserType === "graduate";
  const undergraduateContext = activeUserType === "student" || graduateContext || activeJourneyMode === "undergraduate_career" || activeJourneyMode === "undergraduate_programmes";
  const secondaryUniversityFlow = isJsUserType(activeUserType) || ["senior_secondary", "ss3_secondary", "jamb"].includes(activeUserType ?? "");
  // The page asks everyone else to choose a university, so everyone else can.
  // An undergraduate already studies the selected programme, so stale or
  // restored `universities_only` route state must never divert them back to a
  // university picker.
  const universitySelectionAllowed = !undergraduateContext;
  /** Opening a university is only looking at it: SS1, SS2 and JS learners reading for themselves, and a read-only page. */
  const lookingOnly = universitySelectionAllowed
    && (isViewOnly || ((activeUserType === "senior_secondary" || isJsUserType(activeUserType)) && !guidanceStudentId));
  const guidedAdmissionJourney = Boolean(
    guidanceStudentId
    || (universitySelectionAllowed && !universityOptionsOnly)
    || secondaryUniversityFlow
    || activeJourneyMode === "undergraduate_career"
    || activeJourneyMode === "undergraduate_programmes",
  );
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const universitySelectionRoute = universitySelectionAllowed && activeResumeStage === "university_offerings";
  const [tab, setTab] = useState<ProgrammeTab>(universitySelectionRoute ? "schools" : "overview");
  const [state, setState] = useState<DataState<Programme>>(() => pending("Loading programme details..."));
  const [foundJambProgrammeId, setFoundJambProgrammeId] = useState<string>();
  const jambProgrammeId = routeJambProgrammeId || (foundJambProgrammeId === programmeId ? foundJambProgrammeId : undefined);
  /** The other id of this programme (see `idInPath`). */
  const [otherId, setOtherId] = useState<string>();
  const [savedAsOther, setSavedAsOther] = useState(false);
  const [schools, setSchools] = useState<JambProgrammeSchool[]>([]);
  const [requirements, setRequirements] = useState<JambProgrammeRequirements | null>(null);
  /** Not read, which is not the same as nothing on record. */
  const [schoolsUnread, setSchoolsUnread] = useState(false);
  const [requirementsUnread, setRequirementsUnread] = useState(false);
  /** The JAMB identity this page looked up, when its address does not carry one. */
  const [lookedUpJambId, setLookedUpJambId] = useState<string>();
  /** The programme is on screen, and its JAMB programme is still being looked up: nothing is known to be missing yet. */
  const [findingRecord, setFindingRecord] = useState(false);
  /** No single JAMB programme to take: the ones the person can choose from, which may be none. */
  const [closeProgrammes, setCloseProgrammes] = useState<JambProgrammeSuggestion[] | null>(null);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string | null>(null);
  // Selecting a university is the active guidance choice. Comparison is a
  // separate, explicitly opted-in action and must never be pre-populated by
  // the university carried in from an earlier route.
  const [comparisonSchoolIds, toggleComparison] = useUniversityComparison([user?.id, guidanceStudentId, jambProgrammeId || programmeId].join(":"));
  const [comparisonOpen, setComparisonOpen] = useState(false);
  const [universityQuery, setUniversityQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [savingSchool, setSavingSchool] = useState<string | null>(null);
  const [programmeTrayMode, setProgrammeTrayMode] = useState<GuidedLearningTrayMode>("icon");
  const [programmePlanNotice, setProgrammePlanNotice] = useState<string | null>(null);
  /** It has left this device: into the account, or set aside. Either way the plan is what the account says now. */
  const heldSaveLanded = (landed: boolean) => {
    if (landed) invalidateGuidancePathCache();
    else setClearedNotice(PATH_SET_ASIDE_NOTICE); // the plan's own line is not on a page whose tick is off
    plan.readAgain();
  };
  const planSaveWaits = useWaitingSave(setProgrammePlanNotice, heldSaveLanded);
  const schoolSaveWaits = useWaitingSave(setNotice, heldSaveLanded);
  const [clearedNotice, setClearedNotice] = useState<string | null>(null);
  /** The last choice that was not saved. `isStored`: the plan has it after all. `at`: how many saves the plan had seen by then. */
  const [retrySave, setRetrySave] = useState<{ run: () => void; isStored: (path: GuidancePath) => boolean; at: number; schoolId?: string; reason?: string } | null>(null);
  /** The university whose button was pressed before the page had said what it takes the place of, so it was not saved. */
  const [askAgain, setAskAgain] = useState<string | null>(null);
  /** An empty plan has no line of its own, so the page says that the change waits. */
  const removalWaits = programmePlanNotice === REMOVED_ON_DEVICE;
  // A guest has no plan to show or add to.
  const isGuest = user?.auth_provider === "guest";
  const canSaveGuidance = Boolean(user && !isGuest);

  useEffect(() => {
    if (universitySelectionRoute) setTab("schools");
    else if (undergraduateContext || activeResumeStage === "university_context") setTab("overview");
  }, [activeResumeStage, undergraduateContext, universitySelectionRoute]);

  const loadProgramme = useCallback(() => {
    setState(pending("Loading programme details..."));
    setCloseProgrammes(null);
    setFindingRecord(false);
    let active = true;
    void (async () => {
      if (jambProgrammeId) {
        const [detail, domainState, schoolRows] = await Promise.all([
          careerData.getJambProgramme(jambProgrammeId),
          careerData.getJambProgrammeDomains(jambProgrammeId),
          careerData.getJambProgrammeSchools(jambProgrammeId),
        ]);
        if (!active) return;
        if (detail.status !== "real" || !detail.data) {
          // The server answers "real" with nothing when it has no such programme. Anything else is an answer it could not give now.
          setState(detail.status === "real" ? comingSoon(detail.meta?.notice ?? "Programme details are not available yet.") : error(LOAD_FAILED));
          return;
        }
        const variant = detail.data;
        setOtherId(variant.programmeId && variant.programmeId !== jambProgrammeId ? variant.programmeId : undefined);
        const variantDomains = domainState.status === "real" && domainState.data
          ? domainState.data.domains
          : [];
        const variantProgramme: Programme = {
          id: jambProgrammeId,
          name: variant.jambName || variant.studentName || "Programme",
          displayName: variant.studentName || variant.jambName,
          studentName: variant.studentName || variant.jambName,
          studentNames: [variant.studentName || variant.jambName].filter(Boolean) as string[],
          institutionType: "university",
          // Faculty is not shown to students: the product has no faculty
          // information to stand behind yet (owner feedback, 2026-11-18).
          discipline: "",
          qualification: variant.qualification || variant.degreeType || undefined,
          durationYears: variant.durationYears ?? undefined,
          // A JAMB variant must use its own source-backed skills profile. Do
          // not borrow the canonical programme description, which may be an
          // aggregate of several JAMB identities.
          overview: null,
          curriculumContract: variant.curriculumContract,
          contextItems: variant.contextItems,
          resources: variant.resources,
          domains: variantDomains,
        };
        setState(real(variantProgramme, detail.meta));
        setRequirements(variant.requirements ?? null);
        const nextSchools = schoolRows.status === "real" || schoolRows.status === "fallback"
          ? schoolRows.data ?? []
          : [];
        setSchools(nextSchools);
        setSchoolsUnread(schoolRows.status !== "real" && schoolRows.status !== "fallback");
        const chosenEarlier = initialSchoolId && (await listedSchoolId(initialSchoolId, nextSchools));
        if (!active) return;
        if (chosenEarlier && nextSchools.some((school) => school.schoolId === chosenEarlier)) {
          setSelectedSchoolId(chosenEarlier);
        } else if (initialSchoolId) {
          setNotice("The university you chose earlier is not recorded for this programme. Choose a university from the list below.");
        }
        return;
      }

      const result = await careerData.getProgrammeForStudent(programmeId);
      if (!active) return;
      if (result.status !== "real") {
        // Saved programmes keep only one id, and it can be a JAMB id.
        const jamb = await careerData.getJambProgramme(programmeId);
        if (!active) return;
        if (jamb.status === "real" && jamb.data) return setFoundJambProgrammeId(programmeId);
      }
      // The registry answers with the first JAMB name linked to this programme, which can be another programme's.
      setState(result.status === "real" && result.data ? { ...result, data: { ...result.data, studentName: programmeOwnName(result.data) } } : result.status !== "real" && !/not found/i.test(result.meta?.notice ?? "") ? error(LOAD_FAILED) : result);
      if (result.status !== "real" || !result.data) return;
      setLookedUpJambId(undefined);
      setFindingRecord(true);
      const lookup = await findJambProgramme(programmeId, result.data);
      if (!active) return;
      setSchoolsUnread(lookup.status === "unread");
      setRequirementsUnread(lookup.status === "unread");
      setCloseProgrammes(lookup.status === "close" ? lookup.rows : null);
      if (lookup.status !== "exact") {
        setRequirements(null);
        setSchools([]);
        setFindingRecord(false);
        return;
      }
      const first = lookup.row;
      setLookedUpJambId(first.jambProgrammeId);
      setOtherId(first.programmeId === programmeId ? first.jambProgrammeId : undefined);
      const [detail, schoolRows] = await Promise.all([
        careerData.getJambProgramme(first.jambProgrammeId),
        careerData.getJambProgrammeSchools(first.jambProgrammeId),
      ]);
      if (!active) return;
      setFindingRecord(false);
      setRequirements(detail.status === "real" ? detail.data?.requirements ?? null : null);
      setRequirementsUnread(detail.status !== "real");
      const nextSchools = schoolRows.status === "real" || schoolRows.status === "fallback" ? schoolRows.data ?? [] : [];
      setSchools(nextSchools);
      setSchoolsUnread(schoolRows.status !== "real" && schoolRows.status !== "fallback");
      const chosenEarlier = initialSchoolId && (await listedSchoolId(initialSchoolId, nextSchools));
      if (!active) return;
      if (chosenEarlier && nextSchools.some((school) => school.schoolId === chosenEarlier)) {
        setSelectedSchoolId(chosenEarlier);
      } else if (initialSchoolId) {
        setNotice("The university you chose earlier is not recorded for this programme. Choose a university from the list below.");
      }
    })();
    return () => { active = false; };
  }, [initialSchoolId, jambProgrammeId, programmeId]);

  useEffect(() => loadProgramme(), [loadProgramme]);

  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => { onPage.current = false; };
  }, []);

  const programme = state.data;
  const activeProgrammeId = jambProgrammeId || programmeId;
  const programmeName = programme?.studentName
    ?? programme?.studentNames?.[0]
    ?? programme?.name
    ?? (state.status === "pending" ? "Loading programme…" : "Programme");
  // Saved from the other search: this page shows it as saved instead of saving it twice.
  useEffect(() => {
    setSavedAsOther(false);
    if (!otherId || !programme || !canSaveGuidance) return;
    let active = true;
    void careerData.getSavedItems().then((saved) => {
      const items = saved.status === "real" ? (saved.data ?? []).filter((item) => item.entityType === "programme") : [];
      if (active) setSavedAsOther(!items.some((item) => item.entityId === activeProgrammeId)
        && items.some((item) => item.entityId === otherId && sameName(item.label, programmeName)));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [activeProgrammeId, canSaveGuidance, otherId, programme, programmeName]);
  const sessionOnlyGuidance = Boolean(
    activeGuidanceTarget && activeGuidanceTarget !== "authorised_student",
  );
  /** Whose learning plan the tick is about. Nobody's in a session that saves nothing. */
  const planOf = sessionOnlyGuidance ? undefined : guidanceStudentId ?? (canSaveGuidance ? user?.id : undefined);
  /** An SS1 or SS2 learner puts a university in their own plan with a button on its page. A JS learner has none to choose. */
  const canChooseUniversity = Boolean(lookingOnly && planOf) && !isViewOnly && !isJsUserType(activeUserType) && !jsReader
    && !universityOptionsOnly && exploreNav.base !== ADMIN_EXPLORE_BASE;
  /** The ids and the name as they are known now, also for a save that began before the JAMB lookup was done. */
  const identity = useRef({ otherId, name: programmeName });
  identity.current = { otherId, name: programmeName };
  const idIn = (path: GuidancePath) => idInPath(path, activeProgrammeId, identity.current.otherId, identity.current.name);
  /** What was read is a save of an earlier visit that has not reached the account. */
  const waitsOnDevice = useRef(false);
  const plan = useProgrammePlan({
    owner: planOf,
    mine: !guidanceStudentId,
    ready: Boolean(programme),
    has: (path) => hasProgramme(path, idIn(path)),
    read: async () => {
      if (guidanceStudentId) return (await provisioningData.getGuidancePath(guidanceStudentId))?.path as GuidancePath | undefined;
      const answer = await careerData.getGuidancePath();
      waitsOnDevice.current = answer.meta?.verification === "pending";
      return answer.status === "real" || answer.status === "pending" ? answer.data?.path : undefined;
    },
  });
  const programmeSelected = plan.selected;
  const { known: knownPlan, inPlan, settle } = plan;
  useTellGuidanceButtons(planOf ? knownPlan : undefined, user?.id, guidanceStudentId);
  /** The plan can hold its university under an earlier id than the one it is listed under now. */
  const planSchoolId = knownPlan && inPlan() ? String(knownPlan.university?.id ?? "") : "";
  const listedAs = useListedSchoolIds(planSchoolId ? [planSchoolId] : [], schools);
  const hasUniversity = (path: GuidancePath, schoolId: string) =>
    hasProgramme(path, idIn(path)) && listedAs(String(path.university?.id ?? "")) === schoolId;
  // The sentences follow the plan as it is known, whatever brought it here.
  useEffect(() => {
    if (!knownPlan || !planOf || planState(planOf).running) return;
    const has = Boolean(inPlan());
    // Not unsaved any more: the plan has it, or a later choice took its place.
    const retryIsOver = Boolean(retrySave && (retrySave.isStored(knownPlan) || planState(planOf).stored > retrySave.at));
    if (retryIsOver) {
      setRetrySave(null);
      settle();
    }
    const held = has && waitsOnDevice.current;
    // Unticked here, and put back from another page: that waits now, and not the removal.
    const saysHeld = (current: string | null) => held && (current === null || current === REMOVED_ON_DEVICE);
    if (saysHeld(programmePlanNotice)) planSaveWaits({ said: HELD_ON_DEVICE, then: isInPlan(programmeName) });
    setProgrammePlanNotice((current) => {
      if (saysHeld(current)) return HELD_ON_DEVICE;
      if (current === null) return has ? isInPlan(programmeName) : null;
      const claim = claimOf(current, programmeName);
      const outOfDate = retryIsOver || current === ADDING || current === UPDATING;
      if (claim === undefined ? !outOfDate : claim === has) return current;
      return has ? isInPlan(programmeName) : notInPlan(programmeName);
    });
    if (!selectedSchoolId || !hasUniversity(knownPlan, selectedSchoolId)) {
      const noLongerSaved = (current: string | null) => (current?.endsWith(UNIVERSITY_SAVED) ? null : current);
      setNotice(noLongerSaved);
      setClearedNotice(noLongerSaved);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `idIn` and `inPlan` read what is known now
  }, [knownPlan, otherId, planOf, programmeName, retrySave, selectedSchoolId, settle]);
  const visibleSchools = useMemo(
    () => filterUniversityOfferingsBySubjectMatch(schools, subjectMatchScopeApplied, subjectMatchSchoolIds),
    [schools, subjectMatchScopeApplied, subjectMatchSchoolIds],
  );
  const searched = useUniversitySearch(universityQuery);
  const universitySearchResults = useMemo(() => {
    const query = universityQuery.trim().toLowerCase();
    if (!query) return visibleSchools;
    return visibleSchools.filter((school) => searched.ids.includes(school.schoolId) || [school.officialName, school.shortName, school.schoolName, school.address, school.city, school.state]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(query)));
  }, [searched.ids, universityQuery, visibleSchools]);
  const selectedSchool = universitySelectionAllowed ? visibleSchools.find((school) => school.schoolId === selectedSchoolId) ?? null : null;
  // A university a JS student looks at is not theirs: it does not go into the
  // learning plan, the saved guidance (which a school can see) or the next page.
  // The same goes for one that an SS1 or SS2 learner looks at, until they choose it.
  const lookedAt = selectedSchoolId ? visibleSchools.find((school) => school.schoolId === selectedSchoolId) ?? null : selectedSchool;
  const isChosen = Boolean(lookedAt && planOf && knownPlan && hasUniversity(knownPlan, lookedAt.schoolId));
  const traySelectedSchool = jsReader || (lookingOnly && !isChosen) ? null : lookedAt;
  // The tray ticks what the plan has: a university on this page can have left it, or never been in it.
  // Without a stored plan to ask (a guest, a session that saves nothing), it shows the one on the page.
  const planSchool = traySelectedSchool && (!planOf || isChosen) ? traySelectedSchool : null;
  /** On the list of someone who is only looking, the university that the plan has, and not the last one opened. */
  const markedSchoolId = lookingOnly ? (planSchoolId && listedAs(planSchoolId)) || null : selectedSchoolId;
  // The rest of the stored plan, on whichever page of the programme this is.
  const planRows = useStoredPlanRows(programmeSelected && inPlan() ? knownPlan : undefined)
    .filter((row) => row.label !== "University" || !(planSchool || jsReader));
  const planHasOther = Boolean(knownPlan && !inPlan() && currentRouteRows(knownPlan, (item) => item.entityId).length);
  const comparisonSchools = visibleSchools.filter((school) => comparisonSchoolIds.includes(school.schoolId));
  const guidanceContext: GuidanceRouteContext = {
    programmeId: activeProgrammeId,
    jambProgrammeId,
    schoolId: (jsReader || lookingOnly ? planSchool?.schoolId : selectedSchoolId) ?? undefined,
    userType: activeUserType,
    className: routeClassName,
    stream: routeStream,
    journeyMode: activeJourneyMode || undefined,
    guidanceTarget: activeGuidanceTarget,
    guidanceStudentId,
    entryPath: activeGuidanceEntry,
    focused: focusedGuidance,
    resumeStage: activeResumeStage,
    subjectMatchOlevel,
    subjectMatchUtme,
    subjectMatchSchoolIds,
    subjectMatchScopeApplied,
    subjectMatchBasis: Array.isArray(routeParams.subject_match_basis) ? routeParams.subject_match_basis[0] : routeParams.subject_match_basis,
  };

  /** The person's choice is its own page, so it is in the address: Reload and Back keep it, and what is saved there is saved for it. */
  const openJambProgramme = (id: string) => exploreNav.programme(router, id, {
    ...guidanceContext,
    programmeId: id,
    jambProgrammeId: id,
    schoolId: jsReader ? undefined : initialSchoolId,
    preserveHistory: true,
  });

  const hasPageBehind = () => typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
    && (router as typeof router & { canGoBack: () => boolean }).canGoBack();
  const backToProgrammeChoices = () => {
    const canGoBack = hasPageBehind();
    if (universitySelectionRoute) {
      if (canGoBack) router.back();
      else exploreNav.programme(router, activeProgrammeId, { ...guidanceContext, resumeStage: "programme_preview", schoolId: undefined, replaceHistory: true });
      return;
    }
    if (activeResumeStage === "university_context") {
      if (universitySelectionAllowed) {
        // To the list, as the button says: the page behind this one when it was opened there.
        if (openedFrom === "university_list" && canGoBack) router.back();
        else exploreNav.programme(router, activeProgrammeId, { ...guidanceContext, resumeStage: "university_offerings", schoolId: undefined, replaceHistory: true });
        return;
      }
      exploreNav.programme(router, activeProgrammeId, { ...guidanceContext, resumeStage: "programme_preview", schoolId: undefined, replaceHistory: true });
      return;
    }
    if (!focusedGuidance) {
      if (canGoBack) router.back();
      else router.replace(exploreNav.base as never);
      return;
    }
    if (exploreNav.base !== ADMIN_EXPLORE_BASE) {
      router.replace("/(tabs)/home" as never);
      return;
    }
    // Staff go on guiding: back to the programme search of this session, as it
    // was left when it is still open. The address names whom they guide, so
    // whatever they choose next is saved for the same student.
    router.dismissTo(inGuidedSession(withGuidanceContext(`${ADMIN_EXPLORE_BASE}/admission?mode=programme&admin=1`, {
      userType: activeUserType,
      className: routeClassName,
      stream: routeStream,
      guidanceTarget: activeGuidanceTarget,
      guidanceStudentId,
      entryPath: activeGuidanceEntry,
      focused: true,
      resumeStage: "setup",
    })) as never);
  };

  const openUniversitySelection = () => {
    if (!universitySelectionAllowed) return;
    setUniversityQuery("");
    if (!guidedAdmissionJourney) {
      setTab("schools");
      return;
    }
    exploreNav.programme(router, activeProgrammeId, {
      ...guidanceContext,
      schoolId: undefined,
      resumeStage: "university_offerings",
      preserveHistory: true,
    });
  };

  const openUniversityOverview = (schoolId: string) => {
    if (!guidedAdmissionJourney) return;
    exploreNav.programme(router, activeProgrammeId, {
      ...guidanceContext,
      schoolId,
      resumeStage: "university_context",
      openedFrom: universitySelectionRoute ? "university_list" : undefined,
      preserveHistory: true,
    });
  };

  /** `isStored` is asked when the plan is known again: the reply to a save can be lost after it was stored. */
  const retryOf = (run: () => void, isStored: (path: GuidancePath) => boolean) => ({ run, isStored, at: planOf ? planState(planOf).stored : 0 });
  const retrySchool = (school: JambProgrammeSchool) =>
    ({ ...retryOf(() => void selectSchool(school, true), (path) => hasUniversity(path, school.schoolId)), schoolId: school.schoolId });

  /** What a university chosen here takes the place of. */
  const inPlaceOf = (path: GuidancePath | undefined, schoolId: string): string | undefined => {
    if (!path || hasUniversity(path, schoolId)) return undefined;
    const university = String(path.university?.name ?? "");
    if (hasProgramme(path, idIn(path))) return university ? `Your learning plan has ${university} now, and this one takes its place.` : undefined;
    return path.programme?.name ? replacedProgramme(path, programmeName) : undefined;
  };

  /** `chosen`: on the university's own page, with the button there or by trying again. */
  const selectSchool = async (school: JambProgrammeSchool, chosen = false) => {
    if (!programme || savingSchool) return;
    // Looking only: this page stays the list, so Back returns to it.
    if (lookingOnly && guidedAdmissionJourney && !(chosen && canChooseUniversity)) return openUniversityOverview(school.schoolId);
    unsavedSchool = null;
    // Trying again on the university's own page stays there.
    const stays = !guidedAdmissionJourney || (activeResumeStage === "university_context" && initialSchoolId === school.schoolId);
    const notSaved = (refused?: string, reason?: string) => {
      if (!stays) unsavedSchool = { userId: user?.id, studentId: guidanceStudentId, programmeId: activeProgrammeId, schoolId: school.schoolId, refused };
      else if (refused) setClearedNotice(refused);
      else setRetrySave({ ...retrySchool(school), reason });
    };
    const isLast = plan.press(null);
    /** With the button, nothing is replaced that the page did not name before it was pressed. */
    const named = chosen && canChooseUniversity ? inPlaceOf(knownPlan, school.schoolId) ?? "" : null;
    setAskAgain(null);
    setSavingSchool(school.schoolId);
    setNotice(null);
    setRetrySave(null);
    setClearedNotice((current) => isFinal(current) ? null : current);
    // The university details came from the live offering response. Show them
    // immediately; saving a guidance checkpoint must never hide requirements
    // that the student has already selected to inspect.
    setSelectedSchoolId(school.schoolId);
    // Inspecting an offering must not switch the student into requirements.
    // Selecting an offering returns to the programme overview first.
    setTab("overview");
    if (lookingOnly && !chosen) {
      setNotice(OPENING_SAVES_NOTHING);
      setSavingSchool(null);
      return;
    }
    /** The university the plan had for this programme until now. */
    let before: GuidancePath["university"];
    try {
      const choice = {
        programme: { id: activeProgrammeId, name: school.studentName ?? school.jambName ?? programmeName, sourceName: school.jambName ?? programmeName },
        university: { id: school.schoolId, name: institutionLabel(school), address: institutionLocation(school) },
        requirements: (requirements ?? {}) as Record<string, unknown>,
        universityRequirements: {
          utmeSubjects: school.universityUtmeSubjects ?? null,
          olevelRequirement: school.universityOlevelRequirement ?? null,
          note: school.universityNote ?? null,
          requiresReview: Boolean(school.hasUniversityException),
        },
      };
      // Session-only guidance writes nothing.
      const result = sessionOnlyGuidance && !guidanceStudentId ? null : await changeGuidancePath({
        userId: user?.id,
        page: plan.page,
        studentId: guidanceStudentId,
        edit: (stored) => {
          const replaces = named === null ? undefined : inPlaceOf(stored, school.schoolId);
          if (replaces && replaces !== named) {
            plan.learn(stored);
            return null;
          }
          before = hasProgramme(stored, idIn(stored)) ? stored.university : undefined;
          return { path: appendProgrammeChoice(stored, { ...choice, programme: { ...choice.programme, id: idIn(stored) } }) };
        },
      });
      if (result?.status === "cancelled") return setAskAgain(school.schoolId);
      const saved = result?.status === "saved";
      const saveNotice = result?.notice;
      if (result && "cleared" in result && result.cleared) setClearedNotice(result.cleared);
      if (result?.status === "failed" && canSaveGuidance) notSaved(isFinal(result.notice) ? result.notice : undefined, result.refused ? result.notice : result.noConnection ? NO_CONNECTION : undefined);
      if (saved || result?.status === "pending") {
        // The university is saved with its programme.
        waitsOnDevice.current = !saved;
        plan.learn(result.path);
        invalidateGuidancePathCache();
        if (isLast()) plan.settle();
      } else if (result) {
        setProgrammePlanNotice((current) => (current === ADDING || current === UPDATING ? COULD_NOT_SAVE : current));
        plan.readAgain();
      }
      if (saved) {
        // Only what the plan really had can be removed, and only what it did not have is added.
        const beforeId = listedAs(String(before?.id ?? ""));
        if (beforeId && beforeId !== school.schoolId) {
          const old = schools.find((entry) => entry.schoolId === beforeId);
          const oldName = old ? institutionLabel(old) : String(before?.name ?? "University");
          recordLearningInterest(user?.id, "selection_removed", "institution", beforeId, oldName, {
            learner_stage: activeUserType,
            programme_id: activeProgrammeId,
            institution_id: beforeId,
            selection_scope_id: `programme:${activeProgrammeId}:institution:${beforeId}`,
            route_label: `${programmeName} → ${oldName}`,
          });
        }
        if (beforeId !== school.schoolId) {
          recordLearningInterest(user?.id, "selection_added", "institution", school.schoolId, institutionLabel(school), {
            learner_stage: activeUserType,
            programme_id: activeProgrammeId,
            institution_id: school.schoolId,
            selection_scope_id: `programme:${activeProgrammeId}:institution:${school.schoolId}`,
            route_label: `${programmeName} → ${institutionLabel(school)}`,
          });
        }
        const exceptionText = school.universityNote
          || school.universityRequirementExceptions?.find((row) => row.text)?.text;
        setNotice(exceptionText
          ? `${institutionLabel(school)}: ${exceptionText}`
          : `${institutionLabel(school)}${UNIVERSITY_SAVED}`);
        if (stays && guidedAdmissionJourney && !canChooseUniversity && !result.cleared) setClearedNotice(`${institutionLabel(school)}${UNIVERSITY_SAVED}`);
      } else {
        setNotice(saveNotice ?? (sessionOnlyGuidance ? NOTHING_SAVED_IN_SESSION : "Create an account to save this guidance path."));
        if (result?.status === "pending" && saveNotice) schoolSaveWaits({ said: saveNotice, then: `${institutionLabel(school)}${UNIVERSITY_SAVED}` });
      }
    } catch (error) {
      if (!(error instanceof SessionChangedError) && canSaveGuidance) notSaved();
      setNotice(error instanceof SessionChangedError
        ? FINISH_ERROR_SESSION_CHANGED
        : "We could not save this university right now. You can still review its details.");
    } finally {
      setSavingSchool(null);
    }
    // The person may have gone on to another programme or student meanwhile.
    if (!stays && onPage.current) {
      openUniversityOverview(school.schoolId);
      // Back shows the list again, and not this university a second time.
      if (universitySelectionRoute) setTab("schools");
    }
  };

  useEffect(() => {
    const choice = unsavedSchool;
    if (!choice || activeResumeStage !== "university_context" || choice.schoolId !== initialSchoolId) return;
    const school = schools.find((entry) => entry.schoolId === choice.schoolId);
    if (!school || choice.programmeId !== activeProgrammeId || choice.userId !== user?.id || choice.studentId !== guidanceStudentId) return;
    unsavedSchool = null;
    if (choice.refused) setClearedNotice(choice.refused);
    else setRetrySave(retrySchool(school));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `selectSchool` is new on every render
  }, [schools, activeResumeStage, initialSchoolId, activeProgrammeId, user?.id, guidanceStudentId]);

  const canPlan = Boolean(programme) && !universityOptionsOnly && !isViewOnly;
  const ownSave = !focusedGuidance && !isViewOnly && (Boolean(programme) || state.status === "pending");
  /** Staff who guide a student keep the tick: it is the student's plan, and Save is their own list. */
  const oneSave = ownSave && canPlan && !guidanceStudentId;
  const hasOther = (path: GuidancePath | undefined) => Boolean(path?.programme?.name) && !hasProgramme(path!, idIn(path!));
  const planProgrammeIsOther = hasOther(knownPlan) && !programmeSelected;

  /** `keepOther`: a plan that turns out to be for another programme stays as it is. */
  const toggleProgrammeSelection = (keepOther = false) => {
    const nextSelected = !programmeSelected;
    recordProgrammeSelection(nextSelected);
    // On a phone an open plan covers the page, so only the learner opens it.
    if (width >= 768) setProgrammeTrayMode("compact");
    saveProgrammeSelection(nextSelected, keepOther);
  };

  const recordProgrammeSelection = (nextSelected: boolean) => {
    // Only a university that is in the plan goes with its programme.
    if (!nextSelected && planOf && planSchool) {
      recordLearningInterest(user?.id, "selection_removed", "institution", planSchool.schoolId, institutionLabel(planSchool), {
        learner_stage: activeUserType,
        programme_id: activeProgrammeId,
        institution_id: planSchool.schoolId,
        selection_scope_id: `programme:${activeProgrammeId}:institution:${planSchool.schoolId}`,
        route_label: `${programmeName} → ${institutionLabel(planSchool)}`,
      });
    }
    recordLearningInterest(user?.id, nextSelected ? "selection_added" : "selection_removed", "programme", activeProgrammeId, programmeName, {
      learner_stage: activeUserType,
      programme_id: activeProgrammeId,
      institution_id: traySelectedSchool?.schoolId,
      selection_scope_id: `programme:${activeProgrammeId}`,
      route_label: programmeName,
    });
  };

  /** The last change made here, so that the opposite press takes all of it back. */
  const lastChange = useRef<ProgrammeChange | null>(null);

  /** Pressing the tick, and trying again. */
  const saveProgrammeSelection = (nextSelected: boolean, keepOther = false) => {
    const isLast = plan.press(nextSelected);
    let sent = false;
    const notSaved = async (notice: string, refused?: boolean) => {
      if (isFinal(notice)) {
        // Refused for good: the tick goes back to what the plan has.
        setProgrammePlanNotice(notice);
        setClearedNotice(notice);
        return plan.settle();
      }
      // The reply can have been lost after the change was stored.
      if (sent && !refused) plan.learn(undefined);
      else if (inPlan() === undefined && !guidanceStudentId) {
        // The account could not be read, but this device may have read it before.
        const last = await lastKnownGuidance().catch(() => null);
        if (!isLast()) return;
        if (last?.data?.path) plan.learn(last.data.path as GuidancePath);
      }
      if (inPlan() === nextSelected) {
        setProgrammePlanNotice(nextSelected ? isInPlan(programmeName) : NOTHING_CHANGED);
        return plan.settle();
      }
      if (nextSelected && keepOther && hasOther(plan.now())) return plan.settle();
      setProgrammePlanNotice(notice);
      setRetrySave(retryOf(() => saveProgrammeSelection(nextSelected, keepOther), (path) => hasProgramme(path, idIn(path)) === nextSelected));
      plan.readAgain();
    };
    setRetrySave(null);
    setClearedNotice((current) => isFinal(current) ? null : current);
    setProgrammePlanNotice(nextSelected ? ADDING : UPDATING);
    if (sessionOnlyGuidance) {
      setProgrammePlanNotice(`${programmeName} is ${nextSelected ? "chosen" : "no longer chosen"} on this page. ${NOTHING_SAVED_IN_SESSION}`);
      return;
    }
    if (!guidanceStudentId && !canSaveGuidance) {
      setProgrammePlanNotice(nextSelected
        ? "Added to your learning plan on this device only. It is not in an account."
        : "Removed from your learning plan on this device only. It is not in an account.");
      return;
    }
    void (async () => {
      let before: GuidancePath = {};
      let undone = false;
      try {
        const result = await changeGuidancePath({
          userId: user?.id,
          page: plan.page,
          studentId: guidanceStudentId,
          edit: (stored) => {
            const id = idIn(stored);
            plan.learn(stored);
            before = stored;
            const last = lastChange.current;
            // Taking out a programme never brings another one back.
            const back = last && hasProgramme(last.before, id) === nextSelected && (nextSelected || !hasOther(last.before)) ? undoProgramme(stored, last) : null;
            undone = Boolean(back);
            if (back) {
              sent = true;
              return { path: back };
            }
            if (nextSelected && keepOther && hasOther(stored)) return null;
            sent = true;
            return {
              path: nextSelected
                ? appendProgrammeChoice(stored, {
                  programme: { id, name: programmeName, sourceName: jambProgrammeId ?? programmeName },
                  ...(traySelectedSchool ? { university: { id: traySelectedSchool.schoolId, name: institutionLabel(traySelectedSchool), address: institutionLocation(traySelectedSchool) } } : {}),
                })
                : withoutProgramme(stored, id),
            };
          },
        });
        if (result.status === "saved" || result.status === "pending") plan.learn(result.path);
        if (result.status === "saved" || result.status === "pending") invalidateGuidancePathCache();
        if (result.status === "saved" || result.status === "pending") lastChange.current = { before, after: result.path };
        if (undone && result.status !== "failed") setClearedNotice(null);
        else if ("cleared" in result && result.cleared) setClearedNotice(result.cleared);
        // A later press has its own answer.
        if (!isLast()) return;
        if (result.status === "failed") return await notSaved(result.notice, result.refused);
        plan.settle();
        if (result.status === "saved") setProgrammePlanNotice(changedInPlan(programmeName, nextSelected));
        else if (result.status === "pending") {
          const said = nextSelected ? result.notice ?? HELD_ON_DEVICE : REMOVED_ON_DEVICE;
          setProgrammePlanNotice(said);
          planSaveWaits({ said, then: changedInPlan(programmeName, nextSelected) });
        }
      } catch (error) {
        if (!isLast()) return;
        if (error instanceof SessionChangedError) {
          return setProgrammePlanNotice(FINISH_ERROR_SESSION_CHANGED);
        }
        await notSaved(COULD_NOT_SAVE);
      }
    })();
  };

  const universityChoice = !lookedAt || !lookingOnly ? null : canChooseUniversity ? <UniversityChoice
    state={savingSchool === lookedAt.schoolId ? "saving"
      : isChosen ? (notice === HELD_ON_DEVICE || programmePlanNotice === HELD_ON_DEVICE ? "held" : "chosen")
        : retrySave?.schoolId === lookedAt.schoolId ? "failed" : askAgain === lookedAt.schoolId ? "ask" : "open"}
    university={institutionLabel(lookedAt)}
    programme={programmeName}
    replaces={inPlaceOf(knownPlan, lookedAt.schoolId)}
    reason={retrySave?.reason}
    onChoose={() => void selectSchool(lookedAt, true)}
  /> : <Text style={[styles.body, { color: colors.textRole.secondary }]}>{OPENING_SAVES_NOTHING}</Text>;
  /** The university's own button says it and tries again. */
  const retryOnPage = retrySave && !(canChooseUniversity && retrySave.schoolId) ? retrySave : null;

  const header = universitySelectionRoute ? null : (
      <TextTabs
      value={tab}
      onChange={setTab}
       tabs={[
         { value: "overview", label: "Overview" },
         ...(universitySelectionAllowed && !guidedAdmissionJourney ? [{ value: "schools" as ProgrammeTab, label: "Universities" }] : []),
       ]}
      style={styles.tabs}
    />
  );

  return (
    <>
    {persistentDock && !universityOptionsOnly && !isViewOnly && !isGuest ? <ProgrammePageLearningTray
      programmeId={activeProgrammeId}
      programmeName={programmeName}
      programmeSelected={programmeSelected}
      programmeTrayMode={programmeTrayMode}
      onProgrammeTrayModeChange={setProgrammeTrayMode}
      onRemoveProgramme={toggleProgrammeSelection}
      statusMessage={trayStatusMessage(programmePlanNotice)}
      selectedSchool={planSchool}
      planRows={planRows}
      planHasOther={planHasOther}
      comparisonSchools={jsReader ? [] : comparisonSchools}
      inFront={plan.shown}
    /> : null}
    <DetailScaffold
      eyebrow="PROGRAMME"
    title={programmeName}
      titleAccessory={!canPlan || oneSave ? undefined : (
        <SpacePressable
          accessibilityRole="checkbox"
          {...a11yState({ checked: programmeSelected })}
          accessibilityLabel={`Select ${programmeName} programme`}
          accessibilityHint="Adds this programme to your learning plan and opens the tray"
          onPress={() => toggleProgrammeSelection()}
          style={[styles.programmeSelectCheck, { backgroundColor: programmeSelected ? colors.accentRole.action : colors.surface.raised, borderColor: programmeSelected ? colors.accentRole.action : colors.borderRole.strong }]}
        >
          <Feather name={programmeSelected ? "check" : "square"} size={18} color={programmeSelected ? "#FFFFFF" : colors.textRole.muted} />
        </SpacePressable>
      )}
      backLabel={universitySelectionRoute
        ? openedFrom === "my_world" && hasPageBehind() ? "Back to My World" : "Back to programme preview"
        : activeResumeStage === "university_context"
          ? "Back to universities"
          : focusedGuidance ? exploreNav.base === ADMIN_EXPLORE_BASE ? "Back to programme search" : "Back to home" : "Back to programme choices"}
      onBack={backToProgrammeChoices}
      save={!ownSave ? undefined : { entityType: "programme", entityId: savedAsOther && otherId ? otherId : activeProgrammeId, label: programme ? programmeName : undefined, ...(oneSave ? { plan: {
        selected: programmeSelected,
        // The plan follows one programme. Saving a second one keeps the first as it is.
        set: (on) => { if (on !== programmeSelected && !(on && planProgrammeIsOther)) toggleProgrammeSelection(true); },
      } } : {}) }}
       state={waitingForReader && state.status === "real" ? pending<Programme>("Loading programme details...") : state}
      onRetry={loadProgramme}
      header={header}
    >
      {(data) => <ShortlistFor stage={jsStage} userId={canSaveGuidance ? user?.id : undefined} programmeId={jambProgrammeId ?? lookedUpJambId} schools={schools}>
        {oneSave && planProgrammeIsOther ? <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          <Text style={[styles.body, { color: colors.textRole.primary }]}>{`Your learning plan is for ${knownPlan?.programme?.name}.`}</Text>
          <RouteButton label={`Plan for ${programmeName} instead`} variant="secondary" onPress={() => toggleProgrammeSelection()} />
        </View> : null}
        {removalWaits || clearedNotice || retryOnPage ? <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          {removalWaits ? <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{REMOVED_ON_DEVICE}</Text> : null}
          {clearedNotice ? <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{clearedNotice}</Text> : null}
          {retryOnPage ? <>
            <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>Your last choice is not saved yet.</Text>
            <RouteButton label="Try again" accessibilityLabel="Try saving your choice again" variant="secondary" onPress={retryOnPage.run} />
          </> : null}
        </View> : null}
        <ProgrammeDetailBody
          data={data}
          tab={tab}
          programmeName={programmeName}
          programmeSelected={programmeSelected}
          programmeTrayMode={programmeTrayMode}
          onProgrammeTrayModeChange={setProgrammeTrayMode}
          onRemoveProgramme={toggleProgrammeSelection}
          statusMessage={programmePlanNotice}
          requirements={requirements}
           schools={visibleSchools}
           universitySearchResults={universitySearchResults}
           universitySearchState={searched.state}
           onRetryUniversitySearch={searched.retry}
           universityQuery={universityQuery}
           onUniversityQueryChange={setUniversityQuery}
           selectedSchool={selectedSchool}
           trayInstitution={planSchool}
           planRows={planRows}
           planHasOther={planHasOther}
           comparisonSchools={comparisonSchools}
           comparisonSchoolIds={comparisonSchoolIds}
           onToggleComparison={toggleComparison}
           comparisonOpen={comparisonOpen}
           onOpenComparison={() => setComparisonOpen(true)}
           onCloseComparison={() => setComparisonOpen(false)}
           selectedSchoolId={markedSchoolId}
           lookingOnly={lookingOnly}
           canChooseUniversity={canChooseUniversity}
           universityChoice={universityChoice}
           earlySecondary={earlySecondary}
           secondaryUniversityFlow={secondaryUniversityFlow}
           undergraduateContext={undergraduateContext}
           graduateContext={graduateContext}
           subjectMatchScopeApplied={subjectMatchScopeApplied}
           universitySelectionAllowed={universitySelectionAllowed}
          notice={notice}
          savingSchool={savingSchool}
          onSelectSchool={selectSchool}
            guidedAdmissionJourney={guidedAdmissionJourney}
            onChooseSchool={openUniversitySelection}
           guidanceStudentId={guidanceStudentId}
          guidanceContext={guidanceContext}
           router={router}
            colors={colors}
             focusedGuidance={focusedGuidance}
             viewOnly={isViewOnly}
             showCareerGuidance={!universityOptionsOnly}
             jsStage={jsStage}
             shortlistProgrammeId={jambProgrammeId ?? lookedUpJambId}
             jsReader={Boolean(jsReader)}
             schoolsUnread={schoolsUnread}
             requirementsUnread={requirementsUnread}
             onRetryRecord={loadProgramme}
             findingRecord={findingRecord}
             closeProgrammes={undergraduateContext ? null : closeProgrammes}
             onChooseProgramme={openJambProgramme}
             onSearchProgrammes={() => exploreNav.admissionHub(router, "programme", null, { entry: "programme_search", userType: activeUserType })}
           />
      </ShortlistFor>}
    </DetailScaffold>
    </>
  );
}

/** Stands where the subjects and universities would be: there is no one JAMB programme they could come from without asking. */
function ChooseJambProgramme({ name, rows, colors, onChoose, onSearch }: { name: string; rows: JambProgrammeSuggestion[]; colors: ColorPalette; onChoose: (jambProgrammeId: string) => void; onSearch?: () => void }) {
  const only = rows.length === 1 ? rows[0] : null;
  return (
    <View testID="jamb-programme-choice" style={[styles.context, styles.jambChoice, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
      <SectionLabel>{rows.length > 1 ? "Which programme do you mean?" : "Admission subjects and universities"}</SectionLabel>
      {rows.length > 1 ? <JambProgrammeChoiceIntro name={name} /> : (
        <Text style={[styles.body, { color: colors.textRole.primary }]}>
          {only
            ? `Our JAMB records have no programme named “${name}”. The closest one we found is “${only.jambName}”. Open it if that is the one you mean.`
            : `We did not find “${name}” in our JAMB records under this name, so this page has no admission subjects or universities to show. JAMB may list it under another name. Search with one word of the name to check.`}
        </Text>
      )}
      {rows.map((row) => {
        const apart = sameNameDistinction(row, rows);
        return <JambProgrammeChoiceRow key={row.jambProgrammeId} name={row.jambName} distinction={apart} labelNote={apart} action={only ? "Open this programme" : undefined} onChoose={() => onChoose(row.jambProgrammeId)} />;
      })}
      {!rows.length && onSearch ? <RouteButton label="Search JAMB programmes" onPress={onSearch} style={styles.start} /> : null}
    </View>
  );
}

const FINDING_RECORD = "Loading the admission subjects and universities for this programme...";

/** Only JS3 keeps universities, and only in an account. */
function ShortlistFor({ stage, userId, programmeId, schools, children }: {
  stage: JsStage | null;
  userId?: string;
  programmeId?: string;
  schools: JambProgrammeSchool[];
  children: React.ReactNode;
}) {
  return stage === "js3" && userId
    ? <UniversityShortlistProvider key={userId} userId={userId} programmeId={programmeId} schools={schools}>{children}</UniversityShortlistProvider>
    : <>{children}</>;
}

const NO_ROWS: RouteRow[] = [];

function ProgrammePageLearningTray({
  programmeId,
  programmeName,
  programmeSelected,
  programmeTrayMode,
  onProgrammeTrayModeChange,
  onRemoveProgramme,
  statusMessage,
  selectedSchool,
  comparisonSchools,
  planRows = NO_ROWS,
  planHasOther = false,
  inFront = true,
}: {
  /** What the stored plan has besides the programme and the university shown here. */
  planRows?: RouteRow[];
  /** The stored plan has something, but not this programme, so it is not empty. */
  planHasOther?: boolean;
  /** Another page may be over this one, with its own plan in the dock. */
  inFront?: boolean;
  programmeId: string;
  programmeName: string;
  programmeSelected: boolean;
  programmeTrayMode: GuidedLearningTrayMode;
  onProgrammeTrayModeChange: (mode: GuidedLearningTrayMode) => void;
  onRemoveProgramme: () => void;
  statusMessage?: string | null;
  selectedSchool: JambProgrammeSchool | null;
  comparisonSchools: JambProgrammeSchool[];
}) {
  const viewportOverlay = useDetailViewportOverlay();
  const persistentDock = usePersistentLearningPlanDock();
  const [fallbackDismissed, setFallbackDismissed] = useState(false);
  const { width } = useWindowDimensions();
  const mode = programmeTrayMode;

  // Carry an institution whenever one was actually selected, regardless of
  // route type. Undergraduate pages do not require a university choice, but
  // they may inherit one selected earlier in the learner's journey.
  const institutionContextLabel = selectedSchool ? `Institution: ${institutionLabel(selectedSchool)}` : undefined;
  // A university that is only compared is not in the plan.
  const compared = comparisonSchools.filter((school) => school.schoolId !== selectedSchool?.schoolId).map(institutionLabel);
  const comparisonLabel = compared.length ? `Only for comparison, not in your plan: ${compared.join(", ")}` : undefined;
  const rowsKey = planRows.map((row) => `${row.label} ${row.value}`).join("|");
  const institutionsKey = `${institutionContextLabel ?? ""}|${comparisonLabel ?? ""}|${rowsKey}|${planHasOther}`;
  const routeContext: D078TrayContext = {
    routeLabel: "Programme route",
    programmeLabel: programmeName,
    programmeSelected,
    programmeId,
    onRemoveProgramme,
    institutionContextLabel,
    comparisonLabel,
    planRows,
    choices: [],
    foundations: [],
    selectedItems: [],
    active: true,
    onRemoveChoice: () => undefined,
    onRemoveItem: () => undefined,
  };
  const emptyStackSet = buildLearningPlanStackSet({ routes: [] });
  const tray = <GuidedLearningTray
    stackSet={emptyStackSet}
    d078Route={routeContext}
    initialMode={mode}
    onModeChange={onProgrammeTrayModeChange}
    onDismiss={persistentDock?.dismiss ?? (() => setFallbackDismissed(true))}
    statusMessage={statusMessage}
    emptyLabel={planHasOther || statusMessage === notInPlan(programmeName) ? notInPlan(programmeName) : undefined}
    style={mode === "full" ? styles.programmeTrayFull : mode === "mid" ? styles.programmeTrayMid : mode === "compact" ? styles.programmeTrayCompact : undefined}
    dropKey={`${programmeId}:${programmeSelected}:${institutionContextLabel ?? ""}`}
  />;
  const trayRef = React.useRef(tray);
  trayRef.current = tray;
  // The host (dock provider or scaffold overlay) re-renders only when a renderer
  // is registered, so everything the tray displays must be part of the revision:
  // a later status change re-registers and reaches the docked tray.
  const trayRevision = `${programmeId}:${programmeName}:${mode}:${programmeSelected}:${institutionsKey}:${statusMessage ?? ""}`;
  const renderViewportDock = React.useCallback(() => <View pointerEvents="box-none" style={[styles.programmeTrayHost, { width: Math.max(200, Math.min(400, width - 32)) }]}>{trayRef.current}</View>, [trayRevision, width]);

  const inDock = useRef<typeof renderViewportDock | null>(null);
  useLayoutEffect(() => {
    if (persistentDock) {
      // Behind another page it only keeps its own plan up to date, while that is still the one in the dock.
      if (!inFront && !(inDock.current && persistentDock.holds(inDock.current))) return;
      inDock.current = renderViewportDock;
      persistentDock.register(renderViewportDock, `${PROGRAMME_PLAN}${programmeId}:${programmeSelected}:${institutionContextLabel ?? ""}`);
      viewportOverlay?.setOverlay(null);
      return;
    }
    if (viewportOverlay) {
      viewportOverlay.setOverlay(() => fallbackDismissed ? null : <View pointerEvents="box-none" style={styles.programmeTrayOverlay}>
        {renderViewportDock()}
      </View>);
      return () => viewportOverlay.setOverlay(null);
    }
  }, [persistentDock?.register, viewportOverlay?.setOverlay, renderViewportDock, programmeId, programmeSelected, institutionContextLabel, fallbackDismissed, inFront]);

  // The fallback keeps this component testable outside DetailScaffold; in the
  // live screen the one shared tray is portalled into the fixed viewport dock.
  return viewportOverlay || persistentDock
    ? null
    : fallbackDismissed ? null : <View style={styles.programmeTrayFallbackDock}>{tray}</View>;
}

export function ProgrammeDetailBody({
  data,
  tab,
  programmeName,
  programmeSelected,
  programmeTrayMode,
  onProgrammeTrayModeChange,
  onRemoveProgramme,
  statusMessage,
  requirements,
  schools,
  universitySearchResults,
  universitySearchState,
  onRetryUniversitySearch,
  universityQuery,
  onUniversityQueryChange,
  selectedSchool,
  planRows,
  planHasOther,
  trayInstitution,
  comparisonSchools,
  comparisonSchoolIds,
  onToggleComparison,
  comparisonOpen,
  onOpenComparison,
  onCloseComparison,
  selectedSchoolId,
  lookingOnly,
  canChooseUniversity,
  universityChoice,
  earlySecondary,
  secondaryUniversityFlow,
  undergraduateContext,
  graduateContext,
  subjectMatchScopeApplied,
  universitySelectionAllowed,
  notice,
  savingSchool,
  onSelectSchool,
  onChooseSchool,
  guidanceStudentId,
  guidanceContext,
  router,
  colors,
  focusedGuidance,
  viewOnly,
  showCareerGuidance,
  guidedAdmissionJourney,
  jsStage = null,
  shortlistProgrammeId,
  jsReader = false,
  schoolsUnread = false,
  requirementsUnread = false,
  onRetryRecord,
  findingRecord = false,
  closeProgrammes = null,
  onChooseProgramme,
  onSearchProgrammes,
}: {
  data: Programme;
  tab: ProgrammeTab;
  programmeName: string;
  programmeSelected: boolean;
  programmeTrayMode: GuidedLearningTrayMode;
  onProgrammeTrayModeChange: (mode: GuidedLearningTrayMode) => void;
  onRemoveProgramme: () => void;
  statusMessage?: string | null;
  requirements: JambProgrammeRequirements | null;
  schools: JambProgrammeSchool[];
  universitySearchResults: JambProgrammeSchool[];
  universitySearchState: "done" | "searching" | "failed";
  onRetryUniversitySearch: () => void;
  universityQuery: string;
  onUniversityQueryChange: (value: string) => void;
  selectedSchool: JambProgrammeSchool | null;
  /** The university the learning plan has. */
  trayInstitution: JambProgrammeSchool | null;
  /** For the tray, as in ProgrammePageLearningTray. */
  planRows?: RouteRow[];
  planHasOther?: boolean;
  comparisonSchools: JambProgrammeSchool[];
  comparisonSchoolIds: string[];
  onToggleComparison: (schoolId: string) => void;
  comparisonOpen: boolean;
  onOpenComparison: () => void;
  onCloseComparison: () => void;
  selectedSchoolId: string | null;
  /** Opening a university only shows it. */
  lookingOnly?: boolean;
  canChooseUniversity?: boolean;
  /** On a university's page: whether it is chosen, and the button to choose it. */
  universityChoice?: React.ReactNode;
  earlySecondary: boolean;
  secondaryUniversityFlow: boolean;
  undergraduateContext: boolean;
  graduateContext: boolean;
  subjectMatchScopeApplied: boolean;
  universitySelectionAllowed: boolean;
  notice: string | null;
  savingSchool: string | null;
  onSelectSchool: (school: JambProgrammeSchool) => void;
  onChooseSchool: () => void;
  guidanceStudentId?: string;
  guidanceContext: GuidanceRouteContext;
  router: Router;
  colors: ColorPalette;
  focusedGuidance: boolean;
  viewOnly: boolean;
  showCareerGuidance: boolean;
  guidedAdmissionJourney: boolean;
  jsStage?: JsStage | null;
  /** The JAMB identity the shortlist is kept under, also when no university is left on record. */
  shortlistProgrammeId?: string;
  jsReader?: boolean;
  schoolsUnread?: boolean;
  requirementsUnread?: boolean;
  onRetryRecord?: () => void;
  /** The subjects and universities are still being looked up. */
  findingRecord?: boolean;
  /** Set when there is no single JAMB programme of this name. */
  closeProgrammes?: JambProgrammeSuggestion[] | null;
  onChooseProgramme?: (jambProgrammeId: string) => void;
  onSearchProgrammes?: () => void;
}) {
  const exploreNav = useExploreNav();
  const persistentDock = usePersistentLearningPlanDock();
  const resp = useResponsive();
  const [evidenceOpen, setEvidenceOpen] = useState(false);
  const [learningOpen, setLearningOpen] = useState(false);
  const step = jsStage ? UNIVERSITY_STEP[jsStage] : null;
  const requirementCards = [
    { label: "UTME subjects", icon: "edit-3" as const, field: "utme_subjects" as RequirementField, value: requirements?.utmeSubjects },
    { label: "O-Level requirements", icon: "book" as const, field: "olevel_requirement" as RequirementField, value: requirements?.olevelRequirement },
  ];
  const sourceRows = generalSourceRows(requirements);
  const universityRequirementCards = selectedSchool ? [
    { label: "This university's UTME subjects", icon: "edit-3" as const, field: "utme_subjects" as RequirementField, value: universityRequirementText(selectedSchool, "utme_subjects") },
    { label: "This university's O-level requirements", icon: "book" as const, field: "olevel_requirement" as RequirementField, value: universityRequirementText(selectedSchool, "olevel_requirement") },
  ] : [];
  // SS/JAMB downstream cards must come only from this selected programme's
  // supplied route links. The curriculum preview helper can synthesize a
  // Sociology-to-D078 preview when the programme payload has no domain links;
  // that fallback is useful in general programme previews but is not evidence
  // that this specific JAMB identity links to D078.
  const routeDomains = secondaryUniversityFlow ? (data.domains ?? []) : programmeDomainsForDisplay(data);
  const orderedDomains = [...routeDomains].sort(
    (a, b) => relationshipOrder(a.matchType) - relationshipOrder(b.matchType),
  );
  const displayCurriculum = programmeCurriculumForDisplay(data);
  const hasProgrammeLearningPreview = hasStudentDisplayableProgrammeLearning(displayCurriculum);
  const programmeOverviewSections = programmePreviewSections(data, displayCurriculum);
  const renderProgrammeOverviewCopy = (fallback?: string) => {
    if (!programmeOverviewSections?.length) {
      return fallback ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{fallback}</Text> : null;
    }
    return (
      <View style={styles.previewCopy}>
        {programmeOverviewSections.map((section, index) => (
          <View key={`${section.heading ?? "programme-overview"}-${index}`} style={styles.previewSection}>
            {section.heading ? <Text accessibilityRole="header" style={[styles.previewHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{section.heading}</Text> : null}
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{section.body}</Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <View style={[styles.content, showCareerGuidance && !viewOnly ? styles.contentDockClearance : null]}>
      {showCareerGuidance && !viewOnly && !persistentDock ? <ProgrammePageLearningTray
        programmeId={String(data.id)}
        programmeName={programmeName}
        programmeSelected={programmeSelected}
        programmeTrayMode={programmeTrayMode}
        onProgrammeTrayModeChange={onProgrammeTrayModeChange}
        onRemoveProgramme={onRemoveProgramme}
        statusMessage={trayStatusMessage(statusMessage)}
        selectedSchool={trayInstitution}
        planRows={planRows}
        planHasOther={planHasOther}
        comparisonSchools={jsReader ? [] : comparisonSchools}
      /> : null}
      {/* Shown on every tab: choosing a university switches to Overview, and the
          plan tray's own status line is only visible while the tray is open. */}
      <SessionChangedAlert message={isSessionChangedMessage(notice) ? notice : statusMessage} />
      {closeProgrammes && onChooseProgramme ? <ChooseJambProgramme name={programmeName} rows={closeProgrammes} colors={colors} onChoose={onChooseProgramme} onSearch={onSearchProgrammes} /> : null}
      {tab === "overview" ? (
        <View style={styles.section}>
          {awardLine(programmeName, data.qualification, data.durationYears) ? (
            <Text style={[styles.award, { color: colors.textRole.secondary }]}>{awardLine(programmeName, data.qualification, data.durationYears)}</Text>
          ) : null}
          {!selectedSchool ? (
            <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <SectionLabel>{earlySecondary ? "Programme preview" : "Programme overview"}</SectionLabel>
              {undergraduateContext
                ? renderProgrammeOverviewCopy(!hasProgrammeLearningPreview
                  ? `Read about ${programmeName} and the fields it can lead to.`
                  : graduateContext
                  ? `The themes below explain what ${programmeName} covers. They describe the programme, not what any one graduate has mastered.`
                  : `The themes below explain what ${programmeName} studies and what you will learn.`)
                : step
                  ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>Start with what this programme covers and the fields it can lead to. Everything here works without a university.</Text>
                : closeProgrammes
                  ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>Start by understanding what this programme covers.</Text>
                : earlySecondary
                  ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>Start by understanding what this programme covers. When you are ready, choose a university to see its requirements.</Text>
                  : <Text style={[styles.body, { color: colors.textRole.secondary }]}>This is the programme identity. Choose a university to see this programme at that university, what you will study, and its requirements.</Text>}
            </View>
          ) : null}
          {selectedSchool ? (
            <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <Text style={[styles.contextLabel, { color: colors.textRole.muted }]}>{step ? "You are looking at" : "Programme at this university"}</Text>
              <Text style={[styles.contextName, { color: colors.textRole.primary }]}>{institutionLabel(selectedSchool)}</Text>
              {institutionLocation(selectedSchool) ? <Text style={[styles.contextAddress, { color: colors.textRole.secondary }]}>{institutionLocation(selectedSchool)}</Text> : null}
              {universityChoice}
              <View style={styles.contextActions}>
                 <TouchableOpacity accessibilityRole="button" onPress={onChooseSchool} style={styles.inlineAction}>
                  <Text style={[styles.link, { color: colors.textRole.muted }]}>{step ? "See other universities" : "Change university"}</Text>
                </TouchableOpacity>
                {step ? null : <SpacePressable
                  accessibilityRole="checkbox"
                  {...a11yState({ checked: comparisonSchoolIds.includes(selectedSchool.schoolId) })}
                  onPress={() => onToggleComparison(selectedSchool.schoolId)}
                  style={styles.inlineAction}
                >
                  <Text style={[styles.link, { color: colors.accentRole.action }]}>{comparisonSchoolIds.includes(selectedSchool.schoolId) ? "Selected for comparison" : "Select for comparison"}</Text>
                </SpacePressable>}
                {!step && comparisonSchoolIds.length > 1 ? <TouchableOpacity accessibilityRole="button" onPress={onOpenComparison} style={styles.inlineAction}>
                  <Text style={[styles.link, { color: colors.accentRole.action }]}>Compare selected universities</Text>
                </TouchableOpacity> : null}
              </View>
              <ConsideringToggle school={selectedSchool} programmeId={shortlistProgrammeId} programmeName={programmeName} name={institutionLabel(selectedSchool)} />
            </View>
          ) : null}
          {showCareerGuidance ? <ProgrammeBooksLink resources={data.resources} completed={graduateContext} /> : null}
          {!selectedSchool ? (
            <>
              {undergraduateContext && !universitySelectionAllowed ? <DegreeSkills curriculumContract={displayCurriculum} resources={data.resources} completed={graduateContext} /> : null}
              {secondaryUniversityFlow && hasProgrammeLearningPreview && !(step && learningOpen) ? (
                <DegreeSkills curriculumContract={displayCurriculum} resources={data.resources} variant={earlySecondary ? "teaser" : undefined} universityHint={!step} />
              ) : null}
              {step && learningOpen && hasProgrammeLearningPreview ? <DegreeSkills curriculumContract={displayCurriculum} resources={data.resources} /> : null}
              {step && learningOpen && data.contextItems?.length ? <ContextualItemList items={data.contextItems} resources={data.resources} title="What the programme capabilities mean" /> : null}
              {step && (hasProgrammeLearningPreview || data.contextItems?.length) ? (
                <RouteButton label={learningOpen ? "Show less about what you will study" : "See more of what you will study"} expanded={learningOpen} onPress={() => setLearningOpen(!learningOpen)} style={styles.start} />
              ) : null}
              {secondaryUniversityFlow && programmeOverviewSections?.length ? (
                <View style={styles.block}>
                  <SectionLabel>What this programme is about</SectionLabel>
                  {renderProgrammeOverviewCopy()}
                </View>
              ) : null}
              {secondaryUniversityFlow && !programmePreviewExplanation(data, displayCurriculum) && !hasProgrammeLearningPreview && !data.contextItems?.length ? (
                <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <SectionLabel>Programme learning preview unavailable</SectionLabel>
                  <Text style={[styles.body, { color: colors.textRole.muted }]}>{programmePreviewUnavailableMessage(displayCurriculum?.status, !step && !closeProgrammes)}</Text>
                </View>
              ) : null}
              {step && showCareerGuidance ? <ProgrammeDomainTransition domains={orderedDomains} colors={colors} noUniversity noSubjects={Boolean(closeProgrammes)} onOpenDomain={(link) => exploreNav.domain(router, link.domainId, { ...guidanceContext, openedFrom: "programme" })} /> : null}
              {closeProgrammes ? null : secondaryUniversityFlow ? (
                <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <SectionLabel>{step ? "Subjects this programme asks for" : "Before you choose a university"}</SectionLabel>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>JAMB means the Joint Admissions and Matriculation Board. UTME means the Unified Tertiary Matriculation Examination. The subjects below are admission requirements; they are separate from what you study in the programme.</Text>
                  {findingRecord ? <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{FINDING_RECORD}</Text> : requirementsUnread ? <>
                    <Text style={[styles.body, { color: colors.textRole.primary }]}>The subjects for this programme could not be loaded.</Text>
                    {onRetryRecord ? <RouteButton label="Try again" onPress={onRetryRecord} style={styles.start} /> : null}
                  </> : requirementCards.map((card) => (
                    <View key={"preview-" + card.field} style={styles.requirementItem}>
                      <Text style={[styles.requirementLabel, { color: colors.textRole.muted }]}>
                        {card.field === "olevel_requirement" ? "General O-level requirements" : "General UTME subjects"}
                      </Text>
                      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayRequirement(card.field, card.value)}</Text>
                    </View>
                  ))}
                  {guidanceContext.subjectMatchOlevel?.length || guidanceContext.subjectMatchUtme?.length ? (
                    <Text style={[styles.body, { color: colors.textRole.secondary }]}>Your subjects are kept. A university can add its own conditions.</Text>
                  ) : null}
                  {findingRecord ? null : step ? requirementsUnread ? null : <ProgrammeTrustPanel trust={programmeTrust(requirements, null)} programmeId={String(guidanceContext.jambProgrammeId ?? data.id)} programmeLabel={data.name} /> : <>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>
                    Check the universities that offer this programme. Select one to see its O-level subjects, its UTME subjects, and what you can study after it. The general subjects above are not that university&apos;s full requirement.
                  </Text>
                  <TouchableOpacity accessibilityRole="button" onPress={onChooseSchool} style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}>
                    <Text style={styles.primaryText}>View universities</Text>
                  </TouchableOpacity>
                  </>}
                </View>
              ) : universitySelectionAllowed && findingRecord ? (
                <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{FINDING_RECORD}</Text>
              ) : universitySelectionAllowed ? (
                <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <SectionLabel>Choose a university to continue</SectionLabel>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>Choose one to see its address and the requirements recorded for that university before continuing to the programme details.</Text>
                  <TouchableOpacity accessibilityRole="button" onPress={onChooseSchool} style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}>
                    <Text style={styles.primaryText}>View universities</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              {undergraduateContext && !universitySelectionAllowed && showCareerGuidance ? <ProgrammeDomainTransition domains={orderedDomains} colors={colors} noUniversity noSubjects onOpenDomain={(link) => exploreNav.domain(router, link.domainId, { ...guidanceContext, openedFrom: "programme" })} /> : null}
              {step && !closeProgrammes ? (
                <View style={[styles.context, styles.door, { borderColor: colors.borderRole.subtle }]}>
                  {step.title ? <SectionLabel>{step.title}</SectionLabel> : null}
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>{step.doorBody}</Text>
                  <RouteButton label={step.door} onPress={onChooseSchool} style={styles.start} />
                </View>
              ) : null}
              <ConsideringList programmeId={shortlistProgrammeId} schools={schools} nameOf={institutionLabel} onOpen={onSelectSchool} />
            </>
          ) : (
            <>
               {selectedSchool ? (
                <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <SectionLabel>{`Admission information for ${institutionLabel(selectedSchool)}`}</SectionLabel>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>JAMB means the Joint Admissions and Matriculation Board, and UTME means the Unified Tertiary Matriculation Examination. The programme name uses the same national identity in JAMB records; university-specific subjects appear before the general programme subjects.</Text>
                  <View style={styles.requirement}>
                    <Text style={[styles.label, { color: colors.textRole.primary }]}>Requirements recorded for {institutionLabel(selectedSchool)}</Text>
                    <Text style={[styles.body, { color: colors.textRole.secondary }]}>Use these university-specific details when you compare your subjects with this offering.</Text>
                    {universityRequirementCards.slice().reverse().map((card) => (
                      <View key={"inline-university-" + card.field} style={styles.requirementItem}>
                        <Text style={[styles.requirementLabel, { color: colors.textRole.muted }]}>{card.label}</Text>
                        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{card.value}</Text>
                        {universitySubjectPoolText(selectedSchool, card.field === "utme_subjects" ? "utme" : "olevel") ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>{universitySubjectPoolText(selectedSchool, card.field === "utme_subjects" ? "utme" : "olevel")}</Text> : null}
                      </View>
                    ))}
                    {selectedSchool.universityNote ? <View style={styles.requirementItem}>
                      <Text style={[styles.requirementLabel, { color: colors.textRole.muted }]}>Additional note</Text>
                      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{selectedSchool.universityNote}</Text>
                    </View> : null}
                  </View>
                  <View style={styles.requirement}>
                    <Text style={[styles.label, { color: colors.textRole.primary }]}>General programme subjects, before this university&apos;s own conditions</Text>
                    {requirementCards.map((card) => (
                      <View key={"inline-national-" + card.field} style={styles.requirementItem}>
                        <Text style={[styles.requirementLabel, { color: colors.textRole.muted }]}>{card.field === "olevel_requirement" ? "General O-level requirements" : "General UTME subjects"}</Text>
                        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayRequirement(card.field, card.value)}</Text>
                      </View>
                    ))}
                  </View>
                  <ProgrammeTrustPanel
                    trust={programmeTrust(requirements, selectedSchool)}
                    programmeId={String(selectedSchool.jambProgrammeId ?? data.id)}
                    programmeLabel={data.name}
                    schoolId={selectedSchool.schoolId}
                    schoolLabel={institutionLabel(selectedSchool)}
                  />
                </View>
              ) : null}
               {programmeOverviewSections?.length ? (
                <View style={styles.block}>
                  <SectionLabel>What this programme is about</SectionLabel>
                  {renderProgrammeOverviewCopy()}
                </View>
              ) : null}
              <DegreeSkills curriculumContract={displayCurriculum} resources={data.resources} />
              {data.contextItems?.length ? <ContextualItemList
                items={data.contextItems}
                resources={data.resources}
                title="What the programme capabilities mean"
              /> : null}
              {data.curriculumContract?.status === "available" ? <DataSourceBadge verification="verified" source="National curriculum and admission programme records" /> : null}
              <View style={styles.block}>
                {undergraduateContext ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{graduateContext ? "This is the programme you completed. Follow" : "This is your current programme. Follow"} what it teaches into the fields, specialisations, jobs, skills, tools, and certifications that can help you plan what to learn next.</Text> : null}
                {viewOnly ? <Text style={[styles.body, { color: colors.textRole.muted }]}>This is a read-only route because subject fit has not been confirmed. You can inspect the programme and requirements while keeping your current choices unchanged.</Text> : null}
                {showCareerGuidance ? <ProgrammeDomainTransition domains={orderedDomains} colors={colors} onOpenDomain={(link) => exploreNav.domain(router, link.domainId, { ...guidanceContext, openedFrom: "programme" })} /> : <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}><SectionLabel>University options review</SectionLabel><Text style={[styles.body, { color: colors.textRole.secondary }]}>You have reviewed this university&apos;s programme details and requirements. Career guidance is not part of this session mode.</Text><TouchableOpacity accessibilityRole="button" onPress={onChooseSchool} style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}><Text style={styles.primaryText}>Change university</Text></TouchableOpacity></View>}
              </View>
            </>
          )}
        </View>
      ) : null}

      {tab === "requirements" ? (
        <View style={styles.section}>
          {!selectedSchool ? (
            <View style={[styles.context, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <SectionLabel>Choose a university first</SectionLabel>
              <Text style={[styles.body, { color: colors.textRole.secondary }]}>The national and university-specific requirements appear after you choose a university. This prevents one university&apos;s requirements from being confused with another&apos;s.</Text>
              <TouchableOpacity accessibilityRole="button" onPress={onChooseSchool} style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}>
                <Text style={styles.primaryText}>Choose a university</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={[styles.block, { marginTop: Spacing.md }]}>
              <SectionLabel>This university&apos;s O-level requirements</SectionLabel>
              <Text style={[styles.body, { color: colors.textRole.secondary }]}>
                These details belong only to {institutionLabel(selectedSchool)}.
              </Text>
              <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(selectedSchool, "olevel_requirement")}</Text>
              </View>
              <SectionLabel>This university&apos;s UTME subjects</SectionLabel>
              <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(selectedSchool, "utme_subjects")}</Text>
              </View>
              <SectionLabel>General programme subjects, before this university&apos;s own conditions</SectionLabel>
              {requirementCards.map((card) => (
                <View key={card.field} style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                  <View style={styles.requirementTitle}>
                    <Feather name={card.icon} size={14} color={colors.accentRole.action} />
                    <Text style={[styles.label, { color: colors.textRole.primary }]}>{card.field === "olevel_requirement" ? "General O-level requirements" : "General UTME subjects"}</Text>
                  </View>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayRequirement(card.field, card.value)}</Text>
                </View>
              ))}
              <ProgrammeTrustPanel
                trust={programmeTrust(requirements, selectedSchool)}
                programmeId={String(selectedSchool.jambProgrammeId ?? data.id)}
                programmeLabel={data.name}
                schoolId={selectedSchool.schoolId}
                schoolLabel={institutionLabel(selectedSchool)}
              />
              {selectedSchool.universityStructuredSubjectRules?.length ? (
                <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                  <Text style={[styles.label, { color: colors.textRole.primary }]}>Structured university subject rules</Text>
                  {selectedSchool.universityStructuredSubjectRules.map((rule, index) => (
                    <View key={`${rule.examType ?? "rule"}-${index}`} style={{ marginTop: Spacing.sm }}>
                      <Text style={[styles.meta, { color: colors.accentRole.action }]}>
                        {examName(rule.examType, "Admission")}{rule.scope ? ` · ${rule.scope}` : ""}
                      </Text>
                      <Text style={[styles.body, { color: colors.textRole.secondary }]}>
                        {rule.text || rule.conditionText || (rule.minimumRequired ? `At least ${rule.minimumRequired} subject option(s).` : "A structured rule is recorded for this university's programme.")}
                      </Text>
                      {rule.subjectPool?.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Choose from: {rule.subjectPool.join(", ")}</Text> : null}
                    </View>
                  ))}
                </View>
              ) : null}
              {selectedSchool.universityNote ? (
                <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                  <Text style={[styles.label, { color: colors.textRole.primary }]}>Additional university note</Text>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>{selectedSchool.universityNote}</Text>
                </View>
              ) : null}
              {selectedSchool.address ? (
                <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                  <Text style={[styles.label, { color: colors.textRole.primary }]}>University address</Text>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>{selectedSchool.address}</Text>
                </View>
              ) : null}
              {(sourceRows.length || selectedSchool.universityRequirementExceptions?.some((row) => row.text && row.parseStatus !== "needs_review")) ? (
                <View style={[styles.requirement, { borderColor: colors.borderRole.subtle }]}>
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: evidenceOpen }} onPress={() => setEvidenceOpen((open) => !open)}>
                    <Text style={[styles.label, { color: colors.accentRole.action }]}>{evidenceOpen ? "Hide source evidence" : "View source evidence"}</Text>
                  </TouchableOpacity>
                  {evidenceOpen ? (
                    <View style={{ gap: Spacing.sm }}>
                      {sourceRows.map((source, index) => (
                        <View key={`${source.layer ?? "source"}-${source.page ?? ""}-${index}`}>
                          <Text style={[styles.meta, { color: colors.textRole.muted }]}>
                            {examName(source.layer, "Source")} · {source.sourceFile ?? "Source file not recorded"}{source.page ? ` · page ${source.page}` : ""}
                          </Text>
                          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{source.text || source.resolution || "The source location is recorded, but its text is not available."}</Text>
                        </View>
                      ))}
                      {(selectedSchool.universityRequirementExceptions ?? []).filter((row) => row.text && row.parseStatus !== "needs_review").map((row, index) => (
                        <View key={`university-source-${index}`}>
                           <Text style={[styles.meta, { color: colors.textRole.muted }]}>{examName(row.examType, "University")} source note</Text>
                          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{row.text}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
              {selectedSchool.hasUniversityException && !selectedSchool.universityNote && !selectedSchool.universityRequirementExceptions?.some((row) => row.text) ? (
                <Text style={[styles.body, { color: colors.textRole.muted }]}>Check the university&apos;s current admission notice before applying.</Text>
              ) : null}
              {comparisonSchools.length > 1 ? (
                <View style={[styles.compareBlock, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
                  <SectionLabel>Compare the universities you selected</SectionLabel>
                  <Text style={[styles.body, { color: colors.textRole.secondary }]}>The programme stays the same. This comparison shows how the recorded requirements and notes differ by university.</Text>
                  <View style={styles.compareGrid}>
                    {comparisonSchools.map((school) => (
                      <View key={school.schoolId} style={[styles.compareCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
                        <Text style={[styles.schoolName, { color: colors.textRole.primary }]}>{institutionLabel(school)}</Text>
                        {school.address ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>{school.address}</Text> : null}
                        <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>UTME subjects</Text>
                        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(school, "utme_subjects")}</Text>
                        <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>O-level requirements</Text>
                        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(school, "olevel_requirement")}</Text>
                        {school.universityNote ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>Note: {school.universityNote}</Text> : null}
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}
            </View>
          )}
        </View>
      ) : null}

      {tab === "schools" && !closeProgrammes ? (
        <View style={styles.section}>
          <SectionLabel>{`${step ? "Where you can study this" : earlySecondary ? "Explore universities with this programme" : "Universities with this programme"}${schools.length ? ` (${schools.length})` : ""}`}</SectionLabel>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{step ? step.listBody : subjectMatchScopeApplied ? "These university offerings passed the subject check you completed." : canChooseUniversity ? `Open a university to see its requirements. Opening it does not save it: to add it to your learning plan, press “${CHOOSE_UNIVERSITY}” on its page. Add others to compare their requirements before you decide.` : earlySecondary ? "Open one university to view its requirements. Add others to compare their requirements before you decide." : "Choose one university to keep its programme name, address and requirements in your guidance path."}</Text>
          {jsStage === "js2" || jsStage === "js3" ? <UniversityDifferences schools={schools} requirements={requirements} nameOf={institutionLabel} /> : null}
          <View style={[styles.universitySearch, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
            <Feather name="search" size={16} color={colors.textRole.muted} />
            <TextInput
              value={universityQuery}
              onChangeText={onUniversityQueryChange}
              placeholder="Type a university name or location"
              placeholderTextColor={colors.textRole.muted}
              accessibilityLabel="Search universities"
              style={[styles.universitySearchInput, { color: colors.textRole.primary }]}
            />
          </View>
          {universitySearchState === "failed" && schools.length ? <>
            <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{universitySearchResults.length
              ? "The wider search did not work, so some universities may be missing below. Check your connection and try again."
              : "The search did not work. Check your connection and try again."}</Text>
            <RouteButton label="Try again" accessibilityLabel="Try the university search again" variant="secondary" onPress={onRetryUniversitySearch} style={styles.start} />
          </> : null}
          <View style={resp.isDesktop ? styles.schoolGrid : styles.schoolList}>
            {universitySearchResults.map((school) => (
              <View key={school.schoolId} style={[styles.school, resp.isDesktop && styles.schoolCell, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
                <View style={styles.schoolCopy}>
                  <View style={styles.schoolHeading}>
                    <Feather name="home" size={17} color={colors.accentRole.action} />
                    <Text style={[styles.schoolName, styles.shrink, { color: colors.textRole.primary }]}>{institutionLabel(school)}</Text>
                  </View>
            {school.studentName || school.jambName ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{school.studentName ?? school.jambName}</Text> : null}
                  {awardLine(programmeName, data.qualification, data.durationYears) ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{awardLine(programmeName, data.qualification, data.durationYears)}</Text> : null}
                  {institutionLocation(school) ? <View style={styles.locationLine}>
                    <Feather name="map-pin" size={13} color={colors.textRole.muted} />
                    <Text style={[styles.meta, styles.shrink, { color: colors.textRole.muted }]}>{institutionLocation(school)}</Text>
                  </View> : null}
                </View>
                <View style={styles.schoolActions}>
                  {step ? <RouteButton label="See this university's requirements" accessibilityLabel={`See this university's requirements: ${institutionLabel(school)}`} labelStyle={styles.viewLabel} onPress={() => onSelectSchool(school)} /> : <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: selectedSchoolId === school.schoolId }} onPress={() => onSelectSchool(school)} style={[styles.secondaryButton, { borderColor: selectedSchoolId === school.schoolId ? colors.accentRole.success : colors.accentRole.action }]}>
                    <Feather name={selectedSchoolId === school.schoolId ? "check-circle" : "circle"} size={15} color={selectedSchoolId === school.schoolId ? colors.accentRole.success : colors.accentRole.action} />
                    <Text style={[styles.secondaryText, { color: selectedSchoolId === school.schoolId ? colors.accentRole.success : colors.accentRole.action }]}>{savingSchool === school.schoolId ? "Opening..." : selectedSchoolId === school.schoolId ? lookingOnly ? "In your learning plan" : "Selected" : "See this university's requirements"}</Text>
                  </TouchableOpacity>}
                  {step ? null : <SpacePressable accessibilityRole="checkbox" {...a11yState({ checked: comparisonSchoolIds.includes(school.schoolId) })} onPress={() => onToggleComparison(school.schoolId)} style={[styles.compareButton, { borderColor: comparisonSchoolIds.includes(school.schoolId) ? colors.accentRole.success : colors.borderRole.subtle }]}>
                    <Feather name={comparisonSchoolIds.includes(school.schoolId) ? "check-square" : "square"} size={15} color={comparisonSchoolIds.includes(school.schoolId) ? colors.accentRole.success : colors.textRole.muted} />
                  <Text style={[styles.secondaryText, { color: comparisonSchoolIds.includes(school.schoolId) ? colors.accentRole.success : colors.textRole.primary }]}>{comparisonSchoolIds.includes(school.schoolId) ? "Selected for comparison" : "Add to comparison"}</Text>
                  </SpacePressable>}
                </View>
                <ConsideringToggle school={school} programmeId={shortlistProgrammeId} programmeName={programmeName} name={institutionLabel(school)} />
              </View>
            ))}
          </View>
          {!findingRecord && !universitySearchResults.length && subjectMatchScopeApplied && !universityQuery.trim() ? <Text style={[styles.body, { color: colors.textRole.muted }]}>No recorded university offering matched the subjects you entered. You can review the programme's general and university-specific requirements to see what may need to change.</Text> : null}
          {!universitySearchResults.length && (!subjectMatchScopeApplied || universityQuery.trim()) && schools.length && universitySearchState !== "failed" ? <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.muted }]}>{universitySearchState === "searching" ? "Searching…" : "No recorded university matches that search. Try the full name, abbreviation or location."}</Text> : null}
          {comparisonSchoolIds.length > 1 ? (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={onOpenComparison}
              style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}
            >
              <Text style={styles.primaryText}>Compare selected universities ({comparisonSchoolIds.length})</Text>
            </TouchableOpacity>
          ) : null}
          {findingRecord ? <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{FINDING_RECORD}</Text> : schoolsUnread && !schools.length ? <>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>The universities for this programme could not be loaded.</Text>
            {onRetryRecord ? <RouteButton label="Try again" onPress={onRetryRecord} style={styles.start} /> : null}
          </> : !schools.length ? <Text style={[styles.body, { color: colors.textRole.muted }]}>No university is recorded for this programme yet.</Text> : null}
          {!step && notice && notice !== FINISH_ERROR_SESSION_CHANGED ? <Text accessibilityLiveRegion="polite" style={[styles.notice, { color: colors.textRole.secondary }]}>{notice}</Text> : null}
        </View>
      ) : null}

      {comparisonOpen && comparisonSchools.length > 1 ? (
        <Modal transparent visible animationType="slide" onRequestClose={onCloseComparison}>
          <View style={styles.compareModalBackdrop}>
            <View style={[styles.compareModal, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
              <View style={styles.compareModalHeader}>
                <SectionLabel>Compare selected universities</SectionLabel>
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close comparison" onPress={onCloseComparison} style={styles.closeButton}>
                  <Feather name="x" size={18} color={colors.textRole.primary} />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.compareScroll} {...(Platform.OS === "web" ? { tabIndex: 0 as const } : null)} accessibilityLabel="Universities being compared">
              <UniversityComparisonPanel
                schools={comparisonSchools}
                onSelect={(school) => { onCloseComparison(); onSelectSchool(school); }}
                selectedSchoolId={selectedSchoolId}
                lookingOnly={lookingOnly}
                colors={colors}
                awardLineText={awardLine(programmeName, data.qualification, data.durationYears)}
                onClose={onCloseComparison}
              />
              </ScrollView>
            </View>
          </View>
        </Modal>
      ) : null}

    </View>
  );
}

function UniversityComparisonPanel({
  schools,
  onSelect,
  selectedSchoolId,
  lookingOnly = false,
  colors,
  awardLineText,
  onClose,
}: {
  schools: JambProgrammeSchool[];
  onSelect: (school: JambProgrammeSchool) => void;
  selectedSchoolId: string | null;
  lookingOnly?: boolean;
  colors: ColorPalette;
  awardLineText: string | null;
  onClose: () => void;
}) {
  const programmeIdentity = schools.find((school) => school.studentName || school.jambName)?.studentName
    ?? schools.find((school) => school.jambName)?.jambName
    ?? "This national programme";
  return (
    <View style={[styles.compareBlock, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <SectionLabel>Compare universities</SectionLabel>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>You are comparing the same national programme record — {programmeIdentity} — at different universities. The programme identity stays the same; the university, address, requirements and exceptions may differ.</Text>
      <View style={styles.compareGrid}>
        {schools.map((school) => (
          <View key={school.schoolId} style={[styles.compareCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
            <View style={styles.compareHeading}>
              <Feather name="home" size={17} color={colors.accentRole.action} />
              <Text style={[styles.schoolName, { color: colors.textRole.primary }]}>{institutionLabel(school)}</Text>
            </View>
            {institutionLocation(school) ? <>
              <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>University address</Text>
              <Text style={[styles.body, { color: colors.textRole.secondary }]}>{institutionLocation(school)}</Text>
            </> : null}
            {awardLineText ? <>
              <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>Programme award</Text>
              <Text style={[styles.body, { color: colors.textRole.secondary }]}>{awardLineText}</Text>
            </> : null}
            <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>Offering</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{school.studentName ?? school.jambName ?? programmeIdentity}</Text>
            <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>Requirement record</Text>
            <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>UTME subjects</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(school, "utme_subjects")}</Text>
            <Text style={[styles.compareLabel, { color: colors.textRole.muted }]}>O-Level requirements</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{universityRequirementText(school, "olevel_requirement")}</Text>
            {school.universityStructuredSubjectRules?.map((rule, index) => (
              <View key={`${school.schoolId}-rule-${index}`} style={styles.compareRule}>
                <Text style={[styles.meta, { color: colors.accentRole.action }]}>{examName(rule.examType, "Admission")} {rule.scope === "partial" ? "subject group" : "rule"}</Text>
                {rule.text || rule.conditionText ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{rule.text || rule.conditionText}</Text> : null}
                {rule.subjectPool?.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Subject options: {rule.subjectPool.join(", ")}</Text> : null}
              </View>
            ))}
            {school.universityNote ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>Note: {school.universityNote}</Text> : null}
            <SpacePressable accessibilityRole={lookingOnly ? "button" : "radio"} {...(lookingOnly ? null : a11yState({ checked: selectedSchoolId === school.schoolId }))} onPress={() => onSelect(school)} style={[styles.primaryButton, { backgroundColor: colors.accentRole.action }]}>
              <Feather name={selectedSchoolId === school.schoolId ? "check-circle" : lookingOnly ? "arrow-right" : "circle"} size={16} color="#FFFFFF" />
              <Text style={styles.primaryText}>{lookingOnly ? "See this university's requirements" : selectedSchoolId === school.schoolId ? "Selected" : "Select this university"}</Text>
            </SpacePressable>
          </View>
        ))}
      </View>
      <TouchableOpacity accessibilityRole="button" onPress={onClose} style={[styles.secondaryButton, { borderColor: colors.borderRole.subtle, alignSelf: "flex-start" }]}>
        <Text style={[styles.secondaryText, { color: colors.textRole.primary }]}>Close comparison</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { marginTop: Spacing.md },
  content: { gap: Spacing.lg, paddingBottom: Spacing.xxl },
  // The collapsed learning-plan dock floats over the bottom of the page; keep the last card and the disclaimer clear of it.
  contentDockClearance: { paddingBottom: Spacing.xxl + DOCK_CLEARANCE },
  programmeTrayOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", alignItems: "flex-end", padding: Spacing.md },
  programmeTrayHost: { maxHeight: "78vh" as any, alignItems: "stretch", justifyContent: "flex-end" },
  programmeTrayFull: { height: "78vh" as any, maxHeight: "78vh" as any, flex: 1 },
  programmeTrayMid: { maxHeight: "58vh" as any },
  programmeTrayCompact: { maxHeight: 280 },
  programmeTrayFallbackDock: { width: "100%", alignItems: "flex-end" },
  section: { gap: Spacing.md },
  block: { gap: Spacing.sm },
  award: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  body: { fontSize: 16, lineHeight: 24 },
  previewCopy: { gap: Spacing.md },
  previewSection: { gap: Spacing.xs },
  previewHeading: { fontSize: 15, lineHeight: 21 },
  jambChoice: { marginTop: Spacing.md },
  context: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: 3 },
  contextLabel: { fontSize: FontSize.xs, textTransform: "uppercase", letterSpacing: 0.7 },
  contextName: { fontSize: 16, lineHeight: 23, ...CompassFonts.bodySemibold },
  contextAddress: { fontSize: FontSize.sm },
  programmeSelectCheck: { width: 36, height: 36, borderRadius: Radius.sm, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  inlineAction: { alignSelf: "flex-start", marginTop: Spacing.xs },
  contextActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  schoolActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs, alignItems: "center" },
  compareBlock: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.md },
  compareModalBackdrop: { flex: 1, justifyContent: "center", padding: Spacing.lg, backgroundColor: "rgba(11, 18, 32, 0.52)" },
  compareModal: { width: "100%", maxWidth: 980, maxHeight: "92%", alignSelf: "center", borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.sm },
  // It takes what the header leaves, and scrolls when the cards need more.
  compareScroll: { flexGrow: 0, flexShrink: 1 },
  compareModalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  closeButton: { width: 36, height: 36, alignItems: "center", justifyContent: "center", borderRadius: Radius.full },
  compareGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  compareCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs, flex: 1, minWidth: 230 },
  compareHeading: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  compareRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(100,100,100,0.2)", paddingTop: Spacing.xs, marginTop: Spacing.xs, gap: 2 },
  compareLabel: { fontSize: FontSize.xs, textTransform: "uppercase", letterSpacing: 0.6, marginTop: Spacing.xs },
  connectionGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  preview: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: 4, flex: 1, minWidth: 240 },
  previewName: { fontSize: 16, lineHeight: 23, ...CompassFonts.bodySemibold },
  previewType: { fontSize: FontSize.xs, ...CompassFonts.bodySemibold },
  connectionGroup: { gap: Spacing.sm },
  connectionTitle: { fontSize: 18, lineHeight: 25, ...CompassFonts.bodySemibold },
  connectionCount: { fontSize: FontSize.sm },
  moreButton: { alignSelf: "flex-start", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  moreButtonText: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  primaryButton: { alignSelf: "flex-start", borderRadius: Radius.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  primaryText: { color: "#fff", fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  requirement: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  requirementItem: { gap: 2, marginTop: Spacing.xs },
  requirementLabel: { fontSize: FontSize.xs, ...CompassFonts.bodySemibold },
  requirementTitle: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  label: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  schoolList: { gap: Spacing.sm },
  schoolGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  universitySearch: { minHeight: 44, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  universitySearchInput: { flex: 1, minHeight: 42, fontSize: FontSize.sm },
  // Name above the buttons: side by side, the buttons covered the name.
  school: { gap: Spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md },
  // Only in the grid: in the stacked list it gives every card one height and cuts the text.
  schoolCell: { flex: 1, minWidth: 260 },
  schoolCopy: { gap: 3 },
  shrink: { flexShrink: 1 },
  start: { alignSelf: "flex-start" },
  door: { gap: Spacing.sm },
  viewLabel: { fontSize: FontSize.sm },
  schoolHeading: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.xs },
  locationLine: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.xs },
  schoolName: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  schoolChoice: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  schoolSelectState: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  meta: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.4 },
  secondaryButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.sm, paddingHorizontal: Spacing.sm, paddingVertical: 7, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  compareButton: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.sm, paddingHorizontal: Spacing.sm, paddingVertical: 7, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  secondaryText: { fontSize: FontSize.xs, ...CompassFonts.bodySemibold },
  notice: { fontSize: 16, lineHeight: 23 },
  link: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
});
