import React, { useEffect, useRef, useState } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  AccessibilityInfo,
  Platform,
  findNodeHandle,
} from "react-native";
import { useRouter } from "expo-router";

import { Brand, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";
import { useAuth } from "@/hooks/useAuth";
import { API } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { saveStartingPoint } from "@/lib/startingPoint";
import { careerData } from "@/lib/careerData";
import { gradesToSave, pruneGrades } from "@/lib/olevelGrades";
import {
  FINISH_ERROR_SESSION_CHANGED,
  SessionChangedError,
  checkedWriteHeaders,
  clearOnboardingDraft,
  discardPendingOnboardingDraft,
  flushOnboardingDraft,
  getOnboardingDraft,
  patchOnboardingDraft,
} from "@/lib/onboardingDraft";
import type { StartingPointProfile, UserType } from "@/types/onboarding";
import { onboardingFocusScope } from "@/components/onboarding/a11y";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { SeniorSecondaryExploreSetupForm } from "@/components/onboarding/SeniorSecondaryExploreSetupForm";
import { JambSetupForm } from "@/components/onboarding/JambSetupForm";
import { CurrentStudentSetupForm } from "@/components/onboarding/CurrentStudentSetupForm";
import { GraduateSetupForm } from "@/components/onboarding/GraduateSetupForm";
import { ProfessionalSetupForm } from "@/components/onboarding/ProfessionalSetupForm";
import { JuniorSecondarySetupForm } from "@/components/onboarding/JuniorSecondarySetupForm";
import { isJsUserType, sanitiseJuniorProfile } from "@/lib/juniorSecondary";
import { a11yState } from "@/components/onboarding/a11y";
import { OnboardingBackGuard } from "@/components/onboarding/OnboardingBackGuard";
import { WorkspaceReturnButton } from "@/components/home/WorkspaceReturnCard";
import { studentAccountApi } from "@/lib/provisioningData";
import { setPendingPostAuthRedirect } from "@/lib/postAuthRedirect";
import { CLAIM_HREF, normaliseClaimCode, withClaimCode } from "@/lib/claimLink";
import {
  guidanceContextQuery,
  type GuidanceRouteContext,
} from "@/lib/guidanceRouteContext";
import { subjectReadiness } from "@/lib/homeStage";

function guidanceHref(
  path: string,
  parameters: string[],
  context: GuidanceRouteContext,
): string {
  const query = [...parameters.filter(Boolean), guidanceContextQuery(context)].filter(Boolean).join("&");
  return query ? `${path}?${query}` : path;
}

export function nextHrefForStartingPoint(profile: StartingPointProfile): string {
  const olevelSubjects = (profile.olevelSubjects ?? []).filter(Boolean).join(",");
  const programme = profile.intendedProgramme || profile.programmeName || "";
  const programmeId = profile.intendedProgrammeId || profile.intendedJambProgrammeId;
  const baseContext: GuidanceRouteContext = {
    programmeId,
    jambProgrammeId: profile.intendedJambProgrammeId,
    schoolId: profile.preferredSchoolId,
    userType: profile.userType,
    className: profile.ssClass,
    stream: profile.stream,
    subjectMatchOlevel: profile.olevelSubjects,
    subjectMatchUtme: profile.jambSubjects,
    // Setup is done by now: leaving guidance goes Home, not back to the form.
    entryPath: "/(tabs)/home",
    focused: true,
  };

  // The student chose to add their subjects later (or left them below the
  // matcher's minimum). That is derived from the saved lists only. With no
  // programme there is nothing to preview, so open the programme door instead
  // of an empty subject matcher. Partial lists are "not enough to match" and
  // are never carried into the route as match input.
  const readiness = subjectReadiness(profile).status;
  const subjectsDeferred = readiness === "none" || readiness === "partial";
  const programmeDoorHref = guidanceHref(
    "/(tabs)/explore/admission",
    ["mode=programme", "entry=programme_search"],
    {
      ...baseContext,
      subjectMatchOlevel: undefined,
      subjectMatchUtme: undefined,
      journeyMode: "programme_preview",
      resumeStage: "programme_preview",
    },
  );

  // JS1-JS3 explore: no admission, programme or subject parameters. The Before
  // You Choose panel lives on Explore.
  if (isJsUserType(profile.userType)) return "/(tabs)/explore";

  if (profile.userType === "senior_secondary") {
    if (programmeId) {
      // The onboarding search already resolved the national JAMB identity.
      // Reopening the generic admission picker here caused the student to see
      // every variant and the programme/subject switch again. Go straight to
      // that identity's preview; its university list is the next decision.
      return guidanceHref(`/(tabs)/explore/programme/${encodeURIComponent(programmeId)}`, [], {
        ...baseContext,
        journeyMode: "programme_preview",
        resumeStage: "programme_preview",
      });
    }
    if (subjectsDeferred) return programmeDoorHref;
    if (olevelSubjects) {
      return guidanceHref("/(tabs)/explore/admission", [
        "mode=subjects",
        "exam_type=olevel",
        // Their subjects are known, so the next screen is the programmes that fit.
        "results=1",
      ], {
        ...baseContext,
        journeyMode: "guided_subject_discovery",
        resumeStage: "setup",
      });
    }
    return guidanceHref("/(tabs)/explore/admission", ["mode=subjects", "exam_type=olevel"], {
      ...baseContext,
      journeyMode: "guided_subject_discovery",
      resumeStage: "setup",
    });
  }

  if (profile.userType === "jamb" || profile.userType === "ss3_secondary") {
    if (profile.ssDoor === "unsure") {
      if (subjectsDeferred) return programmeDoorHref;
      return guidanceHref("/(tabs)/explore/admission", [
        "mode=subjects",
        "results=1",
      ], {
        ...baseContext,
        journeyMode: "guided_subject_discovery",
        resumeStage: "setup",
      });
    }
    if (programme) {
      if (profile.intendedJambProgrammeId && profile.preferredSchoolId) {
        return guidanceHref(
          `/(tabs)/explore/programme/${encodeURIComponent(profile.intendedJambProgrammeId)}`,
          [],
          {
            ...baseContext,
            journeyMode: "programme_to_role",
            resumeStage: "university_context",
          },
        );
      }
      if (profile.intendedJambProgrammeId) {
        // "I know the programme" has already selected the exact JAMB
        // identity. Let the preview show its university offerings without
        // sending the candidate back through the generic search surface.
        return guidanceHref(
          `/(tabs)/explore/programme/${encodeURIComponent(profile.intendedJambProgrammeId)}`,
          [],
          {
            ...baseContext,
            journeyMode: "programme_preview",
            resumeStage: "programme_preview",
          },
        );
      }
      return guidanceHref("/(tabs)/explore/admission", [
        "mode=programme",
        `q=${encodeURIComponent(programme)}`,
        ...(profile.ssDoor === "know_where" && profile.preferredSchool
          ? [`school_name=${encodeURIComponent(profile.preferredSchool)}`]
          : []),
      ], {
        ...baseContext,
        journeyMode: "programme_preview",
        resumeStage: "programme_preview",
      });
    }
    return guidanceHref("/(tabs)/explore/admission", ["mode=programme"], {
      ...baseContext,
      journeyMode: "programme_preview",
      resumeStage: "setup",
    });
  }

  if (profile.userType === "student" && profile.preferredSchoolId) {
    const jambProgrammeId = profile.intendedJambProgrammeId;
    if (jambProgrammeId) {
      return guidanceHref(
        `/(tabs)/explore/programme/${encodeURIComponent(jambProgrammeId)}`,
        [],
        {
          ...baseContext,
          journeyMode: "undergraduate_career",
          resumeStage: "university_context",
        },
      );
    }
    return guidanceHref("/(tabs)/explore/admission", [
      "mode=school",
      `school_name=${encodeURIComponent(profile.preferredSchool ?? profile.schoolName ?? "")}`,
      `programme=${encodeURIComponent(programme)}`,
    ], {
      ...baseContext,
      journeyMode: "undergraduate_career",
      resumeStage: "setup",
    });
  }

  return "/(tabs)/home";
}

function needsAdmissionResolution(profile: StartingPointProfile): boolean {
  if (
    profile.userType !== "jamb" &&
    profile.userType !== "ss3_secondary" &&
    profile.userType !== "senior_secondary"
  ) {
    return false;
  }

  const programme =
    profile.intendedJambProgrammeId ||
    profile.intendedProgrammeId ||
    profile.intendedProgramme ||
    profile.programmeName;
  const school = profile.preferredSchoolId || profile.preferredSchool;
  return !(programme && school);
}

/**
 * Draft "persona key": the value stored in the onboarding draft's `choice`
 * and used by AccountTypeGate to decide whether a saved draft belongs to the
 * stage being (re)selected.
 *
 * SS1 and SS2 share userType "senior_secondary", so they are told apart by
 * ssClass and stored as "ss1_secondary" / "ss2_secondary" (the chooser's own
 * keys). Every other stage keeps its userType ("ss3_secondary", "jamb",
 * "student"), which already equals the chooser key.
 *
 * Returns undefined when the stage cannot be determined (e.g. a legacy
 * "senior_secondary" draft with no usable ssClass); callers must then treat
 * the draft as not resumable instead of guessing a stage.
 */
export function onboardingDraftChoiceKey(
  profile: Partial<StartingPointProfile> | null | undefined,
  fallbackUserType?: string,
): string | undefined {
  const userType = profile?.userType ?? fallbackUserType;
  if (userType === "senior_secondary") {
    if (profile?.ssClass === "ss1") return "ss1_secondary";
    if (profile?.ssClass === "ss2") return "ss2_secondary";
    return undefined;
  }
  return userType;
}

/**
 * Plain, user-facing copy for a failed finish. Never includes the server's
 * response text: only the kind of failure decides the wording.
 */
export const FINISH_ERROR_NETWORK =
  "We couldn't save your details. Check your connection and try again.";
export const FINISH_ERROR_SERVER =
  "We couldn't save your details right now. Please try again in a moment.";
// A professional's change of starting point that the server did not confirm: it may
// have refused it, or stored it and the answer was lost.
export const FINISH_ERROR_TYPE_NOT_CHANGED =
  "We couldn't confirm the change, so your work stack may still be saved. Try again, or choose another starting point.";
// 401: the session is no longer valid. There is no in-place sign-in action
// here (the auth layout bounces a still-signed-in user off the sign-in route,
// and signing out would discard the draft), so the copy does not promise one.
export const FINISH_ERROR_SESSION =
  "Your session has expired, so your details were not saved. Try again, and if it keeps happening, sign out and sign back in.";
// 403: the server understood the request and refused it (permission or
// device), which is not the same as an ended session.
export const FINISH_ERROR_FORBIDDEN =
  "Your details were not saved because this account or device isn't permitted to complete this step right now. Please try again in a moment.";
// Another tab signed in as a different account, so this form's user no longer
// matches the stored session. Nothing was sent; the answers are still here.
export { FINISH_ERROR_SESSION_CHANGED };
// The account was completed but opening the next screen failed.
export const FINISH_ERROR_NAVIGATION =
  "Your details were saved, but we couldn't open the next screen. Try again.";
/** The same, when the account did not take the starting point. */
export const FINISH_ERROR_NAVIGATION_ON_DEVICE =
  "Your details are only on this device, not on your account, and we couldn't open the next screen. Try again.";

/** Upper bound on the best-effort profile refresh after a successful finish. */
export const REFRESH_USER_TIMEOUT_MS = 6000;

export function finishErrorMessage(error: unknown): string {
  if (error instanceof SessionChangedError) return FINISH_ERROR_SESSION_CHANGED;
  if ((error as Error | null)?.name === "TypeChangeNotSavedError") return FINISH_ERROR_TYPE_NOT_CHANGED;
  if (error instanceof ApiError) {
    if (error.status === 401) return FINISH_ERROR_SESSION;
    if (error.status === 403) return FINISH_ERROR_FORBIDDEN;
    // The account cannot become a student account; the server says why.
    if (error.status === 409 && error.message) return error.message;
    return FINISH_ERROR_SERVER;
  }
  // No server response at all: offline, DNS, or a request timeout.
  return FINISH_ERROR_NETWORK;
}

/** Bounded wait: resolves when the promise settles or after `ms`, never rejects. */
function settleWithin(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    promise.then(
      () => { clearTimeout(timer); resolve(); },
      () => { clearTimeout(timer); resolve(); },
    );
  });
}

