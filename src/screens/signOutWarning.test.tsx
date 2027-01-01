/**
 * Signing out deletes what the account has not confirmed. Each sign-out dialog
 * says so first, and the learner can stay. The real careerCache runs against a
 * small fake server.
 */
import React from "react";
const mockSignOut = jest.fn(async () => undefined);
const mockReplace = jest.fn();
let mockUser: Record<string, unknown> = { id: "u1", auth_provider: "email", account_type: "student", settings: {} };
jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble").byWord);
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
import { GuidanceReportButton, invalidateGuidancePathCache } from "@/components/careerIntelligence/GuidanceReportButton";
import LegalAcceptanceGate from "@/components/LegalAcceptanceGate";
import { signOutWarning } from "@/hooks/useSignOutWarning";
import * as careerCache from "@/lib/careerCache";
import { queueNote, queueWrite, setCareerCacheIdentity } from "@/lib/careerCache";
import { careerData } from "@/lib/careerData";
import { cacheStartingPoint, clearStartingPoint, readStartingPoint, saveStartingPoint } from "@/lib/startingPoint";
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
const ONE = "Not confirmed on your account yet: 1 saved item. If you sign out now, it may be lost.";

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
  const read = jest.spyOn(careerCache, "unsentWork").mockRejectedValue(new Error("storage"));
  await show(<CareerProfileScreen />);
  await press("Sign out");
  await press("Sign out");
  read.mockRestore();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it("an older look that ends last does not bring back what was sent since", async () => {
  await show(<CareerProfileScreen />);
  let first = (_work: careerCache.UnsentWork | null) => undefined as void;
  const read = jest.spyOn(careerCache, "unsentWork").mockResolvedValue(null)
    .mockImplementationOnce(() => new Promise((done) => { first = done; }));
  await saveOffline("p-1");
  status = 200;
  await press("Sign out"); // the flush makes it look again
  expect(read.mock.calls.length).toBeGreaterThan(1);
  await act(async () => first({ saves: 1, removals: 0, notes: 0, guidance: false }));
  expect(said()).toBeNull();
  read.mockRestore();
});

it("names everything that waits", async () => {
  await queueNote({ entityType: "programme", entityId: "p-1", body: "mine" });
  expect(signOutWarning({ saves: 2, removals: 1, notes: 1, guidance: true })).toBe(
    "Not confirmed on your account yet: 2 saved items, 1 removed item, 1 note and your latest guidance choices. If you sign out now, they may be lost.",
  );
  expect(signOutWarning({ saves: 0, removals: 0, notes: 0, guidance: false })).toBeNull();
  const nothing = { saves: 0, removals: 0, notes: 0, guidance: false };
  expect([
    signOutWarning({ ...nothing, noteEdits: 1 }), signOutWarning({ ...nothing, noteDeletions: 2 }),
    signOutWarning({ ...nothing, versionDeletions: 1 }), signOutWarning({ ...nothing, others: ["collection", "plan"] }),
  ]).toEqual([
    "Not confirmed on your account yet: 1 note edit. If you sign out now, it may be lost.",
    "Not confirmed on your account yet: 2 note deletions. If you sign out now, they may be lost.",
    "Not confirmed on your account yet: 1 guidance version deletion. If you sign out now, it may be lost.",
    "Not confirmed on your account yet: your latest collection changes and your latest plan changes. If you sign out now, they may be lost.",
  ]);
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toMatch(/yet: 1 note\. If/);
});

/** Requests of this method wait for their turn to be answered; the rest are answered at once. */
const holdAll = (method: string) => {
  const waiting: (() => void)[] = [];
  status = 200;
  global.fetch = (async (_url: string, init?: RequestInit) => {
    if ((init?.method ?? "GET") === method) await new Promise<void>((resolve) => waiting.push(resolve));
    return handle();
  }) as typeof fetch;
  return async () => { waiting.shift()!(); await settle(); };
};

it("names a save that has no answer yet, and is silent by itself once the account has it", async () => {
  const answer = holdAll("POST");
  void careerData.saveItem("programme", "p-1", "Law");
  await show(<CareerProfileScreen />);
  await press("Sign out");
  expect(said()).toBe(ONE);
  await answer();
  expect(said()).toBeNull();
  await press("Sign out");
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

it.each(["GET", "PUT"])("names two guidance choices until the second one is on the account (each %s waits)", async (method) => {
  invalidateGuidancePathCache();
  const button = (id: string) => <GuidanceReportButton selection={{ kind: "domains", id, name: `Field ${id}` }} />;
  await show(<>{button("D1")}{button("D2")}<CareerProfileScreen /></>);
  const answer = holdAll(method);
  screen.getAllByRole("button", { name: "Save" }).forEach((one) => fireEvent.press(one));
  await settle();
  await press("Sign out");
  const choices = ONE.replace("1 saved item", "your latest guidance choices").replace("it may", "they may");
  expect(said()).toBe(choices);
  await answer(); // the first is done, the second has begun
  expect(said()).toBe(choices);
  await answer();
  expect(said()).toBeNull();
});

describe("set-up details", () => {
  const LINE = ONE.replace("1 saved item", "your set-up details").replace("it may", "they may");
  const ss2 = { userType: "senior_secondary", ssClass: "ss2" } as never;
  /** The account answers with this row. */
  const accountHas = (row: unknown) => {
    status = 200;
    const body = { success: true, data: { status: "real", data: row } };
    global.fetch = (async () => ({ ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body })) as unknown as typeof fetch;
  };
  const asked = async () => { const view = await show(<CareerProfileScreen />); await press("Sign out"); const line = said(); view.unmount(); return line; };

  it.each(["senior_secondary", "jamb", "graduate", "js2"])("that the account did not take are named, for %s, until it has them", async (userType) => {
    expect(await saveStartingPoint({ userType } as never, "u1")).toBe(false);
    expect(await asked()).toBe(LINE);
    accountHas({ userType });
    expect(await saveStartingPoint({ userType } as never, "u1")).toBe(true);
    expect(await asked()).toBeNull();
  });

  it("are named with what else waits", async () => {
    await saveOffline("p-1");
    await saveStartingPoint(ss2, "u1");
    expect(await asked()).toBe("Not confirmed on your account yet: 1 saved item and your set-up details. If you sign out now, they may be lost.");
  });

  it("stay named while the account has none, and no longer once its own details are on this device", async () => {
    await saveStartingPoint(ss2, "u1");
    accountHas(null);
    expect((await readStartingPoint("u1")).profile).toEqual(ss2);
    expect(await asked()).toBe(LINE);
    accountHas({ userType: "jamb" });
    await readStartingPoint("u1");
    expect(await asked()).toBeNull();
  });

  it("of another account, or that were cleared, are not named", async () => {
    await saveStartingPoint(ss2, "u2");
    expect(await asked()).toBeNull();
    await saveStartingPoint(ss2, "u1");
    await clearStartingPoint("u1");
    expect(await asked()).toBeNull();
  });

  it("are not named after an edit that the account confirmed", async () => {
    await saveStartingPoint(ss2, "u1");
    await cacheStartingPoint(ss2, "u1");
    expect(await asked()).toBeNull();
  });
});
