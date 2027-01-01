/**
 * AdmissionBrowseScreen — the admission hub (§Phase 8): search by programme
 * name, or enter your strongest subjects and see what you qualify for.
 *
 * Lifted out of app/(tabs)/explore/admission/index.tsx so the admin Explore
 * stack can mount the same screen. It was 383 lines living in a route file,
 * which is why it could not be reused; every other Explore route is a thin
 * wrapper over a screen in src/screens.
 */
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { browseStateKey, readBrowseState, writeBrowseState } from "@/lib/browseSessionState";
import { useBrowseScroll } from "@/hooks/useBrowseScroll";
import {
  AccessibilityInfo,
  ActivityIndicator,
  Platform,
  findNodeHandle,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { careerData } from "@/lib/careerData";
import { getStartingPoint, readStartingPoint, startingPointOnDevice } from "@/lib/startingPoint";
import { bringIntoView, isInSight, showAnswer, watchScrolling } from "@/lib/bringIntoView";
import { clearToast, showToast } from "@/components/careerIntelligence/Toast";
import { PANEL_COPY, resolveJsStage, type JsStage } from "@/lib/beforeYouChoose";
import { isModalOpen, isTyping } from "@/lib/routeFocus";
import { isJsUserType } from "@/lib/juniorSecondary";
import { featureFlags } from "@/lib/featureFlags";
import { jsStageOf } from "@/lib/jsUniversityStep";
import { hidesUniversities } from "@/lib/searchResults";
import {
  FINISH_ERROR_SESSION_CHANGED,
  SessionChangedError,
  checkedWriteHeaders,
} from "@/lib/onboardingDraft";
import { useAuth } from "@/hooks/useAuth";
import { isAdminAccount } from "@/lib/accountType";
import { LiveSubjectMultiSelect, MAX_OLEVEL_SUBJECTS } from "@/components/onboarding/LiveSubjectMultiSelect";
import { OlevelGradePicker } from "@/components/onboarding/OlevelGradePicker";
import { GradeCheckNote } from "@/components/careerIntelligence/GradeCheckNote";
import { UTME_SCORE_COPY, gradesToSave, mergeGrades, pruneGrades, removedGradesNotice, sameGrades, withoutGradeResults, type OlevelExamBody } from "@/lib/olevelGrades";
import { hasNoGradeStore } from "@/lib/savedAnswers";
import { useExploreNav } from "@/lib/exploreNav";
import { isGuidanceContextCompatible } from "@/lib/guidanceRouteContext";
import { UNCONFIRMED_AUDIENCE, adminLearnerAudienceForOrg, learnerStageLabel, type AdminLearnerAudience } from "@/lib/adminLearnerAudience";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { CareerDisclaimer } from "@/components/careerIntelligence/CareerDisclaimer";
import { SubjectNotice } from "@/components/home/SubjectNotice";
import { subjectReadiness, subjectsEditorHref } from "@/lib/homeStage";
import { noSubjectsChosen, sameSubjects, saveSubjects, usesSubjects, usesUtmeSubjects, type SubjectSave } from "@/lib/subjectEdit";
import type { StartingPointProfile } from "@/types/onboarding";
import { provisioningData } from "@/lib/provisioningData";
import type {
  AdmissionSchool,
  JambProgrammeDetail,
  JambProgrammeSchool,
  JambProgrammeSuggestion,
  SchoolProgrammeOffering,
  SubjectProgrammeMatch,
} from "@/lib/careerData";
import type { JambDomainResult } from "@/types/career";
import {
  Brand,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  useTheme,
  webContainer,
} from "@/theme";
import { a11yState, a11yToggle, SpacePressable } from "@/components/onboarding/a11y";
import { exactMatchFirst } from "@/lib/exactMatchFirst";
import { PROGRAMME_STEP, searchNames } from "@/lib/programmeList";
import { NOT_AN_ADMISSION, hasGap, hasGradeGap, hasSubjectGap, matchLines, orderMatches, programmeDisplayName } from "@/lib/subjectMatches";
import { formatCareerLabel } from "@/lib/careerLabels";
import { MatchLines } from "@/components/home/MatchLines";

/**
 * Three entry points, matching the three real situations:
 *
 *  - "school"    — ALREADY ENROLLED. You know your university, so name it and
 *                  pick your course off its own list. No national picker, no
 *                  name disambiguation: your school's list uses your school's
 *                  names.
 *  - "programme" — ENROLLING and you know the course. Search the name and see
 *                  universities offering that exact programme identity. A
 *                  genuinely different JAMB identity is a separate result,
 *                  not a variant nested under this one.
 *  - "subjects"  — ENROLLING and you don't. Enter your strongest subjects.
 */
type Mode = "school" | "programme" | "subjects";
type Candidate = JambProgrammeSuggestion | SubjectProgrammeMatch;
/** Can take the focus from code, and is not a stop for the Tab key. */
const FOCUS_BY_CODE = { focusable: true, tabIndex: -1 } as object;

/** Names this page's own message to the toast, which can then take it back. */
const UNSAVED_TOAST = "subjects-not-saved";
const UNSAVED_TOAST_MS = 10_000;
const tellUnsaved = () => showToast("These subjects are not saved in your account. See the note above the results.", "warning", UNSAVED_TOAST_MS, UNSAVED_TOAST);

type SubjectMatchStatus = "idle" | "loading" | "real" | "unavailable" | "failed";

type GuidanceResumeSnapshot = {
  status?: "in_progress" | "complete";
  // `fields` is retained only as a legacy value while older saved paths are
  // migrated in memory. New writes must use the canonical `domains` stage.
  stage?: "context" | "subjects" | "programmes" | "university" | "domains" | "fields";
  mode?: Mode;
  query?: string;
  schoolQuery?: string;
  subjectText?: string;
  olevelSubjectText?: string;
  subjectExamType?: "utme" | "olevel" | "combined";
  contextClass?: string;
  stream?: string;
  candidates?: Candidate[];
  selected?: Candidate | null;
  schools?: JambProgrammeSchool[];
  selectedAdmissionSchool?: JambProgrammeSchool | null;
  domains?: JambDomainResult | null;
  programmeDetail?: JambProgrammeDetail | null;
  selectedSubjectMatch?: SubjectProgrammeMatch | null;
  chosenSchool?: AdmissionSchool | null;
  offerings?: SchoolProgrammeOffering[];
};

const candidateDisplayName = (candidate: Candidate): string => programmeDisplayName(candidate);

const facultyOf = (candidate: Candidate): string => formatCareerLabel(candidate.jambFaculty);

function candidateStudySummary(candidate: Candidate): string | null {
  const contract = candidate.curriculumContract;
  if (!contract || contract.status !== "available") return null;
  const outcome = contract.outcomes.find((row) => row.dataState === "source_backed" && (row.courseSummary?.trim() || row.studentText?.trim()));
  const ability = contract.abilities.find((row) => row.dataState === "source_backed" && row.studentText?.trim());
  const theme = contract.programmeThemes?.find((row) => row.summary.trim());
  const sourceText = outcome?.courseSummary?.trim() || outcome?.studentText?.trim() || ability?.studentText?.trim() || theme?.summary.trim();
  if (!sourceText) return null;
  return sourceText.length > 150 ? `${sourceText.slice(0, 147).trimEnd()}...` : sourceText;
}

function readParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function normalizeGuidanceStage(stage: GuidanceResumeSnapshot["stage"]): GuidanceResumeSnapshot["stage"] {
  return stage === "fields" ? "domains" : stage;
}

const GUIDED_GRADES_NOTE =
  "Grades entered here are the student's. They are used for this check only and are not saved, so enter them again next time.";

const GRADES_NOT_READ =
  "We could not read the grades saved in your account, so they are not shown. Grades you enter here are used for this check only, and the saved ones stay as they are.";

const PROFILE_LOADING =
  "Your profile is still loading, so we do not know your class yet. If you are in JS1, you do not need to choose any subjects now.";
/** After this long, the subjects are offered before the account has answered. */
const PROFILE_WAIT_MS = 5000;

const PROFILE_NOT_READ =
  "We could not load your profile, so we do not know your class. You can still choose subjects here. If you are in JS1, you do not need to choose any yet.";

/** Why some programmes are at the end of the A to Z. Null when none, or all, are. */
function lastPlaced(items: Candidate[]): string | null {
  if (items.every(hasGap) || !items.some(hasGap)) return null;
  const reasons = [
    ...(items.some(hasSubjectGap) ? ["an O-level gap"] : []),
    ...(items.some(hasGradeGap) ? ["a grade that may not meet the requirement"] : []),
  ];
  return `Programmes with ${reasons.join(" or ")} come last.`;
}

export default function AdmissionBrowseScreen() {
  const params = useLocalSearchParams<{
    mode?: string | string[];
    q?: string | string[];
    subjects?: string | string[];
    olevel_subjects?: string | string[];
    exam_type?: string | string[];
    stream?: string | string[];
    class_name?: string | string[];
    school_id?: string | string[];
    school_name?: string | string[];
    admin?: string | string[];
    admin_type?: string | string[];
    guidance_student_id?: string | string[];
    guidance_target?: string | string[];
    guidance_entry?: string | string[];
    user_type?: string | string[];
    programme?: string | string[];
    journey?: string | string[];
    journey_mode?: string | string[];
    focus?: string | string[];
    resume?: string | string[];
    entry?: string | string[];
    /** "1": open on the programmes that fit the saved subjects. */
    results?: string | string[];
  }>();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const { user } = useAuth();
  const { colors } = useTheme();
  const rawMode = readParam(params.mode);
  const userType = readParam(params.user_type);
  const discoveryEntry = readParam(params.entry);
  const wantsResults = readParam(params.results) === "1" && readParam(params.mode) === "subjects";
  const [studentContextType, setStudentContextType] = useState(userType);
  const effectiveUserType = studentContextType || userType;
  const earlySecondary = effectiveUserType === "senior_secondary";
  // A graduate is a distinct user type, not an undergraduate: it shares the
  // university-first layout (no Subjects tab, no UTME/O-level prompts) but
  // gets its own wording and never an admission or undergraduate journey.
  const graduateContext = effectiveUserType === "graduate";
  const showSchoolMode = !effectiveUserType || effectiveUserType === "student" || graduateContext;
  const initialMode: Mode =
    rawMode === "subjects" && !graduateContext ? "subjects" : rawMode === "school" && showSchoolMode ? "school" : "programme";
  // Returning from an opened programme or university restores the student's
  // own inputs. A link that carries explicit inputs, or any guidance
  // checkpoint (which has its own account-scoped resume), always wins.
  const browseKey = browseStateKey(
    "admission",
    user?.id,
    [rawMode, discoveryEntry, userType, readParam(params.admin), readParam(params.admin_type), readParam(params.journey_mode) || readParam(params.journey)].join(":"),
  );
  const draftRef = useRef<Record<string, unknown> | null | undefined>(undefined);
  if (draftRef.current === undefined) {
    const explicitInputs = [
      params.q, params.subjects, params.olevel_subjects, params.programme, params.school_id,
      params.guidance_student_id, params.resume, params.class_name, params.stream,
    ].some((value) => readParam(value)) || readParam(params.focus) === "guidance" || wantsResults;
    draftRef.current = explicitInputs ? null : readBrowseState(browseKey)?.fields ?? null;
  }
  const draft = draftRef.current;
  const draftText = (name: string) => (typeof draft?.[name] === "string" ? draft[name] as string : undefined);
  const draftMode = draftText("mode");
  const [mode, setMode] = useState<Mode>(
    (draftMode === "subjects" && !graduateContext) || draftMode === "programme" || (draftMode === "school" && showSchoolMode)
      ? draftMode as Mode
      : initialMode,
  );
  const [query, setQuery] = useState(draftText("query") ?? readParam(params.q));
  const [subjectText, setSubjectText] = useState(
    draftText("subjectText") ?? decodeURIComponent(readParam(params.subjects)).replace(/,/g, ", "),
  );
  const [olevelSubjectText, setOlevelSubjectText] = useState(
    draftText("olevelSubjectText") ?? decodeURIComponent(readParam(params.olevel_subjects)).replace(/,/g, ", "),
  );
  const rawExamType = readParam(params.exam_type);
  const draftExamType = draftText("subjectExamType");
  const [subjectExamType, setSubjectExamType] = useState<"utme" | "olevel" | "combined">(
    earlySecondary
      ? "olevel"
      : draftExamType === "olevel" || draftExamType === "utme" || draftExamType === "combined"
        ? draftExamType
        : rawExamType === "olevel" ? "olevel" : rawExamType === "utme" ? "utme" : "combined",
  );
  const isAdminExplore = readParam(params.admin) === "1";
  const adminType = readParam(params.admin_type);
  const guidanceStudentId = readParam(params.guidance_student_id);
  const requestedGuidanceTarget = readParam(params.guidance_target);
  // Older admin links did not carry a target marker. Infer only from the
  // presence of a student ID; an explicit contradictory marker is stale and
  // must not hydrate another account's checkpoint.
  const guidanceTarget = requestedGuidanceTarget || (guidanceStudentId ? "authorised_student" : "");
  const guidanceEntry = readParam(params.guidance_entry);
  // Someone else is being guided: the grades on this page are that student's,
  // so the signed-in account's own are neither read nor written.
  const gradesForLearner = isAdminExplore || Boolean(guidanceStudentId);
  const guidanceContextShape = { guidanceTarget, guidanceStudentId };
  const staleGuidanceRoute = isAdminExplore && (
    guidanceTarget === "authorised_student"
      ? !guidanceStudentId || !isGuidanceContextCompatible(guidanceContextShape, { guidanceTarget: "authorised_student" })
      : Boolean(guidanceStudentId)
  );
  const journeyMode = readParam(params.journey_mode) || readParam(params.journey);
  const isFocusedGuidance = readParam(params.focus) === "guidance" || journeyMode === "guided_subject_discovery";
  // Whose profile has been read, and whether it says JS1 to JS3. A link can name
  // another stage; what the account says decides. `js: null`: it could not be read.
  const [reader, setReader] = useState<{ userId: string; js: boolean | null; stage?: JsStage | null } | null>(null);
  const readerJs = user?.id && reader?.userId === user.id ? reader.js : undefined;
  /** The account whose copy on this device says it is past JS1. */
  const [pastJs1, setPastJs1] = useState<string | null>(null);
  const [profileAttempt, setProfileAttempt] = useState(0);
  // Only a student with an account has a class to wait for. A guest has an account
  // id too, and staff can open this page without the administrators' link.
  const mayHaveClass = Boolean(user?.id) && user?.auth_provider !== "guest" && !isAdminAccount(user?.account_type) && !isAdminExplore && !guidanceStudentId;
  /** The account that went on to the subjects before its profile was read. */
  const [wentOn, setWentOn] = useState<string | null>(null);
  const [waitedLong, setWaitedLong] = useState(false);
  const readerIsJs = featureFlags.jsUserTypes && !isAdminExplore && readerJs === true;
  const undergraduateContext = !readerIsJs && (effectiveUserType === "student" || journeyMode === "undergraduate_programmes" || graduateContext);
  // An organisation that is not confirmed yet sends no type: only anonymous
  // guidance continues, for the stage the adviser named.
  const learnerAudience: AdminLearnerAudience | null = adminLearnerAudienceForOrg(adminType)
    ?? (!adminType && guidanceTarget === "self" && !guidanceStudentId ? UNCONFIRMED_AUDIENCE : null);
  const [contextClass, setContextClass] = useState(readParam(params.class_name));
  const [stream, setStream] = useState(readParam(params.stream));
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [schools, setSchools] = useState<JambProgrammeSchool[]>([]);
  const [selectedAdmissionSchool, setSelectedAdmissionSchool] = useState<JambProgrammeSchool | null>(null);
  const [domains, setDomains] = useState<JambDomainResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Another tab signed in as a different account: a write was withheld. Kept
  // apart from `notice` so later notices cannot overwrite it.
  const [sessionChangedMessage, setSessionChangedMessage] = useState<string | null>(null);
  const [subjectSave, setSubjectSave] = useState<SubjectSave | null>(null);
  const sessionChangedRef = useRef<Text | null>(null);
  useEffect(() => {
    const node = sessionChangedRef.current as unknown as { focus?: () => void } | null;
    if (!sessionChangedMessage || !node) return;
    if (Platform.OS === "web") {
      node.focus?.();
      return;
    }
    try {
      const handle = findNodeHandle(node as never);
      if (handle != null) void AccessibilityInfo.setAccessibilityFocus(handle);
    } catch {
      // best effort
    }
  }, [sessionChangedMessage]);
  const [selectedSubjectMatch, setSelectedSubjectMatch] = useState<SubjectProgrammeMatch | null>(null);
  const [subjectMatchStatus, setSubjectMatchStatus] = useState<SubjectMatchStatus>("idle");
  const [subjectMatchAttempted, setSubjectMatchAttempted] = useState(false);
  // Optional self-reported O-level grades keyed by subject name. `savedGradesRef`
  // is the last set known to be stored, so a changed set is saved as a NEW version.
  const [olevelGrades, setOlevelGrades] = useState<Record<string, string>>({});
  const [olevelExamBody, setOlevelExamBody] = useState<OlevelExamBody>("waec");
  const savedGradesRef = useRef<{ grades: Record<string, string>; body: OlevelExamBody }>({ grades: {}, body: "waec" });
  // A save replaces the account's current set, so nothing is saved until that set is known.
  const [gradesRead, setGradesRead] = useState<"reading" | "read" | "failed">("reading");
  const [gradesAttempt, setGradesAttempt] = useState(0);
  const [programmeDetail, setProgrammeDetail] = useState<JambProgrammeDetail | null>(null);
  const selectedSubjectDetails: SubjectProgrammeMatch | null = selected && "matchedSubjectCount" in selected ? selected : null;

  // School-first (enrolled) state.
  const [schoolQuery, setSchoolQuery] = useState(draftText("schoolQuery") ?? "");
  const [universityQuery, setUniversityQuery] = useState(draftText("universityQuery") ?? "");
  const [schoolMatches, setSchoolMatches] = useState<AdmissionSchool[]>([]);
  const draftSchool = draft?.chosenSchool as AdmissionSchool | undefined;
  const [chosenSchool, setChosenSchool] = useState<AdmissionSchool | null>(null);
  const initialSchoolId = readParam(params.school_id);
  const initialSchoolName = readParam(params.school_name);
  const [offerings, setOfferings] = useState<SchoolProgrammeOffering[]>([]);
  const [courseFilter, setCourseFilter] = useState(draftText("courseFilter") ?? readParam(params.programme));
  // The student's stored class and subjects, and which subject lists this page has shown.
  const savedBasicsRef = useRef<{
    academicContext: Record<string, unknown>;
    subjects: Record<string, unknown>;
    subjectsShown: { olevel?: boolean; utme?: boolean };
  }>({ academicContext: {}, subjects: {}, subjectsShown: {} });
  const [savedGuidanceFailed, setSavedGuidanceFailed] = useState(false);
  const [savedGuidanceAttempt, setSavedGuidanceAttempt] = useState(0);
  const [resumeHydrated, setResumeHydrated] = useState(!guidanceStudentId);
  const [guidanceComplete, setGuidanceComplete] = useState(false);
  const persistDraft = !guidanceStudentId && !isFocusedGuidance;
  useEffect(() => {
    if (!persistDraft) return;
    writeBrowseState(browseKey, {
      fields: { mode, query, subjectText, olevelSubjectText, subjectExamType, schoolQuery, universityQuery, courseFilter, chosenSchool },
    });
  }, [browseKey, chosenSchool, courseFilter, mode, olevelSubjectText, persistDraft, query, schoolQuery, subjectExamType, subjectText, universityQuery]);
  const browseScroll = useBrowseScroll(persistDraft ? browseKey : `${browseKey}|guided`);
  const guidanceCompleteRef = useRef(false);

  const dedicatedProgrammeSearch = !isAdminExplore && (
    discoveryEntry === "programme_search" || journeyMode === "programme_preview"
  );
  const dedicatedProgrammeAndUniversity = !isAdminExplore && discoveryEntry === "programme_and_university";
  const dedicatedSubjectMatch = !isAdminExplore && (
    discoveryEntry === "subject_match" || journeyMode === "guided_subject_discovery"
  );
  const validStudentSubjectType = ["senior_secondary", "ss3_secondary", "jamb"].includes(effectiveUserType);
  const studentSubjectContextReady = !dedicatedSubjectMatch
    ? true
    : validStudentSubjectType && (
        effectiveUserType !== "senior_secondary"
          ? true
          : ["ss1", "ss2"].includes(contextClass.trim().toLowerCase()) && (Boolean(stream) || wantsResults)
      );
  // Undergraduates enter through their current university/programme context;
  // keep this workspace university-first and do not expose the secondary/JAMB
  // discovery doors or a generic national programme search alongside it.
  const showModeSwitcher = isAdminExplore || (
    !undergraduateContext &&
    !dedicatedProgrammeSearch &&
    !dedicatedProgrammeAndUniversity &&
    !dedicatedSubjectMatch
  );

  useEffect(() => {
    if (earlySecondary && subjectExamType !== "olevel") setSubjectExamType("olevel");
  }, [earlySecondary, subjectExamType]);

  const chooseStudentSubjectContext = (nextType: "senior_secondary" | "ss3_secondary" | "jamb") => {
    setStudentContextType(nextType);
    if (nextType === "senior_secondary") {
      setSubjectExamType("olevel");
      if (!["ss1", "ss2"].includes(contextClass.trim().toLowerCase())) setContextClass("");
    } else {
      setSubjectExamType("combined");
      setContextClass(nextType === "jamb" ? "jamb" : "ss3");
      setStream("");
    }
    setCandidates([]);
    setSelected(null);
    setSubjectMatchAttempted(false);
    setNotice(null);
  };

  const subjects = useMemo(
    () => subjectText.split(",").map((s) => s.trim()).filter(Boolean),
    [subjectText],
  );
  const olevelSubjects = useMemo(
    () => olevelSubjectText.split(",").map((s) => s.trim()).filter(Boolean),
    [olevelSubjectText],
  );
  // Where the student was in the programmes found, for these subjects only.
  const placeKey = `${browseKey}|programmes`;
  const placeFor = JSON.stringify([guidanceStudentId, subjectExamType, stream, olevelSubjects, subjects]);
  const resultSearchRef = useRef<TextInput>(null);
  const [listPlace, setListPlace] = useState(() => readBrowseState(placeKey)?.fields);
  const samePlace = listPlace?.for === placeFor;
  const resultQuery = samePlace && typeof listPlace?.query === "string" ? listPlace.query : "";
  const shownCount = samePlace && typeof listPlace?.shown === "number" ? listPlace.shown : PROGRAMME_STEP;
  const keepPlace = (next: { query?: string; shown?: number }) => {
    const fields = { for: placeFor, query: resultQuery, shown: shownCount, ...next };
    setListPlace(fields);
    writeBrowseState(placeKey, { fields });
  };
  const jsReader = featureFlags.jsUserTypes && !isAdminExplore && !guidanceStudentId
    && (readerIsJs || Boolean(jsStageOf(effectiveUserType, contextClass)));
  // JS1 explores: there are no exam subjects to choose yet, so the Subjects tab
  // leads to things to look at. What the account says wins over the link.
  const js1Exploring = jsReader && (readerIsJs ? reader?.stage : jsStageOf(effectiveUserType, contextClass)) === "js1";
  // Until the account has answered, this can be a JS1 student: no exam subjects
  // yet, unless this device already knows the student is past JS1. A failed read
  // shows the subjects, and a slow one offers them, so that nobody is kept out.
  const stageAwaited = featureFlags.jsUserTypes && mayHaveClass
    && !js1Exploring && readerJs === undefined && pastJs1 !== user?.id && wentOn !== user?.id;
  useEffect(() => {
    setWaitedLong(false);
    if (!stageAwaited) return;
    const timer = setTimeout(() => setWaitedLong(true), PROFILE_WAIT_MS);
    return () => clearTimeout(timer);
  }, [stageAwaited, user?.id]);
  // The pressed button is gone: the keyboard goes on at the subjects.
  const chooseSubjectsRef = useRef<Text | null>(null);
  useEffect(() => {
    if (wentOn) showAnswer(chooseSubjectsRef.current);
  }, [wentOn]);
  const sortedMatches = useMemo(() => mode !== "subjects" || js1Exploring || stageAwaited ? [] : orderMatches(candidates), [candidates, js1Exploring, mode, stageAwaited]);
  // The faculties JAMB lists these programmes under, so a long answer can be looked at one part at a time.
  const faculties = useMemo(() => [...new Set(sortedMatches.map(facultyOf).filter(Boolean))].sort(), [sortedMatches]);
  const [chosenFaculty, setChosenFaculty] = useState("");
  const faculty = faculties.includes(chosenFaculty) ? chosenFaculty : "";
  const foundMatches = useMemo(
    () => searchNames(faculty ? sortedMatches.filter((item) => facultyOf(item) === faculty) : sortedMatches, resultQuery, candidateDisplayName),
    [faculty, sortedMatches, resultQuery],
  );
  const listed = mode === "subjects" ? foundMatches.slice(0, shownCount) : candidates;
  const leftToShow = mode === "subjects" ? foundMatches.length - listed.length : 0;
  const longList = sortedMatches.length > PROGRAMME_STEP;
  const last = lastPlaced(sortedMatches);
  // The "Show more" button can go, so the keyboard moves on to the first new programme.
  const firstNewRef = useRef<React.ComponentRef<typeof TouchableOpacity>>(null);
  // A new object for each press: the same place can be the first new one again.
  const [firstNew, setFirstNew] = useState<{ index: number } | null>(null);
  useEffect(() => {
    if (firstNew) (firstNewRef.current as unknown as { focus?: () => void } | null)?.focus?.();
  }, [firstNew]);
  // The answer to a pressed "Continue" opens below the subjects: it takes the
  // focus and comes into view. A match run while the page opens moves nothing.
  const answerAsked = useRef(false);
  const answerRef = useRef<Text | null>(null);
  const noticeRef = useRef<Text | null>(null);
  /** Set only while the page says that the subjects are not in the account. */
  const unsavedRef = useRef<View | null>(null);
  const reading = useRef<ReturnType<typeof watchScrolling> | null>(null);
  const lastSave = useRef<SubjectSave | null>(null);
  // This page stays open behind the ones that are opened from it. What it says
  // is about itself, so it is said here only: at once, or after coming back.
  const inFront = useRef(true);
  const tellOnReturn = useRef(false);
  // Before the browser moves the page for what was added: that is not the student scrolling.
  useLayoutEffect(() => {
    if (loading) return;
    const asked = answerAsked.current;
    const saveAnswered = subjectSave !== null && subjectSave !== lastSave.current;
    answerAsked.current = false;
    lastSave.current = subjectSave;
    const unsaved = unsavedRef.current;
    if (!unsaved) {
      clearToast(UNSAVED_TOAST);
      tellOnReturn.current = false;
    }
    if (sessionChangedMessage || !(asked || saveAnswered)) return;
    const busy = Platform.OS === "web" && (isTyping() || isModalOpen());
    const answer = answerRef.current ?? noticeRef.current;
    const watchAgain = () => {
      reading.current?.stop();
      reading.current = watchScrolling();
    };
    if (asked) {
      if (busy) return;
      // What stands above the answer is read first: start there, so it is never scrolled past.
      showAnswer(answer, unsaved ?? noticeRef.current ?? answerRef.current);
      watchAgain();
      return;
    }
    if (Platform.OS !== "web") return;
    if (!inFront.current) {
      tellOnReturn.current = Boolean(unsaved);
      return;
    }
    // Saving can be answered after the match, and what it says stands above the
    // results: they move when it comes or goes. A student who is still at the
    // start of the results stays there. One who went on is told where they are.
    const atStart = !busy && answer !== null && document.activeElement === (answer as unknown) && !reading.current?.scrolled();
    if (atStart) {
      bringIntoView(unsaved ?? answer, true);
      watchAgain();
    } else if (unsaved && !isInSight(unsaved)) {
      tellUnsaved();
    }
  }, [loading, sessionChangedMessage, subjectSave]);
  useFocusEffect(useCallback(() => {
    inFront.current = true;
    // The page takes its place in the list again first.
    const timer = tellOnReturn.current ? setTimeout(() => {
      if (unsavedRef.current && !isInSight(unsavedRef.current)) tellUnsaved();
      tellOnReturn.current = false;
    }, 300) : undefined;
    return () => {
      inFront.current = false;
      clearTimeout(timer);
      clearToast(UNSAVED_TOAST);
    };
  }, []));
  useEffect(() => () => reading.current?.stop(), []);

  const subjectLimitExceeded =
    subjectExamType === "utme"
      ? subjects.length > 4
      : subjectExamType === "olevel"
        ? olevelSubjects.length > MAX_OLEVEL_SUBJECTS
        : subjects.length > 4 || olevelSubjects.length > MAX_OLEVEL_SUBJECTS;
  const hasSubjectContext =
    subjectExamType === "utme"
      ? subjects.length === 4
      : subjectExamType === "olevel"
        ? olevelSubjects.length >= 5 && olevelSubjects.length <= MAX_OLEVEL_SUBJECTS
        : subjects.length === 4 && olevelSubjects.length >= 5 && olevelSubjects.length <= MAX_OLEVEL_SUBJECTS;
  const canMatchSubjects = hasSubjectContext && !subjectLimitExceeded;
  const gradesNotice = gradesForLearner || earlySecondary || subjectExamType === "utme"
    ? null
    : removedGradesNotice(olevelGrades, olevelSubjects, Object.keys(savedGradesRef.current.grades).length > 0);
  // Why Continue is unavailable, from the same counts that gate it.
  const continueBlockedReason: string | null = canMatchSubjects
    ? null
    : subjectLimitExceeded
      ? "Too many subjects chosen. Remove some to continue."
      : subjectExamType === "utme"
        ? "Choose 4 UTME subjects to continue."
        : subjectExamType === "olevel"
          ? `Choose 5 to ${MAX_OLEVEL_SUBJECTS} O-level subjects to continue.`
          : `Choose 4 UTME subjects and 5 to ${MAX_OLEVEL_SUBJECTS} O-level subjects to continue.`;
  const guidedSubjectDiscovery =
    journeyMode === "guided_subject_discovery" &&
    initialMode === "subjects" &&
    hasSubjectContext;
  const [showSubjectEditor, setShowSubjectEditor] = useState(!guidedSubjectDiscovery && !wantsResults);
  // The answer comes first: the subjects are one line that can be changed. Too
  // few saved subjects cannot be matched, so then the choice itself is shown.
  const answerFirst = wantsResults && mode === "subjects" && canMatchSubjects;
  const savedSubjectsAwaited = wantsResults && mode === "subjects" && mayHaveClass && !canMatchSubjects && readerJs === undefined && !showSubjectEditor;
  const subjectsInOneLine = guidedSubjectDiscovery || answerFirst;
  const showAdmissionEditor = !savedSubjectsAwaited && (!subjectsInOneLine || showSubjectEditor);

  // Reduced-guidance notice: the student's SAVED subjects are not enough to
  // match (none, or below the minimum). Derived from the saved lists only, so it
  // appears for someone who chose "I'll add my subjects later" and for anyone
  // else in the same state. Never shown to admins, guests or undergraduates.
  const [savedStartingPoint, setSavedStartingPoint] = useState<StartingPointProfile | null>(null);
  const userId = user?.id;
  // The current picker lists, read when the saved ones are filled in.
  const pickersRef = useRef({ olevel: olevelSubjects, utme: subjects });
  pickersRef.current = { olevel: olevelSubjects, utme: subjects };
  // What this account's saved profile put into the pickers, so a user switch in
  // a tab that stays mounted can take it back out.
  const seededSubjectsRef = useRef({ olevel: false, utme: false });
  const subjectsUserRef = useRef(userId);
  useEffect(() => {
    // Whatever the previous account left behind (the notice and the picker
    // text it seeded) must not show while this account's read is pending or if
    // it fails. Only a real user change resets: a same-user context flip keeps
    // what the student typed.
    const userChanged = subjectsUserRef.current !== userId;
    subjectsUserRef.current = userId;
    setSavedStartingPoint(null);
    if (userChanged) {
      if (seededSubjectsRef.current.olevel) setOlevelSubjectText("");
      if (seededSubjectsRef.current.utme) setSubjectText("");
      seededSubjectsRef.current = { olevel: false, utme: false };
    }
    if (!userId || isAdminExplore || (undergraduateContext && !featureFlags.jsUserTypes)) return;
    let alive = true;
    if (featureFlags.jsUserTypes) {
      void startingPointOnDevice(userId).then((kept) => {
        if (alive && kept?.userType && resolveJsStage(kept) !== "js1") setPastJs1(userId);
      });
    }
    (async () => {
      try {
        // A read under the stored token would return another account's saved
        // subjects in a stale tab: send the checked token, or nothing.
        const headers = await checkedWriteHeaders(userId);
        const { profile: saved, answered, schoolRecord } = await readStartingPoint(userId, headers);
        if (!alive) return;
        // Without an answer and without a copy on this device, it is not known.
        const known = answered || Boolean(saved);
        const stage = saved ? resolveJsStage(saved) : isJsUserType(schoolRecord?.stage) ? schoolRecord.stage : null;
        setReader({ userId, js: known ? Boolean(stage) : null, stage });
        if (!undergraduateContext) setSavedStartingPoint(saved);
      } catch (error) {
        // SessionChangedError (stale tab) or any failure: show nothing.
        void error;
        if (!alive) return;
        setReader({ userId, js: null });
        setSavedStartingPoint(null);
      }
    })();
    return () => { alive = false; };
  }, [isAdminExplore, profileAttempt, undergraduateContext, userId]);

  // A JS student meets universities only on a programme's own page, so the
  // search by university is not offered, whichever link opened this screen.
  const signedInStudent = Boolean(userId) && user?.auth_provider !== "guest" && !isAdminExplore && !guidanceStudentId;
  // Also while it is not known yet who reads this page.
  const universitiesHidden = jsReader || hidesUniversities({
    jsUserTypes: featureFlags.jsUserTypes, signedIn: mayHaveClass, profileRead: typeof readerJs === "boolean", jsStage: null,
  });
  useEffect(() => {
    if (jsReader && mode === "school") setMode("programme");
  }, [jsReader, mode]);

  // Fill the pickers from the saved profile, once, when the subject step is on
  // screen. The UTME picker puts English in by itself, so a list that holds
  // only that is still empty. A list that differs from the saved one was typed
  // here or came with the link: then neither list is filled, so the two never
  // come from different places. A partial list only fills the pickers.
  useEffect(() => {
    const saved = savedStartingPoint;
    const seeded = seededSubjectsRef.current;
    if (mode !== "subjects" || !saved || !usesSubjects(saved.userType) || seeded.olevel || seeded.utme) return;
    const lists = [
      ["olevel", saved.olevelSubjects, setOlevelSubjectText],
      ["utme", usesUtmeSubjects(saved.userType) ? saved.jambSubjects : [], setSubjectText],
    ] as const;
    const untouched = lists.every(([kind, kept]) => noSubjectsChosen(pickersRef.current[kind]) || sameSubjects(pickersRef.current[kind], kept));
    if (!untouched) return;
    for (const [kind, kept, fill] of lists) {
      if (!kept?.length || !noSubjectsChosen(pickersRef.current[kind])) continue;
      seeded[kind] = true;
      fill(kept.map((item) => item.trim()).filter(Boolean).join(", "));
    }
  }, [mode, savedStartingPoint]);

  // Continue keeps the subjects in the account too, so Home and the next visit
  // have them. What is on screen decides which lists are sent.
  const subjectSaveRun = useRef(0);
  useEffect(() => {
    subjectSaveRun.current += 1;
    setSubjectSave(null);
  }, [olevelSubjectText, subjectText, userId]);
  const keepSubjects = async (replace = false) => {
    if (!userId || user?.auth_provider === "guest" || isAdminExplore || guidanceStudentId) return;
    if (effectiveUserType && !usesSubjects(effectiveUserType)) return;
    const run = ++subjectSaveRun.current;
    const lists = {
      ...(subjectExamType !== "utme" ? { olevelSubjects } : {}),
      ...(subjectExamType !== "olevel" ? { jambSubjects: subjects } : {}),
    };
    const result = await saveSubjects(userId, lists, replace);
    if (run !== subjectSaveRun.current) return;
    if (result === "session_changed") setSessionChangedMessage(FINISH_ERROR_SESSION_CHANGED);
    if (result === "saved") setSavedStartingPoint((saved) => (saved ? { ...saved, ...lists } : saved));
    setSubjectSave(result);
  };

  // The screen keeps its mode and subject lists in state that is read from the
  // route once, so navigating to this same route with new params would not
  // change what is shown. Switch the state here and keep the URL in step.
  const addSubjectsHere = () => {
    const saved = savedStartingPoint;
    if (!saved) return;
    const needsUtme = saved.userType === "ss3_secondary" || saved.userType === "jamb";
    const clean = (list?: string[]) => (list ?? []).map((item) => item.trim()).filter(Boolean).join(", ");
    if (!studentContextType && saved.userType) setStudentContextType(saved.userType);
    if (!contextClass && saved.ssClass) setContextClass(saved.ssClass);
    if (!stream && saved.stream) setStream(saved.stream);
    setSubjectExamType(needsUtme ? "combined" : "olevel");
    setOlevelSubjectText(clean(saved.olevelSubjects));
    setSubjectText(needsUtme ? clean(saved.jambSubjects) : "");
    setCandidates([]);
    setSelected(null);
    setSubjectMatchAttempted(false);
    setNotice(null);
    setMode("subjects");
    router.replace(subjectsEditorHref(saved) as never);
  };
  const savedSubjectReadiness = subjectReadiness(savedStartingPoint);
  const showSubjectNotice =
    mode !== "subjects" &&
    (savedSubjectReadiness.status === "none" || savedSubjectReadiness.status === "partial");

  const markAdminGuidanceInProgress = () => {
    if (!guidanceStudentId) return;
    guidanceCompleteRef.current = false;
    setGuidanceComplete(false);
  };

  const gradesWaitRef = useRef(false);
  // The exam the student chose here stays when the saved grades arrive.
  const examBodyChosenRef = useRef(false);
  const updateSubjectSelection = (next: string[], kind: "utme" | "olevel") => {
    answerAsked.current = false;
    if (guidanceStudentId) {
      guidanceCompleteRef.current = false;
      setGuidanceComplete(false);
    }
    gradesWaitRef.current = false; // an earlier Continue was for the earlier choices
    if (kind === "utme") setSubjectText(next.join(", "));
    // Grades stay on the form, so choosing a subject again brings its grade
    // back. The ones Continue would remove are named beside it.
    else setOlevelSubjectText(next.join(", "));
    // A previous match is no longer valid after the subject set changes.
    // Requiring a fresh click also prevents stale results from appearing while
    // the selection is below the minimum gate.
    setCandidates([]);
    setSelected(null);
    setSubjectMatchAttempted(false);
    setNotice(null);
  };

  const updateGrades = (next: { grades: Record<string, string>; examBody: OlevelExamBody }) => {
    gradesWaitRef.current = false; // an earlier Continue was for the earlier grades
    if (next.examBody !== olevelExamBody) examBodyChosenRef.current = true;
    setOlevelGrades((prev) => mergeGrades(prev, next.grades, olevelSubjects));
    setOlevelExamBody(next.examBody);
    // Earlier results were computed from the previous grades; never show them
    // as if they reflect the new ones. A fresh match is required.
    setCandidates([]);
    setSelected(null);
    setSubjectMatchAttempted(false);
    setNotice(null);
  };

  // Changed grades become a NEW saved version (older versions are kept), sent
  // under the token that was checked against THIS screen's user.
  const storeGrades = (grades: Record<string, string>, headers?: Record<string, string>) => {
    savedGradesRef.current = { grades, body: olevelExamBody };
    setOlevelGrades(grades);
    (headers
      ? careerData.saveSubjectGrades(olevelExamBody, grades, headers)
      : careerData.saveSubjectGrades(olevelExamBody, grades)
    ).catch(() => {});
  };
  const changedGrades = () => {
    if (gradesForLearner || earlySecondary || subjectExamType === "utme") return null;
    const next = gradesToSave(olevelGrades, olevelSubjects, Object.keys(savedGradesRef.current.grades).length > 0);
    return next && (!sameGrades(next, savedGradesRef.current.grades) || olevelExamBody !== savedGradesRef.current.body) ? next : null;
  };
  // Continue was pressed while the saved grades were still being read. They have
  // joined the form now: save, unless that would remove one the student has not
  // been told about. Then the note beside Continue names it first.
  useEffect(() => {
    if (gradesRead === "reading" || !gradesWaitRef.current) return;
    gradesWaitRef.current = false;
    const next = gradesRead === "read" && !gradesNotice ? changedGrades() : null;
    if (!next) return;
    checkedWriteHeaders(userId).then((headers) => storeGrades(next, headers), () => undefined);
    // Runs once, when the read ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gradesRead]);

  // Load the student's current saved grades (grades are optional; skip silently
  // when the store is unavailable or empty). Falls back to the on-device copy.
  const gradesSeededRef = useRef(false);
  const gradesUserRef = useRef(userId);
  const gradesLearner = gradesForLearner ? `learner:${guidanceStudentId}` : "";
  const gradesLearnerRef = useRef(gradesLearner);
  useEffect(() => {
    // Grades loaded or entered for a previous account must not stay on screen
    // (or count as "saved") after a user switch in a tab that stays mounted.
    // Same-user re-runs (context flips) keep what the student typed.
    const previousUser = gradesUserRef.current;
    gradesUserRef.current = userId;
    const learnerChanged = gradesLearnerRef.current !== gradesLearner;
    gradesLearnerRef.current = gradesLearner;
    if (learnerChanged || (previousUser !== userId && (previousUser || gradesSeededRef.current))) {
      gradesSeededRef.current = false;
      savedGradesRef.current = { grades: {}, body: "waec" };
      setOlevelGrades({});
      setOlevelExamBody("waec");
    }
    if (learnerChanged || previousUser !== userId) examBodyChosenRef.current = false;
    if (earlySecondary || gradesForLearner) return;
    setGradesRead("reading");
    let alive = true;
    (async () => {
      // Both reads go out under the checked token, or not at all: in a stale
      // tab the stored token belongs to another account.
      let headers: Record<string, string> | undefined;
      try {
        headers = await checkedWriteHeaders(userId);
      } catch {
        if (alive) setGradesRead("failed");
        return; // SessionChangedError: no request, no prefill.
      }
      if (!alive) return;
      let grades: Record<string, string> = {};
      let body: OlevelExamBody = "waec";
      let known = false;
      try {
        const state = await careerData.getSubjectGrades(headers);
        known = state.status === "real" || hasNoGradeStore(state);
        const current = state.status === "real" ? state.data?.current : null;
        if (current) {
          const names = state.data?.subjectNames ?? {};
          grades = Object.fromEntries(
            Object.entries(current.grades).map(([code, grade]) => [names[code] ?? code, grade]),
          );
          body = current.examBody;
        }
      } catch { /* not known */ }
      if (!alive) return;
      if (!known) {
        setGradesRead("failed");
        return;
      }
      if (!Object.keys(grades).length) {
        try {
          const local = await getStartingPoint(userId, headers);
          if (local?.olevelGrades) {
            grades = local.olevelGrades;
            body = local.olevelExamBody ?? "waec";
          }
        } catch { /* optional */ }
      }
      if (!alive) return;
      setGradesRead("read");
      if (!Object.keys(grades).length) return;
      gradesSeededRef.current = true;
      savedGradesRef.current = { grades, body };
      // What was typed before this answer wins; the other saved grades join it.
      setOlevelGrades((prev) => ({ ...grades, ...prev }));
      if (!examBodyChosenRef.current) setOlevelExamBody(body);
    })();
    return () => { alive = false; };
  }, [earlySecondary, gradesAttempt, gradesForLearner, gradesLearner, userId]);

  useEffect(() => {
    if (!subjectLimitExceeded) return;
    setCandidates([]);
    setSelected(null);
    setSubjectMatchAttempted(false);
    setNotice(
      subjectExamType === "utme"
        ? "UTME uses exactly 4 subjects. Remove the extra subject before continuing."
        : `Choose no more than ${MAX_OLEVEL_SUBJECTS} O-level subjects for this check. Remove the extras before continuing.`,
    );
  }, [olevelSubjects.length, subjectExamType, subjectLimitExceeded, subjects.length]);

  // The organisation type owns the student context. Providers are JAMB-only,
  // universities are undergraduate-only, and only secondary schools have
  // streams; stale URL values must not widen that contract. Do not silently
  // choose the first class or stream: an admin must make that choice before
  // guidance is shown.
  useEffect(() => {
    if (!isAdminExplore || !learnerAudience) return;
    const normalizedClass = contextClass.trim().toLowerCase();
    if (!learnerAudience.learnerTypes.includes(normalizedClass as never)) {
      if (contextClass) setContextClass("");
    }
    if (learnerAudience.streams.length > 0) {
      if (!learnerAudience.streams.includes(stream as never) && stream) {
        setStream("");
      }
    } else if (stream) {
      setStream("");
    }
  }, [adminType, isAdminExplore, learnerAudience, contextClass, stream]);

  // Administrator guidance is account-scoped. Rehydrate the last checkpoint
  // for this specific student before running any initial search so returning to
  // a roster row restores the same stage, subjects and selected records.
  useEffect(() => {
    if (!guidanceStudentId || staleGuidanceRoute) {
      setResumeHydrated(true);
      return;
    }
    let active = true;
    // On another try too: nothing is saved by itself until this answers.
    setResumeHydrated(false);
    setSavedGuidanceFailed(false);
    provisioningData.getGuidancePath(guidanceStudentId).then((saved) => {
      if (!active) return;
      const path = saved?.path ?? {};
      savedBasicsRef.current = {
        academicContext: path.academicContext ?? {},
        subjects: path.subjects ?? {},
        subjectsShown: {},
      };
      const resume = (path.resume ?? {}) as GuidanceResumeSnapshot;
      // Older checkpoints called this stage “fields”. Preserve those saved
      // routes while presenting and resaving them with canonical terminology.
      resume.stage = normalizeGuidanceStage(resume.stage);
      const hasCompletedPath = Boolean(
        (path.programme as Record<string, unknown> | undefined)?.name &&
        (path.university as Record<string, unknown> | undefined)?.name,
      );
      if (resume.mode) setMode(resume.mode);
      if (resume.query !== undefined) setQuery(resume.query);
      if (resume.schoolQuery !== undefined) setSchoolQuery(resume.schoolQuery);
      if (resume.subjectText !== undefined) setSubjectText(resume.subjectText);
      if (resume.olevelSubjectText !== undefined) setOlevelSubjectText(resume.olevelSubjectText);
      if (resume.subjectExamType) setSubjectExamType(resume.subjectExamType);
      if (resume.contextClass !== undefined) setContextClass(resume.contextClass);
      if (resume.stream !== undefined) setStream(resume.stream);
      if (resume.candidates) setCandidates(resume.candidates.map(withoutGradeResults));
      if (resume.selected !== undefined) setSelected(resume.selected && withoutGradeResults(resume.selected));
      if (resume.schools) setSchools(resume.schools);
      if (resume.selectedAdmissionSchool !== undefined) setSelectedAdmissionSchool(resume.selectedAdmissionSchool);
      if (resume.domains !== undefined) setDomains(resume.domains);
      if (resume.programmeDetail !== undefined) setProgrammeDetail(resume.programmeDetail);
      if (resume.selectedSubjectMatch !== undefined) setSelectedSubjectMatch(resume.selectedSubjectMatch && withoutGradeResults(resume.selectedSubjectMatch));
      if (resume.chosenSchool !== undefined) setChosenSchool(resume.chosenSchool);
      if (resume.offerings) setOfferings(resume.offerings);
      guidanceCompleteRef.current = hasCompletedPath;
      setGuidanceComplete(hasCompletedPath);
    }).catch(() => {
      // Saving now could put this empty page over what the student already has.
      if (active) setSavedGuidanceFailed(true);
    }).finally(() => {
      if (active) setResumeHydrated(true);
    });
    return () => { active = false; };
  }, [guidanceStudentId, staleGuidanceRoute, savedGuidanceAttempt]);

  useEffect(() => {
    if (!staleGuidanceRoute) return;
    router.replace(isAdminExplore ? "/(admin)/guidance-start" as never : "/(tabs)/explore" as never);
  }, [isAdminExplore, router, staleGuidanceRoute]);

  useEffect(() => {
    if (!resumeHydrated) return;
    if (candidates.length || selected) return;
    if (mode === "subjects" && canMatchSubjects) {
      void runSubjectMatch();
    } else if (mode === "programme" && query.trim().length >= 2) {
      void runProgrammeSearch(query);
    }
    // Initial route/checkpoint hydration only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeHydrated]);

  const runProgrammeSearch = async (term = query) => {
    const q = term.trim();
    if (q.length < 2) {
      setCandidates([]);
      setNotice(null);
      return;
    }
    setLoading(true);
    setNotice(null);
    setSelected(null);
    try {
      const state = await careerData.searchJambProgrammes(q);
      setCandidates(state.status === "real" && state.data ? exactMatchFirst(state.data, q, candidateDisplayName) : []);
      setNotice(state.meta?.notice ?? null);
    } finally {
      setLoading(false);
    }
  };

  const runSubjectMatch = async () => {
    if (subjectLimitExceeded) {
      setCandidates([]);
      setSubjectMatchAttempted(false);
      setNotice(
        subjectExamType === "utme"
          ? "UTME uses exactly 4 subjects. Remove the extra subject before continuing."
          : `Choose no more than ${MAX_OLEVEL_SUBJECTS} O-level subjects for this check. Remove the extras before continuing.`,
      );
      return;
    }
    if (subjectExamType === "olevel" && olevelSubjects.length < 5) {
      setCandidates([]);
      setNotice("Choose at least five O-level subjects before checking programme fit.");
      return;
    }
    if ((subjectExamType === "utme" || subjectExamType === "combined") && subjects.length < 4) {
      setCandidates([]);
      setNotice("Choose Use of English and three other UTME subjects before matching programmes.");
      return;
    }
    if (subjectExamType === "combined" && olevelSubjects.length < 5) {
      setCandidates([]);
      setNotice("Choose at least five O-level subjects so we can check the programme requirement, not only the UTME subjects.");
      return;
    }
    setLoading(true);
    setSubjectMatchAttempted(true);
    setNotice(null);
    setSessionChangedMessage(null);
    setSelected(null);
    const asksGrades = !earlySecondary && subjectExamType !== "utme";
    const gradesForMatch = asksGrades ? pruneGrades(olevelGrades, olevelSubjects) : {};
    const newGrades = changedGrades();
    if (newGrades) {
      // Checked against THIS screen's user; the exact checked token is sent.
      // A stale tab whose stored token is another account's sends nothing, and
      // does not go on to look up programmes with these subjects.
      // Noted before the check below: the saved grades may arrive during it.
      gradesWaitRef.current = gradesRead === "reading";
      let gradeHeaders: Record<string, string> | undefined;
      try {
        gradeHeaders = await checkedWriteHeaders(user?.id);
      } catch (error) {
        if (!(error instanceof SessionChangedError)) throw error;
        setSessionChangedMessage(FINISH_ERROR_SESSION_CHANGED);
        setLoading(false);
        return;
      }
      if (gradesRead === "read") storeGrades(newGrades, gradeHeaders);
    }
    try {
      const state = await careerData.getProgrammesBySubjects(
        subjectExamType === "olevel" ? olevelSubjects : subjects,
        stream || undefined,
        {
            examType: subjectExamType,
          olevelSubjects,
          schoolId: (selectedAdmissionSchool?.schoolId ?? chosenSchool?.id ?? initialSchoolId) || undefined,
          ...(Object.keys(gradesForMatch).length ? { olevelGrades: gradesForMatch } : {}),
        },
      );
      const nextCandidates = (state.status === "real" || state.status === "fallback") && state.data ? state.data : [];
      const matcherAvailable = state.status === "real" || state.status === "fallback";
      // The server answers a failed read with a notice, not with an error: that is one to try again too.
      const matchFailed = state.status === "error" || /temporarily unavailable/i.test(state.meta?.notice ?? "");
      setSubjectMatchStatus(matcherAvailable ? "real" : matchFailed ? "failed" : "unavailable");
      setCandidates(nextCandidates);
      setNotice(
        nextCandidates.length === 0 && matcherAvailable
          ? earlySecondary
            ? "None of the stored programme rules accept this subject combination. You can change a subject and try again."
            : "No programmes match this subject combination yet. Try a different valid combination, or use programme search if you already have a programme in mind."
          : state.status === "fallback"
          ? "We found possible programmes from the published requirement text. Confirm each university's current requirements before deciding."
          : matchFailed
          ? null // said below, with a way to try again
          : state.meta?.notice ?? null,
      );
      if (guidedSubjectDiscovery || wantsResults) setShowSubjectEditor(false);
    } finally {
      setLoading(false);
    }
  };

  // The saved subjects are in: work the answer out without asking for a press.
  const answeredOnce = useRef(false);
  useEffect(() => {
    if (!answerFirst || showSubjectEditor || answeredOnce.current || subjectMatchAttempted) return;
    if (!earlySecondary && subjectExamType !== "utme" && signedInStudent && gradesRead === "reading") return;
    answeredOnce.current = true;
    void runSubjectMatch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when everything it needs is there
  }, [answerFirst, earlySecondary, gradesRead, showSubjectEditor, signedInStudent, subjectExamType, subjectMatchAttempted]);

  const runSchoolSearch = async () => {
    const q = schoolQuery.trim();
    // Start the school typeahead on the first character so a user can choose
    // from the registry immediately instead of completing the full name.
    if (q.length < 1) {
      setSchoolMatches([]);
      setNotice(null);
      return;
    }
    setLoading(true);
    setNotice(null);
    setChosenSchool(null);
    setOfferings([]);
    try {
      const state = await careerData.searchAdmissionSchools(q);
      setSchoolMatches(state.status === "real" && state.data ? state.data : []);
      setNotice(state.meta?.notice ?? null);
    } finally {
      setLoading(false);
    }
  };

  // Both Explore search fields are typeaheads. Keep the explicit buttons for
  // keyboard/accessibility users, but do not make people finish typing a full
  // institution or programme name before results become selectable.
  useEffect(() => {
    if (mode !== "programme" && mode !== "school") return;
    const term = mode === "programme" ? query.trim() : schoolQuery.trim();
    if (mode === "school" ? term.length < 1 : term.length < 2) {
      if (mode === "programme") setCandidates([]);
      else setSchoolMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      if (mode === "programme") void runProgrammeSearch(term);
      else void runSchoolSearch();
    }, 150);
    return () => clearTimeout(timer);
    // These functions are render-local actions; the state values above are the
    // actual trigger and the timer prevents one request per keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, query, schoolQuery]);

  // A link or a reload can carry only the university's id. Its own programme
  // list says its name; until then the name stays empty.
  const chooseSchool = async (school: AdmissionSchool) => {
    markAdminGuidanceInProgress();
    setChosenSchool(school);
    setSelected(null);
    setOfferings([]);
    setLoading(true);
    try {
      const state = await careerData.getSchoolProgrammes(school.id);
      const listed = state.status === "real" && state.data ? state.data : [];
      setOfferings(listed);
      if (!school.name) {
        const row = listed.find((item) => item.schoolId === school.id) ?? listed[0];
        const name = row?.officialName?.trim() || row?.schoolName?.trim();
        if (name) setChosenSchool((chosen) => (chosen?.id === school.id && !chosen.name ? { ...chosen, name } : chosen));
      }
      setNotice(state.meta?.notice ?? null);
    } finally {
      setLoading(false);
    }
  };

  // Undergraduate onboarding already resolved the university. Reopen that
  // context directly instead of sending the student back to a generic Home or
  // requiring the university search a second time.
  useEffect(() => {
    if (chosenSchool) return;
    if (!initialSchoolId && draftSchool?.id && typeof draftSchool.name === "string") {
      // Earlier versions kept these words in the place of a name.
      void chooseSchool(draftSchool.name === "Selected university" ? { ...draftSchool, name: "" } : draftSchool);
      return;
    }
    if (initialMode !== "school" || !initialSchoolId) return;
    void chooseSchool({
      id: initialSchoolId,
      name: initialSchoolName,
      institutionType: "university",
    });
    // The route parameters are the persisted onboarding checkpoint here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save the unfinished state to this student's account, not only to the
  // administrator's device. The debounce keeps typing/searching responsive
  // while still making a refresh or a later roster visit resumable.
  useEffect(() => {
    if (
      !guidanceStudentId ||
      !resumeHydrated ||
      savedGuidanceFailed ||
      guidanceComplete ||
      guidanceCompleteRef.current
    ) return;
    const timer = setTimeout(() => {
      const stage: GuidanceResumeSnapshot["stage"] = selectedAdmissionSchool || domains
        ? "domains"
        : selected
          ? "university"
          : candidates.length
            ? "programmes"
            : mode === "subjects"
              ? "subjects"
              : "context";
      const resume: GuidanceResumeSnapshot = {
        status: "in_progress",
        stage,
        mode,
        query,
        schoolQuery,
        subjectText,
        olevelSubjectText,
        subjectExamType,
        contextClass,
        stream,
        // Grades are for this check only, so no copy of them is stored.
        candidates: candidates.slice(0, 80).map(withoutGradeResults),
        selected: selected && withoutGradeResults(selected),
        schools,
        selectedAdmissionSchool,
        domains,
        programmeDetail,
        selectedSubjectMatch,
        chosenSchool,
        offerings,
      };
      // Only these four fields, so that the server leaves the rest of the
      // student's guidance alone. What this page has nothing for is not sent:
      // a field sent empty would clear the student's own.
      const saved = savedBasicsRef.current;
      // The page also empties a class or stream that it does not offer.
      const academicContext = {
        ...saved.academicContext,
        ...(contextClass ? { class: contextClass } : {}),
        ...(stream ? { stream } : {}),
      };
      const shown = saved.subjectsShown;
      if (olevelSubjects.length) shown.olevel = true;
      if (subjects.length) shown.utme = true;
      const resumePath = {
        ...(Object.values(academicContext).some(Boolean) ? { academicContext } : {}),
        ...(shown.olevel || shown.utme ? {
          subjects: {
            ...saved.subjects,
            ...(shown.olevel ? { olevel: olevelSubjects } : {}),
            ...(shown.utme ? { utme: subjects } : {}),
          },
        } : {}),
        discoveryDoor: mode,
        resume,
      };
      void (async () => {
        // Checked when the timer fires, against THIS screen's user.
        const resumeHeaders = await checkedWriteHeaders(user?.id);
        await (resumeHeaders
          ? provisioningData.saveGuidancePath(guidanceStudentId, resumePath, resumeHeaders)
          : provisioningData.saveGuidancePath(guidanceStudentId, resumePath));
      })().catch((error) => {
        if (error instanceof SessionChangedError) setSessionChangedMessage(FINISH_ERROR_SESSION_CHANGED);
      });
    }, 350);
    return () => clearTimeout(timer);
  }, [
    guidanceStudentId,
    resumeHydrated,
    savedGuidanceFailed,
    guidanceComplete,
    mode,
    query,
    schoolQuery,
    subjectText,
    olevelSubjectText,
    subjectExamType,
    contextClass,
    stream,
    candidates,
    selected,
    schools,
    selectedAdmissionSchool,
    domains,
    programmeDetail,
    selectedSubjectMatch,
    chosenSchool,
    offerings,
    olevelSubjects,
    subjects,
    user?.id,
  ]);

  const savedGuidanceNotice = savedGuidanceFailed ? (
    <View style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.border }]}>
      <Text accessibilityRole="alert" style={[styles.noticeText, { color: colors.text }]}>
        We could not load this student&apos;s saved guidance, so changes here are not being saved.
      </Text>
      <RouteButton label="Try again" accessibilityLabel="Load this student's saved guidance again" variant="secondary" onPress={() => setSavedGuidanceAttempt((attempt) => attempt + 1)} />
    </View>
  ) : null;

  if (isAdminExplore && !learnerAudience) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
      >
        <Text style={[styles.eyebrow, { color: Brand.primaryDeep }]}>GUIDANCE CONTEXT</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Organisation context unavailable</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>We need the administrator organisation type before showing student guidance. Return to Explore and start again.</Text>
       <CareerDisclaimer variant="footer" />
     </ScrollView>
    );
  }

  const normalizedContextClass = contextClass.trim().toLowerCase();
  const learnerTypeSelected = Boolean(
    learnerAudience?.learnerTypes.includes(normalizedContextClass as never),
  );
  const streamSelected = Boolean(learnerAudience?.streams.includes(stream as never));

  if (isAdminExplore && learnerAudience && (!learnerTypeSelected || (learnerAudience.streamRequired && learnerAudience.streams.length > 0 && !streamSelected))) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
      >
        <Text style={[styles.eyebrow, { color: Brand.primaryDeep }]}>GUIDANCE CONTEXT</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>Who are you guiding?</Text>
        {savedGuidanceNotice}
        <Text style={[styles.hint, { color: colors.textMuted }]}>{learnerAudience.description} Choose this context before we show admission subjects or programme guidance.</Text>
        <Text style={[styles.label, { color: colors.textSoft }]}>Student type</Text>
        <View style={styles.modeRow}>
          {learnerAudience.learnerTypes.map((value) => (
            <TouchableOpacity
              accessibilityRole="button"
              {...a11yToggle(normalizedContextClass === value)}
              key={value}
              onPress={() => setContextClass(value)}
              style={[styles.modeBtn, { backgroundColor: normalizedContextClass === value ? Brand.primary : colors.card, borderColor: colors.border }]}
            >
              <Text style={{ color: normalizedContextClass === value ? colors.textInverse : colors.text }}>{learnerStageLabel(value, adminType)}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {learnerAudience.streams.length ? <>
          <Text style={[styles.label, { color: colors.textSoft }]}>Stream</Text>
          <View style={styles.modeRow}>
            {learnerAudience.streams.map((value) => (
              <TouchableOpacity
                accessibilityRole="button"
                {...a11yToggle(stream === value)}
                key={value}
                onPress={() => setStream(value)}
                style={[styles.modeBtn, { backgroundColor: stream === value ? Brand.primary : colors.card, borderColor: colors.border }]}
              >
                <Text style={{ color: stream === value ? colors.textInverse : colors.text }}>{value[0].toUpperCase() + value.slice(1)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </> : null}
        <Text style={[styles.hint, { color: colors.textMuted }]}>Your choices will determine the admission guidance shown next.</Text>
      </ScrollView>
    );
  }

  /** An offering from your own school routes into the same detail flow. */
  const chooseOffering = async (offering: SchoolProgrammeOffering) => {
    await selectCandidate({
      id: offering.jambProgrammeId,
      jambProgrammeId: offering.jambProgrammeId,
      jambName: offering.jambName,
      studentName: offering.studentName ?? offering.jambName,
      institutionType: offering.institutionType,
      skillsTechnical: offering.skillsTechnical,
      skillsTransferable: offering.skillsTransferable,
      skillsCount: offering.skillsCount,
    }, chosenSchool?.id);
    // Undergraduate students have already selected the university. Open the
    // university-aware programme page directly; the generic admission browser
    // is for choosing a school or comparing offerings, not for this route.
    // The results stay in the browser history, so Back returns to them.
    if (undergraduateContext && chosenSchool) {
      exploreNav.programme(router, offering.jambProgrammeId, {
        jambProgrammeId: offering.jambProgrammeId,
        schoolId: chosenSchool.id,
        userType: effectiveUserType || "student",
        focused: isFocusedGuidance,
        guidanceStudentId: guidanceStudentId || undefined,
        guidanceTarget: guidanceTarget || undefined,
        entryPath: guidanceEntry || undefined,
        preserveHistory: isFocusedGuidance,
        journeyMode: graduateContext ? undefined : "undergraduate_career",
        resumeStage: graduateContext ? undefined : "programme_preview",
      });
    }
  };

  const selectCandidate = async (candidate: Candidate, schoolId = undergraduateContext ? chosenSchool?.id : undefined) => {
    markAdminGuidanceInProgress();
    setSelected(candidate);
    setSchools([]);
    setSelectedAdmissionSchool(null);
    setDomains(null);
    setProgrammeDetail(null);
    setSelectedSubjectMatch(null);
    setSubjectMatchStatus(hasSubjectContext ? "loading" : "idle");
    setUniversityQuery("");
    const id = candidate.jambProgrammeId || candidate.id;
    if (!id) return;
    const subjectMatch = "matchedSubjectCount" in candidate ? candidate : null;
    const attachedOfferings = subjectMatch?.schoolOfferings;
    const specificMatchIds = new Set(subjectMatch?.universitySpecificMatchSchoolIds ?? []);
    const matchedOfferingIds = attachedOfferings?.filter((offering) => {
      if (subjectMatch?.matchBasis === "university_specific") {
        return specificMatchIds.has(String(offering.schoolId ?? ""));
      }
      // A national match must not make a university with a verified, unmet
      // full local rule look like a subject match. Conditional/partial local
      // records remain visible for review and are not turned into blockers.
      return offering.universityEligibilityStatus !== "local_rule_gap";
    }).map((offering) => offering.schoolId).filter((schoolId): schoolId is string => Boolean(schoolId));
    const matchRouteContext = subjectMatch ? {
      subjectMatchOlevel: olevelSubjects,
      subjectMatchUtme: subjects,
      subjectMatchBasis: subjectMatch.matchBasis,
      subjectMatchScopeApplied: Array.isArray(attachedOfferings),
      subjectMatchSchoolIds: matchedOfferingIds,
    } : {};
    if (dedicatedProgrammeAndUniversity) {
      // A programme result establishes the national programme identity. It
      // must not expand university offerings inside this search surface. The
      // programme preview owns the next explanation and its dedicated
      // university grid owns selection/comparison.
      exploreNav.programme(router, id, {
        jambProgrammeId: id,
        userType: effectiveUserType || undefined,
        className: contextClass || readParam(params.class_name) || undefined,
        stream: stream || undefined,
        guidanceStudentId: guidanceStudentId || undefined,
        guidanceTarget: guidanceTarget || undefined,
        entryPath: guidanceEntry || undefined,
        preserveHistory: isFocusedGuidance,
        focused: isFocusedGuidance,
        journeyMode: journeyMode || "programme_preview",
        resumeStage: "programme_preview",
        ...matchRouteContext,
      });
      return;
    }
    // A programme result is the user's selection. Open its single programme
    // preview immediately; that screen owns the next decision (which
    // university offers it). Keeping the university list out of this result
    // panel prevents programme identity, university offering, and requirements
    // from competing on one screen. The only exception is a university that was
    // chosen first: it is carried into the preview.
    exploreNav.programme(router, id, {
      jambProgrammeId: id,
      schoolId,
      userType: effectiveUserType || undefined,
      className: contextClass || readParam(params.class_name) || undefined,
      stream: stream || undefined,
      guidanceStudentId: guidanceStudentId || undefined,
      guidanceTarget: guidanceTarget || undefined,
      entryPath: guidanceEntry || undefined,
      preserveHistory: isFocusedGuidance,
      focused: isFocusedGuidance,
      journeyMode: journeyMode || (isFocusedGuidance ? "programme_preview" : undefined),
      resumeStage: "programme_preview",
      ...matchRouteContext,
    });
    return;
  };

  if (staleGuidanceRoute) {
    return (
      <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.section, { color: colors.text }]}>This guidance link has expired</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>We did not reopen a checkpoint belonging to a different guidance target.</Text>
      </View>
    );
  }

  // A direct "I don't know yet" entry must establish the learner context
  // before the subject picker is rendered. Otherwise the generic hub silently
  // mixes SS1/SS2 O-level guidance with SS3/JAMB combined guidance.
  if (dedicatedSubjectMatch && !studentSubjectContextReady) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.scroll, webContainer as object]}
      >
        <Text style={[styles.eyebrow, { color: Brand.primaryDeep }]}>SUBJECT MATCHING</Text>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>First, tell us where you are</Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>The subjects we use depend on your stage. SS1 and SS2 use O-level subjects for early programme guidance; SS3 and JAMB candidates use O-level and UTME subjects together.</Text>
        <View style={styles.contextChoiceGrid}>
          {([
            ["senior_secondary", "SS1 or SS2", "Choose your class and school stream. We will use O-level subjects."],
            ["ss3_secondary", "SS3", "Use your O-level subjects together with your UTME combination."],
            ["jamb", "JAMB candidate", "Use your O-level subjects together with your UTME combination."],
          ] as const).map(([value, label, description]) => (
            <TouchableOpacity
              key={value}
              onPress={() => chooseStudentSubjectContext(value)}
              style={[styles.contextChoice, { backgroundColor: colors.card, borderColor: effectiveUserType === value ? Brand.primary : colors.border }]}
              accessibilityRole="button"
            >
              <Text style={[styles.cardTitle, { color: colors.text }]}>{label}</Text>
              <Text style={[styles.cardMeta, { color: colors.textMuted }]}>{description}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {effectiveUserType === "senior_secondary" ? (
          <>
            <Text style={[styles.label, { color: colors.textSoft }]}>Class</Text>
            <View style={styles.modeRow}>
              {["ss1", "ss2"].map((value) => (
                <ModeButton key={value} label={value.toUpperCase()} active={contextClass === value} onPress={() => setContextClass(value)} />
              ))}
            </View>
            <Text style={[styles.label, { color: colors.textSoft }]}>School stream</Text>
            <View style={styles.modeRow}>
              {["science", "commercial", "art"].map((value) => (
                <ModeButton key={value} label={value[0].toUpperCase() + value.slice(1)} active={stream === value} onPress={() => setStream(value)} />
              ))}
            </View>
            <Text style={[styles.hint, { color: colors.textMuted }]}>Your stream helps sort the starting suggestions. The subject rules decide which programmes can be matched.</Text>
          </>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      ref={browseScroll.ref}
      onScroll={browseScroll.onScroll}
      onLayout={browseScroll.onLayout}
      onContentSizeChange={browseScroll.onContentSizeChange}
      scrollEventThrottle={browseScroll.scrollEventThrottle}
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {answerFirst || savedSubjectsAwaited ? null : <Text style={[styles.eyebrow, { color: Brand.primaryDeep }]}>
        {guidedSubjectDiscovery
          ? "GUIDED DISCOVERY"
          : dedicatedSubjectMatch
            ? "SUBJECT MATCHING"
            : dedicatedProgrammeAndUniversity
              ? "PROGRAMME + UNIVERSITY"
            : dedicatedProgrammeSearch
              ? "PROGRAMME SEARCH"
              : graduateContext
                ? mode === "school" ? "UNIVERSITY PROGRAMMES" : "PROGRAMME LOOKUP"
              : undergraduateContext
                ? "MY UNIVERSITY"
                : "PROGRAMME DISCOVERY"}
      </Text>}
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {answerFirst || savedSubjectsAwaited
          ? "Programmes that fit your subjects"
          : guidedSubjectDiscovery
          ? earlySecondary
            ? "Programmes to explore from your subjects"
            : "Options from your subject plan"
          : earlySecondary
            ? "Plan subjects and programmes"
            : graduateContext
              ? mode === "school" ? "Programmes at your university" : "Find the programme you completed"
            : undergraduateContext
              ? "Explore your university programmes"
              : dedicatedProgrammeAndUniversity
                ? "Find the programme and university"
                : dedicatedProgrammeSearch
                ? "Find your programme"
                : dedicatedSubjectMatch
                  ? "Find programme options from your subjects"
                  : js1Exploring ? "Look at programmes and subjects" : universitiesHidden ? "Find a programme or subject plan" : "Find a programme, university or subject plan"}
      </Text>

      {savedSubjectsAwaited ? (
        <View role="status" style={{ gap: Spacing.sm }}>
          <ActivityIndicator color={Brand.primary} />
          <Text style={[styles.hint, { color: colors.textMuted }]}>Loading your subjects…</Text>
        </View>
      ) : null}

      {subjectsInOneLine && !(answerFirst && showSubjectEditor) ? (
        <View style={[styles.subjectPlanCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.subjectPlanHeader}>
            <View style={{ flex: 1, gap: Spacing.xs }}>
              <Text style={[styles.section, { color: colors.text }]}>Your subjects</Text>
              <Text style={[styles.hint, { color: colors.textMuted }]}>{NOT_AN_ADMISSION}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setShowSubjectEditor(true)}
              accessibilityRole="button"
              style={styles.changeSubjectsButton}
            >
              <Text style={[styles.cardMeta, { color: Brand.primaryDeep }]}>Change</Text>
            </TouchableOpacity>
          </View>
          {olevelSubjects.length ? (
            <Text style={[styles.subjectPlanText, { color: colors.text }]}>
              O-level: {olevelSubjects.join(", ")}
            </Text>
          ) : null}
          {subjects.length ? (
            <Text style={[styles.subjectPlanText, { color: colors.text }]}>
              UTME: {subjects.join(", ")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {showSubjectNotice && savedStartingPoint ? (
        <SubjectNotice
          readiness={savedSubjectReadiness}
          onAdd={addSubjectsHere}
          testID="matcher-subject-notice"
        />
      ) : null}

       {showAdmissionEditor && showModeSwitcher ? <View style={styles.modeRow}>
         {showSchoolMode && !universitiesHidden ? <ModeButton label={undergraduateContext ? "My university programmes" : "My university"} active={mode === "school"} onPress={() => { markAdminGuidanceInProgress(); setMode("school"); }} /> : null}
        <ModeButton label={undergraduateContext ? "Find a programme" : "Programme"} active={mode === "programme"} onPress={() => { markAdminGuidanceInProgress(); setMode("programme"); }} />
        {!undergraduateContext ? <ModeButton label="Subjects" active={mode === "subjects"} onPress={() => { markAdminGuidanceInProgress(); setMode("subjects"); }} /> : null}
      </View> : null}

      {showAdmissionEditor ? (
        mode === "school" && universitiesHidden ? (
        <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.textMuted }]}>
          {readerJs === null ? "We could not load your profile. Reload this page to try again." : "Loading your profile…"}
        </Text>
      ) : mode === "school" ? (
        <View style={styles.panel}>
          <Text style={[styles.label, { color: colors.textSoft }]}>
            Your university
          </Text>
          <View style={[styles.inputRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              value={schoolQuery}
              onChangeText={(value) => {
                markAdminGuidanceInProgress();
                setSchoolQuery(value);
                setChosenSchool(null);
                setOfferings([]);
                setSelected(null);
              }}
              placeholder="e.g. University of Lagos, Covenant"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text }]}
              returnKeyType="search"
              onSubmitEditing={runSchoolSearch}
            />
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.8}
              onPress={runSchoolSearch}
              style={[styles.actionBtn, { backgroundColor: Brand.primary }]}
            >
              <Text style={styles.actionText}>Find</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
            {graduateContext
              ? "Pick your university and choose the programme you completed from its own list. Open it to see the fields, specialisations and jobs it connects to. This is not an admission step."
              : undergraduateContext
              ? "Pick your university and choose a programme from its own list. Open the programme to follow what it teaches into fields, specialisations and jobs."
              : "Already studying? Pick your university and choose your course from its own list — under the name your school uses."}
          </Text>

          {!chosenSchool && schoolMatches.length ? (
            <View style={styles.results}>
              {schoolMatches.slice(0, 12).map((school) => (
                <View
                  key={school.id}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.cardCopy}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{school.name}</Text>
                    {school.institutionType ? (
                      <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
                        {school.institutionType}
                      </Text>
                    ) : null}
                    {[school.address, school.city, school.state, school.country].filter(Boolean).length ? (
                      <Text style={[styles.cardMeta, { color: colors.textMuted }]}>{[school.address, school.city, school.state, school.country].filter(Boolean).join(", ")}</Text>
                    ) : null}
                  </View>
                  <SpacePressable
                    accessibilityRole="radio"
                    {...a11yState({ checked: false })}
                    accessibilityLabel={`Choose ${school.name}`}
                    onPress={() => chooseSchool(school)}
                    style={styles.selectionControl}
                  >
                    <Feather name="circle" size={22} color={Brand.primary} />
                    <Text style={[styles.selectionLabel, { color: Brand.primaryDeep }]}>Choose</Text>
                  </SpacePressable>
                </View>
              ))}
            </View>
          ) : null}

          {chosenSchool ? (
            <View style={styles.panel}>
              <View style={styles.chosenRow}>
                <Text style={[styles.infoTitle, { color: colors.text }]}>
                  {chosenSchool.name || (loading ? "Loading the name…" : "Name not available")}
                </Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => {
                    setChosenSchool(null);
                    setOfferings([]);
                    setSelected(null);
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.cardMeta, { color: Brand.primaryDeep }]}>Change</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.inputRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <TextInput
                  value={courseFilter}
                  onChangeText={setCourseFilter}
                  placeholder="Filter your course"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { color: colors.text }]}
                />
              </View>
              {offerings.length ? (
                <View style={styles.results}>
                  {offerings
                    .filter((o) =>
                      courseFilter.trim()
                        ? o.jambName
                            .toLowerCase()
                            .includes(courseFilter.trim().toLowerCase())
                        : true,
                    )
                    .map((o) => {
                      const active = selected?.jambProgrammeId === o.jambProgrammeId;
                      return (
                        <View
                          key={o.jambProgrammeId}
                          style={[
                            styles.card,
                            {
                              backgroundColor: active ? colors.accent : colors.card,
                              borderColor: active ? colors.accent : colors.border,
                            },
                          ]}
                        >
                          <View style={styles.cardCopy}>
                            <Text
                              style={[styles.cardTitle, { color: active ? colors.textInverse : colors.text }]}
                            >
                              {o.jambName}
                            </Text>
                            {!undergraduateContext && o.hasUniversityException ? (
                              <Text style={[styles.cardMeta, { color: active ? colors.textInverse : Brand.primaryDeep }]}>
                                University-specific admission note available
                              </Text>
                            ) : null}
                          </View>
                          <SpacePressable
                            accessibilityRole="radio"
                            {...a11yState({ checked: active })}
                            accessibilityLabel={`${active ? "Selected" : "Select"} ${o.jambName}`}
                            onPress={() => chooseOffering(o)}
                            style={styles.selectionControl}
                          >
                            <Feather name={active ? "check-circle" : "circle"} size={22} color={active ? colors.textInverse : Brand.primary} />
                            <Text style={[styles.selectionLabel, { color: active ? colors.textInverse : Brand.primaryDeep }]}>{active ? "Selected" : "Select"}</Text>
                          </SpacePressable>
                        </View>
                      );
                    })}
                </View>
              ) : !loading ? (
                <Text style={[styles.hint, { color: colors.textMuted }]}>
                  No course list recorded for this institution yet.
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : mode === "programme" ? (
        <View style={styles.panel}>
          <Text style={[styles.label, { color: colors.textSoft }]}>Programme name</Text>
          <View style={[styles.inputRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TextInput
              value={query}
              onChangeText={(value) => {
                markAdminGuidanceInProgress();
                setQuery(value);
                setSelected(null);
              }}
              placeholder="e.g. Computer Science, Nursing, Economics"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { color: colors.text }]}
              returnKeyType="search"
              onSubmitEditing={() => runProgrammeSearch()}
            />
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.8}
              onPress={() => runProgrammeSearch()}
              style={[styles.actionBtn, { backgroundColor: Brand.primary }]}
            >
              <Text style={styles.actionText}>Search</Text>
            </TouchableOpacity>
          </View>
          <Text style={[styles.hint, { color: colors.textMuted }]}>
             {undergraduateContext
               ? "Search by programme name, open the programme learning profile, and follow its connected fields, specialisations, jobs and next skills."
               : js1Exploring
                 ? "Search by name and open a programme to see what it is about."
                 : `Programme search is based on the programme name. Open a result to understand the programme first, then inspect university-specific requirements.${showModeSwitcher ? " Use Subjects when you want subject-based matching." : ""}`}
          </Text>
          <View style={[styles.variantNotice, { backgroundColor: colors.surface.subtle, borderColor: colors.border }]}>
            <Text style={[styles.variantNoticeTitle, { color: colors.text }]}>Why you may see more than one result</Text>
            <Text style={[styles.noticeText, { color: colors.textSoft }]}>
              Universities do not always use one identical programme name. A search such as “Business” may return separate recorded JAMB programme names, combined programmes, or university-specific variants. We keep them separate so each result has the right curriculum and university list. Choose the exact programme you mean, then review its universities and requirements.
            </Text>
          </View>
        </View>
      ) : js1Exploring ? (
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={[styles.section, { color: colors.text }]}>Subjects you will meet later</Text>
          <Text style={[styles.hint, { color: colors.textMuted }]}>{PANEL_COPY.js1Streams}</Text>
          <View style={styles.lookLinks}>
            <RouteButton label="Browse fields" variant="secondary" onPress={() => exploreNav.domains(router)} />
            <RouteButton label="Look at a programme" variant="secondary" onPress={() => setMode("programme")} />
            <RouteButton label="What can I do with my skills?" variant="secondary" onPress={() => exploreNav.skillsMatcher(router)} />
          </View>
        </View>
      ) : stageAwaited ? (
        <View style={styles.panel}>
          <View role="status" style={{ gap: Spacing.sm }}>
            <ActivityIndicator color={Brand.primary} />
            <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.textMuted }]}>
              {waitedLong ? "Your profile is taking longer than usual to load. You can choose subjects without waiting for it." : "Loading your profile…"}
            </Text>
          </View>
          {waitedLong ? <RouteButton label="Choose subjects now" variant="secondary" onPress={() => setWentOn(user?.id ?? null)} style={{ alignSelf: "flex-start" }} /> : null}
        </View>
      ) : (
        <View style={styles.panel}>
          {featureFlags.jsUserTypes && mayHaveClass && readerJs === undefined && wentOn === user?.id && pastJs1 !== user?.id ? (
            <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.text }]}>{PROFILE_LOADING}</Text>
          ) : null}
          {featureFlags.jsUserTypes && mayHaveClass && readerJs === null ? (
            <View style={{ gap: Spacing.sm, alignItems: "flex-start" }}>
              <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.text }]}>{PROFILE_NOT_READ}</Text>
              <RouteButton label="Try again" accessibilityLabel="Try loading my profile again" variant="secondary" onPress={() => setProfileAttempt((attempt) => attempt + 1)} />
            </View>
          ) : null}
          <Text ref={chooseSubjectsRef} {...({ focusable: true, tabIndex: -1 } as object)} style={[styles.label, { color: colors.textSoft }]}>Choose the subjects you want to use</Text>
          {dedicatedSubjectMatch ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>We will use this stage-appropriate subject set to find programme possibilities. Universities and their specific requirements come after you open a matched programme.</Text>
          ) : null}
          {!earlySecondary ? <View style={styles.modeRow}>
            <ModeButton label="UTME subjects" active={subjectExamType === "utme"} onPress={() => {
              markAdminGuidanceInProgress();
              setSubjectExamType("utme");
              setCandidates([]);
              setSelected(null);
              setNotice(null);
            }} />
            <ModeButton label="O-level subjects" active={subjectExamType === "olevel"} onPress={() => {
              markAdminGuidanceInProgress();
              setSubjectExamType("olevel");
              setCandidates([]);
              setSelected(null);
              setNotice(null);
            }} />
            <ModeButton label="Both" active={subjectExamType === "combined"} onPress={() => {
              markAdminGuidanceInProgress();
              setSubjectExamType("combined");
              setCandidates([]);
              setSelected(null);
              setNotice(null);
            }} />
          </View> : <Text style={[styles.hint, { color: colors.textMuted }]}>Choose your O-level subjects for early programme guidance. UTME subjects will be shown later as preparation for JAMB.</Text>}
          {subjectExamType !== "olevel" ? (
            <LiveSubjectMultiSelect
              label="Your UTME subjects"
              examType="utme"
              stream={stream || undefined}
              value={subjects}
              onChange={(next) => updateSubjectSelection(next, "utme")}
              minSelected={4}
              maxSelected={4}
              showSearch={false}
              fixedSubjects={["English Language"]}
              helperText="Use of English is fixed. Choose 3 other UTME subjects for UTME."
            />
          ) : null}
          {subjectExamType !== "utme" ? (
            <LiveSubjectMultiSelect
              label={
                subjectExamType === "olevel"
                  ? "O-level subjects you are taking or considering"
                  : "Your O-level subjects"
              }
              stream={stream || undefined}
              examType="olevel"
              value={olevelSubjects}
              onChange={(next) => updateSubjectSelection(next, "olevel")}
              minSelected={5}
               maxSelected={MAX_OLEVEL_SUBJECTS}
              showSearch={false}
              helperText={
                subjectExamType === "olevel"
                   ? `Choose 5 to ${MAX_OLEVEL_SUBJECTS} O-level subjects for early programme guidance. UTME requirements appear after you open a programme.`
                   : `Choose 5 to ${MAX_OLEVEL_SUBJECTS} O-level subjects so the result can show whether the programme requirement is satisfied or has gaps.`
              }
            />
          ) : null}
          {subjectExamType !== "utme" && !earlySecondary && olevelSubjects.length ? (
            <OlevelGradePicker
              subjects={olevelSubjects}
              grades={olevelGrades}
              examBody={olevelExamBody}
              onChange={updateGrades}
            />
          ) : null}
          {gradesForLearner && subjectExamType !== "utme" && !earlySecondary && olevelSubjects.length ? (
            <Text style={[styles.hint, { color: colors.text }]}>{GUIDED_GRADES_NOTE}</Text>
          ) : null}
          {gradesRead === "failed" && signedInStudent && subjectExamType !== "utme" && !earlySecondary && olevelSubjects.length ? (
            <View style={{ gap: Spacing.sm, alignItems: "flex-start" }}>
              <Text accessibilityLiveRegion="polite" style={[styles.hint, { color: colors.text }]}>{GRADES_NOT_READ}</Text>
              <RouteButton label="Try again" accessibilityLabel="Try reading my saved grades again" variant="secondary" onPress={() => setGradesAttempt((attempt) => attempt + 1)} />
            </View>
          ) : null}
          <View role="status" accessibilityLiveRegion="polite" testID="removed-grades-notice">
            {gradesNotice ? <Text style={[styles.hint, { color: colors.text }]}>{gradesNotice}</Text> : null}
          </View>
          {subjectExamType !== "olevel" ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>{UTME_SCORE_COPY}</Text>
          ) : null}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => {
              answerAsked.current = true;
              void runSubjectMatch();
              void keepSubjects();
            }}
            disabled={!canMatchSubjects || loading}
            accessibilityRole="button"
            accessibilityLabel="Continue"
            accessibilityHint={continueBlockedReason ?? undefined}
            accessibilityState={{ disabled: !canMatchSubjects || loading }}
            style={[
              styles.actionBtn,
              canMatchSubjects
                ? { backgroundColor: Brand.primary }
                : { backgroundColor: colors.surface.subtle, borderWidth: 1, borderColor: colors.borderRole.subtle },
              { alignSelf: "flex-start" },
            ]}
          >
            <Text style={[styles.actionText, !canMatchSubjects && { color: colors.textMuted }]}>Continue</Text>
          </TouchableOpacity>
          {continueBlockedReason ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>{continueBlockedReason}</Text>
          ) : null}
          {stream ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              Stream: {stream}. Your stream only sorts the suggestions. Your subjects decide which programmes match. Neither decides admission.
            </Text>
          ) : null}
        </View>
      )
      ) : null}

      {sessionChangedMessage ? (
        <View style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.border }]}>
          <Text
            ref={sessionChangedRef}
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            {...({ focusable: true, tabIndex: -1 } as object)}
            style={[styles.noticeText, { color: colors.text }]}
          >
            {sessionChangedMessage}
          </Text>
        </View>
      ) : null}

      {savedGuidanceNotice}

      {mode === "subjects" && (subjectSave === "saved" || subjectSave === "replaces" || subjectSave === "failed") ? (
        <View ref={subjectSave === "saved" ? null : unsavedRef} style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.border, gap: Spacing.sm }]}>
          <Text accessibilityLiveRegion="polite" style={[styles.noticeText, { color: colors.text }]}>
            {subjectSave === "saved"
              ? "These subjects are saved to your account."
              : subjectSave === "replaces"
                ? "These subjects are not the ones saved in your account. Your account has not changed."
                : "We could not save these subjects to your account. You can still use them here."}
          </Text>
          {subjectSave !== "saved" ? (
            <RouteButton
              label={subjectSave === "replaces" ? "Save these subjects to my account" : "Try again"}
              accessibilityLabel={subjectSave === "replaces" ? undefined : "Try saving these subjects again"}
              variant="secondary"
              onPress={() => void keepSubjects(subjectSave === "replaces")}
            />
          ) : null}
        </View>
      ) : null}

      {notice ? (
        <View style={[styles.notice, { backgroundColor: colors.goldSoft, borderColor: `${Brand.primary}44` }]}>
          <Text ref={noticeRef} {...FOCUS_BY_CODE} style={[styles.noticeText, { color: Brand.primaryDeep }]}>{notice}</Text>
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={Brand.primary} /> : null}

      {mode === "subjects" && !loading && subjectMatchAttempted && subjectMatchStatus === "unavailable" ? (
        <View style={[styles.notice, { backgroundColor: colors.goldSoft, borderColor: `${Brand.primary}66` }]}>
          <Text ref={answerRef} {...FOCUS_BY_CODE} style={[styles.section, { color: Brand.primaryDeep, marginTop: 0 }]}>Subject matching is unavailable</Text>
          <Text style={[styles.noticeText, { color: colors.text }]}>We could not turn your subjects into a programme match because the structured requirement data is not complete yet.</Text>
          <Text style={[styles.noticeText, { color: colors.text }]}>You can still search for a programme by name, compare the universities with it, and open each university&apos;s published requirements. Your subject choices remain available when the matcher is ready.</Text>
        </View>
      ) : null}

      {mode === "subjects" && !loading && subjectMatchAttempted && subjectMatchStatus === "failed" ? (
        <View accessibilityLiveRegion="polite" style={[styles.notice, { backgroundColor: colors.goldSoft, borderColor: `${Brand.primary}66`, gap: Spacing.sm }]}>
          <Text ref={answerRef} {...FOCUS_BY_CODE} style={[styles.section, { color: Brand.primaryDeep, marginTop: 0 }]}>We could not check your subjects</Text>
          <Text style={[styles.noticeText, { color: colors.text }]}>Your subjects are still here. Check your connection and try again.</Text>
          <RouteButton label="Try again" accessibilityLabel="Try matching my subjects again" variant="secondary" onPress={() => { answerAsked.current = true; void runSubjectMatch(); }} />
        </View>
      ) : null}

      {mode === "subjects" && !loading && subjectMatchAttempted && subjectMatchStatus !== "unavailable" && subjectMatchStatus !== "failed" && !candidates.length && !subjectLimitExceeded && !notice ? (
        <View style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.border }]}>
          <Text ref={answerRef} {...FOCUS_BY_CODE} style={[styles.noticeText, { color: colors.text }]}>{earlySecondary ? "None of the stored programme rules accept this subject combination. You can change a subject and try again." : "No programme matches were found for these subjects. You can adjust the subjects and try again."}</Text>
        </View>
      ) : null}

      {sortedMatches.length ? (
        <View style={styles.panel}>
          <Text ref={answerRef} {...FOCUS_BY_CODE} accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.section, { color: colors.text }]}>
            {resultQuery.trim() || faculty ? `${foundMatches.length} of ${sortedMatches.length} programmes` : `${sortedMatches.length} ${sortedMatches.length === 1 ? "programme" : "programmes"}`}
          </Text>
          {longList || resultQuery ? (
            <View style={[styles.inputRow, styles.resultSearch, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TextInput
                ref={resultSearchRef}
                accessibilityLabel="Search these programmes"
                value={resultQuery}
                onChangeText={(value) => keepPlace({ query: value, shown: PROGRAMME_STEP })}
                placeholder="Search these programmes"
                placeholderTextColor={colors.textMuted}
                autoCorrect={false}
                style={[styles.input, styles.resultSearchInput, { color: colors.text }]}
              />
              {resultQuery ? (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Clear programme search"
                  onPress={() => { keepPlace({ query: "", shown: PROGRAMME_STEP }); resultSearchRef.current?.focus(); }}
                  style={styles.clearBtn}
                >
                  <Feather name="x" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
          {answerFirst && !showSubjectEditor && subjectExamType === "combined" && gradesRead !== "reading" && !Object.keys(pruneGrades(olevelGrades, olevelSubjects)).length ? (
            <RouteButton label="Check my O-level grades too" variant="secondary" onPress={() => setShowSubjectEditor(true)} style={{ alignSelf: "flex-start" }} />
          ) : null}
          {longList && faculties.length > 1 ? (
            <View style={styles.modeRow}>
              {["", ...faculties].map((name) => (
                <ModeButton key={name || "all"} label={name || "All"} active={name === faculty} onPress={() => { setChosenFaculty(name); keepPlace({ shown: PROGRAMME_STEP }); }} />
              ))}
            </View>
          ) : null}
          {!foundMatches.length ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>None of these programmes has that name. Check the spelling or clear the search.</Text>
          ) : longList ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>{last ? `Listed A to Z. ${last}` : "Listed A to Z."}</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.results}>
        {listed.map((item, index) => {
          const active = (selected?.jambProgrammeId || selected?.id) === (item.jambProgrammeId || item.id);
          return (
            <View
              key={item.jambProgrammeId || item.id}
              style={[
                styles.card,
                {
                  backgroundColor: active ? colors.accent : colors.card,
                  borderColor: active ? colors.accent : colors.border,
                },
              ]}
            >
              <View style={styles.cardCopy}>
              <Text style={[styles.cardTitle, { color: active ? colors.textInverse : colors.text }]}>
                {candidateDisplayName(item)}
              </Text>
              {"matchedSubjectCount" in item && candidateStudySummary(item) ? (
                <Text numberOfLines={2} style={[styles.cardMeta, { color: active ? colors.textInverse : colors.textMuted }]}>
                  {candidateStudySummary(item)}
                </Text>
              ) : null}
              {/* In the programme-search door, university options belong to
                  the next programme-preview step. In the known-programme+
                  known-university door, they are intentionally rendered in
                  the same focused workspace after the exact identity is
                  selected. */}
              {/* Was the CCMAS canonical name. A student searching "Computer
                  Engineering" does not need to be told the CCMAS programme is
                  "Computer Engineering" — CCMAS is the mapping substrate, not
                  a fact about their course. What they want to know is what it
                  teaches. */}
              {"matchedSubjectCount" in item ? (
                <View style={styles.matchLines}>
                  <MatchLines lines={matchLines(item, subjectExamType, Boolean(item.gradeCheck))} />
                  <GradeCheckNote item={item} />
                </View>
              ) : null}
              </View>
              <TouchableOpacity
                ref={index === firstNew?.index ? firstNewRef : undefined}
                accessibilityRole="button"
                {...(mode === "subjects" ? null : a11yToggle(active))}
                accessibilityLabel={`${mode === "subjects" ? "See this programme" : active ? "Selected" : "Select"} ${candidateDisplayName(item)}`}
                onPress={() => selectCandidate(item)}
                style={styles.selectionControl}
              >
                <Feather name={active ? "check-circle" : "circle"} size={22} color={active ? colors.textInverse : Brand.primary} />
                <Text style={[styles.selectionLabel, { color: active ? colors.textInverse : Brand.primaryDeep }]}>{mode === "subjects" ? "See this programme" : active ? "Selected" : "Select"}</Text>
              </TouchableOpacity>
            </View>
          );
        })}
        {leftToShow > 0 ? (
          <RouteButton
            label={`Show ${Math.min(PROGRAMME_STEP, leftToShow)} more`}
            accessibilityLabel={`Show ${Math.min(PROGRAMME_STEP, leftToShow)} more programmes, ${leftToShow} left`}
            onPress={() => { setFirstNew({ index: shownCount }); keepPlace({ shown: shownCount + PROGRAMME_STEP }); }}
          />
        ) : null}
      </View>

       {selected ? (
         <View style={styles.detail}>
           <View style={[styles.requirements, { backgroundColor: colors.surface.subtle, borderColor: colors.border }]}>
             <Text style={[styles.section, { color: colors.text }]}>Programme selected</Text>
             <Text style={[styles.requirementText, { color: colors.textSoft }]}>{dedicatedProgrammeAndUniversity ? "Now choose a university above. The next screen will show this university's actual programme details and requirements." : "Open the programme preview to choose a university. University names, addresses, requirements and the full learning profile belong to the next screen, not this search list."}</Text>
             {hasSubjectContext ? <Text style={[styles.requirementText, { color: colors.textSoft }]}>{subjectMatchStatus === "loading" ? "Checking your subjects..." : selectedSubjectMatch ? matchLines(selectedSubjectMatch, subjectExamType, Boolean(selectedSubjectMatch.gradeCheck)).map((line) => line.text).join(". ") : "Subject fit is not confirmed yet."}</Text> : null}
           </View>
           {!dedicatedProgrammeAndUniversity ? <TouchableOpacity
           accessibilityRole="button"
           onPress={() => exploreNav.programme(router, selected.jambProgrammeId || selected.id, {
               jambProgrammeId: selected.jambProgrammeId || selected.id,
               userType: effectiveUserType || undefined,
               guidanceTarget: guidanceTarget || undefined,
               entryPath: guidanceEntry || undefined,
               preserveHistory: isFocusedGuidance,
               focused: isFocusedGuidance,
               viewOnly: Boolean(hasSubjectContext && (subjectMatchStatus !== "real" || !selectedSubjectMatch || selectedSubjectMatch.eligibilityStatus === "utme_match_olevel_gap" || selectedSubjectMatch.eligibilityStatus === "utme_match_olevel_unparsed")),
               journeyMode: journeyMode || (isFocusedGuidance ? "programme_preview" : undefined),
               resumeStage: "programme_preview",
             })}
             style={[styles.actionBtn, { backgroundColor: Brand.primary, alignSelf: "flex-start" }]}
           >
             <Text style={styles.actionText}>See this programme</Text>
           </TouchableOpacity> : null}
         </View>
       ) : null}
       <CareerDisclaimer variant="footer" />
     </ScrollView>
   );
 }

function ModeButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      accessibilityRole="button"
      {...a11yToggle(active)}
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.modeBtn,
        {
          backgroundColor: active ? colors.accentRole.action : colors.card,
          borderColor: active ? colors.accentRole.action : colors.border,
        },
      ]}
    >
      <Text style={[styles.modeText, { color: active ? colors.textRole.inverse : colors.text }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.lg,
    flexGrow: 1,
  },
  eyebrow: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.black,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  title: {
    fontSize: FontSize.xxxl,
    fontWeight: FontWeight.black,
    lineHeight: FontSize.xxxl * 1.18,
  },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  contextChoiceGrid: { gap: Spacing.sm },
  contextChoice: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  modeBtn: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  subjectPlanCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  universityChooser: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  subjectPlanHeader: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.md },
  changeSubjectsButton: { paddingVertical: Spacing.xs, paddingHorizontal: Spacing.sm },
  subjectPlanText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  modeText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  panel: { gap: Spacing.sm },
  label: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  inputRow: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
  },
  input: { flex: 1, fontSize: FontSize.md, minWidth: 0 },
  // The same height with and without the clear button, so the list does not jump.
  resultSearch: { paddingVertical: 0 },
  resultSearchInput: { minHeight: 44 },
  clearBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  actionBtn: {
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    // 44px touch target (Find, Search, Continue, See this programme): the text
    // alone made these about 27px tall.
    minHeight: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  actionText: { color: "#FFFFFF", fontSize: FontSize.sm, fontWeight: FontWeight.black },
  hint: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  notice: { borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.md },
  noticeText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  variantNotice: { borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.md, gap: Spacing.xs },
  variantNoticeTitle: { fontSize: FontSize.sm, fontWeight: FontWeight.black },
  matchLines: { gap: 3 },
  chosenRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  results: { gap: Spacing.sm },
  lookLinks: { gap: Spacing.sm, alignItems: "flex-start", marginTop: Spacing.sm },
  card: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Spacing.md,
    gap: Spacing.md,
    flexDirection: "row",
    alignItems: "flex-start",
  },
  cardCopy: { flex: 1, gap: 3, minWidth: 0 },
  selectionControl: { alignItems: "center", justifyContent: "center", gap: 2, padding: Spacing.xs, minWidth: 70 },
  selectionLabel: { fontSize: FontSize.xs, fontWeight: FontWeight.black },
  cardTitle: { fontSize: FontSize.md, fontWeight: FontWeight.black },
  cardMeta: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.35 },
  detail: { gap: Spacing.sm },
  requirements: { borderWidth: 1, borderRadius: Radius.sm, padding: Spacing.md, gap: Spacing.xs },
  requirementLabel: { fontSize: FontSize.sm, fontWeight: FontWeight.black, marginTop: Spacing.xs },
  requirementText: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  link: { fontSize: FontSize.sm, fontWeight: FontWeight.black },
  section: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.black,
    marginTop: Spacing.md,
    textTransform: "uppercase",
  },
  infoRow: {
    borderWidth: 1,
    borderRadius: Radius.sm,
    padding: Spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  infoTitle: { fontSize: FontSize.md, fontWeight: FontWeight.black },
  score: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  chevron: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
});
