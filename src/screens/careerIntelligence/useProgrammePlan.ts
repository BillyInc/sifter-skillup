/**
 * What the programme page shows about one programme in one learning plan.
 *
 * Two things are kept: `known`, the plan as it was last read or saved, and
 * `choice`, what the person pressed while that is not settled. The tick is the
 * choice while there is one, and otherwise what the known plan has. Nothing
 * else moves the tick:
 *
 * - pressing sets the choice; so does trying again;
 * - a stored save, or one that waits on this device, brings the plan and ends the choice;
 * - a refusal for good ends the choice, so the tick shows the plan again;
 * - a failure that can be tried again keeps the choice, which the page calls not saved;
 * - only the last press may end the choice;
 * - a read that started before or during a save is dropped, and the plan is read again after it;
 * - a second id of the programme (the JAMB lookup) looks again at the known plan;
 * - coming back to the page ends a choice that was not saved: the plan may have moved on.
 *
 * The page is mounted anew for another programme, student or account.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { GuidancePath } from "@/lib/guidanceSave";
import { hearPlan, planState, savePlan } from "@/lib/planTurns";

interface Options {
  /** Whose plan it is. Undefined when nothing on the page is saved. */
  owner?: string;
  /** The signed-in person's own plan, not a student's. */
  mine: boolean;
  /** The programme is on the page. */
  ready: boolean;
  has: (path: GuidancePath) => boolean;
  /** Undefined when the plan could not be read. */
  read: () => Promise<GuidancePath | undefined>;
}

export function useProgrammePlan({ owner, mine, ready, has, read }: Options) {
  const [known, setKnown] = useState<GuidancePath>();
  const [choice, setChoice] = useState<boolean | null>(null);
  const [shown, setShown] = useState(true);
  const page = useRef({}).current;
  const isShown = useRef(true);
  const cameBack = useRef(false);
  const presses = useRef(0);
  const reads = useRef(0);
  const latest = useRef({ has, read });
  latest.current = { has, read };
  const knownNow = useRef<GuidancePath | undefined>(undefined);
  const learn = useCallback((path: GuidancePath | undefined) => {
    knownNow.current = path;
    setKnown(path);
  }, []);

  useFocusEffect(useCallback(() => {
    isShown.current = true;
    setShown(true);
    return () => {
      isShown.current = false;
      cameBack.current = true;
      setShown(false);
    };
  }, []));

  const readAgain = useCallback(() => {
    if (!owner || !ready || !isShown.current) return;
    const mineToAnswer = ++reads.current;
    const { moment, running } = planState(owner);
    if (running) return; // read again when the save is done
    void latest.current.read().then((path) => {
      if (!path || reads.current !== mineToAnswer || planState(owner).moment !== moment) return;
      learn(path);
      if (cameBack.current) setChoice(null);
      cameBack.current = false;
    }).catch(() => undefined);
  }, [learn, owner, ready]);

  // Each time the page is shown.
  useFocusEffect(useCallback(() => {
    readAgain();
    return () => { reads.current += 1; };
  }, [readAgain]));

  useEffect(() => {
    if (!owner) return;
    return hearPlan(owner, page, (path) => {
      if (!isShown.current) return; // it reads the plan when it is shown again
      if (!path) return readAgain();
      learn(path);
      setChoice(null);
    });
  }, [learn, owner, page, readAgain]);

  const press = (next: boolean | null) => {
    presses.current += 1;
    cameBack.current = false;
    if (next !== null) setChoice(next);
    const mark = presses.current;
    return () => presses.current === mark;
  };

  return {
    known,
    /** What the known plan says now, also for code that began before this render. */
    inPlan: () => (knownNow.current ? latest.current.has(knownNow.current) : undefined),
    selected: choice ?? (known ? has(known) : false),
    shown,
    /** Starts a choice (null: a university, which moves the tick only once it is stored). Returns whether it is still the last one. */
    press,
    /** The choice is settled one way or the other: the tick shows the plan. */
    settle: () => setChoice(null),
    learn,
    readAgain,
    save: <T extends { status: string; path?: GuidancePath }>(run: () => Promise<T>) => savePlan(owner ?? "", page, mine, run),
  };
}
