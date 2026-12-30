/** One saved plan in My plans: a row that opens in place. All plan text is plain text. */
import React from "react";
import { Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import {
  PLAN_CONTEXT_CHANGED_NOTE,
  PLAN_KIND_LABEL,
  PLAN_NEWER_WEB_NOTE,
  PLAN_NOTE,
  PLAN_STATE_LABEL,
  PLAN_TARGET_NOTE,
  PLAN_UNREADABLE_NOTE,
  applyPlanChanges,
  contextDifferences,
  planProblemMessage,
} from "@/lib/planModel";
import { LIST_LABEL, NO_TARGET, contextLines, openParentField, openTarget, planDate } from "@/lib/planView";
import type { PlanChanges, PlanStartingContext, PlanState, SavedPlan, UnreadablePlan } from "@/types/careerPlan";
import { ConflictChoice } from "./PlanDialogs";
import { PlanAlert, PlanButton, PlanText, headingLevel, planStyles } from "./planUi";

/** What went wrong with a change made on the card itself. */
export type CardProblem =
  | { kind: "failed"; message: string; retry: () => void }
  | { kind: "conflict"; message: string; current: SavedPlan; yours: PlanChanges; keepMine: () => void; useSaved: () => void };

/**
 * What can be done with a plan. "delete": saved before the person changed to
 * another type. "read": the native app's saved copy.
 */
export type PlanAccess = "full" | "delete" | "read";

export interface PlanCardProps {
  entry: SavedPlan;
  open: boolean;
  access: PlanAccess;
  busy: boolean;
  checking: boolean;
  problem?: CardProblem;
  /** Today's details, or null when they are not known. */
  today: PlanStartingContext | null;
  headerRef: (node: View | null) => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onState: (state: PlanState) => void;
  onCheckTarget: () => void;
  onChooseTarget: () => void;
  onUseCurrentDetails: (context: PlanStartingContext) => void;
  /** Leave the saved details as they are and stop showing the note for now. */
  onKeepDetails: () => void;
}

const STATE_ACTIONS: Record<PlanState, { label: string; to: PlanState }[]> = {
  active: [{ label: "Pause", to: "paused" }, { label: "Close plan", to: "closed" }],
  paused: [{ label: "Make active", to: "active" }, { label: "Close plan", to: "closed" }],
  closed: [{ label: "Reopen", to: "active" }],
};

export function PlanCard(props: PlanCardProps) {
  const { entry, open, access, busy, problem, headerRef, onToggle, onEdit, onDelete, onState } = props;
  const { colors } = useTheme();
  const { plan } = entry;
  const name = plan.title;
  const updated = planDate(entry.updatedAt);
  const target = entry.targetStatus.currentLabel ?? plan.target?.label;
  const summary = [PLAN_STATE_LABEL[plan.state], target, updated ? `Updated ${updated}` : null].filter(Boolean).join(" · ");

  return (
    <View style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <TouchableOpacity
        ref={headerRef as never}
        accessibilityRole="button"
        accessibilityLabel={`${name}. ${summary}`}
        aria-expanded={open}
        onPress={onToggle}
        style={styles.header}
      >
        <View style={styles.headerText}>
          <Text style={[styles.title, CompassFonts.bodyBold, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{name}</Text>
          <PlanText muted>{summary}</PlanText>
        </View>
        <Feather name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textRole.muted} />
      </TouchableOpacity>

      {open ? (
        <View style={styles.body}>
          <PlanText>{PLAN_KIND_LABEL[plan.kind]}</PlanText>
          <Target {...props} />
          <Start {...props} />
          <Part title={LIST_LABEL.toExplore}>
            <PlanText>{plan.toExplore.join(", ") || "Nothing added"}</PlanText>
          </Part>

          {problem?.kind === "failed" ? (
            <PlanAlert message={problem.message}>
              <PlanButton label="Try again" accessibilityLabel={`Try again: ${name}`} busy={busy} onPress={problem.retry} />
            </PlanAlert>
          ) : null}
          {problem?.kind === "conflict" ? (
            <ConflictChoice
              message={problem.message}
              current={problem.current}
              yours={problem.yours}
              busy={busy}
              onKeepMine={problem.keepMine}
              onUseSaved={problem.useSaved}
            />
          ) : null}

          {access === "read" || problem?.kind === "conflict" ? null : (
            <View style={planStyles.actions}>
              {access !== "full" || plan.state === "closed" ? null : (
                <PlanButton label="Edit" icon="edit-2" accessibilityLabel={`Edit ${name}`} busy={busy} onPress={onEdit} />
              )}
              {(access === "full" ? STATE_ACTIONS[plan.state] : []).map((action) => (
                <PlanButton key={action.to} label={action.label} accessibilityLabel={`${action.label}: ${name}`} busy={busy} onPress={() => onState(action.to)} />
              ))}
              <PlanButton label="Delete" icon="trash-2" tone="danger" accessibilityLabel={`Delete ${name}`} busy={busy} onPress={onDelete} />
            </View>
          )}
          <PlanText muted>{PLAN_NOTE}</PlanText>
        </View>
      ) : null}
    </View>
  );
}

function Part({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={planStyles.tight}>
      <Text accessibilityRole="header" {...headingLevel(3)} style={[styles.partTitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function Target({ entry, access, busy, problem, checking, onCheckTarget, onChooseTarget }: PlanCardProps) {
  const router = useRouter();
  const { target } = entry.plan;
  const { status, currentLabel } = entry.targetStatus;
  const canChoose = access === "full" && entry.plan.state !== "closed" && problem?.kind !== "conflict";
  const choose = (label: string) =>
    canChoose ? <PlanButton label={label} accessibilityLabel={`${label}: ${entry.plan.title}`} tone="link" busy={busy} onPress={onChooseTarget} /> : null;
  if (!target) {
    return (
      <Part title="Target">
        <PlanText>{NO_TARGET}</PlanText>
        {choose(PLAN_TARGET_NOTE.none)}
      </Part>
    );
  }
  const savedName = target.label ?? "Saved target";
  const name = currentLabel ?? savedName;
  const open = openTarget(entry, router);
  const openField = openParentField(entry, router);
  return (
    <Part title="Target">
      <PlanText>{name}</PlanText>
      {currentLabel && target.label ? <PlanText muted>Saved as {target.label}</PlanText> : null}
      {status === "unavailable" || status === "unknown" ? <PlanText>{PLAN_TARGET_NOTE[status]}</PlanText> : null}
      {open ? <PlanButton label={`Open ${name}`} role="link" tone="link" onPress={open} /> : null}
      {openField ? <PlanButton label="Open the field it was in" role="link" tone="link" onPress={openField} /> : null}
      {status === "unknown" ? (
        <PlanButton label="Check again" accessibilityLabel={`Check again: ${name}`} tone="link" busy={checking} onPress={onCheckTarget} />
      ) : null}
      {choose(status === "unavailable" ? "Choose another target" : "Change target")}
    </Part>
  );
}

function Lines({ context }: { context: PlanStartingContext }) {
  return (
    <>
      {contextLines(context).map((line) => (
        <PlanText key={line.label}>
          {line.label}: {line.value}
        </PlanText>
      ))}
    </>
  );
}

function Start({ entry, today, access, busy, problem, onUseCurrentDetails, onKeepDetails }: PlanCardProps) {
  const { colors } = useTheme();
  const { plan } = entry;
  const saved = plan.startingContext;
  const on = planDate(saved.capturedAt);
  const differs = access === "full" && !problem && plan.state !== "closed" && contextDifferences(saved, today).length > 0;
  const wanted = differs && today ? applyPlanChanges(plan, { startingContext: today }) : null;
  return (
    <Part title={on ? `Where I started, saved ${on}` : "Where I started"}>
      <Lines context={saved} />
      {differs && today ? (
        <View style={[styles.changed, { borderColor: colors.borderRole.control }]}>
          <PlanText strong>{PLAN_CONTEXT_CHANGED_NOTE}</PlanText>
          <PlanText strong>My current details</PlanText>
          {contextLines(today).length ? <Lines context={today} /> : <PlanText>Nothing added</PlanText>}
          {wanted?.ok ? (
            <PlanText>
              Using them replaces the details in this plan and copies the ones listed here to your account. Only you can see them in the app.
            </PlanText>
          ) : wanted ? (
            <PlanText>They cannot be used in this plan. {planProblemMessage(wanted.problem, wanted.field)}</PlanText>
          ) : null}
          <View style={planStyles.actions}>
            <PlanButton label="Keep saved details" accessibilityLabel={`Keep saved details: ${plan.title}`} busy={busy} onPress={onKeepDetails} />
            {wanted?.ok ? (
              <PlanButton
                label="Use my current details"
                accessibilityLabel={`Use my current details: ${plan.title}`}
                busy={busy}
                onPress={() => onUseCurrentDetails(today)}
              />
            ) : null}
          </View>
        </View>
      ) : null}
    </Part>
  );
}

export function UnreadableCard({ entry, access, onDelete }: { entry: UnreadablePlan; access: PlanAccess; onDelete: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, styles.unreadable, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <PlanText>
        {Platform.OS === "web" && entry.reason === "newer_version" ? PLAN_NEWER_WEB_NOTE : PLAN_UNREADABLE_NOTE[entry.reason]}
      </PlanText>
      {access === "read" ? null : (
        <View style={planStyles.actions}>
          <PlanButton label="Delete" icon="trash-2" tone="danger" accessibilityLabel="Delete this unreadable plan" onPress={onDelete} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: Radius.lg },
  header: { flexDirection: "row", alignItems: "center", gap: Spacing.md, minHeight: TOUCH_TARGET_MIN, padding: Spacing.md },
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: FontSize.lg },
  body: { padding: Spacing.md, paddingTop: 0, gap: Spacing.md },
  partTitle: { fontSize: FontSize.md },
  changed: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs, marginTop: Spacing.sm },
  unreadable: { padding: Spacing.md, gap: Spacing.sm },
});
