import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { canCompareUniversities, groupDifferences, universityDifferences } from "@/lib/jsUniversityStep";
import { programmeTrust } from "@/lib/programmeTrust";
import type { JambProgrammeRequirements, JambProgrammeSchool } from "@/lib/careerData";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { RouteButton } from "./RouteButton";
import { SectionLabel } from "./RedesignPrimitives";

const FIRST = 5;

/** What is on record about school subjects for single universities, only where it is not the general rule again. */
export function UniversityDifferences({ schools, requirements, nameOf }: {
  schools: JambProgrammeSchool[];
  requirements: JambProgrammeRequirements | null;
  nameOf: (school: JambProgrammeSchool) => string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!schools.length) return null;
  const text = [styles.body, { color: colors.textRole.secondary }];
  const meta = [styles.meta, { color: colors.textRole.muted }];
  const box = [styles.box, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }];
  if (!canCompareUniversities(requirements)) {
    return (
      <View style={box}>
        <SectionLabel>How subject requirements can differ</SectionLabel>
        <Text style={text}>We do not have the general subjects for this programme here, so we cannot say which universities differ from them.</Text>
      </View>
    );
  }
  const rows = universityDifferences(schools, requirements);
  const statusOf = (school: JambProgrammeSchool) => programmeTrust(requirements, school).statusLabel;
  const groups = groupDifferences(rows, (row) => statusOf(row.school));
  return (
    <View style={box}>
      <SectionLabel>How subject requirements can differ</SectionLabel>
      <Text style={text}>{rows.length
        ? `For ${rows.length} of ${schools.length} ${schools.length === 1 ? "university" : "universities"}, the record has something about subjects that is not worded like the general subjects.`
        : "For these universities, we have nothing about subjects to show here except the general subjects."}</Text>
      {rows.length ? <Text style={text}>It can ask for another subject, accept another subject, point to another programme, or say almost the same in other words. Check with the university.</Text> : null}
      {rows.length < schools.length ? <Text style={meta}>{rows.length ? "A university that is not listed here can still have its own condition." : "A university can still have its own condition."}</Text> : null}
      {rows.length ? <RouteButton label={open ? "Hide what is recorded" : "Show what is recorded"} expanded={open} onPress={() => setOpen(!open)} style={styles.start} /> : null}
      {open ? (all ? groups : groups.slice(0, FIRST)).map((group) => {
        const { school, olevel, utme, notes, sources, unreadable } = group[0];
        return (
          <View key={school.schoolId} style={[styles.row, { borderColor: colors.borderRole.subtle }]}>
            {group.length > 1 ? <Text style={text}>The same text is on record for these {group.length} universities:</Text> : null}
            <Text style={[styles.name, { color: colors.textRole.primary }]}>{group.map((row) => nameOf(row.school)).join("; ")}</Text>
            {olevel ? <Text style={text}>O-level: {olevel}</Text> : null}
            {utme ? <Text style={text}>UTME: {utme}</Text> : null}
            {notes.map((note) => <Text key={note} style={text}>Note: {note}</Text>)}
            {unreadable ? <Text style={text}>{olevel || utme || notes.length ? "Something else is on record, but it cannot be shown yet." : "Something is on record, but it cannot be shown yet."}</Text> : null}
            <Text style={meta}>{`Information status: ${statusOf(school)}. ${sources.length ? `Source of the note: ${sources.join(", ")}` : "No web address is recorded for the source"}`}</Text>
          </View>
        );
      }) : null}
      {open && !all && groups.length > FIRST ? <RouteButton label={`Show ${groups.length - FIRST} more`} accessibilityLabel={`Show ${groups.length - FIRST} more texts on record for universities`} variant="quiet" onPress={() => setAll(true)} style={styles.start} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.sm, gap: Spacing.xs },
  name: { fontSize: 16, lineHeight: 23, ...CompassFonts.bodySemibold },
  body: { fontSize: 16, lineHeight: 24 },
  meta: { fontSize: FontSize.sm, lineHeight: 20 },
  start: { alignSelf: "flex-start" },
});
