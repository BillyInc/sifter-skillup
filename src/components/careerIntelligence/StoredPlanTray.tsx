/**
 * The learning plan in the dock on a field, area or role page. A page opened
 * from the plan leaves its own tray there; after a reload there is none, and
 * this shows what is stored. The staff workspace has no dock, so there it is
 * drawn over the page, unless the page draws a tray of its own.
 */
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { GuidedLearningTray, type GuidedLearningTrayMode } from "@/components/careerIntelligence/GuidedLearningTray";
import { STORED_PLAN, usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { useDetailViewportOverlay } from "@/components/careerIntelligence/DetailScrollContext";
import { useAuth } from "@/hooks/useAuth";
import { careerData } from "@/lib/careerData";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { buildLearningPlanStackSet } from "@/lib/guidedLearningPlan";
import type { GuidancePath } from "@/lib/guidanceSave";
import { provisioningData } from "@/lib/provisioningData";
import { useStoredPlanRows } from "@/lib/storedPlanRows";
import { Spacing } from "@/theme";
import { useProgrammePlan } from "@/screens/careerIntelligence/useProgrammePlan";

const NO_STACKS = buildLearningPlanStackSet({ routes: [] });

export function StoredPlanTray({ studentId, pageHasTray }: {
  /** Whom staff are guiding. */
  studentId?: string;
  pageHasTray?: boolean;
}) {
  const dock = usePersistentLearningPlanDock();
  const overlay = useDetailViewportOverlay();
  const [free] = useState(() => (dock ? dock.hasNoOtherPlan() : Boolean(overlay && studentId) && !pageHasTray));
  return free ? <StoredPlan studentId={studentId} /> : null;
}

function StoredPlan({ studentId }: { studentId?: string }) {
  const dock = usePersistentLearningPlanDock();
  const setOverlay = useDetailViewportOverlay()?.setOverlay;
  const [closed, setClosed] = useState(false);
  const { user } = useAuth();
  const { base } = useExploreNav();
  const { guidance_target: target } = useLocalSearchParams<{ guidance_target?: string | string[] }>();
  const session = Array.isArray(target) ? target[0] : target;
  // Staff have no plan of their own here, and some sessions save nothing.
  const own = base === ADMIN_EXPLORE_BASE || !user || user.auth_provider === "guest" ? undefined : user.id;
  const owner = session && session !== "authorised_student" ? undefined : studentId ?? own;
  const plan = useProgrammePlan({
    owner,
    mine: !studentId,
    ready: true,
    has: () => true,
    read: async () => {
      if (studentId) return (await provisioningData.getGuidancePath(studentId))?.path as GuidancePath | undefined;
      const answer = await careerData.getGuidancePath();
      return answer.status === "real" || answer.status === "pending" ? answer.data?.path : undefined;
    },
  });
  const programme = String(plan.known?.programme?.name ?? "").trim();
  const rows = useStoredPlanRows(plan.known);
  const [mode, setMode] = useState<GuidedLearningTrayMode>("icon");
  const holds = [programme, ...rows.map((row) => `${row.label} ${row.value}`)].filter(Boolean).join("|");
  const tray = useRef<React.ReactNode>(null);
  tray.current = holds && !closed ? <GuidedLearningTray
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
    onDismiss={dock?.dismiss ?? (() => setClosed(true))}
  /> : null;
  // The dock draws the tray again only when it is given a new function.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- what it shows
  const draw = useCallback(() => tray.current ? <View pointerEvents="box-none" style={styles.dock}>{tray.current}</View> : null, [closed, holds, mode]);
  const given = useRef(false);
  const { shown } = plan;
  useLayoutEffect(() => {
    if (!shown || (!holds && !given.current)) return;
    given.current = true;
    if (!dock) {
      setOverlay?.(holds && !closed ? () => <View pointerEvents="box-none" style={styles.overPage}>{draw()}</View> : null);
      return;
    }
    if (!dock.hasNoOtherPlan()) return;
    dock.register(draw, `${STORED_PLAN}${holds}`);
  }, [closed, dock, draw, holds, setOverlay, shown]);
  return null;
}

const styles = StyleSheet.create({
  dock: { width: "100%", maxWidth: 420, alignItems: "flex-end" },
  overPage: { ...StyleSheet.absoluteFillObject, justifyContent: "flex-end", alignItems: "flex-end", padding: Spacing.md },
});
