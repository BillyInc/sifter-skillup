/**
 * A JS choice the server cannot store yet (the user_type CHECK rejects js1-js3
 * until the migration is applied) stays on this device and is not overwritten by
 * an older server row. Non-JS users are unchanged. Interests are device-only.
 */
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (ks: string[]) => ks.forEach((k) => mockStore.delete(k)),
  },
}));
const mockSave = jest.fn();
const mockGet = jest.fn();
jest.mock("./careerData", () => ({
  careerData: {
    saveStartingPoint: (...a: unknown[]) => mockSave(...a),
    getStartingPoint: (...a: unknown[]) => mockGet(...a),
  },
}));

const mockChecked = jest.fn(async (_u?: string | null) => ({ Authorization: "Bearer t" }) as Record<string, string> | undefined);
jest.mock("./onboardingDraft", () => ({
  ...jest.requireActual("./onboardingDraft"),
  checkedWriteHeaders: (u?: string | null) => mockChecked(u),
}));

import { clearStartingPoint, getStartingPoint, readStartingPoint, PENDING_JS_RETRY_MIN_MS, resetPendingJsRetries, saveStartingPoint, startingPointOnDevice } from "./startingPoint";
import { JS_INTERESTS_KEY, JS_PENDING_KEY, readInterests, readPendingJsChoice, readPendingJsMarker, subscribePendingJsChange } from "./juniorSecondary";
import { clearAllDeviceUserData, DEVICE_USER_DATA_PREFIXES } from "./localUserState";
import type { StartingPointProfile } from "../types/onboarding";

const ok = { status: "real", data: {} };
const fail = { status: "coming_soon", message: "Could not save starting point to the server." };
const js = (extra: Record<string, unknown> = {}) => ({ userType: "js2", secondarySchoolName: "Probe JSS", ...extra }) as unknown as StartingPointProfile;
const ss1 = { userType: "senior_secondary", ssClass: "ss1", stream: "science" } as unknown as StartingPointProfile;
const cache = (u: string) => JSON.parse(mockStore.get(`@levelup_starting_point_v1:${u}`) ?? "null");

beforeEach(() => {
  mockStore.clear();
  mockSave.mockReset();
  mockGet.mockReset();
  mockChecked.mockReset();
  mockChecked.mockResolvedValue({ Authorization: "Bearer t" });
  resetPendingJsRetries();
});

describe("subjects kept from another starting point", () => {
  it("are handed on, and also when a waiting JS choice stands in for the account's older one", async () => {
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js1" }, meta: { keptSubjects: { olevelSubjects: ["Biology"] } } });
    expect((await readStartingPoint("u1")).keptSubjects).toEqual({ olevelSubjects: ["Biology"] });
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    const read = await readStartingPoint("u1");
    expect(read.profile?.userType).toBe("js2");
    expect(read.keptSubjects).toEqual({ olevelSubjects: ["Biology"] });
  });
});

describe("saving a JS choice", () => {
  it("failed server save: remembers it as pending, keeps the profile locally", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    expect(await readPendingJsChoice("u1")).toBe("js2");
    expect(cache("u1")).toMatchObject({ userType: "js2", secondarySchoolName: "Probe JSS" });
  });
  it("a thrown save is treated as not saved", async () => {
    mockSave.mockRejectedValue(new Error("offline"));
    await saveStartingPoint(js(), "u1");
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("successful save: no pending marker, and a previous one is cleared", async () => {
    mockStore.set(`${JS_PENDING_KEY}:u1`, "js1");
    mockSave.mockResolvedValue(ok);
    await saveStartingPoint(js(), "u1");
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("interests go to their own device-only key, not the request or the cached profile", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ interestAreas: ["Drawing"] }), "u1");
    expect(JSON.stringify(mockSave.mock.calls[0][0])).not.toMatch(/Drawing|interestAreas/);
    expect(JSON.stringify(cache("u1"))).not.toMatch(/Drawing/);
    expect(await readInterests("u1")).toEqual(["Drawing"]);
  });
  it("saving without interests removes the stored ones", async () => {
    mockStore.set(`${JS_INTERESTS_KEY}:u1`, JSON.stringify(["Old"]));
    mockSave.mockResolvedValue(ok);
    await saveStartingPoint(js(), "u1");
    expect(await readInterests("u1")).toEqual([]);
  });
  it("is scoped to the user: another account sees no marker and no interests", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ interestAreas: ["Drawing"] }), "u1");
    expect(await readPendingJsChoice("u2")).toBeNull();
    expect(await readInterests("u2")).toEqual([]);
  });
  it("a guest (no user id) writes no marker", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), null);
    expect([...mockStore.keys()].some((k) => k.includes("pending_js"))).toBe(false);
  });
});

