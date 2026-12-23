/**
 * Step-2 setup for SS3 / UTME candidates.
 *
 * Mirrors the admission mechanism with three doors:
 * know_where -> programme + university
 * know_what -> programme only
 * unsure -> strongest subjects -> eligible programmes once data is live
 */
import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { SifterButton } from "../ui";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { SavedAnswersNotice } from "./SavedAnswersNotice";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { LiveSubjectMultiSelect, MAX_OLEVEL_SUBJECTS } from "./LiveSubjectMultiSelect";
import {
  OptionCard,
  ChoiceChips,
  SelectField,
  type ChoiceOption,
} from "./primitives";
import {
  STREAM_OPTIONS,
  type SchoolStream,
} from "../../lib/waecSubjects";
import type {
  SetupFormProps,
  SsDoor,
} from "../../types/onboarding";
import { OlevelGradePicker } from "./OlevelGradePicker";
import { UTME_SCORE_COPY, mergeGrades, removedGradesNotice } from "../../lib/olevelGrades";
import LocalLegalNotice from "../LocalLegalNotice";
import {
  CONTINUE_HELPER_ID,
  ContinueHelper,
  SUBJECTS_LATER_READY_TEXT,
  jambMissing,
  jambSubjectsShort,
} from "./continueHelper";
import { SubjectsLaterToggle } from "./SubjectsLaterToggle";

const DOORS: {
  value: SsDoor;
  title: string;
  subtitle: string;
}[] = [
  {
    value: "unsure",
    title: "I don’t know the programme yet",
    subtitle: "Use your O-level and UTME subjects to narrow the options",
  },
  {
    value: "know_what",
    title: "I know the programme, not the university",
    subtitle: "See universities, official programme names and requirements",
  },
  {
    value: "know_where",
    title: "I know the programme and the university",
    subtitle: "Check the programme at a specific university",
  },
];

const JAMB_PREP_MODES: ChoiceOption[] = [
  { label: "I attend a tutorial centre", value: "tutorial_centre" },
  { label: "I am self-taught", value: "self_taught" },
];

