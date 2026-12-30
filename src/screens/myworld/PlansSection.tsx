/**
 * My plans: the saved plans section of My World, for graduates and professionals.
 *
 * Mounted only when `featureFlags.savedPlans` is on. Someone who has since
 * changed to another type can read and delete the plans they saved before, and
 * sees nothing when there are none. JS1-JS3, guests, people with no saved type
 * and servers without the plans endpoints see nothing; for all but the last no
 * plan request is sent. A failed read is a message with Try again, never an
 * empty list; before the type is known that message does not mention plans.
 * Requests, owner checks and conflict rules live in lib/plansData.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useAuth } from "@/hooks/useAuth";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { contextDifferences, groupPlans } from "@/lib/planModel";
import { clearPlanEdit, planEditFor } from "@/lib/planEditDraft";
import { readPlanOwner } from "@/lib/planOwner";
import { planDate } from "@/lib/planView";
import { plansData } from "@/lib/plansData";
import type { PlanChanges, PlanEntry, PlanStartingContext, PlanState, SavedPlan } from "@/types/careerPlan";
import { PlanCard, UnreadableCard, type CardProblem, type PlanAccess } from "./PlanCard";
import { DeletePlanDialog, ENDS_ACCESS, EditPlanDialog, type EditSession } from "./PlanDialogs";
import { TargetDialog } from "./TargetDialog";
import { PlanAlert, PlanButton, PlanText, focusAfterDialogs, headingLevel, planStyles } from "./planUi";

export const PROFILE_FAILED = "We could not load your profile, so we cannot show your plans. Try again.";
/** Before the type is known. It must not mention plans: this person may not be able to have any. */
export const TYPE_UNKNOWN = "We could not load your profile, so part of this page may be missing. Try again.";

export const FORMER_NOTE = "You saved these plans as a graduate or professional. You can read or delete them here.";

/** A graduate's skills are kept only in the plan, so they are never "different". */
const todayFor = (entry: SavedPlan, today: PlanStartingContext | null): PlanStartingContext | null =>
  today?.userType === "graduate" ? { ...today, capabilities: entry.plan.startingContext.capabilities } : today;

const detailsKey = (entry: SavedPlan, today: PlanStartingContext | null) =>
  `${entry.id}:${JSON.stringify(contextDifferences(entry.plan.startingContext, today))}`;

const STATE_DONE: Record<PlanState, string> = { active: "Plan is active.", paused: "Plan paused.", closed: "Plan closed." };

type Shown =
  | { phase: "hidden" }
  /** The saved type has never been read. */
  | { phase: "type_unknown" }
  | { phase: "loading" }
  | { phase: "failed"; message: string }
  | { phase: "ready"; plans: PlanEntry[]; loadedAt: string; readOnly: boolean };

export function PlansSection() {
  const { user } = useAuth();
  if (!user?.id || user.auth_provider === "guest") return null;
  // A different account starts from nothing.
  return <OwnPlans key={user.id} userId={user.id} />;
}

