import React, { useEffect, useRef, useState } from "react";
import { View, StyleSheet, ScrollView, Text, TouchableOpacity, TextInput, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";

import { Brand, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";
import { useAuth } from "@/hooks/useAuth";
import { API } from "@/lib/api";
import { ApiError } from "@/lib/errors";
import { saveStartingPoint } from "@/lib/startingPoint";
import { careerData } from "@/lib/careerData";
import { pruneGrades } from "@/lib/olevelGrades";
import {
  clearOnboardingDraft,
  getOnboardingDraft,
  patchOnboardingDraft,
} from "@/lib/onboardingDraft";
import type { StartingPointProfile, UserType } from "@/types/onboarding";
import { Stepper } from "@/components/onboarding/primitives";
import { SeniorSecondaryExploreSetupForm } from "@/components/onboarding/SeniorSecondaryExploreSetupForm";
import { JambSetupForm } from "@/components/onboarding/JambSetupForm";
import { CurrentStudentSetupForm } from "@/components/onboarding/CurrentStudentSetupForm";
import { OnboardingBackGuard } from "@/components/onboarding/OnboardingBackGuard";
import { studentAccountApi } from "@/lib/provisioningData";
import { setPendingPostAuthRedirect } from "@/lib/postAuthRedirect";
import {
  guidanceContextQuery,
  type GuidanceRouteContext,
} from "@/lib/guidanceRouteContext";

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
    entryPath: "/onboarding",
    focused: true,
  };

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
    if (olevelSubjects) {
      return guidanceHref("/(tabs)/explore/admission", [
        "mode=subjects",
        "exam_type=olevel",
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
      return guidanceHref("/(tabs)/explore/admission", [
        "mode=subjects",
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
export const FINISH_ERROR_SESSION =
  "Your session has ended, so your details were not saved. Sign in again to continue.";

export function finishErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return error.status === 401 || error.status === 403
      ? FINISH_ERROR_SESSION
      : FINISH_ERROR_SERVER;
  }
  // No server response at all: offline, DNS, or a request timeout.
  return FINISH_ERROR_NETWORK;
}

export default function OnboardingFlow({
  initialPersona,
  initialProfile,
  onBackToChoices,
}: {
  initialPersona?: UserType;
  initialProfile?: Partial<StartingPointProfile>;
  onBackToChoices?: () => void;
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
  const [finishError, setFinishError] = useState<string | null>(null);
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
  // State (not a ref) so the patch effect below runs once the draft has been
  // read, writing the stage key and profile even when no draft existed.
  const [draftLoaded, setDraftLoaded] = useState(false);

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
            setProfile((prev) => ({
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
    patchOnboardingDraft(user?.id, {
      mode: "student",
      ...(stageKey ? { choice: stageKey as UserType } : {}),
      step,
      studentProfile: profile,
    }).catch(() => {});
  }, [draftLoaded, initialPersona, profile, step, user?.id]);

  const patch = (p: Partial<StartingPointProfile>) =>
    setProfile((prev) => ({ ...prev, ...p }));

  const finish = async () => {
    if (finishInFlight.current) return;
    finishInFlight.current = true;
    setFinishError(null);
    setFinishing(true);
    completedAtRef.current ??= new Date().toISOString();
    const full: StartingPointProfile = {
      userType: profile.userType ?? initialPersona ?? "student",
      ...profile,
      completedAt: completedAtRef.current,
    };
    try {
      await saveStartingPoint(full, user?.id);
      // Optional self-reported O-level grades go to the versioned grade store
      // (a new version; earlier versions are kept). Best effort: never blocks.
      const gradeSubjects = full.olevelSubjects ?? [];
      const grades = pruneGrades(full.olevelGrades, gradeSubjects);
      if (
        (full.userType === "jamb" || full.userType === "ss3_secondary") &&
        Object.keys(grades).length
      ) {
        careerData.saveSubjectGrades(full.olevelExamBody ?? "waec", grades).catch(() => {});
      }
      // Initial guidance setup is complete once this form is saved. The
      // programme/university decision may continue in Discovery and must not
      // keep the account trapped behind the onboarding guard.
      await API.completeOnboarding({ account_type: "student" });
    } catch (error) {
      // Not saved: stay on the final step with the form and draft untouched
      // and let the user retry. Navigation happens only on success.
      finishInFlight.current = false;
      setFinishing(false);
      setFinishError(finishErrorMessage(error));
      return;
    }
    // The account is now completed server-side; nothing below may report a
    // failure or block navigation.
    try {
      // AuthLayout sees the completed account during refreshUser and may
      // redirect immediately. Queue the journey destination first so that
      // completing onboarding never falls back to generic Home.
      setPendingPostAuthRedirect(nextHrefForStartingPoint(full), user?.id);
      await refreshUser();
      if (!needsAdmissionResolution(full)) {
        await clearOnboardingDraft(user?.id);
      }
    } catch {
      // Best effort: the draft is cleared on the next completed visit.
    }
    completedAtRef.current = null;
    finishInFlight.current = false;
    setFinishing(false);
    router.replace(nextHrefForStartingPoint(full) as never);
  };

  const linkSchool = async () => {
    const code = schoolCode.trim();
    if (!code || schoolCodeBusy) return;
    setSchoolCodeBusy(true);
    setSchoolCodeMessage(null);
    try {
      const result = await studentAccountApi.affiliate(code);
      setSchoolCodeMessage(`Linked to ${result.schoolName ?? "your school"}.`);
    } catch (e) {
      setSchoolCodeMessage((e as Error)?.message ?? "That school code could not be linked yet.");
    } finally {
      setSchoolCodeBusy(false);
    }
  };

  const setupProps = {
    value: profile,
    onChange: patch,
    onContinue: finish,
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface.base }}>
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
            style={styles.choiceBack}
          >
            <Text style={styles.choiceBackText}>Back to user selection</Text>
          </TouchableOpacity>
        ) : null}
        <Stepper step={step} total={1} />

      {schoolCodeOpen ? (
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
              hitSlop={8}
            >
              <Text style={[styles.schoolCodeClose, { color: colors.textRole.muted }]}>×</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.schoolCodeRow}>
            <TextInput
              value={schoolCode}
              onChangeText={(value) => { const next = value.toUpperCase(); setSchoolCode(next); patch({ schoolCode: next }); setSchoolCodeMessage(null); }}
              autoCapitalize="characters"
              placeholder="SCHOOL-XXXXXXXX"
              placeholderTextColor={colors.textRole.muted}
              style={[styles.schoolCodeInput, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
            />
            <TouchableOpacity onPress={linkSchool} disabled={schoolCodeBusy} style={[styles.schoolCodeButton, { backgroundColor: colors.textRole.primary, opacity: schoolCodeBusy ? 0.6 : 1 }]}>
              {schoolCodeBusy ? <ActivityIndicator color={colors.surface.inverse} /> : <Text style={{ color: colors.surface.inverse, fontWeight: "800" }}>Link</Text>}
            </TouchableOpacity>
          </View>
          {schoolCodeMessage ? <Text style={[styles.schoolCodeHint, { color: colors.accentRole.success }]}>{schoolCodeMessage}</Text> : null}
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
        </View>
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
              {finishError}
            </Text>
            <TouchableOpacity
              onPress={finish}
              disabled={finishing}
              accessibilityRole="button"
              accessibilityLabel="Retry saving your details"
              style={[styles.finishRetry, { borderColor: colors.accentRole.danger }]}
            >
              <Text style={[styles.finishRetryText, { color: colors.textRole.primary }]}>Retry</Text>
            </TouchableOpacity>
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
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
  },
  choiceBackText: {
    color: Brand.primaryDeep,
    fontSize: FontSize.sm,
    fontWeight: "800",
  },
  schoolCodeCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  schoolCodeHeader: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  schoolCodeTitle: { fontSize: FontSize.md, fontWeight: "800" },
  schoolCodeHint: { fontSize: FontSize.xs, lineHeight: 17 },
  schoolCodeClose: { fontSize: 24, lineHeight: 24 },
  schoolCodeCollapsed: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  schoolCodeCollapsedText: { fontSize: FontSize.sm, fontWeight: "700" },
  schoolCodeReveal: { fontSize: FontSize.sm, fontWeight: "800" },
  schoolCodeRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  schoolCodeInput: { flex: 1, minHeight: 46, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.md },
  schoolCodeButton: { minHeight: 46, minWidth: 72, borderRadius: Radius.sm, alignItems: "center", justifyContent: "center" },
  finishError: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  finishErrorText: { fontSize: FontSize.sm, lineHeight: 20, fontWeight: "600" },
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
  finishRetryText: { fontSize: FontSize.sm, fontWeight: "800" },
  finishingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    gap: Spacing.sm,
    backgroundColor: "rgba(255,255,255,0.86)",
  },
  finishingTitle: { fontSize: FontSize.lg, fontWeight: "900", textAlign: "center" },
  finishingHint: { maxWidth: 320, fontSize: FontSize.sm, lineHeight: 20, textAlign: "center" },
});
