/** Dialogs for My plans: edit, delete, and choosing between two versions. */
import React, { useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { WRAP_LONG_WORDS } from "@/theme/wrapText";
import { PLAN_CONFLICT_MESSAGE, plansData, type PlanFailure } from "@/lib/plansData";
import { MAX_PLAN_ITEMS, MAX_PLAN_TITLE, applyPlanChanges, planProblemMessage } from "@/lib/planModel";
import { LIST_LABEL, versionRows } from "@/lib/planView";
import { clearPlanEdit, keepPlanEdit, type PlanEditDraft } from "@/lib/planEditDraft";
import type { PlanChanges, PlanEntry, SavedPlan } from "@/types/careerPlan";
import { PlanAlert, PlanButton, PlanDialog, PlanText, focusOn, headingLevel, planStyles } from "./planUi";

/** After these, plans already on screen may belong to someone else or to nobody signed in. */
export const ENDS_ACCESS: readonly string[] = ["signed_out", "session_changed", "guest", "not_eligible"] satisfies PlanFailure[];

type ListField = keyof typeof LIST_LABEL;
type Lists = Record<ListField, string[]>;

const sameList = (a: readonly string[], b: readonly string[]) => JSON.stringify(a) === JSON.stringify(b);

// ─── Two versions of one plan ────────────────────────────────────

/**
 * The person's edit and the version saved elsewhere, side by side. Nothing is
 * written until they choose, and fields they did not touch keep the saved value.
 */
export function ConflictChoice({
  message,
  current,
  yours,
  busy,
  onKeepMine,
  onUseSaved,
}: {
  message: string;
  current: SavedPlan;
  yours: PlanChanges;
  busy: boolean;
  onKeepMine: () => void;
  onUseSaved: () => void;
}) {
  const box = useRef<View>(null);
  // The control that was pressed is gone, so focus moves to the choice.
  useEffect(() => focusOn(box.current), []);
  const reopens = current.plan.state === "closed" && yours.state === undefined;
  const mine = { ...current.plan, ...yours, ...(reopens ? { state: "active" as const } : {}) };
  return (
    <View ref={box} accessibilityLabel="Choose which version to keep" role="group" style={planStyles.stack}>
      <PlanAlert message={message} />
      {versionRows(mine, current.plan).map((row) => (
        <View key={row.label} style={planStyles.tight}>
          <PlanText strong>{row.label}</PlanText>
          <PlanText>Your version: {row.yours}</PlanText>
          <PlanText>Saved version: {row.saved}</PlanText>
        </View>
      ))}
      {reopens ? <PlanText>The saved version is closed. Keeping yours makes the plan active again.</PlanText> : null}
      <View style={planStyles.actions}>
        <PlanButton label="Keep my version" tone="primary" busy={busy} onPress={onKeepMine} />
        <PlanButton label="Use the saved version" busy={busy} onPress={onUseSaved} />
      </View>
    </View>
  );
}

// ─── Edit ────────────────────────────────────────────────────────

export interface EditSession {
  /** Changes every time the dialog is opened, so each edit starts clean. */
  key: number;
  entry: SavedPlan;
  /** An edit the person was in when they left the screen. */
  draft?: PlanEditDraft;
}

/** Give it the session's key, so each edit starts clean. */
export function EditPlanDialog({
  entry: start,
  draft,
  visible,
  userId,
  onClose,
  onSaved,
  onAccessEnded,
}: {
  entry: SavedPlan;
  draft?: PlanEditDraft;
  /** Hiding it keeps what was typed, so it can be shown again. */
  visible: boolean;
  userId: string;
  /** `check`: a save may have got through, or the plan is gone: read the list again. */
  onClose: (check: boolean) => void;
  onSaved: (entry: SavedPlan, message: string) => void;
  /** Nobody, or somebody else, is signed in now. */
  onAccessEnded: (message: string) => void;
}) {
  const { colors } = useTheme();
  // The version being edited. It moves only when the person chooses to keep
  // their edit on top of a newer one, so a repeat after an unclear answer is
  // the same request again.
  const [base, setBase] = useState(draft?.base ?? start);
  // Only what the person changed; everything else follows `base`.
  const [title, setTitle] = useState(draft?.title);
  const [edited, setEdited] = useState<Partial<Lists>>(draft?.lists ?? {});
  const [typed, setTyped] = useState<Record<ListField, string>>(draft?.typed ?? { capabilities: "", toExplore: "" });
  const [listProblem, setListProblem] = useState<Partial<Record<ListField, string>>>({});
  const [reopen, setReopen] = useState(draft?.reopen ?? false);
  const [conflict, setConflict] = useState<SavedPlan | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  /** The last save had no clear answer. */
  const [unsure, setUnsure] = useState(draft?.unsure ?? false);
  // PlanDialog must first render hidden.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const sending = useRef(false);
  const mustCheck = useRef(draft?.unsure ?? false);
  const mounted = useRef(true);
  const stay = useRef<View>(null);
  const actions = useRef<View>(null);
  const titleRef = useRef<Text>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const listsOf = (plan: SavedPlan["plan"], own: Partial<Lists>): Lists => ({
    capabilities: own.capabilities ?? plan.startingContext.capabilities,
    toExplore: own.toExplore ?? plan.toExplore,
  });
  const lists = listsOf(base.plan, edited);

  const changesOn = (on: SavedPlan, own: Partial<Lists>, reopening: boolean): PlanChanges => {
    const now = listsOf(on.plan, own);
    return {
      ...(title !== undefined && title.trim() !== on.plan.title ? { title } : {}),
      ...(sameList(now.capabilities, on.plan.startingContext.capabilities)
        ? {}
        : { startingContext: { ...on.plan.startingContext, capabilities: now.capabilities } }),
      ...(sameList(now.toExplore, on.plan.toExplore) ? {} : { toExplore: now.toExplore }),
      ...(reopening && on.plan.state === "closed" ? { state: "active" as const } : {}),
    };
  };

  /** The lists with `text` added, or the reason it cannot be. */
  const withItem = (field: ListField, text: string, from: Lists): { lists: Lists } | { problem: string } => {
    const wanted = { ...from, [field]: [...from[field], text] };
    const checked = applyPlanChanges(base.plan, {
      startingContext: { ...base.plan.startingContext, capabilities: wanted.capabilities },
      toExplore: wanted.toExplore,
    });
    if (!checked.ok) {
      return checked.field === field || checked.problem === "in_both_lists"
        ? { problem: planProblemMessage(checked.problem, checked.field) }
        : { lists: { ...from, [field]: [...from[field], text.trim()] } }; // something else is wrong: Save says what
    }
    const cleaned = field === "capabilities" ? checked.plan.startingContext.capabilities : checked.plan.toExplore;
    return cleaned.length === from[field].length ? { problem: "That is already in the list." } : { lists: { ...from, [field]: cleaned } };
  };

  /** Add what is typed in the given boxes. Null when one has a problem to correct first. */
  const addTyped = (fields: ListField[]): Partial<Lists> | null => {
    let next = lists;
    let own = edited;
    const left = { ...typed };
    const problems: Partial<Record<ListField, string>> = {};
    for (const field of fields) {
      if (!typed[field].trim()) continue;
      const result = withItem(field, typed[field], next);
      if ("problem" in result) problems[field] = result.problem;
      else {
        next = result.lists;
        own = { ...own, [field]: next[field] };
        left[field] = "";
      }
    }
    setEdited(own);
    setTyped(left);
    setListProblem((now) => ({ ...now, ...Object.fromEntries(fields.map((field) => [field, problems[field]])) }));
    return Object.keys(problems).length ? null : own;
  };

  const save = async (on: SavedPlan, reopening = reopen) => {
    if (sending.current) return;
    setLeaving(false);
    const own = addTyped(["capabilities", "toExplore"]);
    if (!own) return;
    const changes = changesOn(on, own, reopening);
    if (!Object.keys(changes).length) return onClose(mustCheck.current);
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const result = await plansData.update(userId, on, changes);
    sending.current = false;
    if (!mounted.current) {
      if (result.ok) clearPlanEdit();
      return;
    }
    setBusy(false);
    if (result.ok) return onSaved(result.entry, "Plan saved.");
    if (result.reason === "conflict") {
      mustCheck.current = true;
      setUnsure(false); // the saved version is known again
      setConflict(result.current);
      return;
    }
    if (ENDS_ACCESS.includes(result.reason)) return onAccessEnded(result.message);
    setConflict(null);
    if (result.unconfirmed) setUnsure(true);
    if (result.unconfirmed || result.reason === "not_found") mustCheck.current = true;
    if (result.reason === "not_found") setGone(true);
    setProblem(result.message);
  };

  const keepMine = (current: SavedPlan) => {
    const reopening = reopen || current.plan.state === "closed";
    setBase(current);
    setReopen(reopening);
    void save(current, reopening);
  };

  const dirty =
    !gone && (Object.keys(changesOn(base, edited, false)).length > 0 || typed.capabilities.trim() !== "" || typed.toExplore.trim() !== "");
  const close = () => {
    if (sending.current) return;
    if (leaving) return setLeaving(false);
    if (dirty) return setLeaving(true);
    onClose(mustCheck.current);
  };
  // Going to another page can remove this screen: keep the edit for when they
  // return. While a save is on its way, its answer may never be seen here.
  useEffect(() => {
    if (dirty) keepPlanEdit({ userId, base, title, lists: edited, typed, reopen, unsure: unsure || busy });
    else clearPlanEdit();
  }, [dirty, userId, base, title, edited, typed, reopen, unsure, busy]);
  // Leaving the site or reloading: the browser asks, as Cancel does here.
  useEffect(() => {
    if (Platform.OS !== "web" || !dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  // Keep focus in view when the buttons under it are swapped.
  const asked = useRef(false);
  useEffect(() => {
    if (leaving) focusOn(stay.current);
    else if (asked.current) focusOn(titleRef.current);
    asked.current = leaving;
  }, [leaving]);
  useEffect(() => {
    if (problem && !leaving) focusOn(actions.current);
    // Only when a problem appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem]);

  const shell = (children: React.ReactNode) => (
    <PlanDialog visible={visible && ready} title="Edit plan" titleRef={titleRef} onClose={close}>
      {children}
    </PlanDialog>
  );

  if (leaving) {
    return shell(
      <View style={planStyles.stack}>
        <PlanText strong>{unsure ? "Leave now?" : "Leave without saving?"}</PlanText>
        <PlanText>{unsure ? "We could not confirm whether your changes were saved." : "What you changed has not been saved."}</PlanText>
        <View style={planStyles.actions}>
          <PlanButton label="Keep editing" tone="primary" buttonRef={stay} onPress={() => setLeaving(false)} />
          <PlanButton label={unsure ? "Leave" : "Leave without saving"} tone="danger" onPress={() => onClose(mustCheck.current)} />
        </View>
      </View>,
    );
  }

  if (conflict) {
    return shell(
      <>
        <ConflictChoice
          message={PLAN_CONFLICT_MESSAGE}
          current={conflict}
          yours={changesOn(conflict, edited, false)}
          busy={busy}
          onKeepMine={() => keepMine(conflict)}
          onUseSaved={() => onSaved(conflict, "Showing the saved version.")}
        />
        <PlanButton label="Cancel" tone="link" busy={busy} onPress={close} />
      </>,
    );
  }

  const shownTitle = title ?? base.plan.title;
  return shell(
    <View style={styles.form}>
      <View style={planStyles.tight}>
        <PlanText strong>Title</PlanText>
        <TextInput
          value={shownTitle}
          onChangeText={setTitle}
          accessibilityLabel="Title"
          returnKeyType="done"
          style={[styles.input, CompassFonts.body, { color: colors.textRole.primary, borderColor: colors.borderRole.control, backgroundColor: colors.surface.base }]}
        />
        <PlanText muted>
          {[...shownTitle.trim()].length} of {MAX_PLAN_TITLE} characters
        </PlanText>
      </View>
      {(["capabilities", "toExplore"] as const).map((field) => (
        <ListEditor
          key={field}
          label={LIST_LABEL[field]}
          items={lists[field]}
          typed={typed[field]}
          problem={listProblem[field]}
          onType={(text) => {
            setTyped((now) => ({ ...now, [field]: text }));
            setListProblem((now) => ({ ...now, [field]: undefined }));
          }}
          onAdd={() => void addTyped([field])}
          onRemove={(item) => setEdited((now) => ({ ...now, [field]: lists[field].filter((i) => i !== item) }))}
        />
      ))}
      {problem ? <PlanAlert message={problem} /> : null}
      <View style={planStyles.actions}>
        {gone ? null : (
          <PlanButton label={problem ? "Try again" : "Save changes"} tone="primary" busy={busy} buttonRef={actions} onPress={() => void save(base)} />
        )}
        <PlanButton label={gone ? "Close" : "Cancel"} busy={busy} buttonRef={gone ? actions : undefined} onPress={close} />
      </View>
    </View>,
  );
}

function ListEditor({
  label,
  items,
  typed,
  problem,
  onType,
  onAdd,
  onRemove,
}: {
  label: string;
  items: string[];
  typed: string;
  problem?: string;
  onType: (text: string) => void;
  onAdd: () => void;
  onRemove: (item: string) => void;
}) {
  const { colors } = useTheme();
  const heading = useRef<Text>(null);
  return (
    <View role="group" accessibilityLabel={label} style={planStyles.stack}>
      <Text ref={heading} accessibilityRole="header" {...headingLevel(3)} style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
        {label}
      </Text>
      {items.length ? (
        <View style={planStyles.actions}>
          {items.map((item) => (
            <View key={item} style={[styles.chip, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}>
              <Text style={[styles.chipText, CompassFonts.body, WRAP_LONG_WORDS, { color: colors.textRole.primary }]}>{item}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Remove ${item}`}
                onPress={() => {
                  // The button goes with its item, so focus moves to the list's name.
                  focusOn(heading.current);
                  onRemove(item);
                }}
                style={styles.remove}
              >
                <Feather name="x" size={16} color={colors.textRole.secondary} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : (
        <PlanText muted>Nothing added</PlanText>
      )}
      <View style={styles.addRow}>
        <TextInput
          value={typed}
          onChangeText={onType}
          onSubmitEditing={onAdd}
          submitBehavior="submit"
          returnKeyType="done"
          accessibilityLabel={`${label}: new item`}
          style={[
            styles.input,
            styles.addInput,
            CompassFonts.body,
            { color: colors.textRole.primary, borderColor: problem ? colors.accentRole.danger : colors.borderRole.control, backgroundColor: colors.surface.base },
          ]}
        />
        <PlanButton label="Add" accessibilityLabel={`Add to ${label}`} onPress={onAdd} />
      </View>
      {problem ? <PlanAlert message={problem} /> : null}
      <PlanText muted>
        {items.length} of {MAX_PLAN_ITEMS} items
      </PlanText>
    </View>
  );
}

// ─── Delete ──────────────────────────────────────────────────────

export function DeletePlanDialog({
  entry,
  visible,
  userId,
  onClose,
  onDeleted,
  onAccessEnded,
}: {
  entry: PlanEntry | null;
  visible: boolean;
  userId: string;
  onClose: (check: boolean) => void;
  onDeleted: (id: string) => void;
  onAccessEnded: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);
  const mustCheck = useRef(false);
  const keep = useRef<View>(null);

  useEffect(() => {
    if (!visible) return;
    setProblem(null);
    mustCheck.current = false;
  }, [visible]);

  const close = () => {
    if (!sending.current) onClose(mustCheck.current);
  };
  const confirm = async () => {
    if (!entry || sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const result = await plansData.remove(userId, entry.id);
    sending.current = false;
    setBusy(false);
    if (result.ok) return onDeleted(entry.id);
    if (ENDS_ACCESS.includes(result.reason)) return onAccessEnded(result.message);
    if (result.unconfirmed) mustCheck.current = true;
    setProblem(result.message);
  };

  return (
    <PlanDialog visible={visible} title="Delete this plan?" onClose={close} initialFocus={keep}>
      {entry?.readable ? <PlanText strong>{entry.plan.title}</PlanText> : null}
      <PlanText>This removes the plan from your account. You cannot get it back.</PlanText>
      {problem ? <PlanAlert message={problem} /> : null}
      <View style={planStyles.actions}>
        <PlanButton label="Keep plan" buttonRef={keep} busy={busy} onPress={close} />
        <PlanButton label={problem ? "Try again" : "Delete plan"} tone="danger" icon="trash-2" busy={busy} onPress={() => void confirm()} />
      </View>
    </PlanDialog>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.lg },
  label: { fontSize: FontSize.md },
  input: { minHeight: TOUCH_TARGET_MIN, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: FontSize.md },
  addRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center" },
  addInput: { flex: 1, minWidth: 0 },
  chip: { flexDirection: "row", alignItems: "center", maxWidth: "100%", borderWidth: 1, borderRadius: Radius.md, paddingLeft: Spacing.md },
  chipText: { fontSize: FontSize.md, flexShrink: 1 },
  remove: { width: TOUCH_TARGET_MIN, height: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center" },
});