// Web: DOM focus. Native: move screen-reader focus. Both are best effort.
function focusRetryButton(node: unknown) {
  if (!node) return;
  const webNode = node as { focus?: () => void };
  if (Platform.OS === "web" && typeof webNode.focus === "function") {
    webNode.focus();
    return;
  }
  try {
    const handle = findNodeHandle(node as never);
    if (handle != null) void AccessibilityInfo.setAccessibilityFocus(handle);
  } catch {
    // A renderer without native view handles cannot move native focus.
  }
}

export default function OnboardingFlow({
  initialPersona,
  initialProfile,
  onBackToChoices,
  claimCode,
}: {
  initialPersona?: UserType;
  initialProfile?: Partial<StartingPointProfile>;
  onBackToChoices?: () => void;
  /** A school claim code still to be used: setup then ends on My school. */
  claimCode?: string | string[];
}) {
  const router = useRouter();
  const { colors } = useTheme();
  const resp = useResponsive();
  const { refreshUser, user } = useAuth();
  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState<Partial<StartingPointProfile>>({
    userType: initialPersona,
    ...(initialProfile ?? {}),
  });
  const [finishing, setFinishing] = useState(false);
  const [finishError, setFinishError] = useState<{ message: string; retryLabel: string; refused?: boolean } | null>(null);
  const retryRef = useRef<View | null>(null);
  // Set once the account is completed server-side so a Retry after a failed
  // navigation does not repeat the save.
  const completedProfileRef = useRef<StartingPointProfile | null>(null);
  // Whether the account took the starting point; false when only this device has it.
  const onAccountRef = useRef<boolean | undefined>(undefined);
  // Synchronous in-flight guard: `finishing` state only updates after a render,
  // so two presses in the same tick would otherwise both start a request.
  const finishInFlight = useRef(false);
  // Fixed for the whole attempt (kept across Retry) so a retry re-submits the
  // same payload; cleared on success.
  const completedAtRef = useRef<string | null>(null);
  const [schoolCode, setSchoolCode] = useState("");
  const [schoolCodeOpen, setSchoolCodeOpen] = useState(Boolean(initialProfile?.schoolCode));
  const [schoolCodeBusy, setSchoolCodeBusy] = useState(false);
  const [schoolCodeMessage, setSchoolCodeMessage] = useState<string | null>(null);
  // Separate from the success hint so a failed link is announced as an alert
  // and takes focus.
  const [schoolCodeError, setSchoolCodeError] = useState<string | null>(null);
  const schoolCodeErrorRef = useRef<Text | null>(null);
  // State (not a ref) so the patch effect below runs once the draft has been
  // read, writing the stage key and profile even when no draft existed.
  const [draftLoaded, setDraftLoaded] = useState(false);
  const lastDraftWriteKey = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    getOnboardingDraft(user?.id).then((draft) => {
      if (!active) return;
      if (draft?.mode === "student") {
        if (!draft.studentProfile && draft.step) setStep(draft.step);
        if (draft.studentProfile) {
          const savedProfile = draft.studentProfile;
          const draftUserType = savedProfile.userType ?? initialPersona;
          // Same-stage rule: a saved draft is resumed only for the stage being
          // opened (SS1 and SS2 are different stages). A different stage
          // starts clean below.
          const sameStage =
            !initialPersona ||
            (draftUserType === initialPersona &&
              onboardingDraftChoiceKey(savedProfile, initialPersona) ===
                onboardingDraftChoiceKey(
                  { userType: initialPersona, ...(initialProfile ?? {}) },
                  initialPersona,
                ));
          if (sameStage) {
            // Step is restored only together with the same-stage profile, so a
            // different stage never inherits another stage's step.
            if (draft.step) setStep(draft.step);
            setSchoolCode(savedProfile.schoolCode ?? "");
            setSchoolCodeOpen(Boolean(savedProfile.schoolCode));
            setProfile((prev) => sanitiseJuniorProfile({
              ...prev,
              ...(initialProfile ?? {}),
              ...savedProfile,
              userType: draftUserType ?? prev.userType,
            }));
          } else {
            setProfile({
              userType: initialPersona,
              ...(initialProfile ?? {}),
            });
          }
        }
      }
      setDraftLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [initialPersona, initialProfile, user?.id]);

  useEffect(() => {
    if (!draftLoaded) return;
    // When the stage key cannot be determined (e.g. senior_secondary with no
    // ssClass) do not write a choice: the patch merges, so the previous key is
    // kept instead of replacing it with one that can never resume.
    const stageKey = onboardingDraftChoiceKey(profile, initialPersona);
    // Typing patches the draft on every keystroke: the local copy is written
    // at once, the server PUT is debounced. The first write after the load and a
    // step or stage change are commit points and go out immediately.
    const writeKey = `${user?.id ?? ""}|${stageKey ?? ""}|${step}`;
    const immediate = lastDraftWriteKey.current !== writeKey;
    lastDraftWriteKey.current = writeKey;
    patchOnboardingDraft(
      user?.id,
      {
        mode: "student",
        ...(stageKey ? { choice: stageKey as UserType } : {}),
        step,
        studentProfile: profile,
      },
      { immediate },
    ).catch(() => {});
  }, [draftLoaded, initialPersona, profile, step, user?.id]);

  // Leaving (Back, Continue later, a user-keyed remount): send what is pending.
  // A sign-out or user switch has already cancelled it, so nothing is sent then.
  const draftOwnerRef = useRef(user?.id);
  draftOwnerRef.current = user?.id;
  useEffect(() => () => { void flushOnboardingDraft(draftOwnerRef.current).catch(() => {}); }, []);
  // The form no longer belongs to the previous user once the id changes.
  useEffect(() => () => discardPendingOnboardingDraft(user?.id), [user?.id]);

  const patch = (p: Partial<StartingPointProfile>) =>
    setProfile((prev) => ({ ...prev, ...p }));

  // Pressing Retry unmounts the button (the error is cleared), which drops
  // focus to the page body. When an error (re)appears, put focus on Retry.
  useEffect(() => {
    if (finishError) focusRetryButton(retryRef.current);
  }, [finishError]);
  useEffect(() => {
    if (schoolCodeError) focusRetryButton(schoolCodeErrorRef.current);
  }, [schoolCodeError]);

  const openNextScreen = (full: StartingPointProfile) => {
    try {
      const next = nextHrefForStartingPoint(full);
      router.replace((normaliseClaimCode(claimCode) ? withClaimCode(CLAIM_HREF, claimCode) : next) as never);
    } catch {
      // The account is already completed: release the form and offer a retry
      // that only repeats the navigation.
      finishInFlight.current = false;
      setFinishing(false);
      setFinishError({ message: onAccountRef.current === false ? FINISH_ERROR_NAVIGATION_ON_DEVICE : FINISH_ERROR_NAVIGATION, retryLabel: "Try opening the next screen again" });
    }
  };

  const finish = async () => {
    if (finishInFlight.current) return;
    finishInFlight.current = true;
    setFinishError(null);
    setFinishing(true);
    if (completedProfileRef.current) {
      openNextScreen(completedProfileRef.current);
      return;
    }
    completedAtRef.current ??= new Date().toISOString();
    // A JS student is never sent a stream, subjects, programme or grades, even
    // if a stale draft carried them.
    const { gradesShown, ...answers } = profile;
    const full: StartingPointProfile = sanitiseJuniorProfile({
      userType: profile.userType ?? initialPersona ?? "student",
      ...answers,
      completedAt: completedAtRef.current,
    });
    const grades = gradesToSave(full.olevelGrades, full.olevelSubjects ?? [], gradesShown === true);
    if (full.olevelGrades) full.olevelGrades = pruneGrades(full.olevelGrades, full.olevelSubjects ?? []);
    try {
      // Every write below is checked against THIS form's user and sent with
      // exactly the token that was checked: a stale tab whose stored token now
      // belongs to someone else sends nothing (SessionChangedError).
      onAccountRef.current = await saveStartingPoint(full, user?.id, await checkedWriteHeaders(user?.id));
      // Optional self-reported O-level grades go to the versioned grade store
      // (a new version; earlier versions are kept). Best effort: never blocks.
      if (grades && (full.userType === "jamb" || full.userType === "ss3_secondary")) {
        const gradeHeaders = await checkedWriteHeaders(user?.id);
        const saved = gradeHeaders
          ? careerData.saveSubjectGrades(full.olevelExamBody ?? "waec", grades, gradeHeaders)
          : careerData.saveSubjectGrades(full.olevelExamBody ?? "waec", grades);
        saved.catch(() => {});
      }
      // Initial guidance setup is complete once this form is saved. The
      // programme/university decision may continue in Discovery and must not
      // keep the account trapped behind the onboarding guard.
      const completeHeaders = await checkedWriteHeaders(user?.id);
      if (completeHeaders) await API.completeOnboarding({ account_type: "student" }, completeHeaders);
      else await API.completeOnboarding({ account_type: "student" });
    } catch (error) {
      // Not saved: stay on the final step with the form and draft untouched
      // and let the user retry. Navigation happens only on success.
      finishInFlight.current = false;
      setFinishing(false);
      const refused = error instanceof ApiError && error.status === 409; // a retry could never succeed
      setFinishError({ message: finishErrorMessage(error), retryLabel: "Retry saving your details", refused });
      return;
    }
    // The account is now completed server-side; nothing below may report a
    // failure or block navigation.
    completedProfileRef.current = full;
    // Each step is independent and best effort: one failing must not skip the
    // others or turn a completed account into an error.
    try {
      // AuthLayout sees the completed account during refreshUser and may
      // redirect immediately. Queue the journey destination first so that
      // completing onboarding never falls back to generic Home.
      // A claim code is never queued here: this is kept in browser storage.
      setPendingPostAuthRedirect(nextHrefForStartingPoint(full), user?.id);
    } catch {
      // Falls back to the direct navigation below.
    }
    // The refresh has no timeout of its own (it can wait out the network read
    // timeout), and the locked overlay must not stay up for that long.
    await settleWithin(
      Promise.resolve().then(() => refreshUser()),
      REFRESH_USER_TIMEOUT_MS,
    );
    if (!needsAdmissionResolution(full)) {
      try {
        await clearOnboardingDraft(user?.id);
      } catch {
        // The draft is cleared on the next completed visit.
      }
    }
    completedAtRef.current = null;
    finishInFlight.current = false;
    setFinishing(false);
    openNextScreen(full);
  };

  const linkSchool = async () => {
    const code = schoolCode.trim();
    if (!code || schoolCodeBusy) return;
    setSchoolCodeBusy(true);
    setSchoolCodeMessage(null);
    setSchoolCodeError(null);
    try {
      // Checked against THIS form's user; the exact checked token is sent. A
      // stale tab whose stored token is another account's sends nothing.
      const linkHeaders = await checkedWriteHeaders(user?.id);
      const result = linkHeaders
        ? await studentAccountApi.affiliate(code, linkHeaders)
        : await studentAccountApi.affiliate(code);
      setSchoolCodeMessage(`Linked to ${result.schoolName ?? "your school"}.`);
    } catch (e) {
      setSchoolCodeError(
        e instanceof SessionChangedError
          ? FINISH_ERROR_SESSION_CHANGED
          : ((e as Error)?.message ?? "That school code could not be linked yet."),
      );
    } finally {
      setSchoolCodeBusy(false);
    }
  };

  const setupProps = {
    value: profile,
    onChange: patch,
    onContinue: finish,
    userId: user?.id,
  };

  return (
    <View {...onboardingFocusScope()} style={{ flex: 1, backgroundColor: colors.surface.base }}>
      <ScrollView
        pointerEvents={finishing ? "none" : "auto"}
        style={{ flex: 1, backgroundColor: colors.surface.base }}
        contentContainerStyle={[
          styles.scroll,
          { paddingHorizontal: resp.isDesktop ? Spacing.xxl : Spacing.md },
          resp.isDesktop && { maxWidth: 720, alignSelf: "center" },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <OnboardingBackGuard />
        {onBackToChoices ? (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={onBackToChoices}
            accessibilityRole="button"
            style={styles.choiceBack}
          >
            <Text style={[styles.choiceBackText, { color: colors.accentRole.action }]}>Back</Text>
          </TouchableOpacity>
        ) : null}

        <View>
          {profile.userType === "senior_secondary" ? (
            <SeniorSecondaryExploreSetupForm {...setupProps} />
          ) : null}
          {profile.userType === "jamb" || profile.userType === "ss3_secondary" ? (
            <JambSetupForm {...setupProps} />
          ) : null}
          {profile.userType === "student" ? (
            <CurrentStudentSetupForm {...setupProps} />
          ) : null}
          {profile.userType === "graduate" ? (
            <GraduateSetupForm {...setupProps} />
          ) : null}
          {profile.userType === "professional" ? (
            <ProfessionalSetupForm {...setupProps} />
          ) : null}
          {isJsUserType(profile.userType) ? (
            <JuniorSecondarySetupForm {...setupProps} />
          ) : null}
        </View>
      {/* A school code links a learner to a school roster; a graduate or professional has no
          school to link to, so the card is not offered. */}
      {profile.userType === "graduate" || profile.userType === "professional" ? null : schoolCodeOpen ? (
        <View style={[styles.schoolCodeCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          <View style={styles.schoolCodeHeader}>
            <View style={{ flex: 1, gap: Spacing.xs }}>
              <Text style={[styles.schoolCodeTitle, { color: colors.textRole.primary }]}>Have a school code?</Text>
              <Text style={[styles.schoolCodeHint, { color: colors.textRole.muted }]}>Enter it now or leave this for later. It only links your account to the school; it does not expose your progress.</Text>
            </View>
            <TouchableOpacity
              onPress={() => setSchoolCodeOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Hide school code"
              style={styles.schoolCodeCloseButton}
            >
              <Text style={[styles.schoolCodeClose, { color: colors.textRole.muted }]}>×</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.schoolCodeRow}>
            <TextInput
              value={schoolCode}
              onChangeText={(value) => { const next = value.toUpperCase(); setSchoolCode(next); patch({ schoolCode: next }); setSchoolCodeMessage(null); setSchoolCodeError(null); }}
              autoCapitalize="characters"
              placeholder="SCHOOL-XXXXXXXX"
              placeholderTextColor={colors.textRole.muted}
              style={[styles.schoolCodeInput, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
            />
            <TouchableOpacity
              onPress={linkSchool}
              disabled={schoolCodeBusy}
              accessibilityRole="button"
              accessibilityLabel="Link school code"
              {...a11yState({ disabled: schoolCodeBusy, busy: schoolCodeBusy })}
              style={[styles.schoolCodeButton, { backgroundColor: colors.textRole.primary, opacity: schoolCodeBusy ? 0.6 : 1 }]}
            >
              {schoolCodeBusy ? <ActivityIndicator color={colors.surface.base} /> : <Text style={{ color: colors.surface.base, fontWeight: "800" }}>Link</Text>}
            </TouchableOpacity>
          </View>
          {schoolCodeMessage ? <Text style={[styles.schoolCodeHint, { color: colors.accentRole.success }]}>{schoolCodeMessage}</Text> : null}
          {schoolCodeError ? (
            <Text
              ref={schoolCodeErrorRef}
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              {...({ focusable: true, tabIndex: -1 } as object)}
              style={[styles.schoolCodeHint, { color: colors.accentRole.danger }]}
            >
              {schoolCodeError}
            </Text>
          ) : null}
        </View>
      ) : (
        <TouchableOpacity
          onPress={() => setSchoolCodeOpen(true)}
          accessibilityRole="button"
          style={[styles.schoolCodeCollapsed, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}
        >
          <Text style={[styles.schoolCodeCollapsedText, { color: colors.textRole.secondary }]}>Have a school code? Add it (optional)</Text>
          <Text style={[styles.schoolCodeReveal, { color: colors.accentRole.action }]}>Show</Text>
        </TouchableOpacity>
      )}

        {finishError ? (
          <View
            style={[styles.finishError, { borderColor: colors.accentRole.danger, backgroundColor: colors.surface.subtle }]}
          >
            {/* The alert is the message alone: marking the container
                accessible would swallow the Retry button on native. */}
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              style={[styles.finishErrorText, { color: colors.textRole.primary }]}
            >
              {finishError.message}
            </Text>
            {finishError.refused ? <WorkspaceReturnButton buttonRef={retryRef} /> : (
            <TouchableOpacity
              ref={retryRef}
              onPress={finish}
              disabled={finishing}
              accessibilityRole="button"
              accessibilityLabel={finishError.retryLabel}
              style={[styles.finishRetry, { borderColor: colors.accentRole.danger }]}
            >
              <Text style={[styles.finishRetryText, { color: colors.textRole.primary }]}>Retry</Text>
            </TouchableOpacity>
            )}
          </View>
        ) : null}
      </ScrollView>
      {finishing ? (
        <View style={styles.finishingOverlay} accessibilityRole="progressbar">
          <ActivityIndicator size="large" color={Brand.primaryDeep} />
          <Text style={[styles.finishingTitle, { color: colors.textRole.primary }]}>Opening your guidance</Text>
          <Text style={[styles.finishingHint, { color: colors.textRole.secondary }]}>Your choices are being saved. This screen is locked for a moment.</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  choiceBack: {
    alignSelf: "flex-start",
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingHorizontal: Spacing.sm,
  },
  choiceBackText: {
    fontSize: FontSize.md,
    fontWeight: "800",
  },
  schoolCodeCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  schoolCodeHeader: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  schoolCodeTitle: { fontSize: FontSize.md, fontWeight: "800" },
  schoolCodeHint: { fontSize: FontSize.md, lineHeight: 20 },
  schoolCodeClose: { fontSize: 24, lineHeight: 24 },
  schoolCodeCloseButton: { minWidth: TOUCH_TARGET_MIN, minHeight: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center" },
  schoolCodeCollapsed: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  schoolCodeCollapsedText: { fontSize: FontSize.md, fontWeight: "700" },
  schoolCodeReveal: { fontSize: FontSize.md, fontWeight: "800" },
  schoolCodeRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  schoolCodeInput: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.md },
  schoolCodeButton: { minHeight: 46, minWidth: 72, borderRadius: Radius.sm, alignItems: "center", justifyContent: "center" },
  finishError: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  finishErrorText: { fontSize: FontSize.md, lineHeight: 22, fontWeight: "600" },
  finishRetry: {
    alignSelf: "flex-start",
    minHeight: 44,
    minWidth: 88,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  finishRetryText: { fontSize: FontSize.md, fontWeight: "800" },
  finishingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    gap: Spacing.sm,
    backgroundColor: "rgba(255,255,255,0.86)",
  },
  finishingTitle: { fontSize: FontSize.lg, fontWeight: "900", textAlign: "center" },
  finishingHint: { maxWidth: 320, fontSize: FontSize.md, lineHeight: 22, textAlign: "center" },
});