describe("reading with a pending JS choice", () => {
  const stale = { status: "real", data: ss1 };
  it("keeps the local JS profile while the server has no row, and does not overwrite the cache", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockGet.mockResolvedValue({ status: "real", data: null });
    const got = await getStartingPoint("u1");
    expect(got).toMatchObject({ userType: "js2" });
    expect(cache("u1").userType).toBe("js2");
  });
  it("a non-JS server row (possibly set from another device) wins over the pending JS choice: marker clears, nothing is re-sent", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue(stale);
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "senior_secondary" });
    expect(cache("u1").userType).toBe("senior_secondary");
    expect(await readPendingJsChoice("u1")).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
  });
  it("without the marker the server row still replaces the cache (unchanged behaviour)", async () => {
    mockStore.set("@levelup_starting_point_v1:u1", JSON.stringify(js()));
    mockGet.mockResolvedValue(stale);
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "senior_secondary" });
    expect(cache("u1").userType).toBe("senior_secondary");
  });
  it("once the server returns the same JS type, the marker is cleared and the server row is used", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js2", fromServer: true } });
    expect(await getStartingPoint("u1")).toMatchObject({ fromServer: true });
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("another user's marker does not hold this user's server row", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockStore.set("@levelup_starting_point_v1:u2", JSON.stringify(ss1));
    mockGet.mockResolvedValue({ status: "real", data: { ...ss1, fromServer: true } });
    expect(await getStartingPoint("u2")).toMatchObject({ fromServer: true });
  });
  it("a marker whose local profile is no longer JS holds nothing and is cleared", async () => {
    mockStore.set(`${JS_PENDING_KEY}:u1`, "js2");
    mockStore.set("@levelup_starting_point_v1:u1", JSON.stringify(ss1));
    mockGet.mockResolvedValue({ status: "real", data: { ...ss1, fromServer: true } });
    expect(await getStartingPoint("u1")).toMatchObject({ fromServer: true });
    expect(await readPendingJsChoice("u1")).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
  });
});

describe("non-JS users are unchanged", () => {
  it("a failed SS save writes no JS marker and no interest key, but remembers that the account lacks it; the request body is the profile as before", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(ss1, "u1");
    expect(mockSave.mock.calls[0][0]).toBe(ss1);
    expect([...mockStore.keys()]).toEqual(["@levelup_starting_point_v1:u1", "@levelup_setup_unsaved_v1:u1"]);
  });
});

describe("sign-out wipe", () => {
  it("the marker and interests are covered by the device-data prefixes and removed by clearAllDeviceUserData", async () => {
    expect(DEVICE_USER_DATA_PREFIXES.some((p) => JS_PENDING_KEY.startsWith(p) && JS_INTERESTS_KEY.startsWith(p))).toBe(true);
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ interestAreas: ["Drawing"] }), "u1");
    expect([...mockStore.keys()].some((k) => k.includes("pending_js"))).toBe(true);
    await clearAllDeviceUserData("u1");
    expect([...mockStore.keys()].filter((k) => k.includes("pending_js") || k.includes("interests"))).toEqual([]);
  });
});

