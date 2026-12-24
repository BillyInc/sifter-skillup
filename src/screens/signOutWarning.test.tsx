/**
 * Signing out deletes what the account has not confirmed. Each sign-out dialog
 * says so first, and the learner can stay. The real careerCache runs against a
 * small fake server.
 */
import React from "react";
const mockSignOut = jest.fn(async () => undefined);
const mockReplace = jest.fn();
let mockUser: Record<string, unknown> = { id: "u1", auth_provider: "email", account_type: "student", settings: {} };
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, signOut: mockSignOut, deleteAccount: jest.fn(), clearDeleteAttempt: mockClear, refreshUser: jest.fn() }),
}));
const mockClear = jest.fn();
const mockRouter = { push: jest.fn(), replace: mockReplace, back: jest.fn() };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]),
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("@/components/account/Avatar", () => ({ __esModule: true, default: () => null }));
jest.mock("@/lib/startingPoint", () => ({ ...jest.requireActual("@/lib/startingPoint"), getStartingPoint: jest.fn(async () => null) }));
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
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import LegalAcceptanceGate from "@/components/LegalAcceptanceGate";
import { signOutWarning } from "@/hooks/useSignOutWarning";
import * as careerCache from "@/lib/careerCache";
import { queueNote, queueWrite, setCareerCacheIdentity } from "@/lib/careerCache";
import { careerData } from "@/lib/careerData";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { ThemeProvider } from "@/theme";
import CareerProfileScreen from "./CareerProfileScreen";
import ProfileScreen from "./ProfileScreen";
import SettingsScreen from "./SettingsScreen";

