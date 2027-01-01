/**
 * CareerHomeScreen - the personalised returning-user Home (Mockup Part 7).
 *
 * Editorial magazine layout: greeting + persona context, hero "Your Route"
 * card, saved guidance paths, and quick actions. Every data-backed section
 * reads through `careerData`, which returns
 * `coming_soon` envelopes for now - rendered gracefully via <DataStateView>.
 *
 * Semantic tokens + CompassFonts (BRIEF chrome).
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  Brand,
  CompassFonts,
  webContainer,
} from "../theme";
import { useAuth } from "@/hooks/useAuth";
import { LevelUpLogo } from "../components/brand/LevelUpLogo";
import { DataStateView } from "../components/careerIntelligence";
import { StaggerReveal } from "../components/animations/StaggerReveal";
import { careerData } from "../lib/careerData";
import { isAdminAccount } from "../lib/accountType";
import { WorkspaceReturnCard } from "../components/home/WorkspaceReturnCard";
import { SchoolRequestNotice } from "../components/home/SchoolRequestNotice";
import { openedHomeBefore } from "../lib/homeVisit";
import { useSavedItemNames } from "@/lib/savedItemNames";
import { CHOICES_ON_DEVICE } from "@/lib/heldOnDevice";
import { notSavedYet } from "@/lib/personalRows";
import { useGuidanceChanged } from "@/hooks/useWaitingChanged";
import { askSavedItems, useSavedItems } from "@/lib/savedItems";
import { getStartingPoint } from "../lib/startingPoint";
import { getOnboardingDraft } from "../lib/onboardingDraft";
import { guidanceContextQuery } from "../lib/guidanceRouteContext";
import { useResponsive } from "@/hooks/useResponsive";
import type { GuidanceReportPath, SubjectProgrammeMatch } from "../lib/careerData";
import {
  error,
  locked,
  pending,
  type DataState,
  type SavedItem,
} from "../types/career";
import type { StartingPointProfile, UserType } from "../types/onboarding";
import { getGreetingName } from "../lib/displayName";
import { GlyphIcon } from "../components/icons/GlyphIcon";
import { savedItemMeta } from "./myworld/entityMeta";
import { exploreNav } from "../lib/exploreNav";
import { useSearchLauncher } from "../components/shell/searchLauncher";
import { BeforeYouChooseHomeCard } from "../components/careerIntelligence/BeforeYouChooseHomeCard";
import { COMPARE_STREAMS_HREF, resolveJsStage } from "../lib/beforeYouChoose";
import {
  resolveHomeStage,
  homeRoutesFor,
  subjectReason,
  subjectReadiness,
  subjectsEditorHref,
  undergraduateProgramme,
  undergraduateJambProgrammeId,
  groupProgrammeConnections,
  type HomeRoute,
  type HomeConnectionGroup,
} from "../lib/homeStage";
import { SubjectMatches } from "../components/home/SubjectMatches";
import { savedMatchInput } from "../lib/subjectMatches";
import { StageHome } from "../components/home/StageHome";
import { GraduateHome } from "../components/home/GraduateHome";
import { GraduateProfileEditor } from "../components/home/GraduateProfileEditor";
import { graduateConnectionsStatus, graduateProgramme, isGraduate } from "../lib/graduateHome";
import { ProfessionalHome } from "../components/home/ProfessionalHome";
import { SavePlanButton } from "../components/careerIntelligence/SavePlanSheet";
import { isProfessional, PROFESSIONAL_EMPTY_ACCOUNT_NOTE, professionalHomeStatus } from "../lib/professionalHome";
import { accountStoresProfessional, chooseAccountVersion, readProfessional, stackStorage, type StoredProfessional } from "../lib/professionalStack";
import { exploreQueryHref } from "../lib/exploreQuery";

type QuickAction = {
  title: string;
  body: string;
  icon: keyof typeof Feather.glyphMap;
  href: string;
};

const PROGRAMMES: QuickAction = {
  title: "Explore programmes",
  body: "Find programmes, universities and connected fields",
  icon: "search",
  href: "/(tabs)/explore",
};
const FIELDS: QuickAction = {
  title: "Fields and jobs",
  body: "Browse the fields and see the jobs in each one",
  icon: "map",
  href: "/(tabs)/explore/domains",
};
const SKILLS: QuickAction = {
  title: "What can I do with my skills?",
  body: "Add skills you have or want to learn and see where they could connect",
  icon: "compass",
  href: "/(tabs)/explore/skills-matcher",
};

const USER_TYPE_LABEL: Record<UserType, string> = {
  js1: "JS1 student",
  js2: "JS2 student",
  js3: "JS3 student",
  senior_secondary: "Senior secondary explorer",
  ss3_secondary: "SS3 student (final year)",
  jamb: "JAMB / UTME candidate",
  student: "Student",
  skilled_worker: "Skilled worker",
  professional: "Professional",
  graduate: "Graduate",
};

/** Human-readable, one-line-ish summary of where the user is starting from. */
function summariseStartingPoint(p: StartingPointProfile): string {
  const bits: string[] = [];
  switch (p.userType) {
    case "js1":
    case "js2":
    case "js3": {
      // Only what a JS student was asked for: their class, school and interests.
      bits.push(p.userType.toUpperCase());
      if (p.secondarySchoolName) bits.push(p.secondarySchoolName);
      break;
    }
    case "senior_secondary": {
      const cls = p.ssClass ? p.ssClass.toUpperCase() : "Senior secondary";
      bits.push(cls);
      if (p.stream) bits.push(`${p.stream} stream`);
      if (p.olevelSubjects?.length) bits.push(p.olevelSubjects.join(", "));
      break;
    }
    case "jamb": {
      const target = p.intendedProgramme ?? p.preferredSchool;
      if (target) bits.push(target);
      if (p.jambSubjects?.length) bits.push(p.jambSubjects.join(", "));
      break;
    }
    case "student": {
      if (p.programmeName ?? p.discipline)
        bits.push((p.programmeName ?? p.discipline) as string);
      if (p.schoolName) bits.push(p.schoolName);
      if (p.classification) bits.push(p.classification);
      break;
    }
    case "graduate": {
      if (p.programmeName ?? p.discipline)
        bits.push((p.programmeName ?? p.discipline) as string);
      if (p.classification) bits.push(p.classification);
      if (p.schoolName) bits.push(p.schoolName);
      break;
    }
    case "professional": {
      if (p.currentField) bits.push(p.currentField);
      if (p.yearsExperience) bits.push(`${p.yearsExperience} experience`);
      break;
    }
    case "skilled_worker": {
      if (p.trade) bits.push(p.trade);
      if (p.yearsExperience) bits.push(`${p.yearsExperience} experience`);
      break;
    }
  }
  return bits.length ? bits.join(" / ") : "Starting point chosen";
}

