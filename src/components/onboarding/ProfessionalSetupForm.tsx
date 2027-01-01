/**
 * ProfessionalSetupForm - setup for the professional user type.
 *
 * A professional starts from a self-described work stack: a current role and the
 * skills, tools and methods they use, typed in their own words, plus one of two
 * goals (grow in the current role, or explore a transition). Nothing is
 * suggested, matched or invented: the stack is context, not proof of skill.
 * Continue saves the stack and goal to the account only when the notice on
 * screen says so; otherwise they stay on this device. Contact details are
 * refused.
 */
import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from "react-native";
import { useTheme, Spacing, FontSize, Brand } from "../../theme";
import { TOUCH_TARGET_MIN } from "../../theme/touchTarget";
import { SifterButton } from "../ui";
import { CONTINUE_HELPER_ID, ContinueHelper } from "./continueHelper";
import { SavedAnswersNotice } from "./SavedAnswersNotice";
import { a11yState, radioGroupKeys, SpacePressable, webNoTabStop } from "./a11y";
import {
  GOAL_COPY,
  MAX_ROLE_LENGTH,
  MAX_STACK_ITEMS,
  MAX_STACK_ITEM_LENGTH,
  PROFESSIONAL_GOALS,
  STACK_ACCOUNT_NOTICE,
  STACK_CHECKING_NOTICE,
  STACK_CONTEXT_NOTE,
  STACK_CHOICE_ERROR,
  STACK_CHOICE_NOTE,
  STACK_CHOICE_TITLE,
  STACK_DEVICE_NOTICE,
  STACK_MESSAGE,
  accountVersion,
  addStackItem,
  chooseAccountVersion,
  professionalMissing,
  readProfessional,
  sameVersion,
  sanitiseStack,
  validateRole,
  withPlanCopyNote,
  type StoredProfessional,
} from "../../lib/professionalStack";
import { checkProfessionalAccount } from "../../lib/professionalAccount";
import type { SetupFormProps } from "../../types/onboarding";

type SaveMode = "checking" | "account" | "device";
const SAVE_NOTICE: Record<SaveMode, string> = {
  checking: STACK_CHECKING_NOTICE,
  account: STACK_ACCOUNT_NOTICE,
  device: STACK_DEVICE_NOTICE,
};
export const professionalDataNotice = (mode: SaveMode) =>
  `${withPlanCopyNote(SAVE_NOTICE[mode])} ${STACK_CONTEXT_NOTE} Do not enter names, employers' contact details or other personal information.`;

