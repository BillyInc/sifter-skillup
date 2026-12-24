/** Two saves of one note with the real careerData, careerCache and request(), against a small fake server. */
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
import { flushQueue, queuedNote, setCareerCacheIdentity, unsentWork } from "./careerCache";
import { saveNote } from "./noteSaves";
import { harness, jwt, resetHarness } from "./testing/staleTabHarness";

let stored: string[];
let answers: ((ok: boolean) => void)[];
const wait = async () => { for (let i = 0; i < 20; i += 1) await new Promise((resolve) => setTimeout(resolve, 0)); };

beforeEach(async () => {
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  resetHarness(jwt("u1"));
  stored = [];
  answers = [];
  global.fetch = ((_url: string, init: RequestInit) => new Promise((resolve, reject) => {
    const { body: text } = JSON.parse(String(init.body)) as { body: string };
    answers.push((ok) => {
      if (!ok) { reject(new TypeError("Network request failed")); return; }
      stored.push(text);
      const body = { success: true, data: { status: "real", data: null } };
      resolve({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body });
    });
  })) as unknown as typeof fetch;
  await setCareerCacheIdentity("u1");
});

it("ends with the newest text when the first save fails", async () => {
  const older = saveNote("role", "r1", "older");
  const newer = saveNote("role", "r1", "newest");
  await wait();
  expect(answers).toHaveLength(1);
  answers[0](false);
  // Whatever is sent from here on arrives.
  for (let i = 1; i < 6; i += 1) { await wait(); answers[i]?.(true); }
  await older.answer;
  expect((await newer.answer).status).toBe("real");
  expect(stored[stored.length - 1]).toBe("newest");
  expect(await unsentWork()).toBeNull();
});

it("keeps the waiting text for its own account when the learner leaves first", async () => {
  saveNote("role", "r2", "older");
  const newer = saveNote("role", "r2", "newest");
  await wait();
  expect((await unsentWork())?.notes).toBe(1);
  harness.token = jwt("u2");
  await setCareerCacheIdentity("u2");
  expect(await queuedNote("role", "r2")).toBeNull();
  answers[0](true);
  expect((await newer.answer).status).toBe("coming_soon");
  expect(stored).toEqual(["older"]);

  harness.token = jwt("u1");
  await setCareerCacheIdentity("u1");
  expect((await queuedNote("role", "r2"))?.body).toBe("newest");
  const sending = flushQueue();
  await wait();
  answers[1](true);
  await sending;
  expect(stored).toEqual(["older", "newest"]);
});