export function JambSetupForm({ value, onChange, onContinue, userId }: SetupFormProps) {
  const { colors } = useTheme();
  const door = value.ssDoor;
  const selectedOlevelSubjects = value.olevelSubjects ?? [];
  const isSs3Student = value.userType === "ss3_secondary";
  const isJambCandidate = value.userType === "jamb";
  // Subjects beyond the ones added for everyone. They are saved, so they stay on screen.
  const hasOwnSubjects = selectedOlevelSubjects.length > 2 || (value.jambSubjects?.length ?? 0) > 1;
  const [showSubjectCheck, setShowSubjectCheck] = useState(door === "unsure" || hasOwnSubjects);
  const previousDoor = useRef(door);
  useEffect(() => {
    // The optional subject check stays as the student left it when moving
    // between the two programme doors; the unsure door always shows it, and
    // leaving that door hides it unless subjects were chosen there.
    if (door === previousDoor.current) return;
    if (door === "unsure") setShowSubjectCheck(true);
    else if (previousDoor.current === "unsure" || previousDoor.current === undefined) setShowSubjectCheck(hasOwnSubjects);
    previousDoor.current = door;
  }, [door, hasOwnSubjects]);
  // The programme set aside by "I don't know the programme yet", so going back brings it back.
  const [setAside, setSetAside] = useState<SetupFormProps["value"] | null>(null);
  const chooseDoor = (next: SsDoor) => {
    if (next === door) return;
    if (next === "unsure") {
      const { intendedProgramme, intendedJambProgrammeId, preferredSchool, preferredSchoolId } = value;
      setSetAside(intendedProgramme || preferredSchool ? { intendedProgramme, intendedJambProgrammeId, preferredSchool, preferredSchoolId } : null);
      onChange({
        ssDoor: next,
        intendedProgramme: undefined,
        intendedJambProgrammeId: undefined,
        preferredSchool: undefined,
        preferredSchoolId: undefined,
      });
      return;
    }
    const kept = { ...value, ...(door === "unsure" ? setAside : null) };
    const university = next === "know_where";
    onChange({
      ssDoor: next,
      intendedProgramme: kept.intendedProgramme,
      intendedJambProgrammeId: kept.intendedJambProgrammeId,
      preferredSchool: university ? kept.preferredSchool : undefined,
      preferredSchoolId: university ? kept.preferredSchoolId : undefined,
    });
  };
  const hasBaseInstitution = isSs3Student
    ? Boolean(value.secondarySchoolId)
    : value.jambPrepMode === "self_taught" || Boolean(value.tutorialCentreId);
  // "I'll add my subjects later" is local to this form; nothing is stored.
  // It only applies on the "I don't know the programme yet" door while its
  // subject requirement is unmet.
  const subjectsShort = jambSubjectsShort(value) && hasBaseInstitution;
  const [subjectsLater, setSubjectsLater] = useState(false);
  useEffect(() => {
    if (!subjectsShort) setSubjectsLater(false);
  }, [subjectsShort]);
  const deferred = subjectsLater && subjectsShort;
  const gradesNotice = removedGradesNotice(value.olevelGrades, selectedOlevelSubjects, value.gradesShown === true);
  const missing = jambMissing(value, { subjectsLater: deferred });

  return (
    <View style={{ gap: Spacing.xl }}>
      <SavedAnswersNotice />
      <LocalLegalNotice audience="student" />
      <View style={{ gap: Spacing.xs }}>
        <Text style={[styles.heading, { color: colors.text }]}>
          {isSs3Student ? "Build your SS3 admission plan" : "Build your JAMB admission plan"}
        </Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>
          Tell us where you are preparing from, then choose the question you want
          answered first. If you already know the programme or university, we will
          show its requirements first. Subjects are only needed when you ask us to
          check your current combination or find options for you.
        </Text>
      </View>

      {isSs3Student ? (
        <LiveAdmissionSearchField
          label="Your secondary school"
          value={value.secondarySchoolName ?? ""}
          selectedId={value.secondarySchoolId}
          onSelect={(item) =>
            onChange({
              secondarySchoolName: item.name,
              secondarySchoolId: item.id || undefined,
            })
          }
          placeholder="Search or type your school name"
          kind="school"
          institutionType="secondary_school"
          allowRegister
          userId={userId}
           helperText="Your school is required. Select it if it is listed, or add its name so it can be connected to your guidance record."
        />
      ) : null}

      {isJambCandidate ? (
        <View style={{ gap: Spacing.lg }}>
          <ChoiceChips
            label="How are you preparing for JAMB?"
            options={JAMB_PREP_MODES}
            value={value.jambPrepMode}
            onChange={(v) =>
              onChange({
                jambPrepMode: v,
                tutorialCentreName: v === "self_taught" ? undefined : value.tutorialCentreName,
                tutorialCentreId: v === "self_taught" ? undefined : value.tutorialCentreId,
              })
            }
          />
          {value.jambPrepMode === "tutorial_centre" ? (
            <LiveAdmissionSearchField
              label="Your tutorial centre"
              value={value.tutorialCentreName ?? ""}
              selectedId={value.tutorialCentreId}
              onSelect={(item) =>
                onChange({
                  tutorialCentreName: item.name,
                  tutorialCentreId: item.id || undefined,
                })
              }
              placeholder="Search or type your tutorial centre"
              kind="school"
              institutionType="tutorial_centre"
                allowRegister
                userId={userId}
                helperText="Choose your tutorial centre if it is listed, or add its name. You can also choose self-taught."
            />
          ) : null}
        </View>
      ) : null}

      {hasBaseInstitution ? (
        <>
      <View style={{ gap: Spacing.md }}>
        <Text style={[styles.sectionLabel, { color: colors.text }]}>What would you like to find out first?</Text>
        {DOORS.map((d) => (
          <OptionCard
            key={d.value}
            title={d.title}
            subtitle={d.subtitle}
            selected={door === d.value}
            onPress={() => chooseDoor(d.value)}
          />
        ))}
        {door === "unsure" && setAside ? (
          <Text role="status" accessibilityLiveRegion="polite" style={[styles.caption, { color: colors.textMuted }]}>
            {`If you continue with this choice, ${[setAside.intendedProgramme, setAside.preferredSchool].filter(Boolean).join(" at ")} will no longer be saved in your plan. Choose your earlier option to keep it.`}
          </Text>
        ) : null}
      </View>

      {door && (door === "unsure" || showSubjectCheck) ? (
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
      ) : null}
      {door && value.stream ? (
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          Your stream helps us organise subject guidance. We will not call a
          programme a match until its UTME and O-level requirements are checked.
        </Text>
      ) : null}

      {door && door !== "unsure" ? (
        <View style={{ gap: Spacing.xs }}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setShowSubjectCheck((current) => !current)}
            style={[styles.subjectCheckButton, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.subjectCheckText, { color: colors.accentRole.action }]}>
              {showSubjectCheck ? "Hide optional subject check" : "Check my subjects against this programme"}
            </Text>
          </TouchableOpacity>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            You can continue without entering subjects. We will show the official
            O-level and UTME requirements on the next screen.
          </Text>
        </View>
      ) : null}

      {value.stream && door && (door === "unsure" || showSubjectCheck) ? (
        <LiveSubjectMultiSelect
          label="Your WAEC/NECO subjects"
          stream={value.stream}
          examType="olevel"
          value={value.olevelSubjects}
          onChange={(v) =>
            // Grades stay in the form, so choosing a subject again brings its
            // grade back. The ones Continue would remove are named below.
            onChange({ olevelSubjects: v as string[] })
          }
          minSelected={5}
          maxSelected={MAX_OLEVEL_SUBJECTS}
          fixedSubjects={["English Language", "Mathematics"]}
          showSearch
          streamScoped
          helperText="Your stream shows the subjects usually taken on that path. A programme can still ask for a subject that is not in this list. We will show that when you open the programme."
        />
      ) : null}

      {value.stream && door && (door === "unsure" || showSubjectCheck) && selectedOlevelSubjects.length ? (
        <OlevelGradePicker
          subjects={selectedOlevelSubjects}
          grades={value.olevelGrades}
          examBody={value.olevelExamBody}
          onChange={({ grades, examBody }) =>
            onChange({ olevelGrades: mergeGrades(value.olevelGrades, grades, selectedOlevelSubjects), olevelExamBody: examBody })
          }
        />
      ) : null}

      {value.stream && door && (door === "unsure" || showSubjectCheck) ? (
        <LiveSubjectMultiSelect
          label="Your UTME/JAMB subjects"
          stream={value.stream}
          examType="utme"
          value={value.jambSubjects}
          onChange={(v) => onChange({ jambSubjects: v as string[] })}
          minSelected={4}
          maxSelected={4}
          showSearch
          streamScoped
          fixedSubjects={["English Language"]}
          helperText="Use of English is fixed. Choose 3 other UTME subjects from your selected stream. Cross-listed subjects appear in every applicable stream. Exact programme and institution combinations are checked separately and take priority."
        />
      ) : null}
      {value.stream && door && (door === "unsure" || showSubjectCheck) ? (
        <Text style={[styles.caption, { color: colors.textMuted }]}>{UTME_SCORE_COPY}</Text>
      ) : null}

      {door === "know_where" ? (
        <View style={{ gap: Spacing.lg }}>
          <LiveAdmissionSearchField
            label="Programme you want to study"
            value={value.intendedProgramme ?? ""}
            selectedId={value.intendedJambProgrammeId}
            onSelect={(item) =>
              onChange({
                intendedProgramme: item.name,
                intendedJambProgrammeId: item.id || undefined,
              })
            }
            placeholder="e.g. Mechanical Engineering"
            kind="programme"
          />
          <LiveAdmissionSearchField
            label="Preferred university"
            value={value.preferredSchool ?? ""}
            selectedId={value.preferredSchoolId}
            onSelect={(item) =>
              onChange({
                preferredSchool: item.name,
                preferredSchoolId: item.id || undefined,
                preferredInstitutionType: "university",
              })
            }
            placeholder="Search universities"
            kind="school"
            institutionType="university"
            helperText="Choose a university from the list. We will check the programme and university requirements together."
          />
        </View>
      ) : null}

      {door === "know_what" ? (
        <View style={{ gap: Spacing.lg }}>
          <LiveAdmissionSearchField
            label="Programme you want to study"
            value={value.intendedProgramme ?? ""}
            selectedId={value.intendedJambProgrammeId}
            onSelect={(item) =>
              onChange({
                intendedProgramme: item.name,
                intendedJambProgrammeId: item.id || undefined,
              })
            }
            placeholder="e.g. Economics"
            kind="programme"
          />
          <Text style={[styles.note, { color: colors.textMuted }]}>
            We will show universities with this exact programme identity.
            If a different JAMB programme name appears, it will be shown as a
            separate programme with its own universities and requirements.
          </Text>
        </View>
      ) : null}

      {door === "unsure" ? (
        <View style={{ gap: Spacing.lg }}>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            We will show programmes that accept this combination, explain any
            missing O-level requirement, and then show the universities with
            the programme.
          </Text>
        </View>
      ) : null}
        </>
      ) : null}

      <View style={{ gap: Spacing.sm }}>
        <View role="status" accessibilityLiveRegion="polite" testID="removed-grades-notice">
          {gradesNotice ? <Text style={[styles.note, { color: colors.text }]}>{gradesNotice}</Text> : null}
        </View>
        <ContinueHelper
          missing={missing}
          canDefer={subjectsShort && !deferred}
          deferStream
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
  note: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  caption: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  sectionLabel: { fontSize: FontSize.md, fontWeight: "800" },
  subjectCheckButton: {
    alignSelf: "flex-start",
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  subjectCheckText: { fontSize: FontSize.md, fontWeight: "800" },
});

export default JambSetupForm;
