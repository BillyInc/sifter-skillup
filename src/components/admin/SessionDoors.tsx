import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { guidanceContextQuery } from "@/lib/guidanceRouteContext";

export type SessionJourney = "full" | "programme_to_role" | "programme_preview" | "guided_subject_discovery" | "utme_only" | "olevel_only" | "universities_only";
type Door = { value: SessionJourney; title: string; body: string };

/** What the student already knows decides where the session starts. */
export const SESSION_DOORS: Door[] = [
  { value: "programme_to_role", title: "The programme and the university", body: "See what that university asks for, then where the programme leads." },
  { value: "programme_preview", title: "The programme, but not the university", body: "See the programme, then the universities that offer it." },
  { value: "guided_subject_discovery", title: "Neither yet", body: "Start from their subjects and find programmes that fit." },
];

export const OTHER_SESSION_DOORS: Door[] = [
  { value: "utme_only", title: "Check UTME subjects only", body: "O-level subjects still need checking afterwards." },
  { value: "olevel_only", title: "Check O-level subjects only", body: "UTME subjects still need checking afterwards." },
  { value: "universities_only", title: "Look at universities only", body: "Addresses, requirements and notes." },
];

/** The address of a session that saves nothing about the student. */
export function sessionHref(value: SessionJourney, organizationType: string | null | undefined, entryPath: string): string {
  const fromSubjects = value === "full" || value === "utme_only" || value === "olevel_only" || value === "guided_subject_discovery";
  const examType = value === "utme_only" ? "utme" : value === "olevel_only" ? "olevel" : fromSubjects ? "combined" : "";
  const params = [
    `mode=${fromSubjects ? "subjects" : "programme"}`,
    "admin=1",
    `admin_type=${encodeURIComponent(organizationType ?? "")}`,
    `journey=${encodeURIComponent(value)}`,
    examType ? `exam_type=${examType}` : "",
    guidanceContextQuery({ className: "JAMB", userType: "jamb", journeyMode: value, guidanceTarget: "provider_session", resumeStage: "setup", entryPath, focused: true }),
  ].filter(Boolean).join("&");
  return `/(admin)/workspace-explore/admission?${params}`;
}

export function SessionDoors({ doors = SESSION_DOORS, organizationType, entryPath }: { doors?: Door[]; organizationType?: string | null; entryPath: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={styles.doors}>
      {doors.map((door) => (
        <TouchableOpacity key={door.value} accessibilityRole="button" accessibilityLabel={`${door.title}. ${door.body}`} onPress={() => router.push(sessionHref(door.value, organizationType, entryPath) as never)} style={[styles.door, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.text}>
            <Text style={[styles.title, CompassFonts.bodySemibold, { color: colors.text }]}>{door.title}</Text>
            <Text style={[styles.body, { color: colors.textMuted }]}>{door.body}</Text>
          </View>
          <Feather name="chevron-right" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

/** The question above the doors, and the promise beside it. */
export function SessionQuestion() {
  const { colors } = useTheme();
  return (
    <View style={styles.question}>
      <Text accessibilityRole="header" style={[styles.heading, CompassFonts.displayBold, { color: colors.text }]}>What does the student already know?</Text>
      <Text style={[styles.body, { color: colors.textMuted }]}>Nothing about the student is saved.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  question: { gap: Spacing.xs },
  heading: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2 },
  doors: { gap: Spacing.sm },
  door: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: FontSize.md },
  body: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
