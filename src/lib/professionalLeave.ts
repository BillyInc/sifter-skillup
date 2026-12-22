/**
 * "Continue later" signs out but keeps unfinished work on the device. A stack
 * that is already in the account is not unfinished, so its device copies (the
 * stored one and the one filled into the setup draft) are removed; words the
 * account does not have are kept, and the leave dialog says so.
 */
import { editLocalOnboardingDraft, getLocalOnboardingDraft, type OnboardingDraft } from "./onboardingDraft";
import {
  clearProfessional,
  isProfessionalGoal,
  readProfessional,
  sameVersion,
  sanitiseStack,
  stackIsEmpty,
  type StoredProfessional,
} from "./professionalStack";

function draftStack(draft: OnboardingDraft | null): StoredProfessional | null {
  const profile = draft?.studentProfile;
  const stack = sanitiseStack(profile?.professionalStack);
  const goal = isProfessionalGoal(profile?.professionalGoal) ? profile.professionalGoal : undefined;
  return stackIsEmpty(stack) && !goal ? null : { stack, ...(goal ? { goal } : {}) };
}

/** True when signing out with "Continue later" would leave words the account does not have. */
export async function professionalLeftOnDevice(userId?: string | null): Promise<boolean> {
  if (!userId) return false;
  const stored = await readProfessional(userId);
  if (stored && stored.sync !== "account") return true;
  const draft = draftStack(await getLocalOnboardingDraft(userId));
  return Boolean(draft && !sameVersion(draft, stored));
}

export async function removeSavedProfessionalCopies(userId?: string | null): Promise<void> {
  if (!userId) return;
  const stored = await readProfessional(userId);
  if (stored?.sync !== "account") return;
  if (sameVersion(draftStack(await getLocalOnboardingDraft(userId)), stored)) {
    await editLocalOnboardingDraft(userId, (draft) => {
      const { professionalStack: _stack, professionalGoal: _goal, professionalSaveToAccount: _flag, ...studentProfile } =
        draft.studentProfile ?? {};
      return { ...draft, studentProfile };
    });
  }
  await clearProfessional(userId);
}
