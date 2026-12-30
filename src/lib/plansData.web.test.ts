/**
 * Web builds never store a plan: the career cache's key sits in the same
 * browser storage as the data. The real career cache runs here with a working
 * identity, so an attempt to store a copy would be seen.
 */
const mockStorage = new Map<string, string>();

jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => { mockStorage.set(key, value); },
    removeItem: async (key: string) => { mockStorage.delete(key); },
    getAllKeys: async () => [...mockStorage.keys()],
    multiRemove: async (keys: string[]) => { keys.forEach((key) => mockStorage.delete(key)); },
  },
}));
jest.mock("expo-secure-store", () => ({}));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "test-key";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (value: string) => value },
    aesEncryptAsync: async (value: Uint8Array) => ({ combined: async () => Buffer.from(value).toString("base64") }),
    aesDecryptAsync: async (value: string) => Buffer.from(value, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
const mockRequest = jest.fn();
jest.mock("./api", () => ({
  API_BASE: "https://example.invalid",
  API: { getToken: async () => require("@/lib/testing/staleTabHarness").jwt("u1") },
  request: (...args: unknown[]) => mockRequest(...args),
}));

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SavedPlan } from "../types/careerPlan";
import { getCachedStale, setCached, setCareerCacheIdentity } from "./careerCache";
import { ApiError } from "./errors";
import { cleanPlan, readPlanEntry } from "./planModel";
import { PLANS_CACHE_KEY, plansData } from "./plansData";

const ID = "7b1c0c1e-6f0e-4d0b-9f55-1f3f0f2f7a10";
const cleaned = cleanPlan({
  schemaVersion: 1, kind: "role_growth", title: "Grow",
  startingContext: { userType: "professional", currentRole: "Accountant", capabilities: [] },
});
if (!cleaned.ok) throw new Error(cleaned.problem);
const plan = cleaned.plan;
const row = { id: ID, revision: 1, plan, targetStatus: { status: "none" } };
const answer = (data: unknown) => mockRequest.mockResolvedValueOnce({ status: "real", data });
const planKeys = () => [...mockStorage.keys()].filter((key) => key.endsWith(PLANS_CACHE_KEY));
const oldCopy = () => setCached(PLANS_CACHE_KEY, { ownerId: "u1", loadedAt: "x", rows: [row] }, 1000);

beforeEach(async () => {
  mockRequest.mockReset();
  await setCareerCacheIdentity(null);
  mockStorage.clear();
  await setCareerCacheIdentity("u1");
});

it("stores nothing after a list, create, update or delete", async () => {
  answer([row]);
  expect(await plansData.list("u1")).toMatchObject({ ok: true, readOnly: false, plans: [{ id: ID }] });
  answer(row);
  expect(await plansData.create("u1", ID, plan)).toMatchObject({ ok: true });
  answer({ ...row, revision: 2 });
  expect(await plansData.update("u1", readPlanEntry(row) as SavedPlan, { title: "Grow" })).toMatchObject({ ok: true });
  answer({ deleted: true });
  expect(await plansData.remove("u1", ID)).toEqual({ ok: true });
  expect([...mockStorage.keys()]).toEqual([]);
});

it.each([
  ["no connection", new TypeError("Failed to fetch"), "offline"],
  ["a server failure", new ApiError("x", 503), "unavailable"],
])("%s is a failure, not an empty list or an old copy", async (_name, cause, reason) => {
  await oldCopy();
  mockRequest.mockRejectedValueOnce(cause);
  expect(await plansData.list("u1")).toMatchObject({ ok: false, reason });
});

it("removes copies an earlier build stored, whoever they belong to and whatever the answer", async () => {
  await oldCopy();
  const [mine] = planKeys();
  mockStorage.set(mine.replace("u1", "u7"), "sealed");
  await setCached("roles", ["kept"], 1000);
  mockRequest.mockRejectedValueOnce(new ApiError("x", 401));
  expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "signed_out" });
  expect(planKeys()).toEqual([]);
  expect(await getCachedStale("roles")).toEqual(["kept"]);
});

it("does not read an old copy that could not be removed", async () => {
  await oldCopy();
  const spy = jest.spyOn(AsyncStorage, "getAllKeys").mockRejectedValue(new Error("blocked"));
  mockRequest.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  expect(await plansData.list("u1")).toMatchObject({ ok: false, reason: "offline" });
  spy.mockRestore();
});
