/**
 * The learning plan in the dock on a page where a field, area or role can be
 * added or removed: what is stored, whichever page the person came from. The
 * staff workspace has no dock, so there it is drawn over the page, unless the
 * page draws a tray of its own.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { GuidedLearningTray, type GuidedLearningTrayMode } from "@/components/careerIntelligence/GuidedLearningTray";
import { PROGRAMME_PLAN, STORED_PLAN, usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { useTellGuidanceButtons } from "@/components/careerIntelligence/GuidanceReportButton";
import { useDetailViewportOverlay } from "@/components/careerIntelligence/DetailScrollContext";
import { useAuth } from "@/hooks/useAuth";
import { careerData } from "@/lib/careerData";
import { currentRouteRows } from "@/lib/currentRoute";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { buildLearningPlanStackSet } from "@/lib/guidedLearningPlan";
import type { GuidancePath } from "@/lib/guidanceSave";
import { planState } from "@/lib/planTurns";
import { provisioningData } from "@/lib/provisioningData";
import { useStoredPlanRows } from "@/lib/storedPlanRows";
import { useHearPlan } from "@/lib/useHearPlan";
import { Spacing } from "@/theme";
import { useProgrammePlan } from "@/screens/careerIntelligence/useProgrammePlan";

const NO_STACKS = buildLearningPlanStackSet({ routes: [] });

/** Undefined when it could not be read. */
async function readPlan(studentId?: string): Promise<GuidancePath | undefined> {
  if (studentId) return (await provisioningData.getGuidancePath(studentId))?.path as GuidancePath | undefined;
  const answer = await careerData.getGuidancePath();
  return answer.data?.path ?? (answer.status === "real" ? {} : undefined);
}

/** What the plan holds, one line for each. One whose name is not known is left out until it is. */
function usePlanLines(path: GuidancePath | undefined) {
  const programme = String(path?.programme?.name ?? "").trim();
  const rows = useStoredPlanRows(path);
  return { programme, rows, holds: [programme, ...rows.map((row) => `${row.label} ${row.value}`)].filter(Boolean).join("|") };
}

export function StoredPlanTray({ studentId, pageHasTray }: {
  /** Whom staff are guiding. */
  studentId?: string;
  pageHasTray?: boolean;
}) {
  const dock = usePersistentLearningPlanDock();
  const overlay = useDetailViewportOverlay();
  const { user } = useAuth();
  const { base } = useExploreNav();
  const { guidance_target: target } = useLocalSearchParams<{ guidance_target?: string | string[] }>();
  const session = Array.isArray(target) ? target[0] : target;
  // Staff have no plan of their own here, and some sessions save nothing.
  const own = base === ADMIN_EXPLORE_BASE || !user || user.auth_provider === "guest" ? undefined : user.id;
  const owner = session && session !== "authorised_student" ? undefined : studentId ?? own;
  if (!owner || pageHasTray || !(dock || (overlay && studentId))) return null;
  return <StoredPlan key={`${user?.id}:${owner}`} owner={owner} studentId={studentId} />;
}

function StoredPlan({ owner, studentId }: { owner: string; studentId?: string }) {
  const dock = usePersistentLearningPlanDock();
  const setOverlay = useDetailViewportOverlay()?.setOverlay;
  const { width } = useWindowDimensions();
  const { known, shown } = useProgrammePlan({ owner, mine: !studentId, ready: true, has: () => true, read: () => readPlan(studentId) });
  useTellGuidanceButtons(known, useAuth().user?.id, studentId);
  const { holds } = usePlanLines(known);
  // Closed until the plan holds something else, as in the dock.
  const [closedOn, setClosedOn] = useState<string | null>(null);
  const open = useRef(false);
  const dismiss = dock?.dismiss;
  // The dock draws the tray again only when it is given a new function.
  const draw = useCallback(() => known && holds ? <View pointerEvents="box-none" style={styles.dock}>
    <PlanTray path={known} owner={owner} studentId={studentId} openAtFirst={open.current} onDismiss={dismiss ?? (() => setClosedOn(holds))} />
  </View> : null, [dismiss, holds]); // eslint-disable-line react-hooks/exhaustive-deps -- `known` without a change in what it holds shows the same

  const choices = known ? JSON.stringify(currentRouteRows(known, (item) => item.entityId)) : null;
  /** What the plan held when this page was opened, or shown again. */
  const first = useRef<string | null>(null);
  /** The tray of a page behind this one that shows a route of its own. */
  const before = useRef<ReturnType<NonNullable<typeof dock>["current"]>>(null);
  const given = useRef<typeof draw | null>(null);
  useLayoutEffect(() => {
    if (!shown || !known) return;
    first.current ??= choices;
    if (!holds && !given.current) return;
    if (!dock) {
      given.current = draw;
      setOverlay?.(holds && closedOn !== holds ? () => <View pointerEvents="box-none" style={styles.overPage}>{draw()}</View> : null);
      return;
    }
    const there = dock.current();
    const isPlan = !there || dock.holds(given.current ?? draw) || [STORED_PLAN, PROGRAMME_PLAN].some((key) => there.key.startsWith(key));
    if (!isPlan) {
      // It stays until a choice made here changes the plan, which it does not show.
      if (first.current === choices) return;
      before.current = there;
    }
    if (!there?.key.startsWith(STORED_PLAN)) open.current = dock.isOpen() && width >= 768;
    given.current = draw;
    dock.register(draw, `${STORED_PLAN}${holds}`);
  }, [choices, closedOn, dock, draw, holds, known, setOverlay, shown, width]);

  // That page's own tray is there again when this page is left.
  useLayoutEffect(() => {
    if (!shown || !dock) return;
    return () => {
      const [mine, other] = [given.current, before.current];
      first.current = before.current = null;
      if (mine && other && dock.holds(mine)) dock.register(other.renderer, other.key);
    };
  }, [dock, shown]);
  return null;
}

/** It can stay in the dock after its page is gone, so it follows the plan by itself. */
function PlanTray({ path, owner, studentId, openAtFirst, onDismiss }: {
  path: GuidancePath;
  owner: string;
  studentId?: string;
  openAtFirst: boolean;
  onDismiss: () => void;
}) {
  const [now, setNow] = useState(path);
  const [mode, setMode] = useState<GuidedLearningTrayMode>(openAtFirst ? "compact" : "icon");
  useEffect(() => setNow(path), [path]);
  const mark = useRef({}).current;
  useHearPlan(owner, !studentId, mark, (heard) => {
    if (heard) return setNow(heard);
    const { moment } = planState(owner);
    void readPlan(studentId).then((read) => { if (read && planState(owner).moment === moment) setNow(read); }).catch(() => undefined);
  });
  const { programme, rows, holds } = usePlanLines(now);
  if (!holds) return null;
  return <GuidedLearningTray
    stackSet={NO_STACKS}
    d078Route={{
      routeLabel: "Your learning plan",
      programmeLabel: programme || undefined,
      planRows: rows,
      choices: [],
      foundations: [],
      selectedItems: [],
      active: true,
      onRemoveChoice: () => undefined,
      onRemoveItem: () => undefined,
    }}
    initialMode={mode}
    onModeChange={setMode}
    onDismiss={onDismiss}
  />;
}

const styles = StyleSheet.create({
  dock: { width: "100%", maxWidth: 420, alignItems: "flex-end" },
  overPage: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", alignItems: "flex-end", padding: Spacing.md },
});
