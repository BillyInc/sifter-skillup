/**
 * JuniorSecondarySetupForm - setup for the JS1 / JS2 / JS3 user types.
 *
 * Asks only for an optional secondary school and optional interests. It never
 * asks for a stream, subjects, a programme, grades, or any UTME / O-level
 * detail: a JS student is exploring, and a JS3 stream comes from the school,
 * not from self-report. Continue is always available because nothing here is
 * required; the stage was already chosen on the first screen.
 */
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { WRAP_LONG_WORDS } from "../../theme/wrapText";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { SifterButton } from "../ui";
import { SavedAnswersNotice } from "./SavedAnswersNotice";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { CONTINUE_HELPER_ID, ContinueHelper, juniorSecondaryMissing } from "./continueHelper";
import { STAGE_COPY } from "../../lib/beforeYouChoose";
import { addInterest, isJsUserType, MAX_INTERESTS, MAX_INTEREST_LENGTH } from "../../lib/juniorSecondary";
import type { SetupFormProps } from "../../types/onboarding";

/** The shared student notice names streams and subjects, which a JS student is not asked for. */
export const JS_DATA_NOTICE =
  "Your class (JS1 to JS3) and school name are saved to your account, and your school can see them. Until they are saved, they stay on this device only. If you type a school that is not in the list, it may be added as a new school. Your interests stay on this device only. We do not send them to your school or save them to your account. If you sign out, your interests are deleted. If you choose Continue later, they stay on this device until you come back or someone else signs in. If you stay away so long that you have to sign in again, they are deleted the next time Sifter opens online on this device. Nothing you type here decides if you can get into a school or course. Ask a parent, guardian, teacher or counsellor before you share details about yourself.";

export const INTEREST_MESSAGE = {
  contact: "Please do not add names, phone numbers, email addresses or links. Type a short word instead. What you typed is still in the box.",
  duplicate: "That interest is already added.",
  full: `You can add up to ${MAX_INTERESTS} interests. Remove one to add another.`,
  empty: "Type something first.",
} as const;

