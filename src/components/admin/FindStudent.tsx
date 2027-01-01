import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { provisioningData } from "@/lib/provisioningData";
import { canGuideStage } from "@/lib/provisioningStages";
import { getRecentStudents } from "@/lib/recentStudents";
import type { RosterStudent, RosterSummary } from "@/types/institution";

const SHOWN = 5;

export function studentGuidanceHref(student: Pick<RosterStudent, "userId" | "studentClass" | "studentType" | "stream">): string {
  const part = (value?: string | null) => encodeURIComponent(value ?? "");
  return `/(admin)/students/${part(student.userId)}/guidance?student_class=${part(student.studentClass)}&student_type=${part(student.studentType)}&stream=${part(student.stream)}`;
}

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();

/** Every word typed has to start a word of the name, in any order. */
export function findStudents(students: RosterStudent[], query: string): RosterStudent[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return students.filter((student) => {
    const name = fold(student.fullName ?? "").split(/[\s'-]+/);
    return words.every((word) => name.some((part) => part.startsWith(word)));
  });
}

const about = (student: RosterStudent) => {
  const stage = (student.studentClass || student.studentType || "").toUpperCase();
  const stream = student.stream ? student.stream[0].toUpperCase() + student.stream.slice(1) : "";
  return [stage, stream].filter(Boolean).join(" · ");
};

/** "Who are you helping?": a student's name, or one of the last few opened. */
export function FindStudent({ adminId, onWithoutName }: { adminId?: string | null; onWithoutName: () => void }) {
  const { colors } = useTheme();
  const router = useRouter();
  const [roster, setRoster] = useState<RosterSummary | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    setFailed(false);
    provisioningData.getRoster().then(
      (answer) => { if (active) setRoster(answer); },
      () => { if (active) setFailed(true); },
    );
    getRecentStudents(adminId).then((ids) => { if (active) setRecent(ids); });
    return () => { active = false; };
  }, [adminId, attempt]);

  const named = useMemo(() => (roster?.students ?? []).filter((student) => student.visible && student.fullName?.trim()), [roster]);
  const guided = useMemo(() => named.filter(canGuideStage), [named]);
  const typed = query.trim().length > 0;
  const matches = typed ? findStudents(guided, query) : [];
  const opened = recent.map((id) => guided.find((student) => student.userId === id)).filter((student): student is RosterStudent => Boolean(student));
  const rows = typed ? matches.slice(0, SHOWN) : opened;
  const juniorOnly = typed && !matches.length && findStudents(named, query).length > 0;

  const message = failed ? "We could not load your students. Check your connection and try again."
    : !typed ? null
    : !roster ? "Loading your students."
    : juniorOnly ? "This student is in JS1 to JS3. They explore in their own account, so there is no guidance to open here."
    : !matches.length ? "No student with that name. Check the spelling, or add the student first."
    : matches.length > SHOWN ? `${matches.length - SHOWN} more. Keep typing to narrow it down.`
    : null;

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>Who are you helping?</Text>
      <View style={[styles.field, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Feather name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => { if (matches.length === 1) router.push(studentGuidanceHref(matches[0]) as never); }}
          placeholder="Type a student's name"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Find a student by name"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, { color: colors.text }]}
        />
      </View>
      {rows.length ? <View>
        {!typed ? <Text style={[styles.note, { color: colors.textMuted }]}>Opened last</Text> : null}
        {rows.map((student) => (
          <TouchableOpacity key={student.userId} accessibilityRole="button" accessibilityLabel={`Guide ${[student.fullName, about(student)].filter(Boolean).join(", ")}`} onPress={() => router.push(studentGuidanceHref(student) as never)} style={[styles.row, { borderTopColor: colors.border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{student.fullName}</Text>
              {about(student) ? <Text style={[styles.note, { color: colors.textMuted }]}>{about(student)}</Text> : null}
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View> : null}
      {message ? <Text accessibilityLiveRegion="polite" style={[styles.note, { color: colors.textMuted }]}>{message}</Text> : null}
      {failed ? <TouchableOpacity accessibilityRole="button" onPress={() => setAttempt((value) => value + 1)} style={styles.link}><Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>Try again</Text></TouchableOpacity> : null}
      <TouchableOpacity accessibilityRole="button" onPress={onWithoutName} style={styles.link}>
        <Text style={[styles.linkText, CompassFonts.bodySemibold, { color: colors.accent }]}>Help someone without a name</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm },
  title: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2 },
  field: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: 52 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: FontSize.md },
  row: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.sm },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: FontSize.md },
  note: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  link: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
  linkText: { fontSize: FontSize.sm },
});
