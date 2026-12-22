/**
 * My plans: the saved plans section of My World, for graduates and professionals.
 *
 * Mounted only when `featureFlags.savedPlans` is on. Everyone else, and a
 * server without the plans endpoints, sees nothing, and no plan request is sent
 * for them. A failed read is a message with Try again, never an empty list.
 * Requests, owner checks and conflict rules live in lib/plansData.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useAuth } from "@/hooks/useAuth";
import { careerData } from "@/lib/careerData";
import { FINISH_ERROR_SESSION_CHANGED, checkedWriteHeaders } from "@/lib/onboardingDraft";
import { contextDifferences, graduateContext, groupPlans, planUserType, professionalContext } from "@/lib/planModel";
import { planDate } from "@/lib/planView";
import { plansData, type PlanFailure } from "@/lib/plansData";
import { readProfessional, stackIsEmpty } from "@/lib/professionalStack";
import { getStartingPoint } from "@/lib/startingPoint";
import type { PlanChanges, PlanEntry, PlanStartingContext, PlanState, SavedPlan } from "@/types/careerPlan";
import { PlanCard, UnreadableCard, type CardProblem } from "./PlanCard";
import { DeletePlanDialog, EditPlanDialog, type EditSession } from "./PlanDialogs";
import { PlanAlert, PlanButton, PlanText, focusOn, headingLevel, planStyles } from "./planUi";

export const PROFILE_FAILED = "We could not load your profile, so we cannot show your plans. Try again.";

/** After these, plans already on screen may belong to someone else or to nobody signed in. */
const ENDS_ACCESS: readonly PlanFailure[] = ["signed_out", "session_changed", "guest", "not_eligible"];

type Owner =
  | { kind: "none" }
  | { kind: "failed"; message: string; endsAccess: boolean }
  | { kind: "ok"; today: PlanStartingContext | null };

/** Whether this account can have plans, and its details today. */
async function readOwner(userId: string): Promise<Owner> {
  let headers: Record<string, string> | undefined;
  try {
    headers = await checkedWriteHeaders(userId);
  } catch {
    return { kind: "failed", message: FINISH_ERROR_SESSION_CHANGED, endsAccess: true };
  }
  const profile = await getStartingPoint(userId, headers);
  if (!profile) {
    // Null covers both "nothing saved" and "could not be read".
    const state = await careerData.getStartingPoint(headers);
    return state.status === "real" && !state.data ? { kind: "none" } : { kind: "failed", message: PROFILE_FAILED, endsAccess: false };
  }
  const type = planUserType(profile);
  if (!type) return { kind: "none" };
  if (type === "graduate") return { kind: "ok", today: graduateContext(profile) };
  const stack = (await readProfessional(userId))?.stack;
  return { kind: "ok", today: stackIsEmpty(stack) ? null : professionalContext(stack) };
}

/** A graduate's skills are kept only in the plan, so they are never "different". */
const todayFor = (entry: SavedPlan, today: PlanStartingContext | null): PlanStartingContext | null =>
  today?.userType === "graduate" ? { ...today, capabilities: entry.plan.startingContext.capabilities } : today;

const detailsKey = (entry: SavedPlan, today: PlanStartingContext | null) =>
  `${entry.id}:${JSON.stringify(contextDifferences(entry.plan.startingContext, today))}`;

const STATE_DONE: Record<PlanState, string> = { active: "Plan is active.", paused: "Plan paused.", closed: "Plan closed." };

type Shown =
  | { phase: "hidden" }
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
  const [editing, setEditing] = useState<EditSession | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<PlanEntry | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const mounted = useRef(false);
  /** Newest read. A write also moves it on, so a read that began earlier is dropped. */
  const read = useRef(0);
  const sending = useRef(false);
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
    // After this render's effects: a dialog that is closing still holds focus.
    setTimeout(() => {
      if (mounted.current) focusOn(cards.current.get(to) ?? heading.current);
    }, 0);
  });

  const load = useCallback(async () => {
    // Plans already on screen stay there with a message, unless access ended.
    const fail = (message: string, endsAccess: boolean) => {
      setLoading(false);
      setShown((now) => (now.phase === "ready" && !endsAccess ? now : { phase: "failed", message }));
      setRefreshProblem(message);
    };
    const run = ++read.current;
    const current = () => mounted.current && run === read.current;
    setLoading(true);
    const owner = await readOwner(userId);
    if (!current()) return;
    if (owner.kind === "none") {
      setLoading(false);
      setShown({ phase: "hidden" });
      return;
    }
    if (owner.kind === "failed") return fail(owner.message, owner.endsAccess);
    setToday(owner.today);
    setShown((now) => (now.phase === "hidden" ? { phase: "loading" } : now));
    const list = await plansData.list(userId);
    if (!current()) return;
    if (!list.ok && list.reason !== "hidden") return fail(list.message, ENDS_ACCESS.includes(list.reason));
    setLoading(false);
    if (list.ok) {
      setShown({ phase: "ready", plans: list.plans, loadedAt: list.loadedAt, readOnly: list.readOnly });
      setRefreshProblem(null);
      setProblems({});
    } else setShown({ phase: "hidden" });
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        read.current += 1; // left the screen: drop the answer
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
    if (result.reason !== "conflict" && ENDS_ACCESS.includes(result.reason)) {
      setShown({ phase: "failed", message: result.message });
      return;
    }
    const { message } = result;
    const problem: CardProblem =
      result.reason === "conflict"
        ? {
            kind: "conflict",
            message: "This plan was changed somewhere else, so your change was not saved. Choose which version to keep.",
            current: result.current,
            yours: result.yours,
            keepMine: () => void change(result.current, result.yours, done),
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

  const readOnly = shown.phase === "ready" && shown.readOnly;
  const card = (entry: SavedPlan) => {
    const now = todayFor(entry, today);
    return (
      <PlanCard
        key={entry.id}
        entry={entry}
        open={openIds.includes(entry.id)}
        readOnly={readOnly}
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
          setEditing((was) => ({ key: (was?.key ?? 0) + 1, entry }));
          setEditOpen(true);
        }}
        onDelete={() => askDelete(entry)}
        onState={(state) => void change(entry, { state }, STATE_DONE[state])}
        onCheckTarget={() => void load()}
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
          {shown.plans.length === 0 ? (
            <View style={[styles.panel, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
              <PlanText strong>No plans yet</PlanText>
              <PlanText>Plans you save will appear here. Only you can see them in the app.</PlanText>
            </View>
          ) : null}
          {groups.active.map(card)}
          {groups.paused.map(card)}
          {groups.unreadable.map((entry) => (
            <UnreadableCard key={entry.id} entry={entry} readOnly={readOnly} onDelete={() => askDelete(entry)} />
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

      <EditPlanDialog
        session={editing}
        visible={editOpen}
        userId={userId}
        onClose={(check) => {
          setEditOpen(false);
          if (check) void load();
        }}
        onSaved={(entry, message) => {
          setEditOpen(false);
          putPlan(entry, message);
          focusNext.current = entry.id;
        }}
      />
      <DeletePlanDialog
        entry={deleting}
        visible={deleteOpen}
        userId={userId}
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
