/**
 * Web: the saved-plan card and "View domain" need the D078 data, which is
 * downloaded on demand. They must wait for it, say so, and not misreport a
 * saved Sociology route in the meantime.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const PROGRAMME_ID = "programme:social-sciences:sociology";
const mockSnapshot = {
  dataVersion: "guided-experience-d078-v1",
  d078SelectionsByRoute: { [`${PROGRAMME_ID}::D078`]: { methodIds: ["m1"], combinationIds: [], componentMethodIds: {}, addedItemIds: [] } },
};
let mockPath: Record<string, unknown> = {};
let mockPathname = "/explore/guided";
const mockPush = jest.fn();
const mockRouter = { push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useLocalSearchParams: () => ({}),
    usePathname: () => mockPathname,
    useRouter: () => mockRouter,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email", account_type: "student" } }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ base: "/explore" }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null, MaterialCommunityIcons: () => null, Ionicons: () => null }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn() }));
jest.mock("@/lib/careerData", () => {
  const actual = jest.requireActual("@/lib/careerData");
  const domain = {
    id: "D078", name: "Social Sciences", clusters: [], institutionType: [], eliteDomain: false, foundationSkills: [],
    tools: { distinctive: [], common: [] }, gatewayCertifications: [], roleHintCertifications: [], subgroups: [], roles: [],
  };
  const never = () => new Promise(() => undefined);
  return {
    ...actual,
    careerData: new Proxy({}, {
      get: (_target, name) => ({
        getGuidancePath: async () => ({ status: "real", data: { path: mockPath } }),
        getDomainClusters: async () => ({ status: "real", data: [{ domains: [{ id: "D078" }] }] }),
        getDomainV2ForStudent: async () => ({ status: "real", data: domain }),
      } as Record<string, unknown>)[String(name)] ?? never,
    }),
  };
});

let mockLoaded: unknown = null;
let mockSettle: { resolve: (runtime: unknown) => void; reject: (error: Error) => void };
jest.mock("@/lib/d078RuntimeAccess", () => {
  let pending: Promise<unknown> | null = null;
  const request = () => {
    pending ??= new Promise((resolve, reject) => {
      mockSettle = {
        resolve: (runtime) => { mockLoaded = runtime; pending = null; resolve(runtime); },
        reject: (error) => { pending = null; reject(error); },
      };
    });
    return pending;
  };
  return { peekD078Runtime: () => mockLoaded, loadD078Runtime: request, retryD078Runtime: request };
});

import GuidedFieldSelectionScreen from "./GuidedFieldSelectionScreen";
import MyWorldScreen from "../MyWorldScreen";

const selection = mockSnapshot.d078SelectionsByRoute[`${PROGRAMME_ID}::D078`];
const stacks = { stacks: [{ id: "d078-route-1", selection }], activeStackId: "d078-route-1" };
const runtime = {
  d078SelectionFromSnapshot: () => selection,
  d078RouteStacksFromSnapshot: () => stacks,
  d078Node: () => ({ label: "Test method" }),
  d078CombinationLabel: () => undefined,
  d078AreaLabel: () => undefined,
};
const flush = async () => { for (let i = 0; i < 6; i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const settle = async (run: () => void) => { await act(async () => { run(); }); await flush(); };

beforeEach(() => {
  // The rest of the page makes its own requests; leave them waiting.
  global.fetch = jest.fn(() => new Promise(() => undefined)) as unknown as typeof fetch;
  mockLoaded = null;
  mockPathname = "/explore/guided";
  mockPath = { learningPlanSnapshot: mockSnapshot };
  mockPush.mockClear();
});

describe("View domain on the guided field screen", () => {
  const open = async () => {
    const view = render(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
    await flush();
    fireEvent.press(screen.getByText("View domain"));
    await flush();
    return view;
  };

  it("waits for the data, then opens the saved route with its choices", async () => {
    await open();
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getAllByText("Opening your saved Social Sciences route…").length).toBeGreaterThan(0);
    await settle(() => mockSettle.resolve(runtime));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toContain(`d078_selection=${encodeURIComponent(JSON.stringify(selection))}`);
    expect(mockPush.mock.calls[0][0]).toContain("d078_route_stacks=");
  });

  it("says so when the data cannot be loaded, and works on the next press", async () => {
    await open();
    await settle(() => mockSettle.reject(new Error("offline")));
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.getAllByText(/couldn’t load your saved Social Sciences route/).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByText("View domain"));
    await settle(() => mockSettle.resolve(runtime));
    expect(mockPush).toHaveBeenCalledTimes(1);
  });

  it("does not pull the student back when they left while it was loading", async () => {
    const view = await open();
    mockPathname = "/home";
    view.rerender(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
    await settle(() => mockSettle.resolve(runtime));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("opens at once when there is no saved D078 route", async () => {
    mockPath = {};
    await open();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).not.toContain("d078_selection");
  });
});

describe("the saved plan card in My World", () => {
  const open = async () => {
    render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
    await flush();
  };

  it("shows a loading line, not a wrong summary, then the saved route", async () => {
    await open();
    expect(screen.getByText("Loading the Social Sciences route…")).toBeTruthy();
    expect(screen.queryByText(/Your saved guidance is not complete enough/)).toBeNull();
    await settle(() => mockSettle.resolve(runtime));
    expect(screen.getByText(/1 separate Sociology/)).toBeTruthy();
    expect(screen.getByText(/Test method/)).toBeTruthy();
  });

  it("offers Try again when the data cannot be loaded", async () => {
    await open();
    await settle(() => mockSettle.reject(new Error("offline")));
    fireEvent.press(screen.getByText("Try again"));
    await settle(() => mockSettle.resolve(runtime));
    expect(screen.getByText(/1 separate Sociology/)).toBeTruthy();
  });

  it("does not ask for the data when the plan is not a D078 plan", async () => {
    mockPath = { learningPlanSnapshot: { stacks: [] } };
    await open();
    expect(screen.queryByText("Loading the Social Sciences route…")).toBeNull();
    expect(screen.getByText("Keep your guidance together")).toBeTruthy();
  });
});