function nextStartingPointAction(
  p: StartingPointProfile,
  guidance: GuidanceReportPath | null,
  openGuidance: string,
): {
  label: string;
  href: string;
} {
  const homeEntryPath = "/(tabs)/home";
  // JS1-JS3 students are not at admission: no programme/university prompts here.
  const isAdmissionUser = !resolveJsStage(p) &&
    (p.userType === "jamb" || p.userType === "ss3_secondary" || p.userType === "senior_secondary");
  // A graduate's programme link comes only from their own starting profile:
  // saved guidance may belong to another journey (JAMB, undergraduate) and
  // must not attach its programme or university to the graduate's choice.
  const savedProgramme = p.userType === "graduate" ? undefined : guidance?.path.programme;
  const savedUniversity = p.userType === "graduate" ? undefined : guidance?.path.university;
  const savedResume = guidance?.path.resume;
  const resumeStage = recordText(savedResume, "stage", "resumeStage") || undefined;
  const programmeId = p.intendedJambProgrammeId
    ?? p.intendedProgrammeId
    ?? recordText(savedProgramme, "id", "programmeId", "jambProgrammeId");
  const programmeName = p.intendedProgramme
    ?? p.programmeName
    ?? recordText(savedProgramme, "name", "programmeName", "jambName");
  const hasProgramme = Boolean(programmeId || programmeName);
  const jambProgrammeId = p.intendedJambProgrammeId
    ?? recordText(savedProgramme, "jambProgrammeId", "jamb_programme_id");
  const schoolId = p.preferredSchoolId ?? recordText(savedUniversity, "id", "schoolId", "universityId");
  // The graduate programme page does not use a university, so none is carried.
  const programmeSchoolId = p.userType === "graduate" ? undefined : schoolId;

  if ((p.userType === "student" || p.userType === "graduate") && programmeId) {
    const contextQuery = guidanceContextQuery({
      programmeId,
      jambProgrammeId,
      schoolId: programmeSchoolId,
      userType: p.userType,
      entryPath: homeEntryPath,
      // A graduate has completed the programme: it is not an undergraduate
      // journey and has no university-selection stage.
      journeyMode: p.userType === "graduate" ? undefined : "undergraduate_career",
      resumeStage: p.userType === "graduate" ? undefined : resumeStage || "university_context",
      focused: true,
    });
    return {
      label: "Continue",
      href: `/(tabs)/explore/programme/${encodeURIComponent(programmeId)}?${contextQuery}`,
    };
  }

  if (isAdmissionUser && hasProgramme && schoolId && programmeId) {
    const contextQuery = guidanceContextQuery({
      programmeId,
      jambProgrammeId,
      schoolId,
      userType: p.userType,
      className: p.ssClass,
      stream: p.stream,
      entryPath: homeEntryPath,
      journeyMode: "programme_to_role",
      resumeStage: resumeStage || "university_context",
      focused: true,
    });
    return {
      label: "Continue",
      href: `/(tabs)/explore/programme/${encodeURIComponent(programmeId)}?${contextQuery}`,
    };
  }

  if (isAdmissionUser && hasProgramme) {
    const contextQuery = guidanceContextQuery({
      programmeId,
      jambProgrammeId,
      userType: p.userType,
      className: p.ssClass,
      stream: p.stream,
      entryPath: homeEntryPath,
      journeyMode: "programme_preview",
      resumeStage: resumeStage || "programme_preview",
      focused: true,
    });
    return {
      label: "Choose university",
      href: `/(tabs)/explore/admission?mode=programme&q=${encodeURIComponent(programmeName || programmeId || "")}&${contextQuery}`,
    };
  }

  const subjects = p.userType === "senior_secondary"
    ? p.olevelSubjects
    : p.jambSubjects?.length ? p.jambSubjects : p.olevelSubjects;
  const subjectExamType = p.userType === "senior_secondary" || !p.jambSubjects?.length ? "olevel" : "utme";
  if (isAdmissionUser && subjects?.length) {
    const subjectParam = subjectExamType === "olevel" ? "olevel_subjects" : "subjects";
    const contextQuery = guidanceContextQuery({
      userType: p.userType,
      className: p.ssClass,
      stream: p.stream,
      entryPath: homeEntryPath,
      journeyMode: "guided_subject_discovery",
      resumeStage: resumeStage || "subjects",
      focused: true,
    });
    return {
      label: "Continue",
      href: `/(tabs)/explore/admission?mode=subjects&journey=guided_subject_discovery&${subjectParam}=${encodeURIComponent(subjects.join(","))}&exam_type=${subjectExamType}&${contextQuery}`,
    };
  }

  const savedRole = guidance?.path.roles?.[0];
  const savedDomain = guidance?.path.domains?.[0];
  const roleId = recordText(savedRole, "key", "id", "roleKey");
  const domainId = recordText(savedDomain, "id", "domainId", "domainKey");
  if (roleId) {
    const query = guidanceContextQuery({ entryPath: homeEntryPath, focused: true });
    return { label: openGuidance, href: `/(tabs)/explore/role/${encodeURIComponent(roleId)}?${query}` };
  }
  if (domainId) {
    const query = guidanceContextQuery({ entryPath: homeEntryPath, focused: true });
    return { label: openGuidance, href: `/(tabs)/explore/domain/${encodeURIComponent(domainId)}?${query}` };
  }

  return {
    label: "Explore career intelligence",
    href: "/(tabs)/explore",
  };
}

