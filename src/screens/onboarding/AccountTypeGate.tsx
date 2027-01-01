/**
 * AccountTypeGate - "Who are you?", the first question of setup.
 *
 * Four choices and a link for people who work at a school. A choice opens the
 * next step at once; only "Secondary school" and "University or graduate" ask
 * one thing more. Student personas drop into OnboardingFlow's setup step,
 * educators get the institutional EducatorOnboarding flow.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { useLocalSearchParams } from "expo-router";
import { useResponsive } from "@/hooks/useResponsive";
import { OnboardingBackGuard } from "@/components/onboarding/OnboardingBackGuard";
import { SifterButton } from "@/components/ui";
import { SpacePressable, onboardingFocusScope } from "@/components/onboarding/a11y";
import { SavedAnswersProvider } from "@/components/onboarding/SavedAnswersNotice";
import OnboardingFlow, { onboardingDraftChoiceKey } from "@/screens/OnboardingFlow";
import EducatorOnboarding from "@/screens/admin/EducatorOnboarding";
import type { StartingPointProfile, UserType } from "@/types/onboarding";
import { useAuth } from "@/hooks/useAuth";
import {
  clearOnboardingDraft,
  getOnboardingDraft,
  saveOnboardingDraft,
} from "@/lib/onboardingDraft";
import { WorkspaceReturnButton } from "@/components/home/WorkspaceReturnCard";
import { isAdminAccount, type AccountType } from "@/lib/accountType";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { readProfessional, stackReplaceNotice } from "@/lib/professionalStack";
import { checkProfessionalAccount } from "@/lib/professionalAccount";
import { savedPlansNotice, type PlansNotice } from "@/lib/plansNotice";
import {
  SAVED_DEVICE_NOTE,
  SAVED_FILLED_NOTE,
  SAVED_GRADES_NOTE,
  SAVED_UNREADABLE_NOTE,
  changeNotes,
  claimedNote,
  loadSavedAnswers,
  prefill,
  type SavedAnswers,
} from "@/lib/savedAnswers";
import { featureFlags } from "@/lib/featureFlags";
import { STAGE_CARD_COPY, STAGE_COPY } from "@/lib/beforeYouChoose";
import { JS_USER_TYPES, isJsUserType, type JsUserType } from "@/lib/juniorSecondary";

type Choice =
  | JsUserType
  | "ss1_secondary"
  | "ss2_secondary"
  | "ss3_secondary"
  | "jamb"
  | "student"
  | "graduate"
  | "professional"
  | "educator";

type Persona = {
  type: Choice;
  icon: keyof typeof Feather.glyphMap;
  title: string;
  subtitle: string;
  userType?: UserType;
  preset?: Partial<StartingPointProfile>;
};

/**
 * JS1-JS3 cards. Their one-line copy lives beside the stage copy in
 * beforeYouChoose.ts (and is covered by its language guard), so the chooser
 * promises nothing. They are offered only while featureFlags.jsUserTypes is on.
 */
const JS_PERSONAS: Persona[] = JS_USER_TYPES.map((stage) => ({
  type: stage,
  icon: "compass",
  title: STAGE_COPY[stage].label,
  subtitle: STAGE_CARD_COPY[stage],
  userType: stage,
  preset: { userType: stage },
}));

const BASE_PERSONAS: Persona[] = [
  {
    type: "ss1_secondary",
    icon: "map",
    title: "SS1",
    subtitle: "See where your subjects can lead",
    userType: "senior_secondary",
    preset: { userType: "senior_secondary", ssClass: "ss1" },
  },
  {
    type: "ss2_secondary",
    icon: "map",
    title: "SS2",
    subtitle: "Find programmes that fit your subjects",
    userType: "senior_secondary",
    preset: { userType: "senior_secondary", ssClass: "ss2" },
  },
  {
    type: "ss3_secondary",
    icon: "book",
    title: "SS3",
    subtitle: "Check what you need for admission",
    userType: "ss3_secondary",
    preset: { userType: "ss3_secondary", ssClass: "ss3" },
  },
  {
    type: "jamb",
    icon: "book-open",
    title: "Preparing for JAMB",
    subtitle: "I have left school, or I am writing UTME",
    userType: "jamb",
    preset: { userType: "jamb" },
  },
  {
    type: "student",
    icon: "users",
    title: "I am at university now",
    subtitle: "See where your programme can take you",
    userType: "student",
    preset: { userType: "student", institutionType: "university" },
  },
  {
    type: "graduate",
    icon: "award",
    title: "I have graduated",
    subtitle: "See where your programme or your skills can take you",
    userType: "graduate",
    preset: { userType: "graduate" },
  },
  {
    type: "professional",
    icon: "briefcase",
    title: "Working",
    subtitle: "Grow in my job, or move to another",
    userType: "professional",
    preset: { userType: "professional" },
  },
  {
    type: "educator",
    icon: "home",
    title: "I work at a school or institution",
    subtitle: "",
  },
];

