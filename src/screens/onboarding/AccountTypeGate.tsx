/**
 * AccountTypeGate - the first fork in onboarding.
 *
 * 6 large selectable persona cards (BRIEF: "Account-type gate - 6 large
 * selectable persona cards with photography"). Student personas drop into
 * OnboardingFlow's setup steps. Educators get the institutional
 * EducatorOnboarding flow.
 *
 * Semantic tokens + CompassFonts (BRIEF chrome).
 */
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "@/theme";
import { useLocalSearchParams } from "expo-router";
import { useResponsive } from "@/hooks/useResponsive";
import { OnboardingBackGuard } from "@/components/onboarding/OnboardingBackGuard";
import { SifterButton } from "@/components/ui";
import { onboardingFocusScope, radioGroupKeys } from "@/components/onboarding/a11y";
import { SavedAnswersProvider } from "@/components/onboarding/SavedAnswersNotice";
import { OptionCard } from "@/components/onboarding/primitives";
import {
  CONTINUE_HELPER_ID,
  ContinueHelper,
  stageMissing,
} from "@/components/onboarding/continueHelper";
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
  title: `${STAGE_COPY[stage].label} Student`,
  subtitle: STAGE_CARD_COPY[stage],
  userType: stage,
  preset: { userType: stage },
}));

const BASE_PERSONAS: Persona[] = [
  {
    type: "ss1_secondary",
    icon: "map",
    title: "SS1 Student",
    subtitle: "Start broad: school, stream and early subject guidance",
    userType: "senior_secondary",
    preset: { userType: "senior_secondary", ssClass: "ss1" },
  },
  {
    type: "ss2_secondary",
    icon: "map",
    title: "SS2 Student",
    subtitle: "Narrow subjects before SS3 and UTME decisions",
    userType: "senior_secondary",
    preset: { userType: "senior_secondary", ssClass: "ss2" },
  },
  {
    type: "ss3_secondary",
    icon: "book",
    title: "SS3 Student",
    subtitle: "School-based admission guidance for final-year secondary students",
    userType: "ss3_secondary",
    preset: { userType: "ss3_secondary", ssClass: "ss3" },
  },
  {
    type: "jamb",
    icon: "book-open",
    title: "JAMB Candidate",
    subtitle: "Tutorial centre or self-taught UTME admission guidance",
    userType: "jamb",
    preset: { userType: "jamb" },
  },
  {
    type: "student",
    icon: "users",
    title: "Undergraduate Student",
    subtitle: "Start from your university and programme",
    userType: "student",
    preset: { userType: "student", institutionType: "university" },
  },
  {
    type: "graduate",
    icon: "award",
    title: "Graduate",
    subtitle: "Start from the programme you completed or the skills you have gained",
    userType: "graduate",
    preset: { userType: "graduate" },
  },
  {
    type: "professional",
    icon: "briefcase",
    title: "Professional",
    subtitle: "Start from your current role and the skills and tools you use at work",
    userType: "professional",
    preset: { userType: "professional" },
  },
  {
    type: "educator",
    icon: "home",
    title: "Educator / Institution",
    subtitle: "Guide students from a school, university or tutorial centre",
  },
];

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
  // "Back to user selection" still leads here.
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

  const choose = (next: Choice) => {
    const persona = PERSONAS.find((p) => p.type === next);
    const profile = persona?.preset ?? null;
    choiceRef.current = next;
    setChoice(next);
    setSelectedProfile(profile);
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

  const backToChoices = () => {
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

  const studentPersonas = PERSONAS.filter((p) => p.type !== "educator");
  const educatorPersona = PERSONAS.find((p) => p.type === "educator");
  const missing = stageMissing(choice);
  // Roving tabindex (web): the chosen card is the group's one Tab stop, or the
  // first card while nothing is chosen. Arrow keys move between the cards.
  const tabStopType = choice ?? studentPersonas[0]?.type;

  const notesBlock = (testID: string, notes: string[]) =>
    notes.length ? (
      <View role="status" accessibilityLiveRegion="polite" style={styles.cards} testID={testID}>
        {notes.map((note) => (
          <Text key={note} style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}>{note}</Text>
        ))}
      </View>
    ) : null;

  const renderCard = (p: Persona) => (
    <OptionCard
      key={p.type}
      icon={p.icon}
      title={p.title}
      subtitle={p.subtitle}
      selected={choice === p.type}
      tabStop={p.type === tabStopType}
      onPress={() => choose(p.type)}
    />
  );

  return (
    <ScrollView
      {...onboardingFocusScope()}
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <OnboardingBackGuard />

      <View style={[styles.content, resp.isDesktop && styles.contentDesktop]}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}
        >
          Choose your starting point
        </Text>
        <Text
          style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}
        >
          This decides which questions, requirements and guidance you will see next.
          Choose the path that describes you today.
        </Text>

        {notesBlock("saved-answers-status", [claimed, unreadable ? SAVED_UNREADABLE_NOTE : null].filter((note): note is string => Boolean(note)))}
        {unreadable ? <SifterButton label="Try reading my answers again" onPress={readSaved} variant="secondary" /> : null}

        <View
          role="radiogroup"
          accessibilityRole="radiogroup"
          accessibilityLabel="I am joining as"
          {...radioGroupKeys()}
          style={styles.cards}
        >
          {studentPersonas.map(renderCard)}
          {educatorPersona ? (
            <>
              <Text style={[styles.fieldLabel, { color: colors.textRole.secondary }, CompassFonts.bodyBold]}>
                Not a student?
              </Text>
              {renderCard(educatorPersona)}
            </>
          ) : null}
        </View>

        {notesBlock("saved-answers-chooser-notice", notCarried)}
        {replaceNotice && choice && choice !== "professional" ? (
          <Text
            role="status"
            accessibilityLiveRegion="polite"
            style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}
            testID="stack-replace-notice"
          >
            {replaceNotice}
          </Text>
        ) : null}
        {plansNotice && choice && (plansNotice.forJsOnly ? isJsUserType(choice) : choice !== "professional" && choice !== "graduate") ? (
          <Text
            role="status"
            accessibilityLiveRegion="polite"
            style={[styles.sub, { color: colors.textRole.secondary }, CompassFonts.body]}
            testID="plans-stay-notice"
          >
            {plansNotice.text}
          </Text>
        ) : null}

        <View style={[styles.lockNote, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
            <Feather name="info" size={16} color={colors.accentRole.action} />
            <Text style={[styles.lockNoteText, { color: colors.textRole.secondary }]}>
              Continue to lock this guidance path. You can only choose a different path by returning here and starting that path again.
            </Text>
          </View>

        <View style={styles.continueGroup}>
          <ContinueHelper missing={missing} readyText="Your starting point is chosen." />
          <SifterButton
            label="Continue"
            onPress={continueWithChoice}
            disabled={!choice}
            loading={opening}
            describedBy={CONTINUE_HELPER_ID}
            variant="track"
            color={colors.accentRole.action}
            size="lg"
            fullWidth
          />
        </View>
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
  fieldLabel: { fontSize: FontSize.md },
  cards: { gap: Spacing.sm },
  continueGroup: { gap: Spacing.sm },
  lockNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
  },
  lockNoteText: { flex: 1, fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});
