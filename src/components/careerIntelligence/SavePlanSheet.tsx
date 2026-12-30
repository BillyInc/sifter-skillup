/**
 * "Save as a plan": the button and the form behind it, for graduates and
 * professionals. Everyone else, admin Explore and servers without plans get
 * nothing. With `featureFlags.savedPlans` off it renders nothing and asks for
 * nothing.
 *
 * The form lists exactly what will be copied to the account, built from the
 * same plan that is sent. Nothing is copied before the person presses Save.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { SpacePressable, a11yState, radioGroupKeys, webNoTabStop } from "@/components/onboarding/a11y";
import { useAuth } from "@/hooks/useAuth";
import { formatCareerLabel } from "@/lib/careerLabels";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { featureFlags } from "@/lib/featureFlags";
import { clearNewPlan, keepNewPlan, newPlanFor, type NewPlanDraft } from "@/lib/planEditDraft";
import { MAX_PLAN_ROLE, MAX_PLAN_TITLE, PLAN_KIND_LABEL, PLAN_NOTE, addTypedItems, newPlan, planProblemMessage, type ListField } from "@/lib/planModel";
import { readPlanOwner, serverHasPlans, type PlanOwner } from "@/lib/planOwner";
import { LIST_LABEL, NO_TARGET, contextLines } from "@/lib/planView";
import { PLAN_FAILURE_MESSAGE, newPlanId, plansData, type PlanFailure } from "@/lib/plansData";
import type { PlanChanges, PlanKind, PlanStartingContext, PlanTarget, PlanUserType, SavedPlan } from "@/types/careerPlan";
import { ConflictChoice, ENDS_ACCESS } from "@/screens/myworld/PlanDialogs";
import { LeaveQuestion, ListEditor, PlanField, planFormStyles, useAskBeforeUnload } from "@/screens/myworld/planForm";
import { PlanAlert, PlanButton, PlanDialog, PlanText, focusOn, headingLevel, planStyles } from "@/screens/myworld/planUi";

type Eligible = Extract<PlanOwner, { kind: "current" }>;

export const COPY_NOTICE =
  "Saving copies these details to your account so you can open this plan on another device. Only you can see it in the app.";
/** The server writes the catalogue's own name over the one the page used. */
export const COPY_TARGET_NAME = "The target is saved under its name in the catalogue, which can differ from the name shown here.";
export const COPY_REFERENCES = "The plan also keeps the date and which catalogue entries these names point to.";

/** What to do next, added to the message. */
const HELP: Partial<Record<PlanFailure, string>> = {
  target_unavailable: "You can also save this plan without a target and choose one later in My plans.",
  target_area: "You can also save this plan without a target and choose one later in My plans.",
  target_unknown: "You can also save this plan without a target and choose one later in My plans.",
  limit: "What you typed stays here if you go to My plans and come back.",
};
const PROFILE_CHANGED = "Your profile has changed since you opened this form. Load your current details and check them before you save.";

const KINDS: Record<PlanUserType, PlanKind[]> = {
  graduate: ["graduate_programme", "graduate_skills"],
  professional: ["role_growth", "career_transition"],
};

const KIND_HEADING: Record<PlanUserType, string> = {
  graduate: "What this plan starts from",
  professional: "What this plan is for",
};

export function SavePlanButton({ target }: { target: PlanTarget | null }) {
  const { user } = useAuth();
  const nav = useExploreNav();
  if (!featureFlags.savedPlans || !user?.id || user.auth_provider === "guest" || nav.base === ADMIN_EXPLORE_BASE) return null;
  // A different account starts from nothing.
  return <Entry key={user.id} userId={user.id} target={target} />;
}

