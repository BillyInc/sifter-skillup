/**
 * Saved without internet, sent when it is back, then taken away with the same
 * button, without a reload: the account must not keep it. The real careerData,
 * careerCache and request() run against a small fake server.
 */
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("./Toast", () => ({ showToast: jest.fn(), clearToast: jest.fn() }));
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

import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { flushQueue, setCareerCacheIdentity, unsentWork } from "@/lib/careerCache";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { ThemeProvider } from "@/theme";
import { SaveButton } from "./SaveButton";

const SAVED = "/api/career/saved";
type Row = { id: string; entityType: string; entityId: string };
let rows: Row[] = [];
let down = false;
const seen: string[] = [];

async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  if (down) throw new TypeError("Network request failed");
  const path = String(url).replace("https://example.invalid", "");
  const method = init.method ?? "GET";
  seen.push(`${method} ${path}`);
  let data: unknown = [...rows];
  if (method === "POST") {
    const { entityType, entityId } = JSON.parse(String(init.body)) as Row;
    data = { id: "row-1", entityType, entityId };
    rows = [data as Row];
  } else if (method === "DELETE") {
    rows = rows.filter((row) => path !== `${SAVED}/${row.id}`);
    data = null;
  }
  const body = { success: true, data: { status: "real", data } };
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

const settle = () => act(async () => { for (let i = 0; i < 10; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const press = async (name: string) => { fireEvent.press(screen.getByRole("button", { name })); await settle(); };

beforeEach(async () => {
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  resetHarness(jwt("u1"));
  global.fetch = handle as typeof fetch;
  await setCareerCacheIdentity("u1");
  rows = [];
  down = false;
  seen.length = 0;
});

it.each([["sent meanwhile", true], ["still waiting", false]])("saved offline and %s: the same button takes it away for good", async (_name, sent) => {
  render(<ThemeProvider><SaveButton entityType="programme" entityId="p-1" label="Sociology" /></ThemeProvider>);
  await settle();
  down = true;
  await press("Sociology, save");
  expect(screen.getByText("Saved on this device only. We'll keep trying to send it to your account.")).toBeTruthy();
  down = false;
  expect(screen.getByText("Only on this device")).toBeTruthy();
  expect(screen.queryByText("Saved")).toBeNull();
  if (sent) {
    await act(async () => { await flushQueue(); });
    await settle();
    expect(rows).toHaveLength(1);
    expect(screen.getByText("Saved")).toBeTruthy();
  }
  await press(sent ? "Sociology, saved" : "Sociology, only on this device");
  expect(jest.requireMock("./Toast").showToast.mock.lastCall[0]).toBe("Removed from My World.");
  expect(rows).toEqual([]);
  expect(seen.includes(`DELETE ${SAVED}/row-1`)).toBe(sent);
  await act(async () => { await flushQueue(); });
  expect(rows).toEqual([]);
  expect(await unsentWork()).toBeNull();
  // And it can be saved again.
  await press("Sociology, save");
  expect(rows).toHaveLength(1);
});

it("still waiting after a reload: the button says where it is", async () => {
  down = true;
  const first = render(<ThemeProvider><SaveButton entityType="programme" entityId="p-1" label="Sociology" /></ThemeProvider>);
  await settle();
  await press("Sociology, save");
  first.unmount();
  render(<ThemeProvider><SaveButton entityType="programme" entityId="p-1" label="Sociology" /></ThemeProvider>);
  await settle();
  expect(screen.getByRole("button", { name: "Sociology, only on this device" })).toBeTruthy();
});
