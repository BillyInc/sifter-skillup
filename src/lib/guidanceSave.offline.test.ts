/**
 * A choice made while the server cannot be reached. The real request, careerData
 * and device cache run; only fetch, the token and the storage are faked.
 */
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array) => ({ combined: async () => Buffer.from(v).toString("base64") }),
    aesDecryptAsync: async (v: string) => Buffer.from(v, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import AsyncStorage from "@react-native-async-storage/async-storage";
import { setCareerCacheIdentity } from "./careerCache";
import { careerData } from "./careerData";
import { changeGuidancePath } from "./guidanceSave";
import { jwt, resetHarness } from "./testing/staleTabHarness";

const choose = () => changeGuidancePath({ userId: "u1", edit: (stored) => ({ path: { ...stored, university: { id: "s1", name: "Test University" } } }) });
const answers = (status: number) => async () => ({ ok: false, status, headers: { get: () => null }, text: async () => JSON.stringify({ detail: "no" }) }) as unknown as Response;
const unreachable = async () => { throw new TypeError("Failed to fetch"); };

beforeEach(async () => {
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  resetHarness(jwt("u1"));
  await setCareerCacheIdentity("u1");
});

it("says that there is no connection when this device never read the plan, and keeps nothing for later", async () => {
  global.fetch = unreachable;
  expect(await choose()).toMatchObject({ status: "failed", noConnection: true });
  resetHarness(jwt("u1"));
  expect((await careerData.getGuidancePath()).data?.path).toBeUndefined();
});

it("holds the choice on this device when the device has a copy of the plan", async () => {
  await careerData.getGuidancePath();
  global.fetch = unreachable;
  expect(await choose()).toMatchObject({ status: "pending", path: { university: { id: "s1" } } });
});

it.each([
  ["a server error", answers(500)],
  ["a refusal", answers(403)],
  ["an answer that is only slow", async () => { throw Object.assign(new Error("Aborted"), { name: "AbortError" }); }],
])("does not say it of %s", async (_what, fetch) => {
  global.fetch = fetch as typeof global.fetch;
  const result = await choose();
  expect([result.status, "noConnection" in result]).toEqual(["failed", false]);
});