function Entry({ userId, target }: { userId: string; target: PlanTarget | null }) {
  const router = useRouter();
  const [owner, setOwner] = useState<Eligible | null>(null);
  const [open, setOpen] = useState<{ key: number; owner: Eligible; target: PlanTarget | null } | null>(null);
  /** Another screen is in front: a dialog is drawn above every screen, so it hides. */
  const [away, setAway] = useState(false);
  const opened = useRef(0);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      setAway(false);
      void (async () => {
        const next = await readPlanOwner(userId);
        const eligible = next.kind === "current" && (await serverHasPlans(userId)) ? next : null;
        // A type that could not be read again is not a changed type.
        if (live) setOwner((now) => (next.kind === "unknown" ? now : eligible));
      })();
      return () => {
        live = false;
        setAway(true);
      };
    }, [userId]),
  );

  return (
    <>
      {owner ? (
        // As wide as its label. The wrapper is here so that a hidden button takes no space.
        <View style={styles.button}>
          <PlanButton
            label="Save as a plan"
            accessibilityLabel={target?.label ? `Save as a plan: ${target.label}` : "Save as a plan"}
            onPress={() => {
              opened.current += 1;
              setOpen({ key: opened.current, owner, target });
            }}
          />
        </View>
      ) : null}
      {open ? (
        <SavePlanDialog
          key={open.key}
          userId={userId}
          owner={open.owner}
          target={open.target}
          visible={!away}
          onClose={() => setOpen(null)}
          onOpenPlans={() => {
            setOpen(null);
            router.push("/(tabs)/myworld" as never);
          }}
          onOwner={setOwner}
        />
      ) : null}
    </>
  );
}

// ─── Form ────────────────────────────────────────────────────────

const placeOf = (userType: PlanUserType, target: PlanTarget | null) =>
  JSON.stringify([userType, target?.kind, target?.id, target?.areaId]);

/** The catalogue name can be longer than a title may be. */
const cut = (text: string) => [...text].slice(0, MAX_PLAN_TITLE).join("").trim();

/** A new form, filled only with what the person has already told the app. */
function startOf(owner: Eligible, target: PlanTarget | null) {
  const today = owner.today;
  const kind: PlanKind =
    owner.userType === "graduate"
      ? today?.programme ? "graduate_programme" : "graduate_skills"
      : owner.goal === "grow_current_role" ? "role_growth" : "career_transition";
  return {
    kind,
    title: cut(target?.label ? formatCareerLabel(target.label) : PLAN_KIND_LABEL[kind]),
    currentRole: today?.currentRole ?? "",
    withSchool: true,
    withTarget: true,
    lists: { capabilities: today?.capabilities ?? [], toExplore: [] as string[] },
    typed: { capabilities: "", toExplore: "" },
  };
}
type Fields = ReturnType<typeof startOf>;

type Stage =
  | { is: "form" }
  | { is: "leaving" }
  /** An earlier try was saved with different content. */
  | { is: "differs"; saved: SavedPlan; yours: PlanChanges; sameKind: boolean; message: string }
  | { is: "saved"; plan: SavedPlan }
  /** Nobody, or somebody else, is signed in, or this type cannot save plans. */
  | { is: "ended"; message: string };

const messageFor = ({ reason, message }: { reason: PlanFailure; message: string }) =>
  reason === "profile_changed" ? PROFILE_CHANGED : [message, HELP[reason]].filter(Boolean).join(" ");

type Problem = { message: string; reason: PlanFailure | null };

