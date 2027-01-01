import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { SifterButton } from "../ui";
import { SavedAnswersNotice } from "./SavedAnswersNotice";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import type { SetupFormProps } from "../../types/onboarding";
import LocalLegalNotice from "../LocalLegalNotice";
import { CONTINUE_HELPER_ID, ContinueHelper, undergraduateMissing } from "./continueHelper";

/** University-only setup for the current undergraduate user type. */
export function CurrentStudentSetupForm({ value, onChange, onContinue }: SetupFormProps) {
  const { colors } = useTheme();
  const schoolId = value.preferredSchoolId;
  const missing = undergraduateMissing(value);

  return (
    <View style={styles.form}>
      <SavedAnswersNotice />
      <View style={styles.heading}>
        <Text style={[styles.title, { color: colors.text }]}>What do you study?</Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>We will show where your programme can take you.</Text>
      </View>
      <LocalLegalNotice audience="student" />

      <LiveAdmissionSearchField
        label="Your university"
        value={value.schoolName ?? ""}
        selectedId={value.preferredSchoolId}
        onSelect={(item) => onChange({
          institutionType: "university",
          schoolName: item.name,
          preferredSchoolId: item.id || undefined,
          discipline: undefined,
          programmeName: undefined,
          intendedProgramme: undefined,
          intendedJambProgrammeId: undefined,
        })}
        placeholder="Search your university"
        kind="school"
        institutionType="university"
        helperText="Choose it from the list."
      />

      {schoolId ? (
        <LiveAdmissionSearchField
          label="Your programme"
          value={value.programmeName ?? ""}
          selectedId={value.intendedJambProgrammeId}
          onSelect={(item) => onChange({
            programmeName: item.name,
            intendedProgramme: item.name,
            intendedJambProgrammeId: item.id || undefined,
          })}
          placeholder="Search this university's programmes"
          kind="programme"
          schoolId={schoolId}
          helperText="Choose the name your university uses."
        />
      ) : null}

      <View style={styles.continueGroup}>
        <ContinueHelper missing={missing} />
        <SifterButton
          label="Continue"
          onPress={onContinue}
          variant="track"
          color={Brand.primary}
          size="lg"
          fullWidth
          disabled={missing.length > 0}
          describedBy={CONTINUE_HELPER_ID}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.xl },
  continueGroup: { gap: Spacing.sm },
  heading: { gap: Spacing.xs },
  title: { fontSize: FontSize.xxl, fontWeight: "900", lineHeight: FontSize.xxl * 1.2 },
  sub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});

export default CurrentStudentSetupForm;
