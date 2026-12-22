/**
 * What changing starting point means for saved plans. Shown in the starting-point
 * chooser before the change, because afterwards plans can only be read or deleted.
 */
import { featureFlags } from "./featureFlags";
import { checkedWriteHeaders } from "./onboardingDraft";
import { planUserType } from "./planModel";
import { plansData } from "./plansData";
import { getStartingPoint } from "./startingPoint";

export const PLANS_STAY_NOTICE =
  "Your saved plans stay in your account. Delete them first if you do not want to keep them.";
/** The plans could not be read, so this must not say that there are any. */
export const PLANS_MAY_STAY_NOTICE =
  "We could not check for saved plans. Any you have stay in your account. Delete them first if you do not want to keep them.";

/** The notice for this account, or null when there is nothing to say. Sends nothing while the flag is off. */
export async function savedPlansNotice(userId: string | null | undefined): Promise<string | null> {
  if (!featureFlags.savedPlans || !userId) return null;
  try {
    const profile = await getStartingPoint(userId, await checkedWriteHeaders(userId));
    if (!planUserType(profile)) return null;
    const list = await plansData.list(userId);
    if (list.ok) return list.plans.length ? PLANS_STAY_NOTICE : null;
    return list.reason === "offline" || list.reason === "unavailable" ? PLANS_MAY_STAY_NOTICE : null;
  } catch {
    return null; // the session changed: these would be someone else's plans
  }
}
