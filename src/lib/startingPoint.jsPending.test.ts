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

import { clearStartingPoint, getStartingPoint, resetPendingJsRetries, saveStartingPoint } from "./startingPoint";
import { JS_INTERESTS_KEY, JS_PENDING_KEY, readInterests, readPendingJsChoice } from "./juniorSecondary";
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
  it("keeps the local JS profile instead of the older server SS row, and does not overwrite the cache", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockGet.mockResolvedValue(stale);
    const got = await getStartingPoint("u1");
    expect(got).toMatchObject({ userType: "js2" });
    expect(cache("u1").userType).toBe("js2");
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
  it("a failed SS save writes no marker and no interest key; the request body is the profile as before", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(ss1, "u1");
    expect(mockSave.mock.calls[0][0]).toBe(ss1);
    expect([...mockStore.keys()]).toEqual(["@levelup_starting_point_v1:u1"]);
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
  it("(b) the server row is a different JS type: the server wins and the marker clears", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js({ userType: "js1" }), "u1");
    mockGet.mockResolvedValue({ status: "real", data: { userType: "js2", fromServer: true } });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2", fromServer: true });
    expect(cache("u1").userType).toBe("js2");
    expect(await readPendingJsChoice("u1")).toBeNull();
  });
  it("(c) a held choice is re-sent once per session through the guarded path; success clears the marker", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockSave.mockResolvedValue(ok);
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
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
  it("(c) a failed retry keeps the marker and is not repeated in the same session (no storm), even with parallel reads", async () => {
    mockSave.mockResolvedValue(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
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
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
    expect(await getStartingPoint("u1")).toMatchObject({ userType: "js2" });
    expect(await readPendingJsChoice("u1")).toBe("js2");
  });
  it("(c) stale session: another account's token stored, so nothing is sent and the choice stays held", async () => {
    mockSave.mockResolvedValueOnce(fail);
    await saveStartingPoint(js(), "u1");
    mockSave.mockClear();
    mockChecked.mockRejectedValue(new Error("session changed"));
    mockGet.mockResolvedValue({ status: "real", data: ss1 });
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
