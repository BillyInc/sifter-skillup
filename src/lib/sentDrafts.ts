/**
 * Which rows typed on this device were already sent, by any tab. Two tabs can
 * show the same typed rows, and this tells one what the other has sent, so that
 * each row is sent once. Only ids are kept: { local row id: server draft id }, with
 * "" until the server has answered.
 */
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const SENT_DRAFTS_KEY = "@levelup_admin_provisioning_sent_v1";
const MAX_ROWS = 1000;

const keyOf = (userId?: string | null) => (userId ? `${SENT_DRAFTS_KEY}:${userId}` : SENT_DRAFTS_KEY);

/** One tab at a time, so that the second one reads what the first has sent. */
export function inTurnWithOtherTabs<T>(userId: string | null | undefined, work: () => Promise<T>): Promise<T> {
  const locks = Platform.OS === "web" && typeof navigator !== "undefined" ? navigator.locks : undefined;
  return locks?.request ? (locks.request(keyOf(userId), work) as Promise<T>) : work();
}

export async function readSentDrafts(userId?: string | null): Promise<Record<string, string>> {
  try {
    const value = JSON.parse((await AsyncStorage.getItem(keyOf(userId))) ?? "{}") as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, string> : {};
  } catch {
    return {};
  }
}

async function change(userId: string | null | undefined, edit: (rows: [string, string][]) => [string, string][]): Promise<void> {
  try {
    const rows = edit(Object.entries(await readSentDrafts(userId))).slice(-MAX_ROWS);
    if (rows.length) await AsyncStorage.setItem(keyOf(userId), JSON.stringify(Object.fromEntries(rows)));
    else await AsyncStorage.removeItem(keyOf(userId));
  } catch {
    // Without it the rows are sent as before; it never blocks creating accounts.
  }
}

/** About to be sent (""), or known on the server under this id. */
export const noteSentDrafts = (userId: string | null | undefined, sent: ReadonlyMap<string, string>) =>
  change(userId, (rows) => [...rows.filter(([local]) => !sent.has(local)), ...sent]);

/** Refused, or removed from the server's list: these may be sent again. Takes either kind of id. */
export const forgetSentDrafts = (userId: string | null | undefined, ids: ReadonlySet<string>) =>
  change(userId, (rows) => rows.filter(([local, server]) => !ids.has(local) && !ids.has(server)));
