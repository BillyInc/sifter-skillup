/**
 * The page saves the whole guidance path. If the path it was building on is set
 * aside while it is open, it must go back to the account's path, so the next
 * choice does not overwrite what another device or a school admin saved there.
 * The real careerData, careerCache and request() run against a small fake server.
 */
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) }));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
let mockPathname = "/explore/guided";
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
}));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore", domain: jest.fn() }) }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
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
import { ThemeProvider } from "@/theme";
import { dropRefusedWrite, flushQueue, heldGuidancePath, setCareerCacheIdentity } from "@/lib/careerCache";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { careerData, PATH_SET_ASIDE_NOTICE } from "@/lib/careerData";
import { harness, jwt } from "@/lib/testing/staleTabHarness";
import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";

type Path = { domains?: { id: string }[]; notes?: string };
const server = {
  down: false,
  failPuts: 0,
  path: null as { path: Path; updatedAt: string } | null,
  puts: [] as string[],
};
let version = 0;
const store = (path: Path) => { version += 1; server.path = { path, updatedAt: `2026-12-01T00:00:0${version}Z` }; };
const ids = (path?: Path) => (path?.domains ?? []).map((domain) => domain.id).join();
const NAMES: Record<string, string> = { D001: "First Field", D002: "Second Field", D003: "Third Field" };

async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  const path = String(url).replace("https://example.invalid", "");
  let data: unknown = null;
  if (path === "/api/student/guidance-path") {
    if (server.down) throw new TypeError("Network request failed");
    if (init.method === "PUT") {
      if (server.failPuts) { server.failPuts -= 1; throw new TypeError("Network request failed"); }
      const body = JSON.parse(String(init.body));
      server.puts.push(ids(body.path));
      store(body.path);
    }
    data = { status: "real", data: server.path };
  } else if (path === "/api/career/domains") {
    data = { status: "real", data: [{ domains: Object.keys(NAMES).map((id) => ({ id })) }] };
  } else if (path.startsWith("/api/career/domains/")) {
    const id = path.split("/").pop()!;
    data = { status: "real", data: {
      id, name: NAMES[id], clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
      tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
    } };
  }
  const body = { success: true, data };
  return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
}

const settle = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
/** Choose the first field not chosen yet. */
const choose = () => fireEvent.press(screen.getAllByText("Add secondary")[0]);
const page = () => (
  <ThemeProvider><PersistentLearningPlanDockProvider><GuidedFieldSelectionScreen /></PersistentLearningPlanDockProvider></ThemeProvider>
);
const open = async () => { const view = render(page()); await settle(); return view; };
const goTo = async (view: { rerender: (node: React.ReactElement) => void }, pathname: string) => {
  mockPathname = pathname;
  view.rerender(page());
  await settle();
};
const elsewhere = (id = "D003") => store({ domains: [{ id }], notes: "from a school admin" });
const asked = () => screen.queryAllByText(PATH_SET_ASIDE_NOTICE).length > 0;
/** The page is open, its choice waits offline, and the account's path then changes elsewhere. */
const setAsideWhileOpen = async (accountField?: string) => {
  store({ domains: [{ id: "D001" }] });
  const view = await open();
  server.down = true;
  choose();
  await settle();
  expect(screen.getAllByText("Held on this device. We'll keep trying to save it to your account.").length).toBeGreaterThan(0);
  server.down = false;
  elsewhere(accountField);
  await act(async () => { await flushQueue(); });
  await settle();
  return view;
};

beforeAll(() => { global.fetch = handle as typeof fetch; });
beforeEach(async () => {
  mockPathname = "/explore/guided";
  await setCareerCacheIdentity(null);
  await AsyncStorage.clear();
  harness.token = jwt("u1");
  await setCareerCacheIdentity("u1");
  Object.assign(server, { down: false, failPuts: 0, path: null, puts: [] });
  version = 0;
});

describe("field selection, when the waiting path is set aside", () => {
  it("says where to choose, and builds the next choice on the account's path", async () => {
    await setAsideWhileOpen();
    expect(ids((await heldGuidancePath())!.input.path as Path)).toBe("D001,D002");
    expect(asked()).toBe(true);
    expect(screen.queryByText(/keep trying/)).toBeNull();
    expect(server.puts).toEqual([]);

    choose();
    await settle();
    expect(server.puts).toEqual(["D003,D001"]);
    expect(server.path?.path.notes).toBe("from a school admin");
  });

  it("shows the account's plan in the learning tray, or no tray when it has none", async () => {
    const tray = () => screen.queryAllByTestId("guided-learning-tray").length;
    const view = await setAsideWhileOpen();
    expect(tray()).toBe(1);
    view.unmount();
    await setAsideWhileOpen("D009"); // a field this page does not offer
    expect(tray()).toBe(0);
  });

  it("adds choices made before the change elsewhere was seen, and keeps that change", async () => {
    store({ domains: [{ id: "D001" }] });
    await open();
    elsewhere();
    server.failPuts = 1;
    choose(); // the first try is lost on the way
    choose();
    await settle();
    expect(ids(server.path?.path)).toBe("D003,D002");
    expect(server.path?.path.notes).toBe("from a school admin");
    expect(asked()).toBe(false);
  });

  it("shows the path the learner chose in My World on coming back", async () => {
    const view = await setAsideWhileOpen();
    await goTo(view, "/myworld");
    const mine = (await heldGuidancePath())!;
    await careerData.saveGuidancePath(mine.input as Parameters<typeof careerData.saveGuidancePath>[0]);
    await dropRefusedWrite(mine.id);
    server.puts = [];
    await goTo(view, "/explore/guided");
    expect(asked()).toBe(false);
    choose();
    await settle();
    expect(server.puts).toEqual(["D001,D002,D003"]);
  });

  it("control: a waiting path that is accepted keeps the page as it is", async () => {
    store({ domains: [{ id: "D001" }] });
    await open();
    server.down = true;
    choose();
    await settle();
    server.down = false;
    await act(async () => { await flushQueue(); });
    await settle();
    expect(asked()).toBe(false);
    choose();
    await settle();
    expect(server.puts).toEqual(["D001,D002", "D001,D002,D003"]);
  });

  it("control: a path that was already set aside does not repeat the message on every send", async () => {
    const view = await setAsideWhileOpen();
    view.unmount();
    await open();
    await act(async () => { await flushQueue(); });
    await settle();
    expect(asked()).toBe(false);
  });
});
