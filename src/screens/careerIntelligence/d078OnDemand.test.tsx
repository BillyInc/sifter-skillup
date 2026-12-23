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
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
const mockOpenDocument = jest.fn(async (..._args: unknown[]) => true);
jest.mock("@/lib/provisioningData", () => ({
  ...jest.requireActual("@/lib/provisioningData"),
  openStudentDocument: (...args: unknown[]) => mockOpenDocument(...args),
}));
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
        getReportStatus: async () => ({ status: "real", data: { ready: true, institutionTypeLabel: "University", institutionName: "Test University" } }),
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
    expect(screen.queryByText("Opening your saved Social Sciences route…")).toBeNull();
    await settle(() => mockSettle.resolve(runtime));
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("keeps another message when the student leaves", async () => {
    const view = await open();
    await settle(() => mockSettle.reject(new Error("offline")));
    mockPathname = "/home";
    view.rerender(<ThemeProvider><GuidedFieldSelectionScreen /></ThemeProvider>);
    await flush();
    expect(screen.getAllByText(/couldn’t load your saved Social Sciences route/).length).toBeGreaterThan(0);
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

  describe("actions that do not need the data", () => {
    const version = (id: string, day: string) => ({ ...mockSnapshot, snapshotId: id, createdAt: `2026-12-${day}T09:00:00Z` });
    beforeEach(() => {
      mockPath = {
        programme: { id: PROGRAMME_ID, name: "Stub programme" }, university: { id: "s1", name: "Stub University" },
        learningPlanSnapshot: version("v2", "02"), learningPlanSnapshots: [version("v1", "01"), version("v2", "02")],
      };
    });
    const shown = () => ({
      print: screen.queryByLabelText("Print / save report") !== null,
      copy: screen.queryByText("Download editable copy") !== null,
      versions: screen.queryAllByLabelText(/^Delete saved version/).length,
      share: screen.queryByText("Share summary") !== null,
      edit: screen.queryByText("Open this version as an editable copy") !== null,
    });

    it("stay when it cannot be loaded, beside Try again", async () => {
      await open();
      await settle(() => mockSettle.reject(new Error("offline")));
      expect(screen.getByText("Try again")).toBeTruthy();
      expect(shown()).toEqual({ print: true, copy: true, versions: 2, share: false, edit: false });
      expect(screen.queryByText(/0 routes|0 separate|not complete enough/)).toBeNull();
      fireEvent.press(screen.getByText("Tap to preview and export"));
      fireEvent.press(screen.getByText("Download editable copy"));
      await flush();
      expect(mockOpenDocument).toHaveBeenCalledWith("/api/student/report.docx?snapshot_id=v1", expect.anything());
    });

    it("are joined by editing and sharing once it is loaded", async () => {
      await open();
      await settle(() => mockSettle.resolve(runtime));
      expect(shown()).toEqual({ print: true, copy: true, versions: 2, share: true, edit: true });
    });
  });

  it("does not ask for the data when the plan is not a D078 plan", async () => {
    mockPath = { learningPlanSnapshot: { stacks: [] } };
    await open();
    expect(screen.queryByText("Loading the Social Sciences route…")).toBeNull();
    expect(screen.getByText("Keep your guidance together")).toBeTruthy();
  });
});