type Group = "secondary" | "university";

/** The two choices that need one more answer. */
const GROUPS: Record<Group, { title: string; subtitle: string; icon: Persona["icon"]; question: string; has: (type: Choice) => boolean }> = {
  secondary: {
    title: "Secondary school",
    subtitle: "I am a student in JS or SS",
    icon: "book",
    question: "Which class are you in?",
    has: (type) => isJsUserType(type) || type.endsWith("_secondary"),
  },
  university: {
    title: "University or graduate",
    subtitle: "I am studying, or I have finished",
    icon: "award",
    question: "Are you still studying?",
    has: (type) => type === "student" || type === "graduate",
  },
};
const groupOf = (type: Choice | null): Group | null =>
  !type ? null : GROUPS.secondary.has(type) ? "secondary" : GROUPS.university.has(type) ? "university" : null;

/** The cards on offer. Read at call time so the flag is honoured, not frozen at import. */
function availablePersonas(): Persona[] {
  return featureFlags.jsUserTypes ? [...JS_PERSONAS, ...BASE_PERSONAS] : BASE_PERSONAS;
}

/**
 * Chooser key of a saved draft, or null when it cannot be resumed.
 * Current drafts store the chooser key directly. Drafts saved before the fix
 * stored "senior_secondary" for SS1/SS2; those resolve through the profile's
 * ssClass and are ignored (not guessed) when it is missing.
 */
function resolveDraftChoice(
  draft: { choice?: string; studentProfile?: Partial<StartingPointProfile> } | null | undefined,
): Choice | null {
  if (!draft?.choice) return null;
  const allowed = new Set<Choice>(availablePersonas().map((p) => p.type));
  if (allowed.has(draft.choice as Choice)) return draft.choice as Choice;
  if (draft.choice === "senior_secondary") {
    const key = onboardingDraftChoiceKey(draft.studentProfile, "senior_secondary");
    return key && allowed.has(key as Choice) ? (key as Choice) : null;
  }
  return null;
}

export const ADMIN_NO_STARTING_POINT_TITLE = "Starting points are for students";
export const ADMIN_NO_STARTING_POINT =
  "This account belongs to an organisation workspace, so it cannot have a starting point. To use LevelUp as a student, create a separate account with another email address.";
/** The gate is the only way into the organisation flow, so this page keeps it. */
export const ANOTHER_ORGANISATION_LABEL = "Join or set up another organisation";

/** True when an opened form holds more than the choice of starting point. */
function prefillShown(profile: Partial<StartingPointProfile> | null): boolean {
  return Object.keys(profile ?? {}).some(
    (key) => !["userType", "ssClass", "institutionType", "subjectsReviewed"].includes(key),
  );
}

