/**
 * GraduateSetupForm - setup for the graduate user type.
 *
 * A graduate starts from a programme they have COMPLETED or from skills, tools
 * and methods they have gained, so the programme step is optional: choosing it
 * connects the programme's recorded domain links, skipping it leaves the
 * skills route open. Only fields the starting-point contract stores are
 * collected (university and programme); nothing is asked that would be
 * discarded on save.
 */
import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { SifterButton } from "../ui";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import type { SetupFormProps } from "../../types/onboarding";
import LocalLegalNotice from "../LocalLegalNotice";

export function GraduateSetupForm({ value, onChange, onContinue }: SetupFormProps) {
  const { colors } = useTheme();
  const schoolId = value.preferredSchoolId;

  return (
    <View style={styles.form}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          Tell us what you completed
        </Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>
          Add the university and programme you completed to see the domains it connects to. You can
          skip this and start from your skills, tools and methods instead.
        </Text>
      </View>
      <LocalLegalNotice audience="student" />

      <LiveAdmissionSearchField
        label="University (optional)"
        value={value.schoolName ?? ""}
        selectedId={value.preferredSchoolId}
        onSelect={(item) =>
          onChange({
            institutionType: "university",
            schoolName: item.name,
            preferredSchoolId: item.id || undefined,
            discipline: undefined,
            programmeName: undefined,
            intendedProgramme: undefined,
            intendedProgrammeId: undefined,
            intendedJambProgrammeId: undefined,
          })
        }
        placeholder="Search the university you attended"
        kind="school"
        institutionType="university"
        helperText="Choose your university from the list. If you completed a college, polytechnic or another kind of course, leave this empty and start from your skills, tools and methods instead."
      />

      {schoolId ? (
        <LiveAdmissionSearchField
          label="Programme you completed"
          value={value.programmeName ?? ""}
          selectedId={value.intendedJambProgrammeId}
          onSelect={(item) =>
            onChange({
              programmeName: item.name,
              intendedProgramme: item.name,
              intendedProgrammeId: undefined,
              intendedJambProgrammeId: item.id || undefined,
            })
          }
          placeholder="Search this university's programmes"
          kind="programme"
          schoolId={schoolId}
          helperText="Choose the programme name your university uses so its recorded connections can be shown."
        />
      ) : null}

      <Text style={[styles.note, { color: colors.textMuted }]}>
        Your degree is context for exploring directions. It is not treated as proof of any
        particular skill.
      </Text>

      <SifterButton
        label="Continue"
        onPress={onContinue}
        variant="track"
        color={Brand.primary}
        size="lg"
        fullWidth
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.xl },
  heading: { gap: Spacing.xs },
  title: { fontSize: FontSize.xxl, fontWeight: "900", lineHeight: FontSize.xxl * 1.2 },
  sub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  note: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
});

export default GraduateSetupForm;