describe("the marker never pins a stale profile", () => {
  it("(a) JS pending, then a successful SS save clears it; a later server JS row then SS row each win", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js({ userType: "js1" }), "u1");
    expect(await readPendingJsChoice("u1")).toBe("js1");
    mockSave.mockResolvedValueOnce(ok);
    await saveStartingPoint(ss1, "u1");
    expect(await readPendingJsChoice("u1")).toBeNull();
    mockGet.mockResolvedValueOnce({ status: "real", data: { userType: "js1" } });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js1" });
    expect(cache("u1").userType).toBe("js1");
    mockGet.mockResolvedValueOnce({ status: "real", data: ss1 });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "senior_secondary" });
    expect(cache("u1").userType).toBe("senior_secondary");
  });
  it("(a') a stale marker left by an older build is cleared when the server later returns SS", async () => {
    mockStore.set(`${JS_PENDING_KEY}:u1`, "js1");
    mockStore.set("@levelup_starting_point_v1:u1", JSON.stringify({ userType: "js1" }));
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js1" } });
    await getStartingPoint("u1"); // server has the same JS type: marker clears
    expect(await readPendingJsChoice("u1")).toBeNull();
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "senior_secondary" });
  });
  it("(b) the server row is a different JS type with no timestamp: the pending local choice is held and re-sent", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js({ userType: "js1" }), "u1");
    mockSave.mockClear();
    mockSave.mockResolvedValue(fail);
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js2", fromServer: true } });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js1" });
    expect(cache("u1").userType).toBe("js1");
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "js1" });
    expect(await readPendingJsChoice("u1")).toBe("js1");
  });
  it("(c) a held choice is re-sent once per session through the guarded path; success clears the marker", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue({ status: "real", data: null });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(mockChecked).toHaveBeenCalledWith("u1");
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "js2", secondarySchoolName: "Probe JSS" });
    expect(mockSave.mock.calls[0][1]).toEqual({ Authorization: "Bearer t" });
    expect(await readPendingJsChoice("u1")).toBeNull();
    // the server now has it
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js2" } });
    await getStartingPoint("u1");
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
  it("(c) a failed retry keeps the marker and is not repeated within 30 s (no storm), even with parallel reads", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue({ status: "real", data: null });
    await Promise.all([getStartingPoint("u1"), getStartingPoint("u1"), getStartingPoint("u1")]);
    await getStartingPoint("u1");
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(await readPendingJsChoice("u1")).toBe("js2");
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
  });
  it("(c) a thrown retry is contained", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockRejectedValue(new Error("offline"));
    mockGet.mockResolvedValue({ status: "real", data: null });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("(c) stale session: another account's token stored, so nothing is sent and the choice stays held", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockChecked.mockRejectedValue(new Error("session changed"));
    mockGet.mockResolvedValue({ status: "real", data: null });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(mockSave).not.toHaveBeenCalled();
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("(c) the server has no row yet: the held choice is still re-sent", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue({ status: "real", data: null });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("an unreachable server (not 'real') neither holds nor retries", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue({ status: "coming_soon" });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" }); // local cache fallback
    expect(mockSave).not.toHaveBeenCalled();
  });
  it("sign-out / account switch: clearing the starting point drops the marker, and another user is never retried", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    await clearStartingPoint("u1");
    expect(await readPendingJsChoice("u1")).toBeNull();
    mockSave.mockClear();
    mockStore.set(`${JS_PENDING_KEY}:u1`, "js2");
    mockStore.set("@levelup_starting_point_v1:u2", JSON.stringify(ss1));
    mockGet.mockResolvedValue({ status: "real", data: { ...ss1, fromServer: true } });
    expect(await getStartingPoint("u2")).toMatchObject({ fromServer: true });
    expect(mockSave).not.toHaveBeenCalled();
  });
});

