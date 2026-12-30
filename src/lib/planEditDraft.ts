/**
 * The plan edit in progress and the new plans not saved yet, kept in memory only.
 *
 * Browser Back removes the screen, and an open form with it. This holds what
 * was typed so the form opens again when the person returns. It is never
 * written to storage, belongs to one account, and is dropped when the form is
 * saved or left, at every sign-in and sign-out, and when this tab stops showing
 * the account (useBrowserSessionWatch).
 */
import type { PlanKind, SavedPlan } from "../types/careerPlan";
import type { ListField, PlanLists } from "./planModel";

export interface PlanEditDraft {
  userId: string;
  /** The version being edited. */
  base: SavedPlan;
  title?: string;
  lists: { capabilities?: string[]; toExplore?: string[] };
  /** Text still in the "new item" boxes. */
  typed: { capabilities: string; toExplore: string };
  reopen: boolean;
  /** A save may have got through. */
  unsure: boolean;
}

let draft: PlanEditDraft | null = null;

export function keepPlanEdit(next: PlanEditDraft): void {
  draft = next;
}

export function clearPlanEdit(): void {
  draft = null;
}

/** This account's edit. Another account's is dropped, not returned. */
export function planEditFor(userId: string): PlanEditDraft | null {
  if (draft && draft.userId !== userId) draft = null;
  return draft;
}

/** A new plan that is not saved yet. */
export interface NewPlanDraft {
  userId: string;
  /** The plan's id. Kept so that saving again after an unclear answer cannot make a second plan. */
  id: string;
  kind: PlanKind;
  title: string;
  currentRole: string;
  withSchool: boolean;
  withTarget: boolean;
  lists: PlanLists;
  typed: Record<ListField, string>;
  /** A save may have got through. */
  unsure: boolean;
}

/** One per place it was started from: the target, or Home. */
const newPlans = new Map<string, NewPlanDraft>();

export function keepNewPlan(place: string, next: NewPlanDraft): void {
  newPlans.set(place, next);
}

/** With `sent`, only if the form still holds what was sent: it may have been opened again and edited since. */
export function clearNewPlan(place: string, sent?: NewPlanDraft): void {
  if (sent && JSON.stringify(newPlans.get(place)) !== JSON.stringify(sent)) return;
  newPlans.delete(place);
}

export function newPlanFor(userId: string, place: string): NewPlanDraft | null {
  const found = newPlans.get(place);
  if (found && found.userId !== userId) newPlans.clear();
  return newPlans.get(place) ?? null;
}

/** At every sign-in and sign-out. */
export function clearPlanDrafts(): void {
  clearPlanEdit();
  newPlans.clear();
}
