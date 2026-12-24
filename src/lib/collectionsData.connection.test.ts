/** A Collections request that gets no answer, with the real request(): only the network is fake. */
jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("./config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("./logger", () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  logApiCall: jest.fn(),
}));
jest.mock("./careerCache", () => ({ whileChanging: (_kind: string, send: () => unknown) => send() }));

import { collectionsData } from "./collectionsData";
import { CANNOT_REACH } from "./networkFailure";

const calls = Object.entries(collectionsData) as [string, (...args: unknown[]) => Promise<{ status: string; meta?: { notice?: string } }>][];

it.each(calls)("%s says a dropped connection in plain words", async (_name, call) => {
  global.fetch = jest.fn().mockRejectedValue(new TypeError("Failed to fetch")) as typeof fetch;
  expect(await call("c1", "s1", "x")).toMatchObject({ status: "error", meta: { notice: CANNOT_REACH } });
});

it("still passes on what the server says", async () => {
  global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 409, text: async () => JSON.stringify({ detail: "You already have a collection with that name." }) }) as typeof fetch;
  expect((await collectionsData.create("Ideas")).meta?.notice).toBe("You already have a collection with that name.");
});
