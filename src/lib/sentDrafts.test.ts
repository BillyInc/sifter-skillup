const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: {
  getItem: async (key: string) => mockStore.get(key) ?? null,
  setItem: async (key: string, value: string) => { mockStore.set(key, value); },
  removeItem: async (key: string) => { mockStore.delete(key); },
} }));
import { Platform } from "react-native";
import { SENT_DRAFTS_KEY, forgetSentDrafts, inTurnWithOtherTabs, noteSentDrafts, readSentDrafts } from "./sentDrafts";

beforeEach(() => mockStore.clear());

it("keeps each account's rows apart, and learns the server's id for one", async () => {
  await noteSentDrafts("u1", new Map([["local-a", ""], ["local-b", ""]]));
  await noteSentDrafts("u1", new Map([["local-a", "s1"]]));
  expect(await readSentDrafts("u1")).toEqual({ "local-a": "s1", "local-b": "" });
  expect(await readSentDrafts("u2")).toEqual({});
});

it("forgets a row by either id, and leaves nothing behind", async () => {
  await noteSentDrafts("u1", new Map([["local-a", "s1"], ["local-b", ""]]));
  await forgetSentDrafts("u1", new Set(["s1", "local-b"]));
  expect(mockStore.size).toBe(0);
});

it("reads as empty when what is stored cannot be read", async () => {
  mockStore.set(`${SENT_DRAFTS_KEY}:u1`, "not json");
  expect(await readSentDrafts("u1")).toEqual({});
});

it("takes turns with the other tabs on the web, and runs at once without locks", async () => {
  const request = jest.fn((_name: string, work: () => unknown) => work());
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const os = jest.replaceProperty(Platform, "OS", "web");
  try {
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: { request } } });
    expect(await inTurnWithOtherTabs("u1", async () => "done")).toBe("done");
    expect(request).toHaveBeenCalledWith(`${SENT_DRAFTS_KEY}:u1`, expect.any(Function));
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {} });
    expect(await inTurnWithOtherTabs("u1", async () => "done")).toBe("done");
    expect(request).toHaveBeenCalledTimes(1);
  } finally {
    os.restore();
    if (nav) Object.defineProperty(globalThis, "navigator", nav);
  }
});
