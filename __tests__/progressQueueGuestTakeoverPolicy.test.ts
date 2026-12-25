/**
 * Policy pin: the offline-storage progress/XP queue is NOT owner-tagged and is
 * drained with whichever token is current, so a different account signing in
 * (a guest included) must not inherit it. Unlike the owner-tagged write queue
 * (OfflineQueue), which a guest takeover keeps, the previous learner's unsent
 * progress is dropped. The same account returning keeps it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { API } from "../src/lib/api";
import { onLoginSync } from "../src/lib/offlineStorage";
import { completeSignIn } from "../src/lib/sessionLifecycle";
import { jwt } from "../src/lib/testing/staleTabHarness";

jest.mock("../src/lib/careerCache", () => ({ setCareerCacheIdentity: jest.fn().mockResolvedValue(undefined) }));

const PROGRESS_KEY = "ss_progress_v2";
const QUEUE_KEY = "ss_sync_queue_v2";

async function seedProgressFor(userId: string) {
  await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify({ userId, xp: 10 }));
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify([{ id: "q1", endpoint: "/api/x", method: "POST", body: {}, priority: "normal", createdAt: "", attempts: 0 }]));
}

beforeEach(async () => { await AsyncStorage.clear(); });

describe("progress queue on sign-in after continue-later", () => {
  it("a guest taking over drops the previous learner's unsent progress", async () => {
    await seedProgressFor("dave");
    await completeSignIn({ id: "guest-1", auth_provider: "guest" });
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
    expect(await AsyncStorage.getItem(PROGRESS_KEY)).toBeNull();
  });

  it("a different account drops it too", async () => {
    await seedProgressFor("dave");
    await completeSignIn({ id: "erin" });
    expect(await AsyncStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it("the same learner returning keeps it", async () => {
    await seedProgressFor("dave");
    await completeSignIn({ id: "dave" });
    expect(await AsyncStorage.getItem(QUEUE_KEY)).not.toBeNull();
  });
});

it.each([["dave", true], ["erin", false], [null, false]])("progress read for dave while %s is signed in is kept on this device: %s", async (now, kept) => {
  const token = jest.spyOn(API, "getToken").mockResolvedValue(now ? jwt(now) : null);
  const fetched = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 200, json: async () => ({ total_xp: 10 }), text: async () => JSON.stringify({ total_xp: 10 }) } as Response);
  await onLoginSync("dave", "https://example.invalid", async () => jwt("dave"));
  expect(fetched).toHaveBeenCalled();
  const stored = JSON.parse((await AsyncStorage.getItem(PROGRESS_KEY)) ?? "null");
  expect(stored?.userId === "dave").toBe(kept);
  token.mockRestore();
  fetched.mockRestore();
});
