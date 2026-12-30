/** Whether this account can have saved plans, and the details it would start one from today. */
import type { PlanStartingContext, PlanUserType } from "../types/careerPlan";
import { checkedWriteHeaders } from "./onboardingDraft";
import { graduateContext, mayHaveFormerPlans, planUserType, professionalContext } from "./planModel";
import { plansData } from "./plansData";
import { readProfessional, stackIsEmpty, type ProfessionalGoal } from "./professionalStack";
import { readStartingPoint } from "./startingPoint";

export type PlanOwner =
  /** Can never have plans here: ask for none. */
  | { kind: "none" }
  /** The saved type could not be read: nothing is claimed either way. */
  | { kind: "unknown" }
  | { kind: "session_changed" }
  /** Another type now; may have plans from before. */
  | { kind: "former" }
  | {
      kind: "current";
      userType: PlanUserType;
      /** Null for a professional with no stack on this device. */
      today: PlanStartingContext | null;
      goal?: ProfessionalGoal;
    };

export async function readPlanOwner(userId: string): Promise<PlanOwner> {
  let headers: Record<string, string> | undefined;
  try {
    headers = await checkedWriteHeaders(userId);
  } catch {
    return { kind: "session_changed" };
  }
  const { profile, answered } = await readStartingPoint(userId, headers);
  if (!profile) return { kind: answered ? "none" : "unknown" };
  const userType = planUserType(profile);
  if (!userType) return { kind: mayHaveFormerPlans(profile) ? "former" : "none" };
  if (userType === "graduate") return { kind: "current", userType, today: graduateContext(profile) };
  const stored = await readProfessional(userId);
  const today = stackIsEmpty(stored?.stack) ? null : professionalContext(stored?.stack);
  return { kind: "current", userType, today, goal: stored?.goal };
}

/** The account that was last seen to have the plans endpoints. */
let supportedFor: string | null = null;

/**
 * False only when this server has no plans, so nothing offers to save one. Any
 * other failure is not a reason to hide: saving says what is wrong.
 */
export async function serverHasPlans(userId: string): Promise<boolean> {
  if (supportedFor === userId) return true;
  const list = await plansData.list(userId);
  if (list.ok) supportedFor = userId;
  return list.ok || list.reason !== "hidden";
}

export function forgetPlansSupport(): void {
  supportedFor = null;
}