export function ProfessionalSetupForm({ value, onChange, onContinue, userId }: SetupFormProps) {
  const { colors } = useTheme();
  const stack = value.professionalStack ?? { items: [] };
  const goal = value.professionalGoal;
  const [roleText, setRoleText] = useState(stack.role ?? "");
  const [roleError, setRoleError] = useState("");
  const [itemText, setItemText] = useState("");
  const [status, setStatus] = useState("");
  const [continueError, setContinueError] = useState("");
  const itemRef = useRef<TextInput | null>(null);
  const [continueAfterAdd, setContinueAfterAdd] = useState(false);
  const missing = professionalMissing(value);

  // Where Continue will save. Settles once; a late answer cannot change the
  // notice after "this device only" has been shown.
  const [saveMode, setSaveMode] = useState<SaveMode>("checking");
  const continued = useRef(false);
  const touched = useRef(false);

  // The account's version, and the account version this form started from (or
  // was told to replace). While they differ and the form holds something else
  // again, the person chooses before Continue. This compares with the account as
  // read when the form opened: across devices the last save wins.
  const [account, setAccount] = useState<StoredProfessional | null>(null);
  const [base, setBase] = useState<StoredProfessional | null>(null);
  const current = {
    stack: sanitiseStack({ role: roleText, items: [...stack.items, itemText] }),
    goal,
  };
  const conflict = account && !sameVersion(current, account) && !sameVersion(base, account) ? account : null;

  // What this form last put into (or found in) the value. Anything else there
  // was set from outside, e.g. by a draft that loaded late.
  const valueRef = useRef(value);
  valueRef.current = value;
  const own = useRef({ stack: value.professionalStack, goal: value.professionalGoal });
  const change = (patch: Parameters<typeof onChange>[0]) => {
    if ("professionalStack" in patch) own.current.stack = patch.professionalStack;
    if ("professionalGoal" in patch) own.current.goal = patch.professionalGoal;
    onChange(patch);
  };
  const fill = (saved: StoredProfessional) => {
    change({ professionalStack: saved.stack, professionalGoal: saved.goal });
    setRoleText(saved.stack.role ?? "");
    setBase(saved.sync === "account" ? saved : null);
  };

  // Editing: when the form is still empty, bring back this device's saved
  // stack. Never overwrites anything typed or resumed meanwhile.
  const hydrated = useRef(false);
  const hydrate = () => {
    if (!userId) return;
    void readProfessional(userId).then((saved) => {
      const now = valueRef.current;
      if (!saved || touched.current || now.professionalStack || now.professionalGoal) return;
      fill(saved);
    });
  };
  useEffect(() => {
    if (hydrated.current || !userId) return;
    hydrated.current = true;
    hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (value.professionalStack === own.current.stack && value.professionalGoal === own.current.goal) return;
    own.current = { stack: value.professionalStack, goal: value.professionalGoal };
    setBase(null);
    if (!touched.current) setRoleText(value.professionalStack?.role ?? "");
    if (!value.professionalStack && !value.professionalGoal) hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.professionalStack, value.professionalGoal]);

  // The account may hold a newer copy (or the only one, on a new device). It is
  // filled in only while the form is empty or still holds a copy that came from
  // the account; otherwise the person is asked (see `conflict`).
  const baseRef = useRef(base);
  baseRef.current = base;
  useEffect(() => {
    if (!userId) {
      setSaveMode("device");
      return;
    }
    let live = true;
    setSaveMode("checking");
    void checkProfessionalAccount(userId).then(async (ok) => {
      const saved = ok ? await readProfessional(userId) : null;
      if (!live) return;
      // Continue pressed while checking: this save stays on the device, as shown.
      if (continued.current) return setSaveMode("device");
      setSaveMode(ok ? "account" : "device");
      if (!ok) return;
      setAccount(accountVersion(userId));
      const now = valueRef.current;
      const empty = !now.professionalStack && !now.professionalGoal;
      if (saved?.sync === "account" && !touched.current && (empty || baseRef.current)) fill(saved);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!continueAfterAdd) return;
    setContinueAfterAdd(false);
    onContinue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continueAfterAdd]);

  const pickAccountVersion = () => {
    void chooseAccountVersion(userId).then((saved) => {
      if (!saved) return;
      fill(saved);
      setRoleError("");
      setItemText("");
      setContinueError("");
    });
  };
  const keepThisVersion = () => {
    setContinueError("");
    setBase(account);
  };

  /** Commits the role box; false when it holds contact-like text. */
  const commitRole = (): boolean => {
    const result = validateRole(roleText);
    if (!result.ok) {
      setRoleError(STACK_MESSAGE.roleContact);
      return false;
    }
    setRoleError("");
    if (result.role !== stack.role) change({ professionalStack: { ...stack, role: result.role } });
    return true;
  };

  const submitItem = () => {
    touched.current = true;
    const result = addStackItem(stack.items, itemText);
    if (result.ok) {
      change({ professionalStack: { ...stack, items: result.items } });
      setItemText("");
      setStatus(`Added ${result.items[result.items.length - 1]}.`);
    } else {
      setStatus(STACK_MESSAGE[result.reason]);
    }
  };

  const removeItem = (item: string) => {
    touched.current = true;
    change({ professionalStack: { ...stack, items: stack.items.filter((i) => i !== item) } });
    setStatus(`Removed ${item}.`);
    setContinueError("");
    itemRef.current?.focus();
  };

  const handleContinue = () => {
    touched.current = true;
    setContinueError("");
    if (conflict) {
      setContinueError(STACK_CHOICE_ERROR);
      return;
    }
    if (!commitRole()) return;
    let items = stack.items;
    if (itemText.trim()) {
      const result = addStackItem(items, itemText);
      if (!result.ok) {
        // Shown next to Continue (the control that was pressed) and announced as
        // an alert; the text stays in the box and focus returns to it.
        setContinueError(`Could not continue: ${STACK_MESSAGE[result.reason]}`);
        itemRef.current?.focus();
        return;
      }
      items = result.items;
      setItemText("");
    }
    const role = validateRole(roleText);
    const next = { ...(role.ok && role.role ? { role: role.role } : {}), items };
    change({ professionalStack: next, professionalSaveToAccount: saveMode === "account" });
    // Continue runs from the render that holds the committed values.
    if (!goal || (!next.role && next.items.length === 0)) return;
    continued.current = true;
    setContinueAfterAdd(true);
  };

  // Text still in a box counts toward the requirement: Continue commits it first.
  const pendingFills = Boolean(roleText.trim() || itemText.trim());
  const effectiveMissing = pendingFills
    ? missing.filter((m) => !m.startsWith("your current job"))
    : missing;

  return (
    <View style={styles.form}>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
          What work do you do?
        </Text>
        <Text style={[styles.sub, { color: colors.textSoft }]}>
          Use your own words. Then say what you want to do next.
        </Text>
      </View>
      <SavedAnswersNotice />
      <View style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <Text style={[styles.label, { color: colors.textMuted }]}>Data use notice</Text>
        <Text accessibilityLiveRegion="polite" testID="professional-save-notice" style={[styles.noticeText, { color: colors.textSoft }]}>
          {professionalDataNotice(saveMode)}
        </Text>
      </View>

      <View style={styles.field}>
        <Text nativeID="pro-role-label" style={[styles.fieldLabel, { color: colors.textSoft }]}>
          Your current job
        </Text>
        <TextInput
          value={roleText}
          onChangeText={(t) => {
            touched.current = true;
            const text = t.slice(0, MAX_ROLE_LENGTH);
            setRoleText(text);
            // Kept as typed, not on blur: leaving with Back must not lose it.
            const typed = validateRole(text);
            change({ professionalStack: { ...stack, role: typed.ok ? typed.role : undefined } });
            if (roleError) setRoleError("");
          }}
          onBlur={commitRole}
          maxLength={MAX_ROLE_LENGTH}
          placeholder="Type your job title"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Your current job"
          {...({ "aria-labelledby": "pro-role-label" } as object)}
          style={[styles.input, { color: colors.text, borderColor: roleError ? colors.accentRole.danger : colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
        />
        {roleError ? (
          <Text role="alert" accessibilityRole="alert" style={[styles.caption, { color: colors.accentRole.danger }]}>
            {roleError}
          </Text>
        ) : null}
      </View>

      <View style={styles.field}>
        <Text nativeID="pro-items-label" style={[styles.fieldLabel, { color: colors.textSoft }]}>
          Skills, tools and methods you use
        </Text>
        <Text style={[styles.caption, { color: colors.textMuted }]}>
          Add up to {MAX_STACK_ITEMS}, one at a time. Describe the skill or tool, not a person.
        </Text>
        <View style={styles.inputRow}>
          <TextInput
            ref={itemRef}
            value={itemText}
            onChangeText={(t) => {
              touched.current = true;
              setItemText(t.slice(0, MAX_STACK_ITEM_LENGTH));
              if (status) setStatus("");
              if (continueError) setContinueError("");
            }}
            onSubmitEditing={submitItem}
            returnKeyType="done"
            blurOnSubmit={false}
            maxLength={MAX_STACK_ITEM_LENGTH}
            placeholder="Type a skill, tool or method"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Skills, tools and methods you use"
            {...({ "aria-labelledby": "pro-items-label" } as object)}
            accessibilityHint="Type one item, then press Enter or the Add button"
            style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
          />
          <TouchableOpacity
            onPress={submitItem}
            accessibilityRole="button"
            accessibilityLabel="Add to my stack"
            style={[styles.addButton, { borderColor: colors.borderRole.subtle }]}
          >
            <Text style={[styles.addText, { color: colors.text }]}>Add</Text>
          </TouchableOpacity>
        </View>
        {stack.items.length ? (
          <View style={styles.chips}>
            {stack.items.map((item) => (
              <TouchableOpacity
                key={item}
                onPress={() => removeItem(item)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item}`}
                style={[styles.chip, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}
              >
                <Text style={[styles.chipText, { color: colors.text }]}>{item}  ×</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}
        <Text role="status" accessibilityLiveRegion="polite" aria-live="polite" style={[styles.caption, { color: colors.textMuted }]}>
          {status}
        </Text>
      </View>

      <View style={styles.field}>
        <Text nativeID="pro-goal-label" style={[styles.fieldLabel, { color: colors.textSoft }]}>
          What do you want to do?
        </Text>
        <View
          role="radiogroup"
          accessibilityRole="radiogroup"
          accessibilityLabel="Your goal"
          {...radioGroupKeys()}
          style={styles.goals}
        >
          {PROFESSIONAL_GOALS.map((g, index) => {
            const selected = goal === g;
            const tabStop = selected || (!goal && index === 0);
            return (
              <SpacePressable
                key={g}
                role="radio"
                accessibilityRole="radio"
                accessibilityLabel={GOAL_COPY[g].label}
                accessibilityHint={GOAL_COPY[g].description}
                {...a11yState({ checked: selected })}
                {...(tabStop ? null : webNoTabStop())}
                onPress={() => {
                  touched.current = true;
                  change({ professionalGoal: g });
                }}
                style={[
                  styles.goal,
                  {
                    borderColor: selected ? colors.accentRole.action : colors.borderRole.subtle,
                    backgroundColor: selected ? colors.surface.subtle : colors.surface.base,
                  },
                ]}
              >
                <Text style={[styles.goalTitle, { color: colors.text }]}>{GOAL_COPY[g].label}</Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>{GOAL_COPY[g].description}</Text>
              </SpacePressable>
            );
          })}
        </View>
      </View>

      {conflict ? (
        <View
          role="alert"
          accessibilityRole="alert"
          testID="professional-version-choice"
          style={[styles.notice, { backgroundColor: colors.surface.subtle, borderColor: colors.accentRole.action }]}
        >
          <Text style={[styles.goalTitle, { color: colors.text }]}>{STACK_CHOICE_TITLE}</Text>
          <Text style={[styles.noticeText, { color: colors.textSoft }]}>
            {[
              conflict.stack.role ? `Current job: ${conflict.stack.role}.` : "",
              conflict.stack.items.length ? `Skills, tools and methods: ${conflict.stack.items.join(", ")}.` : "",
              conflict.goal ? `Goal: ${GOAL_COPY[conflict.goal].label}.` : "",
            ].filter(Boolean).join(" ")}
          </Text>
          <Text style={[styles.noticeText, { color: colors.textSoft }]}>{STACK_CHOICE_NOTE}</Text>
          <SifterButton label="Use my account version" onPress={pickAccountVersion} variant="ghost" size="md" fullWidth />
          <SifterButton label="Keep what I have here" onPress={keepThisVersion} variant="ghost" size="md" fullWidth />
        </View>
      ) : null}

      <View style={{ gap: Spacing.sm }}>
        <ContinueHelper missing={effectiveMissing} readyText={conflict ? STACK_CHOICE_ERROR : "You can continue. You can edit your stack later."} />
        {continueError ? (
          <Text
            role="alert"
            accessibilityRole="alert"
            testID="professional-continue-error"
            style={[styles.caption, { color: colors.text, fontWeight: "700" }]}
          >
            {continueError}
          </Text>
        ) : null}
        <SifterButton
          label="Continue"
          onPress={handleContinue}
          disabled={effectiveMissing.length > 0}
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
  fieldLabel: { fontSize: FontSize.md, fontWeight: "800" },
  field: { gap: Spacing.sm },
  notice: { borderWidth: 1, borderRadius: 10, padding: Spacing.md, gap: Spacing.xs },
  noticeText: { fontSize: FontSize.md, lineHeight: 22 },
  inputRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  input: { minWidth: 0, minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: 8, paddingHorizontal: Spacing.md, fontSize: FontSize.md },
  addButton: { minHeight: TOUCH_TARGET_MIN, minWidth: 72, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  addText: { fontSize: FontSize.md, fontWeight: "800" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  chip: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: 999, paddingHorizontal: Spacing.md, justifyContent: "center" },
  chipText: { fontSize: FontSize.md, fontWeight: "700" },
  goals: { gap: Spacing.sm },
  goal: { minHeight: TOUCH_TARGET_MIN, borderWidth: 2, borderRadius: 12, padding: Spacing.md, gap: 2 },
  goalTitle: { fontSize: FontSize.md, fontWeight: "800" },
});

export default ProfessionalSetupForm;
