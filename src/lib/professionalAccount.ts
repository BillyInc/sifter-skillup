/**
 * Asks the server whether this account can store the professional stack, and
 * applies the conflict rule to what it returns (see professionalStack.ts).
 */
import { careerData } from "./careerData";
import { checkedWriteHeaders } from "./onboardingDraft";
import { accountStoresProfessional, professionalSaveCount, reconcileProfessional } from "./professionalStack";

export const ACCOUNT_CHECK_TIMEOUT_MS = 8000;

/**
 * True only when this user's own session reached a server that lists the
 * fields as stored. Offline, slow, an older server, another account's token or
 * no session: false, so the form keeps its device-only notice.
 */
export async function checkProfessionalAccount(userId?: string | null): Promise<boolean> {
  if (!userId) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = (async () => {
    try {
      const headers = await checkedWriteHeaders(userId);
      if (!headers) return false;
      const saves = professionalSaveCount(userId);
      const answer = await careerData.getStartingPoint(headers);
      if (answer.status !== "real") return false;
      await reconcileProfessional(userId, answer, saves);
      return accountStoresProfessional(userId);
    } catch {
      return false;
    }
  })();
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), ACCOUNT_CHECK_TIMEOUT_MS);
  });
  try {
    return await Promise.race([check, late]);
  } finally {
    clearTimeout(timer);
  }
}
