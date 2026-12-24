/**
 * Whether an account has opened its Home on this device before, so that Home
 * says "Welcome back" only to someone who is back. A marker on the device, sent
 * nowhere; sign-out removes it with the rest of the account's data.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

/** One key per account: `<prefix><user id>`. Cleared by localUserState.ts. */
export const HOME_OPENED_PREFIX = "@levelup_home_opened_v1:";

/** What was answered since the app started: Home can be mounted again within one visit. */
const answered = new Map<string, Promise<boolean>>();

/** True for a return visit. A device that cannot be read gives false: "Welcome" is right either way. */
export function openedHomeBefore(userId: string): Promise<boolean> {
  const known = answered.get(userId);
  if (known) return known;
  const key = `${HOME_OPENED_PREFIX}${userId}`;
  const reading = (async () => {
    try {
      if (await AsyncStorage.getItem(key)) return true;
      await AsyncStorage.setItem(key, "1");
    } catch {
      // The same words as a first visit.
    }
    return false;
  })();
  answered.set(userId, reading);
  return reading;
}

/** For tests: as if the app had been closed and opened again. */
export function forgetThisVisit(): void {
  answered.clear();
}