export function JuniorSecondarySetupForm({ value, onChange, onContinue, userId }: SetupFormProps) {
  const { colors } = useTheme();
  const stage = isJsUserType(value.userType) ? value.userType : null;
  const stageLabel = stage ? STAGE_COPY[stage].label : "JS";
  const interests = value.interestAreas ?? [];
  const [draftText, setDraftText] = useState("");
  const inputRef = useRef<TextInput | null>(null);
  const [status, setStatus] = useState("");
  // Continue pressed with text still typed in the box: that text is added first
  // (same validation), then Continue runs from the render that has it, so the
  // saved profile includes it.
  const [continueAfterAdd, setContinueAfterAdd] = useState(false);
  const missing = juniorSecondaryMissing(value);

  useEffect(() => {
    if (!continueAfterAdd) return;
    setContinueAfterAdd(false);
    onContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continueAfterAdd]);

  const handleContinue = () => {
    if (!draftText.trim()) {
      onContinue();
      return;
    }
    const result = addInterest(interests, draftText);
    if (!result.ok) {
      setStatus(INTEREST_MESSAGE[result.reason]);
      return;
    }
    onChange({ interestAreas: result.interests });
    setDraftText("");
    setContinueAfterAdd(true);
  };

  const submitInterest = () => {
    const result = addInterest(interests, draftText);
    if (result.ok) {
      onChange({ interestAreas: result.interests });
      setDraftText("");
      setStatus(`Added ${result.interests[result.interests.length - 1]}.`);
    } else {
      setStatus(INTEREST_MESSAGE[result.reason]);
    }
  };

  const removeInterest = (item: string) => {
    const next = interests.filter((i) => i !== item);
    onChange({ interestAreas: next.length ? next : undefined });
    setStatus(`Removed ${item}.`);
    // The chip that was pressed is gone: keep keyboard/screen-reader focus on the field.
    inputRef.current?.focus();
  };

  return (
    <View style={styles.form}>
      <SavedAnswersNotice />
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          Set up your {stageLabel} exploration
        </Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>
          {stage ? STAGE_COPY[stage].body : "Tell us a little about you."} Everything on this page is optional.
        </Text>
      </View>
      <View style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <Text style={[styles.lockedLabel, { color: colors.textMuted }]}>DATA USE NOTICE</Text>
        <Text style={[styles.noticeText, { color: colors.textSoft }]}>{JS_DATA_NOTICE}</Text>
      </View>

      <View
        style={[styles.locked, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}
      >
        <Text style={[styles.lockedLabel, { color: colors.textMuted }]}>Your class</Text>
        <Text style={[styles.lockedText, { color: colors.text }]}>{stageLabel}</Text>
      </View>

      <LiveAdmissionSearchField
        label="Your secondary school (optional)"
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
        helperText="Optional. If your school is listed, select it. You can skip this and add it later."
      />

      <View style={styles.interests}>
        <Text nativeID="js-interests-label" accessibilityRole="text" style={[styles.label, { color: colors.textSoft }]}>
          Things you enjoy (optional)
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          Add up to {MAX_INTERESTS}. Do not write names or contact details.
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            ref={inputRef}
            value={draftText}
            onChangeText={(t) => {
              setDraftText(t.slice(0, MAX_INTEREST_LENGTH));
              if (status) setStatus("");
            }}
            onSubmitEditing={submitInterest}
            returnKeyType="done"
            blurOnSubmit={false}
            maxLength={MAX_INTEREST_LENGTH}
            placeholder="Type something you enjoy"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Things you enjoy (optional)"
            {...({ "aria-labelledby": "js-interests-label" } as object)}
            accessibilityHint="Type one thing, then press Enter or the Add button"
            style={[
              styles.input,
              { color: colors.text, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base },
            ]}
          />
          <TouchableOpacity
            onPress={submitInterest}
            accessibilityRole="button"
            accessibilityLabel="Add interest"
            style={[styles.addButton, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.addText, { color: colors.text }]}>Add</Text>
          </TouchableOpacity>
        </View>
        {interests.length ? (
          <View style={styles.chips}>
            {interests.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => removeInterest(item)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item}`}
                style={[styles.chip, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{item}  ×</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        {/* One element, mounted before its text changes: the visible message is
            the live region, so it is announced once. */}
        <Text
          role="status"
          accessibilityLiveRegion="polite"
          aria-live="polite"
          style={[styles.caption, { color: colors.textMuted }]}
        >
          {status}
        </Text>
      </View>

      <View style={{ gap: Spacing.sm }}>
        <ContinueHelper missing={missing} readyText="You can continue. Everything else here is optional." />
        <SifterButton
          label="Continue"
          onPress={handleContinue}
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
  form: { gap: Spacing.xl },
  heading: { gap: Spacing.xs },
  title: { fontSize: FontSize.xxl, fontWeight: "900", lineHeight: FontSize.xxl * 1.2 },
  sub: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  caption: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  label: { fontSize: FontSize.md, fontWeight: "800" },
  notice: { borderWidth: 1, borderRadius: 10, padding: Spacing.md, gap: Spacing.xs },
  noticeText: { fontSize: FontSize.md, lineHeight: 18 },
  locked: { borderWidth: 1, borderRadius: 10, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, gap: 2 },
  lockedLabel: { fontSize: FontSize.md, fontWeight: "800" },
  lockedText: { fontSize: FontSize.md, fontWeight: "900" },
  interests: { gap: Spacing.sm },
  inputRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: TOUCH_TARGET_MIN,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.md,
    fontSize: FontSize.md,
  },
  addButton: {
    minHeight: TOUCH_TARGET_MIN,
    minWidth: 72,
    borderWidth: 1,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  addText: { fontSize: FontSize.md, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  chip: {
    minHeight: TOUCH_TARGET_MIN,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.md,
    justifyContent: "center",
    // A long unbroken interest must wrap inside the chip, not run past the screen.
    maxWidth: "100%",
  },
  chipText: { fontSize: FontSize.md, fontWeight: "700", flexShrink: 1, ...WRAP_LONG_WORDS },
});

export default JuniorSecondarySetupForm;