function recordText(record: Record<string, unknown> | undefined, ...keys: string[]) {
  if (!record) return "";
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }

  return "";
}

export default function CareerHomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { user } = useAuth();
  const { isMobile } = useResponsive();
  const openSearch = useSearchLauncher();
  const isGuest = user?.auth_provider === "guest";
  // Someone who works in an organisation can open student pages, but has no
  // starting point here and is never offered the student setup.
  const isAdmin = isAdminAccount(user?.account_type as never);
  const name = getGreetingName(user);
  // Whose visit it is, so that one person's return is never said to another.
  const [backAgain, setBackAgain] = useState<string | null>(null);
  const isBack = Boolean(user?.id) && backAgain === user?.id;
  useEffect(() => {
    if (!user?.id || isGuest) return undefined;
    let active = true;
    const id = user.id;
    void openedHomeBefore(id).then((before) => { if (active && before) setBackAgain(id); });
    return () => { active = false; };
  }, [isGuest, user?.id]);

  const [starting, setStarting] = useState<StartingPointProfile | null>(null);
  const [startingLoaded, setStartingLoaded] = useState(false);
  // The saved/server profile only. `starting` can briefly hold an unsaved
  // onboarding draft, which must not decide a minor's stage-specific Home.
  const [savedStarting, setSavedStarting] = useState<StartingPointProfile | null>(null);
  const [editingGraduate, setEditingGraduate] = useState(false);
  const [connections, setConnections] = useState<HomeConnectionGroup[]>([]);
  const [connectionsRetry, setConnectionsRetry] = useState(0);
  const [connectionsFetch, setConnectionsFetch] = useState<"idle" | "loading" | "loaded" | "unavailable">("idle");
  const [guidance, setGuidance] = useState<DataState<GuidanceReportPath | null>>(() =>
    pending<GuidanceReportPath | null>("Loading your saved guidance…"),
  );
  const savedList = useSavedItems(!isGuest);
  const saved = isGuest
    ? locked<SavedItem[]>("Create an account to save programmes, fields and jobs.")
    : savedList ?? pending<SavedItem[]>("Loading your saved paths…");
  const realGuidance = guidance.status === "real" ? guidance.data : null;
  // Until the account has these choices, nothing here calls them saved.
  const guidanceWaits = guidance.meta?.verification === "pending";
  const openGuidance = guidanceWaits ? "Open your guidance" : "Open saved guidance";
  const guidanceUserType = recordText(realGuidance?.path.academicContext, "userType") as UserType | "";
  const resumeProfile = starting ?? (realGuidance ? {
    userType: guidanceUserType || "student",
    ssClass: recordText(realGuidance.path.academicContext, "class") as StartingPointProfile["ssClass"],
    stream: recordText(realGuidance.path.academicContext, "stream") as StartingPointProfile["stream"],
  } : null);
  const nextAction = resumeProfile ? nextStartingPointAction(resumeProfile, realGuidance, openGuidance) : null;

  const newest = useRef(0);
  const readGuidance = useCallback(() => {
    const mine = ++newest.current;
    const show = (state: DataState<GuidanceReportPath | null>) => { if (mine === newest.current) setGuidance(state); };
    void careerData.getGuidancePath({ onLate: show }).then(show)
      .catch(() => show(error("Saved guidance could not be loaded. Try again.")));
  }, []);
  useGuidanceChanged(useCallback(() => {
    if (isGuest) return;
    void askSavedItems();
    readGuidance();
  }, [isGuest, readGuidance]));

  const loadCareerHome = useCallback(() => {
    setStartingLoaded(false);
    setEditingGraduate(false);
    // Never carry the previous user's saved profile across a reload or user switch.
    setSavedStarting(null);
    let active = true;
    if (isGuest) {
      // Guest mode is a preview, not a personal workspace. Do not make the
      // home screen wait for account-owned endpoints or present their failure
      // envelopes as if the guest had saved data.
      setStarting(null);
      setSavedStarting(null);
      setStartingLoaded(true);
      newest.current += 1;
      setGuidance(locked<GuidanceReportPath | null>("Create an account to save and resume guidance."));
      return () => {
        active = false;
      };
    }
    if (isAdmin) setStarting(null);
    // Start every Home request together, but reveal the starting point as soon
    // as its own endpoint responds. A slow onboarding-draft or saved-guidance
    // request must not hold the first orientation card hostage.
    const startingPromise = isAdmin ? Promise.resolve(null) : getStartingPoint(user?.id);
    const draftPromise = isAdmin ? Promise.resolve(null) : getOnboardingDraft(user?.id);
    let startingResolved = false;
    void startingPromise.then((sp) => {
      startingResolved = true;
      if (!active) return;
      setStarting(sp ?? null);
      setSavedStarting(sp ?? null);
      setStartingLoaded(true);
    }).catch(() => {
      startingResolved = true;
      if (!active) return;
      setSavedStarting(null);
      setStartingLoaded(true);
    });
    void draftPromise.then((draft) => {
      if (!active || startingResolved) return;
      const draftProfile = draft?.studentProfile && draft.choice !== "educator"
        ? {
            ...(draft.studentProfile as StartingPointProfile),
            userType: (draft.studentProfile.userType ?? draft.choice ?? "student") as UserType,
          }
        : null;
      if (draftProfile) setStarting(draftProfile);
    }).catch(() => undefined);
    void askSavedItems();
    readGuidance();
    return () => {
      active = false;
    };
  }, [isAdmin, isGuest, readGuidance, user?.id]);

  useEffect(() => loadCareerHome(), [loadCareerHome]);

  const savedNameOf = useSavedItemNames(saved.data ?? []);
  const openSaved = (it: SavedItem) => {
    if (it.entityType === "programme") exploreNav.programme(router, it.entityId);
    else if (it.entityType === "role" || it.entityType === "domain")
      router.push(`/(tabs)/explore/${it.entityType}/${encodeURIComponent(it.entityId)}?focus=guidance` as never);
    // My World opens every other kind.
    else router.push("/(tabs)/myworld");
  };
  const earlySecondary = starting?.userType === "senior_secondary" &&
    (starting.ssClass === "ss1" || starting.ssClass === "ss2");
  const activeProgrammes = realGuidance?.path.programmes?.length
    ? realGuidance.path.programmes
    : realGuidance?.path.programme
      ? [realGuidance.path.programme]
      : [];
  const activeProgrammeNames = activeProgrammes
    .map((programme) => recordText(programme, "name", "programmeName", "jambName"))
    .filter(Boolean);
  const activeUniversityName = recordText(realGuidance?.path.university, "name", "universityName", "schoolName");
  const activeUniversityAddress = recordText(realGuidance?.path.university, "address", "schoolAddress", "location");
  const activeDomainNames = (realGuidance?.path.domains ?? [])
    .map((domain) => recordText(domain, "name", "domainName", "label"))
    .filter(Boolean);
  const activeSubgroupNames = (realGuidance?.path.subgroups ?? [])
    .map((subgroup) => recordText(subgroup, "name", "subgroupName", "label"))
    .filter(Boolean);
  const activeRoleNames = (realGuidance?.path.roles ?? [])
    .map((role) => recordText(role, "name", "roleName", "label"))
    .filter(Boolean);
  const activeSubjects = [
    ...(realGuidance?.path.subjects?.olevel ?? []),
    ...(realGuidance?.path.subjects?.utme ?? []),
  ];
  // Stage-aware Home: only for a signed-in student with a recognised stage.
  // Guests and profiles without a stage keep the original starting-point card.
  const stage = !isGuest && startingLoaded ? resolveHomeStage(starting) : null;
  const jsStage = !isGuest && startingLoaded ? resolveJsStage(savedStarting) : null;
  const stageProgrammeHref =
    stage?.key === "undergraduate" &&
    nextAction?.href.startsWith("/(tabs)/explore/programme/")
      ? nextAction.href
      : null;
  // The programme's existing domain links, grouped Direct / Functional /
  // Adjacent. Only for an undergraduate with an explicit JAMB programme id; if
  // the links are unavailable the block simply stays hidden.
  const graduate = !isGuest && startingLoaded && isGraduate(starting);
  const professional = !isGuest && startingLoaded && isProfessional(starting);
  // Read from this device; getStartingPoint has already applied the account's copy.
  const [proStored, setProStored] = useState<{ loaded: boolean; value: StoredProfessional | null }>({ loaded: false, value: null });
  useEffect(() => {
    if (!professional) {
      setProStored({ loaded: false, value: null });
      return;
    }
    let live = true;
    void readProfessional(user?.id).then((value) => {
      if (live) setProStored({ loaded: true, value });
    });
    return () => {
      live = false;
    };
  }, [professional, user?.id]);
  const proStorage = stackStorage(user?.id, proStored.value);
  const graduateHref =
    graduate && nextAction?.href.startsWith("/(tabs)/explore/programme/")
      ? nextAction.href
      : null;
  // Graduates never fall back to saved guidance for the programme identity.
  const undergraduateJambId = graduate
    ? undergraduateJambProgrammeId(starting)
    : stage?.key === "undergraduate"
      ? undergraduateJambProgrammeId(
          starting,
          recordText(realGuidance?.path.programme, "jambProgrammeId", "jamb_programme_id"),
        )
      : null;
  useEffect(() => {
    if (!undergraduateJambId) {
      setConnections([]);
      setConnectionsFetch("idle");
      return;
    }
    let active = true;
    setConnectionsFetch("loading");
    careerData
      .getJambProgrammeDomains(undergraduateJambId)
      .then((state) => {
        if (!active) return;
        const real = state.status === "real" && state.data;
        setConnections(real ? groupProgrammeConnections(state.data!.domains) : []);
        setConnectionsFetch(real ? "loaded" : "unavailable");
      })
      .catch(() => {
        if (!active) return;
        setConnections([]);
        setConnectionsFetch("unavailable");
      });
    return () => {
      active = false;
    };
  }, [undergraduateJambId, connectionsRetry]);
  const openStageDomain = (domainId: string, matchType: string) =>
    exploreNav.domain(
      router,
      domainId,
      {
        jambProgrammeId: undergraduateJambId ?? undefined,
        userType: starting?.userType,
        entryPath: "/(tabs)/home",
      },
      matchType,
    );
  const matchInput = stage && stage.key !== "undergraduate" ? savedMatchInput(starting) : null;
  const openMatch = (item: SubjectProgrammeMatch) => {
    const id = item.jambProgrammeId || item.id;
    exploreNav.programme(router, id, {
      jambProgrammeId: id,
      userType: starting?.userType,
      className: starting?.ssClass,
      stream: starting?.stream,
      entryPath: "/(tabs)/home",
      resumeStage: "programme_preview",
      subjectMatchOlevel: matchInput?.olevelSubjects,
      subjectMatchUtme: matchInput?.examType === "olevel" ? undefined : matchInput?.subjects,
      subjectMatchBasis: item.matchBasis,
    });
  };
  const openStageRoute = (route: HomeRoute) =>
    exploreNav.admissionHub(router, route.mode, null, route.options);
  // The cards above are the way on for everyone whose starting point is known;
  // repeating the menu under them would only add doors to the same places.
  const ownCards = Boolean(stage || jsStage || graduate || professional);
  const savedRows = saved.status === "real" ? saved.data ?? [] : [];
  // Browsing every field, and adding skills, need an account: a guest gets the door that opens.
  // Nothing saved is not news, and a guest is told about saving at the top.
  const showSaved = !isGuest && (savedRows.length > 0 || saved.status === "error");

  // A graduate only sees saved guidance that was itself saved as a graduate;
  // O-level/UTME subjects and programmes from another journey are omitted.
  const guidanceBelongsToViewer =
    (!graduate || guidanceUserType === "graduate") && (!professional || guidanceUserType === "professional");
  const contextCardEl = (
      realGuidance && guidanceBelongsToViewer && (
        activeProgrammeNames.length || activeUniversityName || activeDomainNames.length ||
        activeSubgroupNames.length || activeRoleNames.length || activeSubjects.length ||
        realGuidance.path.resume?.status === "in_progress"
      ) ? (
        <View style={[styles.contextCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.contextTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
            {stage
              ? "Continue where you left off"
              : realGuidance.path.resume?.status === "in_progress" ? "Guidance in progress" : guidanceWaits ? "Your guidance" : "Your saved guidance"}
          </Text>
          {activeProgrammeNames.length ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Programme{activeProgrammeNames.length > 1 ? "s" : ""}: {activeProgrammeNames.join(", ")}
            </Text>
          ) : null}
          {activeUniversityName ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              University: {activeUniversityName}{activeUniversityAddress ? ` · ${activeUniversityAddress}` : ""}
            </Text>
          ) : null}
          {activeSubjects.length ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Subjects: {activeSubjects.join(", ")}
            </Text>
          ) : null}
          {activeDomainNames.length ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Fields: {activeDomainNames.join(", ")}
            </Text>
          ) : null}
          {activeSubgroupNames.length ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Specialisations: {activeSubgroupNames.join(", ")}
            </Text>
          ) : null}
          {activeRoleNames.length ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
              Jobs: {activeRoleNames.join(", ")}
            </Text>
          ) : null}
          {guidanceWaits || realGuidance.path.resume?.status === "in_progress" ? (
            <Text style={[styles.contextMeta, { color: colors.textRole.muted }, CompassFonts.body]}>
              {guidanceWaits ? CHOICES_ON_DEVICE : "Your unfinished choices are saved. Continue from the last completed step."}
            </Text>
          ) : null}
          <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} onPress={() => nextAction && router.push(nextAction.href as any)}>
            <Text style={[styles.cardLinkText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
              {earlySecondary ? "Continue" : openGuidance}
            </Text>
          </TouchableOpacity>
        </View>
      ) : null
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <LevelUpLogo size={48} />
        <View style={{ flex: 1 }}>
          {name ? (
            <>
              <Text style={[styles.hi, { color: colors.textRole.muted }, CompassFonts.body]}>
                {isBack ? "Welcome back," : "Welcome,"}
              </Text>
              <Text style={[styles.brand, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
                {name}
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.hi, { color: colors.textRole.muted }, CompassFonts.body]}>
                Welcome to
              </Text>
              <Text style={[styles.brand, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
                {Brand.name}
              </Text>
            </>
          )}
        </View>
      </View>

      {isGuest ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: colors.accentRole.action + "0D",
              borderColor: colors.accentRole.action + "30",
            },
          ]}
        >
          <Text style={[styles.bannerText, { color: colors.accentRole.action }, CompassFonts.bodyMedium]}>
            You&apos;re browsing as a guest. Create an account to save matches and
            notes.
          </Text>
        </View>
      ) : null}

      {isGuest ? null : <WorkspaceReturnCard key={user?.id} />}

      {isGuest || isAdmin || !user?.id ? null : <SchoolRequestNotice key={user.id} userId={user.id} />}

      {jsStage ? (
        <BeforeYouChooseHomeCard
          stage={jsStage}
          userId={user?.id}
          onOpen={() => router.push("/(tabs)/explore" as never)}
          onCompareStreams={() => router.push(COMPARE_STREAMS_HREF as never)}
          onCheckProgramme={() => exploreNav.admissionHub(router, "programme", null, { entry: "programme_search" })}
        />
      ) : null}

      {professional && starting ? (
        <>
          <ProfessionalHome
            status={professionalHomeStatus({
              loaded: proStored.loaded,
              stack: proStored.value?.stack ?? null,
              goal: proStored.value?.goal,
            })}
            stack={proStored.value?.stack ?? null}
            goal={proStored.value?.goal}
            storageNote={proStorage.note}
            emptyNote={accountStoresProfessional(user?.id) ? PROFESSIONAL_EMPTY_ACCOUNT_NOTE : undefined}
            onUseAccountVersion={
              proStorage.differs
                ? () => void chooseAccountVersion(user?.id).then((value) => setProStored({ loaded: true, value }))
                : undefined
            }
            onEditStack={() => router.push("/(auth)/onboarding?restart=1" as never)}
            // Without a job to look up, Explore would open on its front page: ask for one in search.
            onSearchRoles={(query) => query
              ? router.push(exploreQueryHref("/(tabs)/explore", { text: query, scope: "roles" }) as never)
              : openSearch("", "roles")}
            onBrowseFields={() => exploreNav.domains(router)}
            onOpenSkillsMatcher={() => exploreNav.skillsMatcher(router)}
            savePlan={<SavePlanButton target={null} />}
          />
          {contextCardEl}
        </>
      ) : graduate && starting ? (
        <>
          <GraduateHome
            programme={graduateProgramme(starting)}
            programmeHref={graduateHref}
            connections={connections}
            connectionsStatus={graduateConnectionsStatus({
              programme: graduateProgramme(starting).programme,
              jambProgrammeId: undergraduateJambId,
              fetch: connectionsFetch,
              groupCount: connections.length,
            })}
            onOpenProgramme={() => graduateHref && router.push(graduateHref as never)}
            onEdit={() => {
              // Only a saved graduate profile can be edited in place; a draft
              // that is not saved yet continues through onboarding.
              if (savedStarting && isGraduate(savedStarting)) setEditingGraduate(true);
              else router.push("/(auth)/onboarding?restart=1");
            }}
            editing={editingGraduate}
            editor={
              savedStarting && isGraduate(savedStarting) ? (
                <GraduateProfileEditor
                  saved={savedStarting}
                  userId={user?.id}
                  onSaved={(profile) => {
                    setStarting(profile);
                    setSavedStarting(profile);
                    setEditingGraduate(false);
                  }}
                  onCancel={() => setEditingGraduate(false)}
                />
              ) : null
            }
            onRetryConnections={() => setConnectionsRetry((n) => n + 1)}
            onOpenDomain={openStageDomain}
            onOpenSkillsMatcher={() => exploreNav.skillsMatcher(router)}
          />
          {contextCardEl}
        </>
      ) : stage && starting ? (
        <>
          <StageHome
            stage={stage}
            routes={homeRoutesFor(stage.key, starting)}
            subjectReason={subjectReason(starting)}
            subjectReadiness={subjectReadiness(starting)}
            onAddSubjects={() => router.push(subjectsEditorHref(starting) as never)}
            programme={stage.key === "undergraduate" ? undergraduateProgramme(starting) : undefined}
            programmeHref={stageProgrammeHref}
            onOpenRoute={openStageRoute}
            onOpenProgramme={() => stageProgrammeHref && router.push(stageProgrammeHref as never)}
            onEditStage={() => router.push("/(auth)/onboarding?restart=1")}
            connections={stage.key === "undergraduate" ? connections : undefined}
            onOpenDomain={openStageDomain}
            matches={matchInput ? (
              <SubjectMatches
                input={matchInput}
                onOpen={openMatch}
                onSeeAll={() => exploreNav.admissionHub(router, "subjects", null, {
                  entry: "subject_match", userType: starting.userType, className: starting.ssClass, stream: starting.stream, examType: matchInput.examType, results: true,
                })}
                onChange={() => router.push(subjectsEditorHref(starting) as never)}
                onSearch={() => exploreNav.admissionHub(router, "programme", null, { entry: "programme_search", userType: starting.userType })}
              />
            ) : undefined}
          />
          {contextCardEl}
        </>
      ) : (
        <>
      {contextCardEl}

      {/* Your starting point */}
      {isAdmin ? null : (
      <>
      <Text style={[styles.section, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
        {isGuest ? "Build your starting point" : "Your starting point"}
      </Text>
      {!startingLoaded ? (
        <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <ActivityIndicator color={colors.accentRole.action} />
          <Text style={[styles.cardMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
            Loading your starting point…
          </Text>
        </View>
      ) : starting ? (
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
          ]}
        >
          <Text style={[styles.cardEyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            {USER_TYPE_LABEL[starting.userType]}
          </Text>
          <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
            {summariseStartingPoint(starting)}
          </Text>
          {starting.regions?.length || starting.workTypes?.length ? (
            <Text style={[styles.cardMeta, { color: colors.textRole.muted }, CompassFonts.body]}>
              {[
                starting.regions?.length
                  ? starting.regions.join(", ")
                  : undefined,
                starting.workTypes?.length
                  ? starting.workTypes.join(", ")
                  : undefined,
              ]
                .filter(Boolean)
                .join(" / ")}
            </Text>
          ) : null}
          <View style={styles.cardActions}>
            {/* Their own card above already opens Explore. */}
            {jsStage ? null : <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              style={styles.cardLink}
              onPress={() => nextAction ? router.push(nextAction.href as any) : router.push("/(tabs)/explore")}
            >
              <Text style={[styles.cardLinkText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
                {nextAction?.label ?? "Explore career intelligence"}
              </Text>
            </TouchableOpacity>}
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.7}
              style={styles.cardLink}
              onPress={() => router.push(isGuest ? "/(auth)/signup" : "/(auth)/onboarding?restart=1")}
            >
              <Text style={[styles.cardLinkText, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
                {isGuest ? "Create account to start →" : "Update"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          activeOpacity={0.85}
          onPress={() => router.push(isGuest ? "/(auth)/signup" : "/(auth)/onboarding?restart=1")}
          style={[
            styles.card,
            { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
          ]}
        >
          <View style={[styles.tileIconBox, { backgroundColor: colors.accentRole.action + "12" }]}>
            <Feather name="flag" size={20} color={colors.accentRole.action} />
          </View>
          <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
            {isGuest ? "Create an account to personalise LevelUp" : "Tell us where you're starting from"}
          </Text>
          <Text style={[styles.cardMeta, { color: colors.textRole.secondary }, CompassFonts.body]}>
            {isGuest
              ? "Guest mode can browse Explore. An account lets us save your matches, notes and starting point."
              : "Complete a quick onboarding so we can tailor programmes, subjects and guidance to you."}
          </Text>
          <Text style={[styles.cardLinkText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
            {isGuest ? "Create account to start →" : "Start onboarding"}
          </Text>
        </TouchableOpacity>
      )}
      </>
      )}
        </>
      )}

      {ownCards || !startingLoaded ? null : (
      <>
      <Text style={[styles.section, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
        Look around
      </Text>
      <View testID="look-around" style={[styles.grid, isMobile ? styles.gridMobile : styles.gridWide]}>
        {(isGuest ? [PROGRAMMES] : [PROGRAMMES, FIELDS, SKILLS]).map((q, i) => (
          <StaggerReveal key={q.title} index={i} style={styles.tileReveal}>
            <TouchableOpacity
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() => router.push(q.href as never)}
              style={[
                styles.tile,
                isMobile ? styles.tileMobile : null,
                { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
              ]}
            >
              <View style={isMobile ? null : styles.tileHeader}>
                <View style={[styles.tileIconBox, { backgroundColor: colors.accentRole.action + "12" }]}>
                  <Feather name={q.icon} size={20} color={colors.accentRole.action} />
                </View>
                {isMobile ? null : <Feather name="arrow-up-right" size={17} color={colors.textRole.muted} />}
              </View>
              <View style={isMobile ? styles.tileCopy : null}>
                <Text style={[styles.tileTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{q.title}</Text>
                <Text style={[styles.tileBody, { color: colors.textRole.muted }, CompassFonts.body]}>
                  {q.body}
                </Text>
              </View>
              {isMobile ? <Feather name="arrow-up-right" size={17} color={colors.textRole.muted} /> : null}
            </TouchableOpacity>
          </StaggerReveal>
        ))}
      </View>

      </>
      )}

      {showSaved ? (
      <>
      {/* Your saved paths */}
      <Text style={[styles.section, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>
        In My World
      </Text>
      <DataStateView
        state={saved}
        onRetry={loadCareerHome}
      >
        {(rows) => (
          <View style={styles.list}>
            {rows.map((it, i) => (
              <StaggerReveal key={it.id} index={i}>
                <TouchableOpacity
                  accessibilityRole="button"
                  activeOpacity={0.82}
                  onPress={() => openSaved(it)}
                  style={[
                    styles.row,
                    { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
                  ]}
                >
                  <GlyphIcon glyph={savedItemMeta(it.entityType).icon} size={20} color={colors.textRole.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.rowTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}
                      numberOfLines={1}
                    >
                      {savedNameOf(it)}
                    </Text>
                    <Text
                      style={[styles.rowMeta, { color: colors.textRole.muted }, CompassFonts.body]}
                      numberOfLines={1}
                    >
                      {[savedItemMeta(it.entityType).label, notSavedYet(it)].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                </TouchableOpacity>
              </StaggerReveal>
            ))}
          </View>
        )}
      </DataStateView>
      </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    flexGrow: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  hi: { fontSize: FontSize.md },
  brand: { fontSize: FontSize.xxl },
  banner: { borderRadius: Radius.md, padding: Spacing.md, borderWidth: 1 },
  bannerText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
  },
  section: {
    fontSize: FontSize.md,
    letterSpacing: 0.5,
    marginTop: Spacing.sm,
    textTransform: "uppercase",
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: 4,
  },
  cardEyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  cardTitle: { fontSize: FontSize.lg },
  cardMeta: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
    marginTop: 2,
  },
  contextCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  contextTitle: { fontSize: FontSize.md },
  contextMeta: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45 },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  cardLink: {
    minHeight: 44,
    minWidth: 44,
    maxWidth: "100%",
    justifyContent: "center",
    marginTop: Spacing.xs,
  },
  cardLinkText: {
    fontSize: FontSize.md,
    marginTop: Spacing.xs,
  },
  list: { gap: Spacing.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: 1,
    minHeight: 44,
  },
  rowIcon: { fontSize: 22 },
  rowTitle: { fontSize: FontSize.md },
  rowMeta: { fontSize: FontSize.md, marginTop: 2 },
  linkRow: {
    minHeight: 44,
    justifyContent: "center",
  },
  linkText: { fontSize: FontSize.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  gridWide: { flexWrap: "nowrap" },
  gridMobile: { flexDirection: "column", flexWrap: "nowrap" },
  tileReveal: { flex: 1, minWidth: 0 },
  tile: {
    width: "100%",
    minHeight: 142,
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  // The tiles stack on a phone: one short row each.
  tileMobile: { flexDirection: "row", alignItems: "center", gap: Spacing.md, minHeight: 44 },
  tileCopy: { flex: 1, minWidth: 0 },
  tileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tileIconBox: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  tileTitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.3,
  },
  tileBody: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45 },
});