function OwnPlans({ userId }: { userId: string }) {
  const { colors } = useTheme();
  const [shown, setShown] = useState<Shown>({ phase: "hidden" });
  const [today, setToday] = useState<PlanStartingContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshProblem, setRefreshProblem] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<readonly string[]>([]);
  const [showClosed, setShowClosed] = useState(false);
  const [kept, setKept] = useState<readonly string[]>([]);
  const [problems, setProblems] = useState<Record<string, CardProblem | undefined>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditSession | null>(() => {
    const draft = planEditFor(userId);
    return draft && { key: 0, entry: draft.base, draft };
  });
  const [deleting, setDeleting] = useState<PlanEntry | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [choosing, setChoosing] = useState<SavedPlan | null>(null);
  const [chooseOpen, setChooseOpen] = useState(false);

  const [former, setFormer] = useState(false);
  /** Another screen is in front. Dialogs hide, and an edit comes back with its text. */
  const [away, setAway] = useState(false);

  const mounted = useRef(false);
  /** The type has been read once, so a later failure can be shown as one. */
  const known = useRef(false);
  /** Newest read. A write also moves it on, so a read that began earlier is dropped. */
  const read = useRef(0);
  const sending = useRef(false);
  const edits = useRef(0);
  const heading = useRef<Text>(null);
  const cards = useRef(new Map<string, View>());
  /** Where focus goes once the next render has moved or removed what had it. */
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const to = focusNext.current;
    if (!to) return;
    focusNext.current = null;
    focusAfterDialogs(() => (mounted.current ? cards.current.get(to) ?? heading.current : null));
  });

  const stopEditing = useCallback(() => {
    clearPlanEdit();
    setEditing(null);
  }, []);
  /** Nobody, or somebody else, is signed in: take every plan off the screen. */
  const endAccess = useCallback((message: string) => {
    read.current += 1;
    setLoading(false);
    setShown({ phase: "failed", message });
    setProblems({});
    setNotice(null);
    stopEditing();
    setDeleting(null);
    setDeleteOpen(false);
    setChooseOpen(false);
  }, [stopEditing]);

  const load = useCallback(async () => {
    // Plans already on screen stay there with a message.
    const fail = (message: string) => {
      setLoading(false);
      setShown((now) => (now.phase === "ready" ? now : { phase: "failed", message }));
      setRefreshProblem(message);
    };
    const run = ++read.current;
    const current = () => mounted.current && run === read.current;
    setLoading(true);
    const owner = await readPlanOwner(userId);
    if (!current()) return;
    if (owner.kind === "session_changed" && known.current) return endAccess(FINISH_ERROR_SESSION_CHANGED);
    if (owner.kind === "unknown") {
      if (known.current) return fail(PROFILE_FAILED);
      setLoading(false);
      setShown({ phase: "type_unknown" });
      return;
    }
    if (owner.kind !== "current" && owner.kind !== "former") {
      setLoading(false);
      setShown({ phase: "hidden" });
      return;
    }
    known.current = true;
    setFormer(owner.kind === "former");
    setToday(owner.kind === "current" ? owner.today : null);
    // Someone of another type most likely has no plans: nothing to announce yet.
    if (owner.kind === "former") setShown((now) => (now.phase === "type_unknown" ? { phase: "hidden" } : now));
    if (owner.kind === "current") setShown((now) => (now.phase === "hidden" || now.phase === "type_unknown" ? { phase: "loading" } : now));
    const list = await plansData.list(userId);
    if (!current()) return;
    if (!list.ok && list.reason !== "hidden") {
      return ENDS_ACCESS.includes(list.reason) ? endAccess(list.message) : fail(list.message);
    }
    setLoading(false);
    if (list.ok) {
      setShown({ phase: "ready", plans: list.plans, loadedAt: list.loadedAt, readOnly: list.readOnly });
      setRefreshProblem(null);
      setProblems({});
    } else setShown({ phase: "hidden" });
  }, [userId, endAccess]);

  useFocusEffect(
    useCallback(() => {
      setAway(false);
      setNotice(null);
      void load();
      return () => {
        read.current += 1; // left the screen: drop the answer
        // A dialog is drawn above every screen, so it must not stay behind.
        setAway(true);
        setDeleteOpen(false);
        setChooseOpen(false);
      };
    }, [load]),
  );

  const setPlans = (change: (plans: PlanEntry[]) => PlanEntry[]) => {
    read.current += 1;
    setLoading(false);
    setShown((now) => (now.phase === "ready" ? { ...now, plans: change(now.plans) } : now));
  };
  /** Show the saved plan, newest change first as the server lists it. */
  const putPlan = (entry: SavedPlan, message: string) => {
    setPlans((plans) => [entry, ...plans.filter((p) => p.id !== entry.id)]);
    setProblems((now) => ({ ...now, [entry.id]: undefined }));
    if (entry.plan.state === "closed") setShowClosed(true);
    setNotice(message);
  };
  const dropPlan = (id: string, message: string) => {
    setPlans((plans) => plans.filter((p) => p.id !== id));
    setNotice(message);
    focusNext.current = "heading";
  };

  /** As endAccess, after something the person pressed: that control is gone now. */
  const endAccessHere = (message: string) => {
    endAccess(message);
    focusNext.current = "heading";
  };

  const change = async (base: SavedPlan, changes: PlanChanges, done: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusyId(base.id);
    setNotice(null);
    const result = await plansData.update(userId, base, changes);
    sending.current = false;
    if (!mounted.current) return;
    setBusyId(null);
    if (result.ok) {
      putPlan(result.entry, done);
      focusNext.current = base.id;
      return;
    }
    if (result.reason === "not_found") return dropPlan(base.id, "This plan had already been deleted.");
    if (result.reason !== "conflict" && ENDS_ACCESS.includes(result.reason)) return endAccessHere(result.message);
    const { message } = result;
    const problem: CardProblem =
      result.reason === "conflict"
        ? {
            kind: "conflict",
            message: "This plan was changed somewhere else, so your change was not saved. Choose which version to keep.",
            current: result.current,
            yours: result.yours,
            keepMine: () =>
              void change(
                result.current,
                // A closed plan takes a change only together with a state. The choice says it reopens.
                result.current.plan.state === "closed" ? { state: "active", ...result.yours } : result.yours,
                done,
              ),
            useSaved: () => {
              putPlan(result.current, "Showing the saved version.");
              focusNext.current = base.id;
            },
          }
        : {
            kind: "failed",
            message: result.unconfirmed ? "We could not confirm that this change was saved. Try again." : message,
            // The same base: that is what makes a repeat safe.
            retry: () => void change(base, changes, done),
          };
    setProblems((now) => ({ ...now, [base.id]: problem }));
  };

  const plans = shown.phase === "ready" ? shown.plans : null;
  const groups = useMemo(() => groupPlans(plans ?? []), [plans]);

  if (shown.phase === "hidden") return null;
  if (shown.phase === "type_unknown") {
    return (
      <View style={styles.wrap}>
        <PlanAlert message={TYPE_UNKNOWN}>
          <PlanButton label="Try again" accessibilityLabel="Try again: load my profile" busy={loading} onPress={() => void load()} />
        </PlanAlert>
      </View>
    );
  }
  // Nothing saved from before. The notice stays long enough to confirm a delete.
  if (former && plans?.length === 0 && !notice) return null;

  const readOnly = shown.phase === "ready" && shown.readOnly;
  const access: PlanAccess = readOnly ? "read" : former ? "delete" : "full";
  const card = (entry: SavedPlan) => {
    const now = todayFor(entry, today);
    return (
      <PlanCard
        key={entry.id}
        entry={entry}
        open={openIds.includes(entry.id)}
        access={access}
        busy={busyId !== null}
        checking={loading}
        problem={problems[entry.id]}
        today={kept.includes(detailsKey(entry, now)) ? null : now}
        headerRef={(node) => {
          if (node) cards.current.set(entry.id, node);
          else cards.current.delete(entry.id);
        }}
        onToggle={() => setOpenIds((ids) => (ids.includes(entry.id) ? ids.filter((id) => id !== entry.id) : [...ids, entry.id]))}
        onEdit={() => {
          setNotice(null);
          edits.current += 1;
          setEditing({ key: edits.current, entry });
        }}
        onDelete={() => askDelete(entry)}
        onState={(state) => void change(entry, { state }, STATE_DONE[state])}
        onCheckTarget={() => void load()}
        onChooseTarget={() => {
          setNotice(null);
          setChoosing(entry);
          setChooseOpen(true);
        }}
        onUseCurrentDetails={(context) => void change(entry, { startingContext: context }, "Plan now uses your current details.")}
        onKeepDetails={() => {
          setKept((keys) => [...keys, detailsKey(entry, now)]);
          setNotice("Kept the saved details.");
          focusNext.current = entry.id;
        }}
      />
    );
  };
  const askDelete = (entry: PlanEntry) => {
    setNotice(null);
    setDeleting(entry);
    setDeleteOpen(true);
  };
  const retry = (
    <PlanButton label="Try again" accessibilityLabel="Try again: My plans" busy={loading} onPress={() => void load()} />
  );

  return (
    <View role="group" accessibilityLabel="My plans" style={styles.wrap}>
      <Text ref={heading} accessibilityRole="header" {...headingLevel(2)} style={[styles.heading, CompassFonts.bodyBold, { color: colors.textRole.secondary }]}>
        My plans
      </Text>
      <View accessibilityLiveRegion="polite">{notice ? <PlanText>{notice}</PlanText> : null}</View>

      {shown.phase === "loading" ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accentRole.action} />
          <PlanText muted>Loading your plans</PlanText>
        </View>
      ) : null}
      {shown.phase === "failed" ? <PlanAlert message={shown.message}>{retry}</PlanAlert> : null}

      {shown.phase === "ready" ? (
        <>
          {readOnly ? (
            <View style={[styles.panel, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <PlanText strong>Last updated {planDate(shown.loadedAt, true) ?? "earlier"}</PlanText>
              <PlanText>We could not reach Sifter. This is the copy on this device. You can make changes once you are connected.</PlanText>
              <View style={planStyles.actions}>{retry}</View>
            </View>
          ) : refreshProblem ? (
            <PlanAlert message={refreshProblem}>{retry}</PlanAlert>
          ) : null}
          {former && shown.plans.length ? <PlanText>{FORMER_NOTE}</PlanText> : null}
          {shown.plans.length === 0 && !former ? (
            <View style={[styles.panel, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <PlanText strong>No plans yet</PlanText>
              <PlanText>Open a role or field and choose Save as a plan.</PlanText>
            </View>
          ) : null}
          {groups.active.map(card)}
          {groups.paused.map(card)}
          {groups.unreadable.map((entry) => (
            <UnreadableCard key={entry.id} entry={entry} access={access} onDelete={() => askDelete(entry)} />
          ))}
          {groups.closed.length ? (
            <View style={planStyles.stack}>
              <PlanButton
                label={`${showClosed ? "Hide" : "Show"} closed plans (${groups.closed.length})`}
                tone="link"
                icon={showClosed ? "chevron-up" : "chevron-down"}
                onPress={() => setShowClosed((now) => !now)}
              />
              {showClosed ? groups.closed.map(card) : null}
            </View>
          ) : null}
        </>
      ) : null}

      {editing && access === "full" && shown.phase === "ready" ? (
        <EditPlanDialog
          key={editing.key}
          entry={editing.entry}
          draft={editing.draft}
          visible={!away}
          userId={userId}
          onClose={(check) => {
            stopEditing();
            if (check) void load();
          }}
          onSaved={(entry, message) => {
            stopEditing();
            putPlan(entry, message);
            focusNext.current = entry.id;
          }}
          onAccessEnded={endAccessHere}
        />
      ) : null}
      <TargetDialog
        entry={choosing}
        visible={chooseOpen && !away && access === "full"}
        onClose={() => setChooseOpen(false)}
        onChoose={(entry, target) => {
          setChooseOpen(false);
          void change(entry, { target }, target ? "Target saved." : "Target removed.");
        }}
      />
      <DeletePlanDialog
        entry={deleting}
        visible={deleteOpen && !away}
        userId={userId}
        onAccessEnded={endAccessHere}
        onClose={(check) => {
          setDeleteOpen(false);
          if (check) void load();
        }}
        onDeleted={(id) => {
          setDeleteOpen(false);
          dropPlan(id, "Plan deleted.");
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.sm, marginTop: Spacing.md },
  heading: { fontSize: FontSize.md, letterSpacing: 0.5, textTransform: "uppercase" },
  centered: { alignItems: "center", gap: Spacing.sm, padding: Spacing.lg },
  panel: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.xs },
});
