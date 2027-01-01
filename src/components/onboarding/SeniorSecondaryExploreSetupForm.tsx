/**
 * SeniorSecondaryExploreSetupForm - setup for SS1 / SS2 explorers.
 *
 * This is pre-JAMB guidance. The form evolves as the student chooses class,
 * stream and goal, instead of showing every possible question at once.
 */
import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { SifterButton } from "../ui";
import { SavedAnswersNotice } from "./SavedAnswersNotice";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { LiveSubjectMultiSelect, MAX_OLEVEL_SUBJECTS } from "./LiveSubjectMultiSelect";
import { SelectField } from "./primitives";
import {
  STREAM_OPTIONS,
  type SchoolStream,
} from "../../lib/waecSubjects";
import type { SetupFormProps } from "../../types/onboarding";
import LocalLegalNotice from "../LocalLegalNotice";
import {
  CONTINUE_HELPER_ID,
  ContinueHelper,
  SUBJECTS_LATER_READY_TEXT,
  seniorSecondaryMissing,
  seniorSecondarySubjectsShort,
} from "./continueHelper";
import { SubjectsLaterToggle } from "./SubjectsLaterToggle";

export function SeniorSecondaryExploreSetupForm({
  value,
  onChange,
  onContinue,
  userId,
}: SetupFormProps) {
  const { colors } = useTheme();
  const ssClass = value.ssClass;
  const stream = value.stream as SchoolStream | undefined;
  // "I'll add my subjects later" is local to this form; nothing is stored.
  // It only applies while the subject requirement is actually unmet.
  const subjectsShort = seniorSecondarySubjectsShort(value);
  const [subjectsLater, setSubjectsLater] = useState(false);
  useEffect(() => {
    if (!subjectsShort) setSubjectsLater(false);
  }, [subjectsShort]);
  const deferred = subjectsLater && subjectsShort;
  const missing = seniorSecondaryMissing(value, { subjectsLater: deferred });

  return (
    <View style={{ gap: Spacing.xl }}>
      <SavedAnswersNotice />
      <View style={{ gap: Spacing.xs }}>
        <Text accessibilityRole="header" style={[styles.heading, { color: colors.text }]}>Which subjects do you take?</Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>
          We use them to show programmes that fit.
        </Text>
      </View>
      <LocalLegalNotice audience="student" />

      {ssClass ? (
        <>
          <SelectField
            label="Your subject stream"
            options={STREAM_OPTIONS}
            value={value.stream}
            placeholder="Choose your stream"
            onSelect={(v) =>
              onChange({
                stream: v as SchoolStream,
              })
            }
          />
        </>
      ) : null}

      {stream ? (
        <View style={{ gap: Spacing.lg }}>
          <LiveSubjectMultiSelect
            label={"Subjects in " + streamLabel(stream)}
            stream={stream}
            examType="olevel"
            value={value.olevelSubjects}
            onChange={(v) => onChange({ olevelSubjects: v as string[] })}
            fixedSubjects={["English Language", "Mathematics"]}
            maxSelected={MAX_OLEVEL_SUBJECTS}
            minSelected={5}
            showSearch
            streamScoped
            helperText="Your stream shows the subjects usually taken on that path. A programme can still ask for a subject that is not in this list. We will show that when you open the programme."
          />
        </View>
      ) : null}

      {stream ? (
        <View style={{ gap: Spacing.lg }}>
          <LiveAdmissionSearchField
            label="A programme you have in mind (optional)"
            value={value.intendedProgramme ?? ""}
            selectedId={value.intendedJambProgrammeId}
            onSelect={(item) => onChange({
              intendedProgramme: item.name,
              intendedJambProgrammeId: item.id || undefined,
            })}
            placeholder="Nursing, Law, Computer Science"
            kind="programme"
          />
        </View>
      ) : null}

      {stream ? (
          <LiveAdmissionSearchField
            label="Your secondary school (optional)"
            value={value.secondarySchoolName ?? ""}
            selectedId={value.secondarySchoolId}
            onSelect={(item) => onChange({
              secondarySchoolName: item.name,
              secondarySchoolId: item.id || undefined,
            })}
            placeholder="Search or type your school name"
            kind="school"
            institutionType="secondary_school"
            allowRegister
            userId={userId}
            helperText="Choose it from the list, or add its name."
          />
      ) : null}

      <View style={{ gap: Spacing.sm }}>
        <ContinueHelper
          missing={missing}
          canDefer={subjectsShort && !deferred}
          readyText={deferred ? SUBJECTS_LATER_READY_TEXT : undefined}
        />
        {subjectsShort ? (
          <SubjectsLaterToggle selected={deferred} onToggle={() => setSubjectsLater((v) => !v)} />
        ) : null}
        <SifterButton
          label="Continue"
          onPress={onContinue}
          disabled={missing.length > 0}
          describedBy={CONTINUE_HELPER_ID}
          variant="track"
          color={Brand.primary}
          size="lg"
          fullWidth
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: FontSize.xxl,
    fontWeight: "900",
    lineHeight: FontSize.xxl * 1.2,
  },
  sub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
});

export default SeniorSecondaryExploreSetupForm;

function streamLabel(stream: SchoolStream): string {
  if (stream === "art") return "Arts";
  if (stream === "technical") return "Technical / vocational";
  return stream[0].toUpperCase() + stream.slice(1);
}
