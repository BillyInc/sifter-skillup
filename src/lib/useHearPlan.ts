/** For what shows a learning plan: hears whenever the plan may hold something else, whichever page changed it. */
import { useEffect, useRef } from "react";
import { onWaitingChanged } from "./careerCache";
import type { GuidancePath } from "./guidanceSave";
import { hearPlan, planState } from "./planTurns";

/** `hear` gets what the plan holds, or undefined when it has to be read. `page`: its saves are not told to itself. */
export function useHearPlan(owner: string | undefined, mine: boolean, page: object, hear: (path: GuidancePath | undefined) => void): void {
  const latest = useRef(hear);
  latest.current = hear;
  useEffect(() => {
    if (!owner) return;
    const stops = [hearPlan(owner, page, (path) => latest.current(path))];
    // A choice that waited on this device was sent, or gave way to the account's.
    if (mine) stops.push(onWaitingChanged("/api/student/guidance-path", (left) => { if (left && !planState(owner).running) latest.current(undefined); }));
    return () => stops.forEach((stop) => stop());
  }, [mine, owner, page]);
}
