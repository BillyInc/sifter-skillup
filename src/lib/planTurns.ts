/**
 * Saves of one learning plan take turns, in the order the choices were made.
 * Each save reads the plan and then writes it, so two at once could leave the
 * earlier choice in the plan instead of the later one. An open page hears what
 * the plan holds when the last save is done, also when another page made it.
 * `changeGuidancePath` calls `savePlan` itself, so no page can forget to.
 */
import { whileChoosing } from "./careerCache";
import type { GuidancePath } from "./guidanceSave";

/** `path` is what the plan holds now; without it the last save did not say, so ask. */
type Hear = (path: GuidancePath | undefined) => void;
interface Plan {
  last: Promise<unknown>;
  running: number;
  /** Goes up when a save starts and when it ends: what was read before then may be out of date. */
  moment: number;
  /** How many saves of a programme or a university were stored, by a page that names itself. */
  stored: number;
  listeners: Map<object, Hear>;
}

const plans = new Map<string, Plan>();
function planOf(owner: string): Plan {
  let plan = plans.get(owner);
  if (!plan) plans.set(owner, plan = { last: Promise.resolve(), running: 0, moment: 0, stored: 0, listeners: new Map() });
  return plan;
}

export const planState = (owner: string): Readonly<Pick<Plan, "running" | "moment" | "stored">> => planOf(owner);

/** `page` is the listener's own mark: it is not told about its own saves. */
export function hearPlan(owner: string, page: object, hear: Hear): () => void {
  const { listeners } = planOf(owner);
  listeners.set(page, hear);
  return () => { listeners.delete(page); };
}

/** `mine`: the signed-in person's own plan, which the question before a sign-out names from the press on. */
export function savePlan<T extends { status: string; path?: GuidancePath }>(owner: string, page: object | undefined, mine: boolean, save: () => Promise<T>): Promise<T> {
  const plan = planOf(owner);
  plan.running += 1;
  plan.moment += 1;
  const turn = whileChoosing(mine, () => plan.last.then(save));
  const done = (path?: GuidancePath) => {
    plan.running -= 1;
    plan.moment += 1;
    if (path && page) plan.stored += 1;
    if (!plan.running) [...plan.listeners].forEach(([listener, hear]) => { if (listener !== page) hear(path); });
  };
  const ended = turn.then((result) => { done(result.path); return result; }, (error) => { done(); throw error; });
  plan.last = ended.catch(() => undefined);
  return ended;
}
