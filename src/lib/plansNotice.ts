/**
 * What changing starting point means for saved plans. Shown in the starting-point
 * chooser before the change, because afterwards plans can only be read or deleted.
 */
import { featureFlags } from "./featureFlags";
import { checkedWriteHeaders } from "./onboardingDraft";
import { mayHaveFormerPlans, planUserType } from "./planModel";
import { plansData } from "./plansData";
import { getStartingPoint } from "./startingPoint";

export const PLANS_STAY_NOTICE =
  "Your saved plans stay in your account. Delete them first if you do not want to keep them.";
/** The plans could not be read, so this must not say that there are any. */
export const PLANS_MAY_STAY_NOTICE =
  "We could not check for saved plans. Any you have stay in your account. Delete them first if you do not want to keep them.";

/**
 * `forJsOnly`: this person already has another type that can still read and
 * delete old plans, so only a move to JS1-JS3, which cannot, changes anything.
 */
export interface PlansNotice {
  text: string;
  forJsOnly: boolean;
}

/** The notice for this account, or null when there is nothing to say. Sends nothing while the flag is off. */
export async function savedPlansNotice(userId: string | null | undefined): Promise<PlansNotice | null> {
  if (!featureFlags.savedPlans || !userId) return null;
  try {
    const profile = await getStartingPoint(userId, await checkedWriteHeaders(userId));
    const forJsOnly = !planUserType(profile);
    if (forJsOnly && !mayHaveFormerPlans(profile)) return null;
    const list = await plansData.list(userId);
    if (list.ok) return list.plans.length ? { text: PLANS_STAY_NOTICE, forJsOnly } : null;
    return list.reason === "offline" || list.reason === "unavailable" ? { text: PLANS_MAY_STAY_NOTICE, forJsOnly } : null;
  } catch {
    return null; // the session changed: these would be someone else's plans
  }
}
