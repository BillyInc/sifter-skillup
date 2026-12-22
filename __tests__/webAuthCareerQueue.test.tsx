/**
 * The web shell must send notes saved offline, using the real queue: on load,
 * on reconnect and when the tab is opened again, once each, and only as the
 * account that wrote them. The native provider uses the same hook.
 */
import React from "react";
import { AppState, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, cleanup, render, waitFor } from "@testing-library/react-native";

import { WebAuthProvider, useAuth } from "../web/src/webAuth";
import { pendingWrites, queueNote, setCareerCacheIdentity } from "../src/lib/careerCache";
import { jwt } from "../src/lib/testing/staleTabHarness";

type State = { isConnected: boolean; isInternetReachable: boolean };
let mockOnline = false;
const mockState = (): State => ({ isConnected: mockOnline, isInternetReachable: mockOnline });
const mockNetListeners = new Set<(s: State) => void>();
let mockToken: string | null = null;
const mockGetMe = jest.fn();
const mockLogin = jest.fn();

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: {
    fetch: jest.fn(async () => mockState()),
    // Like web/src/netInfo.ts: reports the current state at once.
    addEventListener: jest.fn((l: (s: State) => void) => {
      mockNetListeners.add(l);
      l(mockState());
      return () => { mockNetListeners.delete(l); };
    }),
  },
}));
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
jest.mock("../src/lib/api", () => ({
  API_BASE: "http://api.test",
  API: {
    authLogin: (...a: unknown[]) => mockLogin(...a),
    saveToken: jest.fn(async (t: string) => { mockToken = t; }),
    clearToken: jest.fn(async () => { mockToken = null; }),
    getToken: jest.fn(async () => mockToken),
    hasStoredToken: jest.fn(() => mockToken !== null),
    getMe: (...a: unknown[]) => mockGetMe(...a),
  },
}));
jest.mock("../src/lib/offlineStorage", () => ({ switchLocalUser: jest.fn(async () => undefined) }));
jest.mock("../src/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn(async () => "device-1") }));

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return <Text>{auth.user?.id ?? "anon"}</Text>;
}
const fetchMock = () => global.fetch as jest.Mock;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
const setOnline = async (online: boolean) => {
  mockOnline = online;
  await act(async () => { mockNetListeners.forEach((l) => l(mockState())); });
  await settle();
};
const note = { entityType: "opportunity", entityId: "o1", body: "My idea" };
async function open(id: string) {
  mockToken = jwt(id);
  mockGetMe.mockResolvedValue({ id, auth_provider: "email" });
  render(<WebAuthProvider><Probe /></WebAuthProvider>);
  await waitFor(() => expect(auth?.user?.id).toBe(id));
  await settle();
}

let appStateChange: ((s: string) => void) | undefined;
beforeEach(async () => {
  cleanup();
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  mockNetListeners.clear();
  mockOnline = false;
  mockToken = null;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_t, l) => {
    appStateChange = l as (s: string) => void;
    return { remove: jest.fn() } as never;
  });
  global.fetch = jest.fn(async () => ({
    ok: true, status: 200, json: async () => ({ success: true, data: { status: "real" } }),
  })) as unknown as typeof fetch;
});

it("sends an offline note once on reconnect, and nothing on the next reconnect", async () => {
  await open("u1");
  await queueNote(note);
  await settle();
  expect(fetchMock()).not.toHaveBeenCalled();
  await setOnline(true);
  await setOnline(true);
  expect(fetchMock()).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock().mock.calls[0];
  expect(url).toBe("http://api.test/api/career/notes");
  expect(JSON.parse(init.body)).toEqual(note);
  expect(init.headers.Authorization).toBe(`Bearer ${jwt("u1")}`);
  expect(await pendingWrites()).toBe(0);
});

it("sends a note left from before a reload, once, when the session loads", async () => {
  await setCareerCacheIdentity("u1");
  await queueNote(note);
  mockOnline = true;
  await open("u1");
  expect(fetchMock()).toHaveBeenCalledTimes(1);
});

it("tries again when the tab is opened again, without a connection change", async () => {
  await open("u1");
  await queueNote(note);
  mockOnline = true;
  await act(async () => { appStateChange?.("background"); });
  await settle();
  expect(fetchMock()).not.toHaveBeenCalled();
  await act(async () => { appStateChange?.("active"); });
  await settle();
  expect(fetchMock()).toHaveBeenCalledTimes(1);
});

it("keeps the note through 'continue later' and sends it when the same learner returns", async () => {
  await open("u1");
  await queueNote(note);
  await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
  await setOnline(true);
  expect(fetchMock()).not.toHaveBeenCalled();
  mockLogin.mockResolvedValue({ token: jwt("u1"), user: { id: "u1", auth_provider: "email" } });
  await act(async () => { await auth.signInEmail("e", "p"); });
  await settle();
  expect(fetchMock()).toHaveBeenCalledTimes(1);
});

it("never sends one learner's note as another", async () => {
  await open("u1");
  await queueNote(note);
  await act(async () => { await auth.signOut({ preserveLocalUserState: true }); });
  mockLogin.mockResolvedValue({ token: jwt("u2"), user: { id: "u2", auth_provider: "email" } });
  await act(async () => { await auth.signInEmail("e", "p"); });
  await setOnline(true);
  expect(fetchMock()).not.toHaveBeenCalled();
  expect((await AsyncStorage.getAllKeys()).filter((k) => k.includes("_u1_"))).toEqual([]);
});