describe("offline stage change, other-device rows, retry guard, marker timestamp", () => {
  const serverJs1 = (extra: Record<string, unknown> = {}) => ({ status: "real", data: { userType: "js1", ...extra } });
  it("(1) saved js1, re-chose js2 while the save failed: a server js1 row does not clobber it; js2 is re-sent", async () => {
    mockSave.mockResolvedValueOnce(ok);
    await saveStartingPoint(js({ userType: "js1" }), "u1");
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js({ userType: "js2" }), "u1");
    expect((await readPendingJsMarker("u1"))?.type).toBe("js2");
    mockSave.mockClear();
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue(serverJs1());
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(cache("u1").userType).toBe("js2");
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "js2" });
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("(1) the marker records when the failed save happened", async () => {
    mockSave.mockResolvedValue(fail);
    const before = Date.now();
    await saveStartingPoint(js(), "u1");
    const m = await readPendingJsMarker("u1");
    expect(m?.type).toBe("js2");
    expect(Date.parse(m!.at!)).toBeGreaterThanOrEqual(before - 1);
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("(1) a server JS row clearly newer than the failed save wins", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ userType: "js2" }), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue(serverJs1({ updatedAt: new Date(Date.now() + 60_000).toISOString() }));
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js1" });
    expect(cache("u1").userType).toBe("js1");
    expect(await readPendingJsChoice("u1")).toBeNull();
    expect(mockSave).not.toHaveBeenCalled();
  });
  it("(1) a server JS row older than the failed save does not win", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ userType: "js2" }), "u1");
    mockGet.mockResolvedValue(serverJs1({ updated_at: new Date(Date.now() - 3_600_000).toISOString() }));
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("(1) an older marker with no timestamp is still readable", async () => {
    mockStore.set(`${JS_PENDING_KEY}:u1`, "js2");
    expect(await readPendingJsMarker("u1")).toEqual({ type: "js2" });
  });
  it.each([
    ["senior_secondary row", ss1],
    ["undergraduate row", { userType: "undergraduate" }],
    ["graduate row", { userType: "graduate" }],
  ])("(2) a %s from another device is never overwritten by a retry, whatever the local type", async (_n, row) => {
    for (const local of ["js1", "js2", "js3"]) {
      mockStore.clear();
      mockSave.mockReset();
      resetPendingJsRetries();
      mockSave.mockResolvedValueOnce(fail);
      await saveStartingPoint(js({ userType: local }), "u1");
      mockSave.mockClear();
      mockGet.mockResolvedValue({ status: "real", data: row });
      expect(await getStartingPoint("u1")).toMatchObject({ userType: (row as { userType: string }).userType });
      expect(mockSave).not.toHaveBeenCalled();
      expect(await readPendingJsChoice("u1")).toBeNull();
      expect(cache("u1").userType).toBe((row as { userType: string }).userType);
    }
  });
  it("(3) a stale session / missing guard does not use the retry up: the next read still tries", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue({ status: "real", data: null });
    mockChecked.mockRejectedValueOnce(new Error("session changed"));
    await getStartingPoint("u1");
    expect(mockSave).not.toHaveBeenCalled();
    mockSave.mockResolvedValue(ok);
    await getStartingPoint("u1");
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("(3) after an offline failure a later read retries again, but only after the 30 s window", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockSave.mockRejectedValue(new Error("offline"));
    mockGet.mockResolvedValue({ status: "real", data: null });
    const now = jest.spyOn(Date, "now");
    const t0 = 1_800_000_000_000;
    try {
      now.mockReturnValue(t0);
      await getStartingPoint("u1");
      now.mockReturnValue(t0 + PENDING_JS_RETRY_MIN_MS - 1);
      await getStartingPoint("u1");
      expect(mockSave).toHaveBeenCalledTimes(1);
      now.mockReturnValue(t0 + PENDING_JS_RETRY_MIN_MS + 1);
      await getStartingPoint("u1");
      expect(mockSave).toHaveBeenCalledTimes(2);
    } finally {
      now.mockRestore();
    }
  });
  it("(3) parallel reads share one in-flight retry", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    let release: (v: unknown) => void = () => {};
    mockSave.mockReturnValue(new Promise((r) => { release = r; }));
    mockGet.mockResolvedValue({ status: "real", data: null });
    const reads = Promise.all([getStartingPoint("u1"), getStartingPoint("u1")]);
    await new Promise((r) => setTimeout(r, 20));
    release(ok);
    await reads;
    expect(mockSave).toHaveBeenCalledTimes(1);
  });
  it("(4) marker changes are broadcast: on save failure, successful retry and clear", async () => {
    const seen: string[] = [];
    const off = subscribePendingJsChange((u) => seen.push(u));
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    expect(seen).toContain("u1");
    seen.length = 0;
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue({ status: "real", data: null });
    await getStartingPoint("u1");
    expect(seen).toContain("u1");
    seen.length = 0;
    await clearStartingPoint("u1");
    expect(seen).toContain("u1");
    off();
    seen.length = 0;
    await saveStartingPoint(js(), "u1");
    expect(seen).toEqual([]);
  });

  it("(M1) a slow retry of js2 resolving after a newer failed js3 save does not clear the js3 marker or lose js3", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js({ userType: "js2" }), "u1");
    mockSave.mockClear();
    let release: (v: unknown) => void = () => {};
    mockSave.mockReturnValueOnce(new Promise((r) => { release = r; }));
    mockGet.mockResolvedValue({ status: "real", data: null });
    const firstRead = getStartingPoint("u1");
    await new Promise((r) => setTimeout(r, 20));
    expect(mockSave).toHaveBeenCalledTimes(1);
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js({ userType: "js3" }), "u1");
    expect(await readPendingJsChoice("u1")).toBe("js3");
    release(ok);
    expect(await firstRead).toMatchObject({ userType: "js3" });
    expect(await readPendingJsChoice("u1")).toBe("js3");
    expect(cache("u1").userType).toBe("js3");
    // next read: server holds js2, the pending js3 is still held and re-sent
    mockSave.mockClear();
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js2" } });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js3" });
    expect(mockSave.mock.calls[0][0]).toMatchObject({ userType: "js3" });
  });
  it("(L1) a non-JS server row clears the marker only when the token still belongs to the user", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
    mockChecked.mockRejectedValueOnce(new Error("session changed"));
    await getStartingPoint("u1");
    expect(await readPendingJsChoice("u1")).toBe("js2");
    expect(mockSave).toHaveBeenCalledTimes(1); // only the original failed save: nothing re-sent
    await getStartingPoint("u1"); // token is the user's again
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
});

it("a starting point is only read with this learner's own sign-in", async () => {
  mockStore.set("@levelup_starting_point_v1:u1", JSON.stringify(ss1));
  mockGet.mockResolvedValue({ status: "real", data: { userType: "undergraduate" } });
  mockChecked.mockRejectedValue(new Error("another account's"));
  expect(await readStartingPoint("u1")).toMatchObject({ profile: ss1, answered: false });
  expect(mockGet).not.toHaveBeenCalled();
  expect(cache("u1")).toEqual(ss1);
});

describe("the copy on this device", () => {
  it("is the one of the account that asks", async () => {
    mockStore.set("@levelup_starting_point_v1:u1", JSON.stringify(ss1));
    expect(await startingPointOnDevice("u1")).toEqual(ss1);
    expect(await startingPointOnDevice("u2")).toBeNull();
  });

  it("is nothing when it cannot be read", async () => {
    mockStore.set("@levelup_starting_point_v1:u1", "{not json");
    expect(await startingPointOnDevice("u1")).toBeNull();
  });
});