export default function AccountTypeGate() {
  const PERSONAS = availablePersonas();
  const { colors } = useTheme();
  const resp = useResponsive();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ restart?: string; claim?: string | string[] }>();
  const [choice, setChoice] = useState<Choice | null>(null);
  /** The choice whose second question is on screen. */
  const [group, setGroup] = useState<Group | null>(null);
  // A saved professional stack is removed when another type is saved: say so.
  const [replaceNotice, setReplaceNotice] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const show = () =>
      readProfessional(user?.id).then((s) => {
        if (live) setReplaceNotice(stackReplaceNotice(user?.id, s));
      });
    // This device first, then the account (it may hold a stack this device lacks).
    void show()
      .then(() => checkProfessionalAccount(user?.id))
      .then(show);
    return () => {
      live = false;
    };
  }, [user?.id]);
  // Saved plans are kept when the type changes: say so (only with the plans flag on).
  const [plansNotice, setPlansNotice] = useState<PlansNotice | null>(null);
  useEffect(() => {
    let live = true;
    setPlansNotice(null);
    void savedPlansNotice(user?.id).then((notice) => {
      if (live) setPlansNotice(notice);
    });
    return () => {
      live = false;
    };
  }, [user?.id]);
  // What this user saved before, so a form opens filled in. Null while it is read.
  const [saved, setSaved] = useState<SavedAnswers | null>(null);
  const savedRef = useRef<{ userId?: string; answers: SavedAnswers | null; reading: Promise<unknown> }>({ answers: null, reading: Promise.resolve() });
  const [opening, setOpening] = useState(false);
  const [flowChoice, setFlowChoice] = useState<Choice | null>(null);
  const [selectedProfile, setSelectedProfile] =
    useState<Partial<StartingPointProfile> | null>(null);

  // Someone with a place in an organisation cannot have a student starting
  // point: the server refuses it, but only after the whole form was filled in.
  // An administrator who has left their organisation may choose one.
  const isAdministrator =
    flowChoice !== "educator" &&
    user?.onboarding_completed === true &&
    isAdminAccount(user.account_type as AccountType | undefined);
  const [withoutSeat, setWithoutSeat] = useState<string | null>(null);
  useEffect(() => {
    if (!isAdministrator || !user?.id) return undefined;
    const id = user.id;
    let live = true;
    getEducatorProfile(id).then(
      (seat) => { if (live) setWithoutSeat(seat ? null : id); },
      () => undefined, // not known: the way back stays on screen
    );
    return () => { live = false; };
  }, [isAdministrator, user?.id]);

  // The chooser state belongs to the user who made it. When the signed-in user
  // changes (another tab signed in as someone else, or this one signed out),
  // the previous user's opened form must not stay on screen: reset to the
  // chooser during render, before the next user's first commit. A user arriving
  // where nobody was signed in keeps what was chosen.
  const [stateOwner, setStateOwner] = useState<string | undefined>(user?.id);
  if (stateOwner !== user?.id) {
    setStateOwner(user?.id);
    if (stateOwner) {
      setChoice(null);
      setGroup(null);
      setFlowChoice(null);
      setSelectedProfile(null);
    }
    setSaved(null);
    setOpening(false);
  }

  // Latest values for the click path (no stale closures). Continue never
  // waits on the network. draftSettledRef is true once the mount load for the
  // current user has finished (or there is nothing to load).
  const choiceRef = useRef<Choice | null>(null);
  const userIdRef = useRef<string | undefined>(user?.id);
  userIdRef.current = user?.id;
  const draftSettledRef = useRef(false);
  const continueLockRef = useRef(false);

  const readSaved = () => {
    const userId = userIdRef.current;
    setSaved(null);
    if (!userId) {
      savedRef.current = { answers: null, reading: Promise.resolve() };
      return;
    }
    const entry: typeof savedRef.current = { userId, answers: null, reading: Promise.resolve() };
    savedRef.current = entry;
    entry.reading = loadSavedAnswers(userId).then((answers) => {
      if (savedRef.current !== entry) return; // another user, or read again
      entry.answers = answers;
      setSaved(answers);
      openClaimed();
    });
  };
  useEffect(() => {
    readSaved();
    return () => { savedRef.current = { answers: null, reading: Promise.resolve() }; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // A claimed account: the school already recorded the class, so open that form
  // instead of asking. Only when nothing was chosen and no draft is resumed;
  // "Back" still leads here.
  const openClaimed = () => {
    const answers = savedRef.current.answers;
    const stage = answers?.profile ? null : answers?.school?.stage;
    if (!stage || !draftSettledRef.current || choiceRef.current || continueLockRef.current) return;
    const key = (stage.startsWith("ss") ? `${stage}_secondary` : stage) as Choice;
    const persona = PERSONAS.find((p) => p.type === key);
    if (!persona) return;
    choiceRef.current = key;
    continueLockRef.current = true;
    setChoice(key);
    open(key);
  };

  const loadedForRef = useRef<string | undefined>(user?.id);
  useEffect(() => {
    let active = true;
    draftSettledRef.current = false;
    if (loadedForRef.current !== user?.id) {
      // A different user: nothing chosen by the previous one carries over.
      if (loadedForRef.current) {
        choiceRef.current = null;
        continueLockRef.current = false;
      }
      loadedForRef.current = user?.id;
    }
    if (params.restart === "1") {
      void clearOnboardingDraft(user?.id);
      choiceRef.current = null;
      continueLockRef.current = false;
      draftSettledRef.current = true; // nothing to load
      setChoice(null);
      setGroup(null);
      setFlowChoice(null);
      setSelectedProfile(null);
      return () => { active = false; };
    }
    getOnboardingDraft(user?.id).then((draft) => {
      if (!active) return;
      draftSettledRef.current = true;
      // Late arrival: if the learner already pressed Continue, their action
      // wins; the opened flow merges a same-stage draft itself.
      if (continueLockRef.current) return;
      const resumed = resolveDraftChoice(draft);
      if (!resumed) {
        openClaimed();
        return;
      }
      choiceRef.current = resumed;
      setChoice(resumed);
      setFlowChoice(resumed);
      setSelectedProfile(draft?.studentProfile ?? null);
    }).catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.restart, user?.id]);

  /** One press is the whole answer: the next step opens. */
  const choose = (next: Choice) => {
    if (continueLockRef.current) return;
    const persona = PERSONAS.find((p) => p.type === next);
    const profile = persona?.preset ?? null;
    choiceRef.current = next;
    setChoice(next);
    setSelectedProfile(profile);
    continueWithChoice();
  };

  // Draft rule (decided synchronously, no network in the click path):
  // - once the mount load has settled, a same-stage draft has already opened
  //   the flow on its own, so a chooser Continue is a new/different stage and
  //   its clean preset is saved without delaying the form;
  // - while the load is still pending the preset is NOT saved: a same-stage
  //   draft that has not arrived yet (local or server-only) would be
  //   overwritten. The opened OnboardingFlow merges the draft when it arrives
  //   (or resets to the preset for another stage) and its own patch effect
  //   writes the stage key and profile afterwards.
  // Repeated presses are ignored; writes use the user id current at press time.
  // One exception to "no network": someone who finished setup before waits (with
  // a time limit) for their saved answers, so the form never opens blank.
  const continueWithChoice = () => {
    const current = choiceRef.current;
    if (!current || continueLockRef.current) return;
    continueLockRef.current = true;
    const entry = savedRef.current;
    if (user?.onboarding_completed && !entry.answers && current !== "educator" && current !== "professional") {
      setOpening(true);
      void entry.reading.then(() => {
        if (savedRef.current !== entry || !continueLockRef.current) return;
        setOpening(false);
        open(choiceRef.current ?? current);
      });
      return;
    }
    open(current);
  };

  const open = (current: Choice) => {
    const settled = draftSettledRef.current;
    const persona = PERSONAS.find((p) => p.type === current);
    const profile = persona?.preset ? prefill(persona.preset, savedRef.current.answers) : selectedProfile;
    setSelectedProfile(profile);
    setFlowChoice(current);
    if (!settled) return;
    void saveOnboardingDraft({
      userId: userIdRef.current,
      mode: current === "educator" ? "educator" : "student",
      choice: current,
      step: 1,
      studentProfile: profile ?? undefined,
    }).catch(() => {});
  };

  const openOrganisationFlow = () => {
    choiceRef.current = "educator";
    continueLockRef.current = true; // a student draft that arrives late must not take its place
    setChoice("educator");
    open("educator");
  };

  // Back goes to the question before: the class, or "Who are you?".
  const backToChoices = () => {
    setGroup(groupOf(choiceRef.current ?? flowChoice));
    choiceRef.current = null;
    continueLockRef.current = false;
    setChoice(null);
    setFlowChoice(null);
    setSelectedProfile(null);
    void clearOnboardingDraft(user?.id);
  };

  const returning = user?.onboarding_completed === true;
  const unreadable = returning && saved?.source === "unreadable";
  const chosenType = PERSONAS.find((p) => p.type === (flowChoice ?? choice))?.userType;
  const claimed = !saved?.profile && saved?.school ? claimedNote(saved.school) : null;
  const notCarried = changeNotes(saved, chosenType);
  const formNotes = [
    claimed,
    unreadable ? SAVED_UNREADABLE_NOTE : null,
    saved?.profile && prefillShown(selectedProfile) ? (saved.source === "device" ? SAVED_DEVICE_NOTE : SAVED_FILLED_NOTE) : null,
    saved?.gradesUnread && (chosenType === "jamb" || chosenType === "ss3_secondary") ? SAVED_GRADES_NOTE : null,
    ...notCarried,
    // A change of who you are can remove a saved work stack; saved plans stay.
    replaceNotice && chosenType && chosenType !== "professional" ? replaceNotice : null,
    plansNotice && chosenType && (plansNotice.forJsOnly ? isJsUserType(chosenType) : chosenType !== "professional" && chosenType !== "graduate") ? plansNotice.text : null,
  ].filter((note): note is string => Boolean(note));

  if (isAdministrator && withoutSeat !== user?.id) {
    return (
      <ScrollView {...onboardingFocusScope()} style={{ flex: 1, backgroundColor: colors.surface.base }} contentContainerStyle={styles.scroll}>
        <View style={[styles.content, resp.isDesktop && styles.contentDesktop]}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
            {ADMIN_NO_STARTING_POINT_TITLE}
          </Text>
          <Text style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}>{ADMIN_NO_STARTING_POINT}</Text>
          <WorkspaceReturnButton />
          <Text style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}>
            Do you also work with another organisation? You can add it to this account.
          </Text>
          <SifterButton label={ANOTHER_ORGANISATION_LABEL} onPress={openOrganisationFlow} variant="secondary" />
        </View>
      </ScrollView>
    );
  }

  // Keyed by user so a user change remounts the form: its first commit is then
  // empty, instead of briefly showing the previous user's fields until the
  // reset effect runs.
  if (flowChoice === "educator") return <EducatorOnboarding key={user?.id ?? "anonymous"} onBackToChoices={backToChoices} />;
  if (flowChoice) {
    const persona = PERSONAS.find((p) => p.type === flowChoice);
    return (
      <SavedAnswersProvider value={formNotes}>
        <OnboardingFlow
          key={user?.id ?? "anonymous"}
          initialPersona={(persona?.userType ?? flowChoice) as UserType}
          initialProfile={selectedProfile ?? persona?.preset}
          onBackToChoices={backToChoices}
          claimCode={params.claim}
        />
      </SavedAnswersProvider>
    );
  }

  const chooserNotes = [claimed, unreadable ? SAVED_UNREADABLE_NOTE : null].filter((note): note is string => Boolean(note));
  const card = (key: string, icon: Persona["icon"], title: string, subtitle: string, onPress: () => void) => (
    <SpacePressable
      key={key}
      onPress={onPress}
      disabled={opening}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ disabled: opening, busy: opening && choice === key }}
      style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.control }]}
    >
      <Feather name={icon} size={22} color={colors.accentRole.action} />
      <View style={styles.cardText}>
        <Text style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{title}</Text>
        <Text style={[styles.cardSub, { color: colors.textRole.secondary }, CompassFonts.body]}>{subtitle}</Text>
      </View>
      {opening && choice === key ? <ActivityIndicator color={colors.accentRole.action} /> : <Feather name="chevron-right" size={20} color={colors.textRole.muted} />}
    </SpacePressable>
  );
  const personaCard = (type: Choice) => {
    const p = PERSONAS.find((entry) => entry.type === type)!;
    return card(p.type, p.icon, p.title, p.subtitle, () => choose(p.type));
  };
  const groupCard = (key: Group) => card(key, GROUPS[key].icon, GROUPS[key].title, GROUPS[key].subtitle, () => setGroup(key));
  const link = (label: string, onPress: () => void) => (
    <SpacePressable onPress={onPress} disabled={opening} accessibilityRole="button" accessibilityLabel={label} style={styles.link}>
      <Text style={[styles.linkText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>{label}</Text>
    </SpacePressable>
  );

  return (
    <ScrollView
      {...onboardingFocusScope()}
      // Each question starts at its top.
      key={group ?? "who"}
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <OnboardingBackGuard />

      <View style={[styles.content, resp.isDesktop && styles.contentDesktop]}>
        {group ? link("Back", () => setGroup(null)) : null}
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}
        >
          {group ? GROUPS[group].question : "Who are you?"}
        </Text>
        <Text style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}>You can change this later.</Text>

        {chooserNotes.length ? (
          <View role="status" accessibilityLiveRegion="polite" style={styles.cards} testID="saved-answers-status">
            {chooserNotes.map((note) => (
              <Text key={note} style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}>{note}</Text>
            ))}
          </View>
        ) : null}
        {unreadable ? <SifterButton label="Try reading my answers again" onPress={readSaved} variant="secondary" /> : null}

        <View style={styles.cards}>
          {group ? PERSONAS.filter((p) => GROUPS[group].has(p.type)).map((p) => personaCard(p.type)) : (
            <>
              {groupCard("secondary")}
              {personaCard("jamb")}
              {groupCard("university")}
              {personaCard("professional")}
            </>
          )}
        </View>
        {group ? null : link("I work at a school or institution", () => choose("educator"))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  title: {
    fontSize: FontSize.xxl,
    lineHeight: FontSize.xxl * 1.2,
  },
  sub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  content: { gap: Spacing.md },
  contentDesktop: { maxWidth: 680, alignSelf: "center", width: "100%" },
  cards: { gap: Spacing.sm },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    minHeight: 72,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontSize: FontSize.lg },
  cardSub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 },
  link: { alignSelf: "flex-start", minHeight: TOUCH_TARGET_MIN, justifyContent: "center" },
  linkText: { fontSize: FontSize.md },
});
