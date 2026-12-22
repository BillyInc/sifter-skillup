/**
 * The plan edit in progress, kept in memory only.
 *
 * Browser Back removes the My World screen, and an open edit with it. This
 * holds what was typed so the edit opens again when the person returns. It is
 * never written to storage, belongs to one account, and is dropped when the
 * edit is saved or left, and at every sign-in and sign-out.
 */
import type { SavedPlan } from "../types/careerPlan";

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
