/**
 * Set-up is finished on this device also when the account did not take the
 * details. This remembers that the account lacks them, so that signing out,
 * which removes them from this device, can say so first.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { pendingKey } from "./juniorSecondary";

export const SETUP_UNSAVED_KEY = "@levelup_setup_unsaved_v1";
const keyFor = (userId: string) => `${SETUP_UNSAVED_KEY}:${userId}`;

/** Best effort: set-up itself must not fail because of this. */
export async function markSetupUnsaved(userId: string | null | undefined, unsaved: boolean): Promise<void> {
  if (!userId) return;
  try {
    await (unsaved ? AsyncStorage.setItem(keyFor(userId), "1") : AsyncStorage.removeItem(keyFor(userId)));
  } catch {
    // Signing out stays possible, without this line.
  }
}

/** A JS choice has its own mark, as it is also sent again (see startingPoint.ts). */
export async function isSetupUnsaved(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  try {
    return (await Promise.all([keyFor(userId), pendingKey(userId)].map((key) => AsyncStorage.getItem(key)))).some(Boolean);
  } catch {
    return false;
  }
}
