/**
 * "Continue later" signs out but keeps unfinished work on the device. Words
 * the account does not have are moved from the setup draft to the on-device
 * stack, where the form finds them again however it is reopened. A stack that
 * is already in the account is not unfinished, so its device copies go.
 */
import { editLocalOnboardingDraft, getLocalOnboardingDraft, type OnboardingDraft } from "./onboardingDraft";
import {
  clearProfessional,
  isProfessionalGoal,
  readProfessional,
  sameVersion,
  sanitiseStack,
  stackIsEmpty,
  writeProfessional,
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

export async function settleProfessionalOnLeave(userId?: string | null): Promise<void> {
  if (!userId) return;
  const stored = await readProfessional(userId);
  const typed = draftStack(await getLocalOnboardingDraft(userId));
  if (typed && !sameVersion(typed, stored)) {
    await writeProfessional(userId, { professionalStack: typed.stack, professionalGoal: typed.goal });
  } else if (stored?.sync === "account") {
    await clearProfessional(userId);
  }
  if (typed) {
    await editLocalOnboardingDraft(userId, (draft) => {
      const { professionalStack: _stack, professionalGoal: _goal, professionalSaveToAccount: _flag, ...studentProfile } =
        draft.studentProfile ?? {};
      return { ...draft, studentProfile };
    });
  }
}
