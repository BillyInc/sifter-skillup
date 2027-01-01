import React, { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { AdminShell } from "../../../../src/screens/admin/AdminShell";
import { CompassFonts, FontSize, Spacing, useTheme, webContainer } from "../../../../src/theme";
import { SifterButton } from "../../../../src/components/ui";
import LocalLegalNotice from "../../../../src/components/LocalLegalNotice";
import { canGuideStudents } from "../../../../src/lib/adminSeat";
import { getEducatorProfile } from "../../../../src/lib/educatorProfile";
import { useAuth } from "@/hooks/useAuth";
import { useVisibleStudentName } from "@/hooks/useVisibleStudentName";
import { provisioningData } from "../../../../src/lib/provisioningData";
import { ApiError } from "../../../../src/lib/errors";
import { rememberStudent } from "../../../../src/lib/recentStudents";
import { careerData } from "../../../../src/lib/careerData";
import { guidanceContextQuery, type GuidanceRouteContext } from "../../../../src/lib/guidanceRouteContext";
import { savedGuidanceHref, savedGuidancePathLabel, savedGuidancePlace, type SavedGuidancePlace } from "../../../../src/lib/adminGuidanceResume";

/**
 * A programme chosen in the programme search is saved under its JAMB identity,
 * and the pages after it have to be told that. When the lookup fails the
 * programme page opens, which works for either identity.
 */
async function placeToReopen(path: Record<string, unknown>): Promise<SavedGuidancePlace> {
  const place = savedGuidancePlace(path);
  if (place.step === "search" || place.jambProgrammeId) return place;
  const found = await careerData.getJambProgramme(place.programmeId).catch(() => null);
  if (found?.status === "real" && found.data) return { ...place, jambProgrammeId: place.programmeId };
  if (place.step !== "fields") return place;
  return place.schoolId ? { ...place, step: "university", schoolId: place.schoolId } : { step: "programme", programmeId: place.programmeId };
}

/** A 403 or 404 is an answer about this student, not a connection problem. */
function refusalReason(cause: unknown): string {
  if (!(cause instanceof ApiError) || (cause.status !== 403 && cause.status !== 404)) return "";
  return /^Request failed/.test(cause.message) ? "You do not have access to this student's saved guidance." : cause.message;
}

export default function AdminStudentGuidancePage() {
  const { colors } = useTheme();
  const router = useRouter();
  const { user } = useAuth();
  const [adminType, setAdminType] = useState("");
  const [canGuide, setCanGuide] = useState(true);
  const [resumeState, setResumeState] = useState<"loading" | "failed" | "new" | "resume" | "review">("loading");
  const [saved, setSaved] = useState<{ place: SavedGuidancePlace; label: string }>({ place: { step: "search" }, label: "" });
  const [attempt, setAttempt] = useState(0);
  // Why the server refused, in its own words. Empty when it could not be reached.
  const [refusal, setRefusal] = useState("");
  const params = useLocalSearchParams<{
    userId?: string | string[];
    student_class?: string | string[];
    class_name?: string | string[];
    stream?: string | string[];
    student_type?: string | string[];
  }>();
  const userId = Array.isArray(params.userId) ? params.userId[0] : params.userId;
  const studentName = useVisibleStudentName(userId, user?.id);
  const studentClass = Array.isArray(params.student_class)
    ? params.student_class[0]
    : params.student_class ?? (Array.isArray(params.class_name) ? params.class_name[0] : params.class_name);
  const stream = Array.isArray(params.stream) ? params.stream[0] : params.stream;
  const studentType = Array.isArray(params.student_type) ? params.student_type[0] : params.student_type;
  const contextClass = studentClass || studentType || "";
  const contextUserType = contextClass === "jamb"
    ? "jamb"
    : contextClass === "undergraduate"
      ? "student"
      : "senior_secondary";

  useEffect(() => {
    let active = true;
    getEducatorProfile(user?.id).then((profile) => {
      if (!active) return;
      setAdminType(profile?.organizationType ?? "");
      setCanGuide(canGuideStudents(profile));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => { void rememberStudent(userId, user?.id); }, [userId, user?.id]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    setResumeState("loading");
    void (async () => {
      try {
        const path = (await provisioningData.getGuidancePath(userId))?.path ?? {};
        const place = await placeToReopen(path);
        if (!active) return;
        const resume = path.resume as { status?: string } | undefined;
        setSaved({ place, label: savedGuidancePathLabel(path) });
        setResumeState(
          path.programme?.name && path.university?.name
            ? "review"
            : place.step !== "search" || resume?.status === "in_progress"
              ? "resume"
              : "new",
        );
      } catch (cause) {
        // Never "Start": the student may already have saved guidance.
        if (!active) return;
        setRefusal(refusalReason(cause));
        setResumeState("failed");
      }
    })();
    return () => { active = false; };
  }, [userId, attempt]);

  const guidanceContext: GuidanceRouteContext = {
    className: contextClass,
    userType: contextUserType,
    stream,
    journeyMode: "admin_created_student_guidance",
    guidanceTarget: "authorised_student",
    guidanceStudentId: userId,
    focused: true,
  };

  const openProgrammeSearch = () => {
    if (!userId) return;
    router.push(
      `/(admin)/workspace-explore/admission?mode=programme&admin=1&admin_type=${encodeURIComponent(adminType)}&student_type=${encodeURIComponent(studentType ?? "")}&${guidanceContextQuery({ ...guidanceContext, resumeStage: "setup" })}` as never,
    );
  };

  const openGuidance = () => {
    const href = userId ? savedGuidanceHref(saved.place, guidanceContext) : null;
    if (href) router.push(href as never);
    else openProgrammeSearch();
  };

  return (
    <AdminShell title="Guide student" eyebrow="Student guidance">
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={[styles.content, webContainer as object]}
      >
        <View style={styles.intro}>
          <Text style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>{studentName || "This student"}</Text>
          {contextClass || stream ? <Text style={[styles.contextMeta, { color: colors.textMuted }]}>{[contextClass.toUpperCase(), stream].filter(Boolean).join(" · ")}</Text> : null}
          <Text style={[styles.body, { color: colors.textMuted }]}>What you choose together is saved for this student. You can stop at any point and carry on later.</Text>
        </View>
        {saved.label && resumeState !== "loading" && resumeState !== "failed" ? (
          <View testID="saved-guidance" style={styles.intro}>
            <Text style={[styles.contextLabel, CompassFonts.bodySemibold, { color: colors.textMuted }]}>SAVED SO FAR</Text>
            <Text style={[styles.body, { color: colors.text }]}>{saved.label}</Text>
          </View>
        ) : null}
        {!canGuide ? <Text style={[styles.body, { color: colors.textMuted }]}>Your seat can view students but cannot save guidance for them. Ask the organisation owner if you need to guide this student.</Text>
        : resumeState === "failed" ? <View style={styles.actions}>
          <Text accessibilityRole="alert" style={[styles.body, { color: colors.text }]}>{refusal || "We could not read this student's saved guidance. Check your connection and try again."}</Text>
          <SifterButton label="Try again" onPress={() => setAttempt((value) => value + 1)} variant="track" color={colors.accentRole.action} size="lg" fullWidth />
        </View>
        : <View style={styles.actions}>
          <SifterButton
            label={resumeState === "review" ? "Review student guidance" : resumeState === "resume" ? "Resume student guidance" : "Start student guidance"}
            onPress={openGuidance}
            loading={resumeState === "loading"}
            disabled={!userId || !adminType || resumeState === "loading"}
            variant="track"
            color={colors.accentRole.action}
            size="lg"
            fullWidth
          />
          {resumeState !== "loading" && saved.place.step !== "search" ? <SifterButton
            label="Choose another programme"
            onPress={openProgrammeSearch}
            disabled={!adminType}
            variant="ghost"
            color={colors.accentRole.action}
            size="lg"
            fullWidth
          /> : null}
        </View>}
        <LocalLegalNotice audience="institution" />
      </ScrollView>
    </AdminShell>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: Spacing.xl, gap: Spacing.xl },
  intro: { gap: Spacing.sm, maxWidth: 720 },
  actions: { gap: Spacing.md },
  title: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2 },
  body: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  contextLabel: { fontSize: FontSize.xs, letterSpacing: 0.8 },
  contextMeta: { fontSize: FontSize.md, textTransform: "capitalize" },
});
