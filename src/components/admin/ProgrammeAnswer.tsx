import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { StepList } from "@/components/admin/StepList";
import { connectionOrder, programmeRecords } from "@/screens/admin/programmeEvidence";
import { withoutCapitals } from "@/lib/programmeName";
import { CompassFonts, FontSize, Spacing, useTheme } from "@/theme";
import type { ProgrammeSkillCoverage } from "@/types/institution";

const SHOWN = 5;
const KIND: Record<string, string> = { skill: "Skill", competency: "Skill", tool: "Tool", certification: "Certification" };
const HOW_CLOSE: Record<string, string> = { direct: "Leads here directly", functional: "Useful here too", adjacent: "Possible with more learning" };

/** The courses on record, each with what a student learns in it. */
export function taughtCourses(report: ProgrammeSkillCoverage): { name: string; outcomes: string[] }[] {
  const courses = new Map<string, string[]>();
  for (const row of report.curriculumEvidence ?? []) {
    if (!row.studentDisplay || row.dataState !== "source_backed") continue;
    const name = row.courseTitle || row.courseCode || "Across the programme";
    const text = (row.studentText ?? "").trim().replace(/^You will\s+/i, "Students will ");
    courses.set(name, [...(courses.get(name) ?? []), ...(text ? [text] : [])]);
  }
  return [...courses].map(([name, outcomes]) => ({ name, outcomes }));
}

/** Skills, tools and certifications with a checked source that connected jobs use and the course record does not mention. */
export function notOnRecord(report: ProgrammeSkillCoverage) {
  const records = programmeRecords(report);
  const once = new Map<string, { name: string; kind: string; places: string[] }>();
  for (const { resource, places } of [...records.role, ...records.subgroup, ...records.domain]) {
    const key = resource.name.trim().toLocaleLowerCase();
    if (!KIND[resource.kind] || resource.state !== "bridge" || once.has(key)) continue;
    once.set(key, { name: resource.name, kind: KIND[resource.kind], places });
  }
  return [...once.values()];
}

/** One programme in three answers: what it teaches, where it leads, and what its record leaves out. */
export function ProgrammeAnswer({ report }: { report: ProgrammeSkillCoverage }) {
  const { colors } = useTheme();
  const router = useRouter();
  const courses = taughtCourses(report);
  const fields = [...report.domains].sort((a, b) => connectionOrder(a.matchType) - connectionOrder(b.matchType) || a.domainName.localeCompare(b.domainName));
  const missing = notOnRecord(report);
  const note = (text: string) => <Text style={[styles.note, { color: colors.textMuted }]}>{text}</Text>;
  const heading = (text: string) => <Text accessibilityRole="header" style={[styles.heading, CompassFonts.displayBold, { color: colors.text }]}>{text}</Text>;
  const row = (key: string, name: string, about?: string) => (
    <View key={key} style={[styles.row, { borderTopColor: colors.border }]}>
      <View style={styles.rowText}>
        <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{name}</Text>
        {about ? note(about) : null}
      </View>
    </View>
  );
  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.text }]}>{withoutCapitals(report.jambProgrammeName ?? report.programmeName)}</Text>
      <View style={styles.section}>
        {heading("What it teaches")}
        {courses.length ? <>
          {note("From the national curriculum. Your university may teach more.")}
          <View><StepList items={courses} step={SHOWN} noun="courses" render={(course) => row(course.name, course.name, course.outcomes[0])} /></View>
        </> : note("The courses in this programme are not recorded yet.")}
      </View>
      {fields.length ? <View style={styles.section}>
        {heading("Where it leads")}
        <View><StepList items={fields} step={SHOWN} noun="fields" render={(field) => (
          <TouchableOpacity key={field.domainId} accessibilityRole="button" accessibilityLabel={`${field.domainName}. ${HOW_CLOSE[field.matchType] ?? "Connected"}. Open the field`} onPress={() => router.push(`/(admin)/workspace-explore/domain/${encodeURIComponent(field.domainId)}` as never)} style={[styles.row, { borderTopColor: colors.border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.name, CompassFonts.bodySemibold, { color: colors.text }]}>{field.domainName}</Text>
              {HOW_CLOSE[field.matchType] ? note(HOW_CLOSE[field.matchType]) : null}
            </View>
            <Feather name="chevron-right" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )} /></View>
      </View> : null}
      {missing.length ? <View style={styles.section}>
        {heading("What connected jobs need that is not recorded in it")}
        {note("It may still be taught. Use this as a list of questions for a course review.")}
        <View><StepList items={missing} step={SHOWN} noun="items" render={(item) => row(item.name, item.name, [item.kind, item.places[0]].filter(Boolean).join(" · "))} /></View>
      </View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xl },
  title: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.2 },
  section: { gap: Spacing.sm },
  heading: { fontSize: FontSize.lg },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: Spacing.sm },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: FontSize.md },
  note: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
});