let status = 0; // 0: no connection
const handle = async () => {
  if (!status) throw new TypeError("Network request failed");
  const body = { success: status < 400, data: { status: "real", data: status < 400 ? [] : null } };
  return { ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
};
const settle = () => act(async () => { for (let i = 0; i < 14; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const press = async (text: string) => { fireEvent.press(screen.getAllByText(new RegExp(`^${text}$`, "i")).at(-1)!); await settle(); };
const show = async (node: React.ReactElement) => { const view = render(<ThemeProvider>{node}</ThemeProvider>); await settle(); return view; };
const saveOffline = (entityId: string) => queueWrite({ endpoint: "/api/career/saved", method: "POST", body: { entityType: "programme", entityId } });
const said = () => screen.queryByTestId("sign-out-warning")?.props.children ?? null;
const ONE = "Not confirmed on your account yet: 1 saved item. If you sign out now, this device deletes these changes and cannot send them later.";

beforeEach(async () => {
  jest.clearAllMocks();
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  resetHarness(jwt("u1"));
  global.fetch = handle as typeof fetch;
  await setCareerCacheIdentity("u1");
  status = 0;
  mockUser = { id: "u1", auth_provider: "email", account_type: "student", settings: {} };
});

describe.each([["the profile tab", CareerProfileScreen], ["the profile page of the web shell", ProfileScreen], ["Settings", SettingsScreen]])("%s", (_name, Screen) => {
  it("with nothing waiting, says nothing more and signs out", async () => {
    await show(<Screen />);
    await press("Sign out");
    expect(said()).toBeNull();
    expect(screen.getByText("Cancel")).toBeTruthy();
    await press("Sign out");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
  });

  it("says what is lost, and the learner can stay or go", async () => {
    await saveOffline("p-1");
    await show(<Screen />);
    await press("Sign out");
    expect(said()).toBe(ONE);
    await press("Stay signed in");
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(said()).toBeNull();
    await press("Sign out");
    await press("Sign out anyway");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("asks again when more is waiting than the learner has read about", async () => {
    await show(<Screen />);
    await press("Sign out");
    await saveOffline("p-1"); // from another tab
    await press("Sign out");
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(said()).toBe(ONE);
    await press("Sign out anyway");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("sends it when it can, and then has nothing to warn about", async () => {
    await saveOffline("p-1");
    status = 200;
    await show(<Screen />);
    await press("Sign out");
    expect(said()).toBeNull();
    await press("Sign out");
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it("still warns when the server fails", async () => {
    await saveOffline("p-1");
    status = 500;
    await show(<Screen />);
    await press("Sign out");
    expect(said()).toBe(ONE);
  });
});

it("the page for changed terms warns on the way out, and not before", async () => {
  await saveOffline("p-1");
  const view = await show(<LegalAcceptanceGate />);
  expect(said()).toBeNull();
  await press("Sign out and return to sign in");
  expect(said()).toBe(ONE);
  expect(mockSignOut).not.toHaveBeenCalled();
  // The next account on the same page has nothing waiting.
  mockUser = { ...mockUser, id: "u2" };
  view.rerender(<ThemeProvider><LegalAcceptanceGate /></ThemeProvider>);
  await settle();
  expect(said()).toBeNull();
  mockUser = { ...mockUser, id: "u1" };
  view.rerender(<ThemeProvider><LegalAcceptanceGate /></ThemeProvider>);
  await settle();
  await press("Sign out and return to sign in");
  await press("Sign out and return to sign in");
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it("a guest, who cannot save, just signs out", async () => {
  mockUser = { id: "g1", auth_provider: "guest" };
  await show(<CareerProfileScreen />);
  await press("End guest session");
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it("still signs out when the device cannot say what waits", async () => {
  const read = jest.spyOn(careerCache, "signOutWork").mockRejectedValue(new Error("storage"));
  await show(<CareerProfileScreen />);
  await press("Sign out");
  await press("Sign out");
  read.mockRestore();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it("an older look that ends last does not bring back what was sent since", async () => {
  await show(<CareerProfileScreen />);
  const none = { waits: null, onItsWay: null, kept: [] };
  let first = (_work: Awaited<ReturnType<typeof careerCache.signOutWork>>) => undefined as void;
  const read = jest.spyOn(careerCache, "signOutWork").mockResolvedValue(none)
    .mockImplementationOnce(() => new Promise((done) => { first = done; }));
  await saveOffline("p-1");
  status = 200;
  await press("Sign out"); // the flush makes it look again
  expect(read.mock.calls.length).toBeGreaterThan(1);
  await act(async () => first({ ...none, waits: { saves: 1, removals: 0, notes: 0, guidance: false } }));
  expect(said()).toBeNull();
  read.mockRestore();
});

it("names everything that waits", async () => {
  await queueNote({ entityType: "programme", entityId: "p-1", body: "mine" });
  expect(signOutWarning({ saves: 2, removals: 1, notes: 1, guidance: true })).toBe(
    "Not confirmed on your account yet: 2 saved items, 1 removed item, 1 note and your latest guidance choices. If you sign out now, this device deletes these changes and cannot send them later.",
  );
  expect(signOutWarning({ saves: 0, removals: 0, notes: 0, guidance: false })).toBeNull();
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toMatch(/yet: 1 note\. If/);
});

/** The first save gets this answer; everything else is answered as usual. */
const holdSave = (reply: Promise<Response>) => {
  let held = false;
  global.fetch = (async (_url: string, init?: RequestInit) => {
    if (held || init?.method !== "POST") return handle();
    held = true;
    return reply;
  }) as typeof fetch;
};
const SENDING = "Still being sent to your account: 1 saved item. If sending fails while Sifter is still open, this device keeps it for your next sign-in, unless another account signs in here first.";

it("counts a save that has no answer yet, and says so differently once it only waits here", async () => {
  let fail!: () => void;
  holdSave(new Promise((_resolve, reject) => { fail = () => reject(new TypeError("Network request failed")); }));
  const saving = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toBe(SENDING);
  expect(signOutWarning({ saves: 1, removals: 0, notes: 0, guidance: false }, { saves: 1, removals: 0, notes: 0, guidance: false })).toBe(`${ONE} ${SENDING}`);
  await act(async () => { fail(); await saving; });
  await settle();
  expect(said()).toBe(ONE);
});

it("has nothing to say once the account has answered", async () => {
  let answer!: () => void;
  holdSave(new Promise((resolve) => { answer = () => { status = 200; resolve(handle()); }; }));
  const saving = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toBe(SENDING);
  await act(async () => { answer(); await saving; });
  await settle();
  expect(said()).toBeNull();
});

it("says one thing about a note that failed once and is being sent again, and then deletes it", async () => {
  let fail!: () => void;
  const gate = new Promise<void>((resolve) => { fail = resolve; });
  let tries = 0;
  global.fetch = (async (_url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return handle();
    tries += 1;
    if (tries > 1) await gate;
    throw new TypeError("Network request failed");
  }) as typeof fetch;
  const saving = careerData.upsertNote("global", undefined, "mine");
  await settle();
  expect(tries).toBe(2);
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toBe(ONE.replace("saved item", "note"));
  await press("Sign out anyway");
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  await act(async () => { fail(); await saving; });
});

it("tells a path that was set aside here from the one that is being sent", () => {
  const path = { saves: 0, removals: 0, notes: 0, guidance: true };
  expect(signOutWarning(path, path)).toBe(
    `${ONE} ${SENDING}`.replace("1 saved item", "your earlier guidance choices").replace("1 saved item", "your latest guidance choices"),
  );
});

it("keeps a save that fails while the learner is being signed out", async () => {
  let fail!: () => void;
  holdSave(new Promise((_resolve, reject) => { fail = () => reject(new TypeError("Network request failed")); }));
  const saving = careerData.saveItem("programme", "p-1", "Law");
  await settle();
  await show(<CareerProfileScreen />);
  await press("Sign out");
  mockSignOut.mockImplementationOnce(async () => {
    fail();
    await saving;
    await setCareerCacheIdentity(null);
  });
  await press("Sign out anyway");
  await setCareerCacheIdentity("u1");
  expect(await careerCache.unsentWork()).toMatchObject({ saves: 1 });
});
