import React, { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { universityDifferences } from "@/lib/jsUniversityStep";
import { programmeTrust } from "@/lib/programmeTrust";
import type { JambProgrammeRequirements, JambProgrammeSchool } from "@/lib/careerData";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { RouteButton } from "./RouteButton";
import { SectionLabel } from "./RedesignPrimitives";

const FIRST = 5;

/** How subject requirements differ between the universities that teach one programme, only where a university's own condition is recorded. */
export function UniversityDifferences({ schools, requirements, nameOf }: {
  schools: JambProgrammeSchool[];
  requirements: JambProgrammeRequirements | null;
  nameOf: (school: JambProgrammeSchool) => string;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!schools.length) return null;
  const rows = universityDifferences(schools);
  const without = schools.length - rows.length;
  const text = [styles.body, { color: colors.textRole.secondary }];
  const meta = [styles.meta, { color: colors.textRole.muted }];
  return (
    <View style={[styles.box, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <SectionLabel>How subject requirements differ</SectionLabel>
      <Text style={text}>{rows.length
        ? `${rows.length} of ${schools.length} ${schools.length === 1 ? "university" : "universities"} ${rows.length === 1 ? "has its own condition" : "have their own conditions"} on record, besides the general subjects.`
        : "No university has a condition of its own on record for this programme."}</Text>
      {without ? <Text style={meta}>Nothing recorded does not mean that there is no condition. It means we do not know of one.</Text> : null}
      {rows.length ? <RouteButton label={open ? "Hide the differences" : "Show the differences"} expanded={open} onPress={() => setOpen(!open)} style={styles.start} /> : null}
      {open ? (all ? rows : rows.slice(0, FIRST)).map(({ school, olevel, utme, note }) => {
        const trust = programmeTrust(requirements, school);
        return (
          <View key={school.schoolId} style={[styles.row, { borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.name, { color: colors.textRole.primary }]}>{nameOf(school)}</Text>
            {olevel ? <Text style={text}>O-level: {olevel}</Text> : null}
            {utme ? <Text style={text}>UTME: {utme}</Text> : null}
            {note ? <Text style={text}>Note: {note}</Text> : null}
            {!olevel && !utme && !note ? <Text style={text}>A condition is on record, but its details cannot be shown yet.</Text> : null}
            <Text style={meta}>{[`Information status: ${trust.statusLabel}`, trust.sourceLabel ? `Source: ${trust.sourceLabel}` : null, trust.recordedOn ? `Record processed: ${trust.recordedOn}` : null].filter(Boolean).join(". ")}</Text>
          </View>
        );
      }) : null}
      {open && !all && rows.length > FIRST ? <RouteButton label={`Show all ${rows.length}`} accessibilityLabel={`Show all ${rows.length} universities with their own condition`} variant="quiet" onPress={() => setAll(true)} style={styles.start} /> : null}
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
