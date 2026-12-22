/**
 * Professional Home. A professional is a distinct user type, not a student
 * variant: the page starts from the self-described work stack and the chosen
 * goal and offers one next step into the existing Explore. Pure presentation:
 * the screen supplies data and every handler.
 */
import React from "react";
import { View, Text, TouchableOpacity, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useTheme, CompassFonts, FontSize } from "../../theme";
import { GOAL_COPY, SEARCH_DISCLOSURE, STACK_CONTEXT_NOTE, STACK_DEVICE_NOTE, STACK_UPDATE_HINT, STACK_OUTCOME_NOTE, withPlanCopyNote, type ProfessionalGoal, type ProfessionalStack } from "../../lib/professionalStack";
import {
  PROFESSIONAL_COMPARE_NOTE,
  PROFESSIONAL_EMPTY_NOTE,
  professionalNextAction,
  type ProfessionalHomeStatus,
} from "../../lib/professionalHome";
import { SkillsMatcherCard, homeStyles as styles } from "./StageHome";

export interface ProfessionalHomeProps {
  status: ProfessionalHomeStatus;
  stack: ProfessionalStack | null;
  goal: ProfessionalGoal | undefined;
  /** Where the shown stack is kept; the device-only note when omitted, none when null. */
  storageNote?: string | null;
  emptyNote?: string;
  /** Given only when the account holds a different version. */
  onUseAccountVersion?: () => void;
  /** Reopens the setup form (pre-filled with the saved stack). */
  onEditStack: () => void;
  onSearchRoles: (query?: string) => void;
  onBrowseFields: () => void;
  onOpenSkillsMatcher: () => void;
  onOpenSaved: () => void;
  /** "Save as a plan", beside the goal. */
  savePlan?: React.ReactNode;
}

export function ProfessionalHome(props: ProfessionalHomeProps) {
  const { colors } = useTheme();
  const { status, stack, goal } = props;
  const card = { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle };
  const next = professionalNextAction(goal, stack);
  const onNext = () => (next.kind === "browse_fields" ? props.onBrowseFields() : props.onSearchRoles(next.query));

  return (
    <View style={styles.wrap} testID="professional-home">
      <View style={[styles.stageStrip, { flexWrap: "wrap" }, card]}>
        <View style={{ flexGrow: 1, flexShrink: 1 }}>
          <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>I am a</Text>
          <Text style={[styles.stageValue, { color: colors.textRole.primary }, CompassFonts.displayBold]} testID="professional-label">
            Professional
          </Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Update my stack and goal. You will choose Professional again; your saved stack will be filled in."
          activeOpacity={0.7}
          onPress={props.onEditStack}
          style={styles.edit}
          testID="professional-edit"
        >
          <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>Update my stack</Text>
        </TouchableOpacity>
      </View>
      <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]} testID="professional-update-hint">
        {STACK_UPDATE_HINT}
      </Text>

      <View style={[styles.primary, card]}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
          {goal ? GOAL_COPY[goal].homeTitle : "Start from the work you do"}
        </Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>
          {STACK_OUTCOME_NOTE}
        </Text>
        {props.savePlan ? <View style={{ alignItems: "flex-start" }}>{props.savePlan}</View> : null}
      </View>

      <View style={[styles.primary, card]} testID="professional-stack">
        <Text accessibilityRole="header" style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          My stack
        </Text>
        {status === "loading" ? (
          <View accessibilityRole="progressbar" accessibilityLabel="Loading your stack" accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.accentRole.action} />
          </View>
        ) : null}
        {status === "empty" ? (
          <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]} accessibilityLiveRegion="polite" testID="professional-empty">
            {props.emptyNote ?? PROFESSIONAL_EMPTY_NOTE}
          </Text>
        ) : null}
        {status === "ready" ? (
          <>
            {stack?.role ? (
              <Text style={[styles.routeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]} testID="professional-role">
                Current role: {stack.role}
              </Text>
            ) : null}
            {stack?.items.length ? (
              <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]} testID="professional-items">
                Skills, tools and methods: {stack.items.join(", ")}
              </Text>
            ) : null}
            <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]} testID="professional-goal">
              Goal: {goal ? GOAL_COPY[goal].label : "not chosen yet"}
            </Text>
            <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]}>{STACK_CONTEXT_NOTE}</Text>
          </>
        ) : null}
        {props.storageNote !== null ? (
          <Text style={[styles.body, { color: colors.textRole.muted, fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 }, CompassFonts.body]} testID="professional-device-note">
            {props.storageNote ?? withPlanCopyNote(STACK_DEVICE_NOTE)}
          </Text>
        ) : null}
        {props.onUseAccountVersion ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Use my account version. It replaces the stack and goal on this device."
            activeOpacity={0.7}
            onPress={props.onUseAccountVersion}
            style={styles.edit}
            testID="professional-use-account"
          >
            <Text style={[styles.editText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>Use my account version</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={[styles.primary, card]} testID="professional-next">
        <Text accessibilityRole="header" style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
          Next step
        </Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>{next.description}</Text>
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={next.label}
            activeOpacity={0.85}
            onPress={onNext}
            style={[styles.cta, { backgroundColor: colors.accentRole.action }]}
            testID="professional-next-action"
          >
            <Text style={[styles.ctaText, CompassFonts.bodyBold]}>{next.label}</Text>
          </TouchableOpacity>
        </View>
        {next.query ? (
          <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]} testID="professional-search-disclosure">
            {SEARCH_DISCLOSURE}
          </Text>
        ) : null}
        <Text style={[styles.body, { color: colors.textRole.muted }, CompassFonts.body]} testID="professional-compare-note">
          {PROFESSIONAL_COMPARE_NOTE}
        </Text>
        <SkillsMatcherCard
          onOpen={props.onOpenSkillsMatcher}
          heading="Add skills, tools and methods"
          body="See the domains and roles they could connect to. Skills you want to learn are kept separate from skills you already use."
          testID="professional-skills-matcher"
        />
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="Open My World, your saved options"
        activeOpacity={0.88}
        onPress={props.onOpenSaved}
        style={[styles.route, card]}
        testID="professional-open-saved"
      >
        <Feather name="bookmark" size={22} color={colors.accentRole.action} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>Continue working</Text>
          <Text style={[styles.routeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>My World</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }, CompassFonts.body]}>Your saved options</Text>
        </View>
        <Feather name="arrow-right" size={18} color={colors.textRole.muted} />
      </TouchableOpacity>
    </View>
  );
}
