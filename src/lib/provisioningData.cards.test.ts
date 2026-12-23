/**
 * @jest-environment jsdom
 */
/** Claim card downloads: every failure reaches the caller, and closing the share sheet is not one. */
jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn().mockResolvedValue(null) }));
jest.mock("expo-file-system/legacy", () => ({}));

// eslint-disable-next-line import/first
import { provisioningData } from "./provisioningData";

const mockFetch = jest.fn();
const refused = jest.fn();
const share = (fn: unknown) => Object.defineProperty(navigator, "share", { value: fn, configurable: true });

beforeEach(() => {
  refused.mockReset();
  mockFetch.mockReset().mockResolvedValue({ ok: true, blob: async () => new Blob(["card"], { type: "text/html" }) });
  global.fetch = mockFetch as never;
  Object.defineProperty(global, "URL", { value: { createObjectURL: () => "blob:card", revokeObjectURL: jest.fn() }, configurable: true });
});
afterEach(() => share(undefined));

it.each([
  ["print", () => provisioningData.openLoginCard("u1", refused)],
  ["download", () => provisioningData.downloadLoginCard("u1", "card.html", refused)],
  ["share", () => provisioningData.shareLoginCard("u1", "Ada", "CODE", refused)],
])("%s passes on the server's reason", async (_what, run) => {
  mockFetch.mockResolvedValue({ ok: false, status: 409, json: async () => ({ detail: "No active claim code." }) });
  await expect(run()).resolves.toBe(false);
  expect(refused).toHaveBeenCalledWith("No active claim code.");
});

it("a blocked new tab is a failure with its reason", async () => {
  window.open = jest.fn(() => null) as never;
  await expect(provisioningData.openLoginCard("u1", refused)).resolves.toBe(false);
  expect(refused).toHaveBeenCalledWith(expect.stringMatching(/blocked the new tab/));
});

it("closing the share sheet is not a failure; any other share error is", async () => {
  share(jest.fn().mockRejectedValue(Object.assign(new Error("closed"), { name: "AbortError" })));
  await expect(provisioningData.shareLoginCard("u1", "Ada", "CODE", refused)).resolves.toBe(true);
  share(jest.fn().mockRejectedValue(Object.assign(new Error("no"), { name: "NotAllowedError" })));
  await expect(provisioningData.shareLoginCard("u1", "Ada", "CODE", refused)).resolves.toBe(false);
});