function SavePlanDialog({
  userId,
  owner: firstOwner,
  target,
  visible,
  onClose,
  onOpenPlans,
  onOwner,
}: {
  userId: string;
  owner: Eligible;
  target: PlanTarget | null;
  visible: boolean;
  onClose: () => void;
  onOpenPlans: () => void;
  /** Who this turned out to be; null when they cannot save plans here. */
  onOwner: (owner: Eligible | null) => void;
}) {
  const { colors } = useTheme();
  const [owner, setOwner] = useState(firstOwner);
  const place = placeOf(owner.userType, target);
  const [draft] = useState(() => newPlanFor(userId, place));
  const [start, setStart] = useState(() => startOf(owner, target));
  const [fields, setFields] = useState<Fields>(() => {
    if (!draft) return start;
    const { kind, title, currentRole, withSchool, withTarget, lists, typed } = draft;
    // The programme may have been removed from the profile since.
    return { kind: kind === "graduate_programme" ? start.kind : kind, title, currentRole, withSchool, withTarget, lists, typed };
  });
  // One id for this plan. Every repeat sends it again, which is what stops a
  // save with a lost answer from making a second plan.
  const [id, setId] = useState(() => draft?.id ?? newPlanId());
  const [listProblem, setListProblem] = useState<Partial<Record<ListField, string>>>({});
  const [problem, setProblem] = useState<Problem | null>(null);
  const [stage, setStage] = useState<Stage>({ is: "form" });
  const [busy, setBusy] = useState(false);
  /** A save had no clear answer. */
  const [unsure, setUnsure] = useState(draft?.unsure ?? false);
  // PlanDialog must first render hidden.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const sending = useRef(false);
  const mounted = useRef(true);
  const titleRef = useRef<Text>(null);
  const actions = useRef<View>(null);
  const stay = useRef<View>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const set = (change: Partial<Fields>) => setFields((now) => ({ ...now, ...change }));
  const programme = owner.today?.programme ?? null;
  const kinds = KINDS[owner.userType].filter((kind) => kind !== "graduate_programme" || programme);

  /** The plan as it would be sent: what `lists` holds and what the form shows. */
  const planOf = (f: Fields, lists: Fields["lists"]) => {
    const school = programme && !f.withSchool ? { schoolId: null, schoolName: null } : null;
    const startingContext: PlanStartingContext = {
      userType: owner.userType,
      capturedAt: null,
      programme: f.kind === "graduate_programme" && programme ? { ...programme, ...school } : null,
      currentRole: owner.userType === "professional" && f.currentRole.trim() ? f.currentRole : null,
      capabilities: lists.capabilities,
    };
    return { kind: f.kind, title: f.title, startingContext, target: f.withTarget ? target : null, toExplore: lists.toExplore };
  };

  // Text still in an "Add" box is added by Save, so the list of what will be
  // copied already includes it.
  const pending = useMemo(() => addTypedItems(fields.lists, fields.typed, ["capabilities", "toExplore"]), [fields.lists, fields.typed]);
  const input = planOf(fields, pending.lists);
  const checked = newPlan(input);
  const shown = checked.ok ? checked.plan : input;

  const unsaved = stage.is === "form" || stage.is === "leaving" || stage.is === "differs";
  const dirty = unsaved && (busy || unsure || JSON.stringify(fields) !== JSON.stringify(start));
  useEffect(() => {
    if (dirty) keepNewPlan(place, { ...fields, userId, id, unsure: unsure || busy });
    else clearNewPlan(place);
  }, [dirty, place, fields, userId, id, unsure, busy]);
  useAskBeforeUnload(dirty);

  /** Put focus where the new content starts, not on a control that has gone. */
  const lastStage = useRef(stage.is);
  useEffect(() => {
    if (lastStage.current === stage.is) return;
    lastStage.current = stage.is;
    if (stage.is === "leaving") focusOn(stay.current);
    else if (stage.is !== "differs") focusOn(titleRef.current);
  }, [stage.is]);
  useEffect(() => {
    if (problem) focusOn(actions.current);
  }, [problem]);

  const end = (message: string) => {
    onOwner(null);
    setStage({ is: "ended", message });
  };
  const done = (plan: SavedPlan) => setStage({ is: "saved", plan });

  /** As the draft of a save under way is kept. */
  const draftOf = (sent: Fields, planId: string): NewPlanDraft => ({ ...sent, userId, id: planId, unsure: true });

  /**
   * One request at a time. Null when one is under way or the form has gone.
   * `sent` is the draft that is no longer needed if the plan is saved after that.
   */
  const run = async <T extends object,>(work: () => Promise<T>, sent?: NewPlanDraft): Promise<T | null> => {
    if (sending.current) return null;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const result = await work();
    sending.current = false;
    if (!mounted.current) {
      if (sent && "ok" in result && result.ok) clearNewPlan(place, sent);
      return null;
    }
    setBusy(false);
    return result;
  };

  const save = async (over: Partial<Fields> = {}, planId = id) => {
    if (sending.current) return;
    const next = { ...fields, lists: pending.lists, typed: pending.typed, ...over };
    setFields(next);
    setListProblem(pending.problems);
    if (Object.keys(pending.problems).length) return;
    const plan = newPlan(planOf(next, next.lists));
    if (!plan.ok) return setProblem({ message: planProblemMessage(plan.problem, plan.field), reason: null });
    const result = await run(() => plansData.create(userId, planId, plan.plan), draftOf(next, planId));
    if (!result) return;
    if (result.ok) return done(result.entry);
    if (result.reason === "saved_differently") {
      const { saved, yours } = result;
      return setStage({
        is: "differs",
        saved,
        yours: { title: yours.title, startingContext: yours.startingContext, target: yours.target, toExplore: yours.toExplore },
        sameKind: saved.plan.kind === yours.kind,
        message: "An earlier try had already saved this plan, before your last changes. Choose which version to keep.",
      });
    }
    setStage({ is: "form" });
    if (ENDS_ACCESS.includes(result.reason)) return end(result.message);
    if (result.unconfirmed) setUnsure(true);
    if (result.reason === "id_taken") setId(newPlanId());
    setProblem({ message: messageFor(result), reason: result.reason });
  };

  /** Put the person's version over the one an earlier try saved. */
  const replaceSaved = async (saved: SavedPlan, yours: PlanChanges) => {
    const changes = saved.plan.state === "closed" ? { ...yours, state: "active" as const } : yours;
    const result = await run(() => plansData.update(userId, saved, changes), draftOf(fields, id));
    if (!result) return;
    if (result.ok) return done(result.entry);
    if (result.reason === "conflict") {
      return setStage({ is: "differs", saved: result.current, yours, sameKind: true, message: result.message });
    }
    setStage({ is: "form" });
    if (ENDS_ACCESS.includes(result.reason)) return end(result.message);
    if (result.reason === "not_found") {
      // Deleted meanwhile: saving again makes a new plan.
      setId(newPlanId());
      setUnsure(false);
    }
    setProblem({ message: messageFor(result), reason: result.reason });
  };

  /** The profile changed: start again from today's details, keeping what is not about them. */
  const reloadDetails = async () => {
    const next = await run(() => readPlanOwner(userId));
    if (!next) return;
    if (next.kind === "unknown") return setProblem({ message: "We could not load your profile. Try again.", reason: "profile_changed" });
    if (next.kind !== "current") return end(PLAN_FAILURE_MESSAGE[next.kind === "session_changed" ? "session_changed" : "not_eligible"]);
    clearNewPlan(place);
    const fresh = startOf(next, target);
    setOwner(next);
    onOwner(next);
    setStart(fresh);
    setListProblem({});
    setFields({
      ...fresh,
      title: fields.title,
      withTarget: fields.withTarget,
      lists: { ...fresh.lists, toExplore: fields.lists.toExplore },
      typed: { capabilities: "", toExplore: fields.typed.toExplore },
    });
    focusOn(titleRef.current);
  };

  const leave = () => {
    clearNewPlan(place);
    onClose();
  };
  const close = () => {
    if (sending.current) return;
    if (stage.is === "leaving") return setStage({ is: "form" });
    if (dirty) return setStage({ is: "leaving" });
    leave();
  };

  const shell = (title: string, children: React.ReactNode) => (
    <PlanDialog visible={visible && ready} title={title} titleRef={titleRef} onClose={close}>
      {children}
    </PlanDialog>
  );

  if (stage.is === "ended") {
    return shell(
      "Save as a plan",
      <>
        <PlanAlert message={stage.message} />
        <View style={planStyles.actions}>
          <PlanButton label="Close" onPress={leave} />
        </View>
      </>,
    );
  }
  if (stage.is === "saved") {
    return shell(
      "Plan saved",
      <>
        <PlanText strong>{stage.plan.plan.title}</PlanText>
        <PlanText>You can open, edit or delete it in My plans.</PlanText>
        <View style={planStyles.actions}>
          <PlanButton label="Open My plans" tone="primary" onPress={onOpenPlans} />
          <PlanButton label="Done" onPress={leave} />
        </View>
      </>,
    );
  }
  if (stage.is === "leaving") {
    return shell(
      "Save as a plan",
      <LeaveQuestion
        unsure={unsure}
        unsureNote="We could not confirm whether this plan was saved. Look in My plans before you save it again."
        note="This plan has not been saved."
        stayRef={stay}
        onStay={() => setStage({ is: "form" })}
        onLeave={leave}
      />,
    );
  }
  if (stage.is === "differs") {
    const { saved, yours, sameKind, message } = stage;
    return shell(
      "Save as a plan",
      <>
        {sameKind ? (
          <ConflictChoice message={message} current={saved} yours={yours} busy={busy} onKeepMine={() => void replaceSaved(saved, yours)} onUseSaved={() => done(saved)} />
        ) : (
          <View style={planStyles.stack}>
            <PlanAlert message="An earlier try had already saved this plan, with a different starting point." />
            <PlanText>Saved: {PLAN_KIND_LABEL[saved.plan.kind]}</PlanText>
            <PlanText>Yours: {PLAN_KIND_LABEL[fields.kind]}</PlanText>
            <View style={planStyles.actions}>
              <PlanButton label="Use the saved version" tone="primary" busy={busy} onPress={() => done(saved)} />
              <PlanButton
                label="Save mine as another plan"
                busy={busy}
                onPress={() => {
                  // A second plan on purpose, so it needs an id of its own.
                  const another = newPlanId();
                  setId(another);
                  setUnsure(false);
                  void save({}, another);
                }}
              />
            </View>
          </View>
        )}
        <PlanButton label="Cancel" tone="link" busy={busy} onPress={close} />
      </>,
    );
  }

  const targetProblem = problem?.reason?.startsWith("target_") && fields.withTarget;
  return shell(
    "Save as a plan",
    <View style={planFormStyles.form}>
      <PlanField label="Title" value={fields.title} limit={MAX_PLAN_TITLE} onChange={(title) => set({ title })} />

      <View style={planStyles.stack}>
        <Heading>{KIND_HEADING[owner.userType]}</Heading>
        {kinds.length > 1 ? (
          <KindChoice
            label={KIND_HEADING[owner.userType]}
            kinds={kinds}
            value={fields.kind}
            onChange={(kind) => {
              // A title nobody has typed over follows the choice it was made from.
              const follows = fields.title === PLAN_KIND_LABEL[fields.kind];
              set({ kind, ...(follows ? { title: PLAN_KIND_LABEL[kind] } : null) });
            }}
          />
        ) : (
          <>
            <PlanText>{PLAN_KIND_LABEL[fields.kind]}</PlanText>
            {owner.userType === "graduate" ? <PlanText muted>No completed programme is saved in your profile.</PlanText> : null}
          </>
        )}
        {fields.kind === "graduate_programme" && programme ? (
          <>
            <PlanText>Programme: {programme.name}</PlanText>
            {programme.schoolName ? (
              <>
                <PlanText>School: {fields.withSchool ? programme.schoolName : "left out"}</PlanText>
                <PlanButton
                  label={fields.withSchool ? "Leave out the school" : "Include the school"}
                  tone="link"
                  onPress={() => set({ withSchool: !fields.withSchool })}
                />
              </>
            ) : null}
          </>
        ) : null}
      </View>

      {owner.userType === "professional" ? (
        <PlanField label="Current role" value={fields.currentRole} limit={MAX_PLAN_ROLE} onChange={(currentRole) => set({ currentRole })} />
      ) : null}

      {(["capabilities", "toExplore"] as const).map((field) => (
        <ListEditor
          key={field}
          label={LIST_LABEL[field]}
          items={fields.lists[field]}
          typed={fields.typed[field]}
          problem={listProblem[field]}
          onType={(text) => {
            set({ typed: { ...fields.typed, [field]: text } });
            setListProblem((now) => ({ ...now, [field]: undefined }));
          }}
          onAdd={() => {
            const added = addTypedItems(fields.lists, fields.typed, [field]);
            set({ lists: added.lists, typed: added.typed });
            setListProblem((now) => ({ ...now, [field]: added.problems[field] }));
          }}
          onRemove={(item) => set({ lists: { ...fields.lists, [field]: fields.lists[field].filter((i) => i !== item) } })}
        />
      ))}

      <View
        role="group"
        accessibilityLabel="What will be saved to your account"
        testID="plan-copy-preview"
        style={[styles.preview, { borderColor: colors.borderRole.control, backgroundColor: colors.surface.base }]}
      >
        <Heading>What will be saved to your account</Heading>
        {[
          { label: "Title", value: shown.title.trim() || "Nothing added" },
          { label: "Plan type", value: PLAN_KIND_LABEL[shown.kind] },
          ...contextLines(shown.startingContext),
          { label: "Target", value: shown.target ? shown.target.label ?? "Saved target" : NO_TARGET },
          { label: LIST_LABEL.toExplore, value: shown.toExplore.join(", ") || "Nothing added" },
        ].map((line) => (
          <PlanText key={line.label}>
            {line.label}: {line.value}
          </PlanText>
        ))}
        <PlanText strong>{COPY_NOTICE}</PlanText>
        {shown.target ? <PlanText muted>{COPY_TARGET_NAME}</PlanText> : null}
        <PlanText muted>{COPY_REFERENCES}</PlanText>
      </View>
      <PlanText muted>{PLAN_NOTE}</PlanText>

      {problem ? (
        <PlanAlert message={problem.message}>
          {targetProblem ? <PlanButton label="Save without a target" busy={busy} onPress={() => void save({ withTarget: false })} /> : null}
          {problem.reason === "limit" ? <PlanButton label="Open My plans" onPress={onOpenPlans} /> : null}
          {problem.reason === "profile_changed" ? <PlanButton label="Load my current details" busy={busy} onPress={() => void reloadDetails()} /> : null}
        </PlanAlert>
      ) : null}
      <View style={planStyles.actions}>
        <PlanButton label={problem ? "Try again" : "Save plan"} tone="primary" busy={busy} buttonRef={actions} onPress={() => void save()} />
        <PlanButton label="Cancel" busy={busy} onPress={close} />
      </View>
    </View>,
  );
}

function Heading({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <Text accessibilityRole="header" {...headingLevel(3)} style={[styles.heading, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>
      {children}
    </Text>
  );
}

function KindChoice({ label, kinds, value, onChange }: { label: string; kinds: PlanKind[]; value: PlanKind; onChange: (kind: PlanKind) => void }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} {...radioGroupKeys()} style={planStyles.actions}>
      {kinds.map((kind) => {
        const checked = kind === value;
        return (
          <SpacePressable
            key={kind}
            accessibilityRole="radio"
            accessibilityLabel={PLAN_KIND_LABEL[kind]}
            {...a11yState({ checked })}
            {...(checked ? null : webNoTabStop())}
            onPress={() => onChange(kind)}
            style={[styles.option, { borderColor: checked ? colors.accentRole.action : colors.borderRole.control, backgroundColor: colors.surface.base }]}
          >
            <View style={[styles.dot, { borderColor: checked ? colors.accentRole.action : colors.borderRole.control }]}>
              {checked ? <View style={[styles.dotOn, { backgroundColor: colors.accentRole.action }]} /> : null}
            </View>
            <PlanText strong={checked}>{PLAN_KIND_LABEL[kind]}</PlanText>
          </SpacePressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: "flex-start" },
  heading: { fontSize: FontSize.md },
  preview: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  option: {
    minHeight: TOUCH_TARGET_MIN,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.md,
    ...(Platform.OS === "web" ? { maxWidth: "100%" } : null),
  },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  dotOn: { width: 8, height: 8, borderRadius: 4 },
});
