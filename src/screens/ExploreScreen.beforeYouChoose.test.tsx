/**
 * Render tests for the Before You Choose gate in Explore: the panel replaces the
 * admission-first entry cards for JS1-JS3 only, and everything else is unchanged.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockPush = jest.fn();
const mockSetParams = jest.fn();
const mockClearField = jest.fn();
let mockPerson = 0;
let mockParams: Record<string, string> = {};
let mockFound: unknown = null;
let mockFails = false;
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), setParams: mockSetParams }),
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore",
  useSegments: () => [],
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true, isDesktop: false, isWide: false }) }));
jest.mock("@/components/animations/StaggerReveal", () => {
  const { View } = require("react-native");
  return { StaggerReveal: ({ children }: { children: React.ReactNode }) => <View>{children}</View> };
});
jest.mock("@/components/shell/searchLauncher", () => ({ useSearchLauncher: () => jest.fn(), useClearSearchField: () => mockClearField }));
// The real barrel loads large data-backed components; Explore needs only these.
jest.mock("@/components/careerIntelligence", () => {
  const { Text } = require("react-native");
  const Label = ({ children }: { children?: React.ReactNode }) => <Text>{children}</Text>;
  return {
    DataStateView: ({ state, empty, emptyTitle, emptyBody, onRetry, children }: { emptyBody?: string; state: { status: string; data: unknown }; onRetry?: () => void; empty: (d: unknown) => boolean; emptyTitle: string; children: (d: unknown) => React.ReactNode }) =>
      state.data ? <>{empty(state.data) ? <><Text>{emptyTitle}</Text><Text>{emptyBody}</Text></> : children(state.data)}</> : state.status === "error" && onRetry ? <Text onPress={onRetry}>Try again</Text> : null,
    LockedPill: () => null,
    TierBadgeView: () => null,
    FilterChip: ({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) => <Text onPress={onPress} accessibilityState={{ selected: active }}>{label}</Text>,
    ListRow: ({ title }: { title: string }) => <Text>{title}</Text>,
    SearchResultsGroup: ({ results }: { results: { title: string }[] }) => <Text>{results.map((item) => item.title).join()}</Text>,
    SectionLabel: Label,
  };
});
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));
jest.mock("@/components/careerIntelligence/SkillDiscoveryPanel", () => ({ SkillDiscoveryPanel: () => null }));
jest.mock("@/components/careerIntelligence/BeforeYouChoosePanel", () => {
  const { Text } = require("react-native");
  return {
    BeforeYouChoosePanel: ({ stage, schoolClasses, actions }: { stage: string; schoolClasses: boolean; actions: { openProgramme: (id: string) => void } }) => (
      <Text testID="byc-panel" accessibilityHint={`classes:${schoolClasses}`} onPress={() => actions.openProgramme("p1")}>{stage}</Text>
    ),
  };
});

let mockUser: unknown = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
let mockStarting: unknown = null;
let mockResolve: (() => void) | null = null;
let mockHold = false;
jest.mock("@/lib/startingPoint", () => ({
  getStartingPoint: jest.fn(() =>
    mockHold ? new Promise((r) => { mockResolve = () => r(mockStarting); }) : Promise.resolve(mockStarting)),
  wasProfessional: async () => false,
}));
jest.mock("@/lib/careerData", () => ({
  careerData: { searchCareer: jest.fn(() => Promise.resolve(mockFails ? { status: "error", data: null } : { status: "real", data: mockFound })) },
}));

import { ThemeProvider } from "@/theme";
import { featureFlags } from "@/lib/featureFlags";
import ExploreScreen from "./ExploreScreen";

const mount = async (props: React.ComponentProps<typeof ExploreScreen> = {}) => {
  render(<ThemeProvider><ExploreScreen {...props} /></ThemeProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
};
const ADMISSION = /Use my subjects/;
const texts = (match: string | RegExp) => screen.queryAllByText(match).map((line) => [line.props.children].flat().join("").trim());

beforeEach(() => {
  mockParams = {};
  mockFound = null;
  mockFails = false;
  mockPush.mockClear();
  mockHold = false;
  mockResolve = null;
  // One person per test: a search left open is kept for the same person only.
  mockUser = { id: `u${++mockPerson}`, auth_provider: "email" };
});

describe("Explore Before You Choose gate", () => {
  it.each([false, true])("reads the school's classes only with the JS switch on (%s)", async (on) => {
    const flags = featureFlags as { jsUserTypes: boolean };
    const before = flags.jsUserTypes;
    flags.jsUserTypes = on;
    mockStarting = { userType: "js3" };
    await mount();
    flags.jsUserTypes = before;
    const panel = screen.getByTestId("byc-panel");
    expect(panel.props.accessibilityHint).toBe(`classes:${on}`);
    fireEvent.press(panel);
    expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/explore\/programme\/p1$/));
  });

  it.each(["js1", "js2", "js3"])("%s: shows the panel and no admission-first prompts", async (ssClass) => {
    mockStarting = { userType: "senior_secondary", ssClass };
    await mount();
    expect(screen.getByTestId("byc-panel").props.children).toBe(ssClass);
    expect(screen.queryByText(ADMISSION)).toBeNull();
  });

  it.each(["ss1", "ss2", "ss3"])("%s: no panel, starts from subjects", async (ssClass) => {
    mockStarting = { userType: "senior_secondary", ssClass };
    await mount();
    expect(screen.queryByTestId("byc-panel")).toBeNull();
    expect(screen.getAllByText(ADMISSION).length).toBeGreaterThan(0);
  });

  it("graduate: no panel", async () => {
    mockStarting = { userType: "graduate", ssClass: "js1" };
    await mount();
    expect(screen.queryByTestId("byc-panel")).toBeNull();
  });

  it.each([["professional", "skill"], ["jamb", "programme"]])("%s: an empty result suggests a %s", async (userType, kind) => {
    mockStarting = { userType };
    mockParams = { q: "zzz" };
    mockFound = { domains: [], subgroups: [], programmes: [], roles: [], universities: [] };
    await mount();
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    mockParams = {};
    mockFound = null;
    expect(screen.getByText(`Try a broader term — a field, a job title, or a ${kind}.`)).toBeTruthy();
  });

  it("professional: nothing about admission", async () => {
    mockStarting = { userType: "professional" };
    await mount();
    expect(screen.queryByTestId("byc-panel")).toBeNull();
    expect(screen.queryByText(ADMISSION)).toBeNull();
    expect(texts(/jamb|admission|universit|utme|programme|requirement/i).filter((line) => !/not a guarantee of admission/.test(line))).toEqual([]);
  });

  describe("universities, with the JS user types on", () => {
    const flags = featureFlags as { jsUserTypes: boolean };
    const before = flags.jsUserTypes;
    beforeEach(() => { flags.jsUserTypes = true; });
    afterEach(() => { flags.jsUserTypes = before; });

    it.each([[{ userType: "js1" }], [{ userType: "js2" }], [{ userType: "js3" }], [{ userType: "senior_secondary", ssClass: "js2" }]])(
      "%j: no filter or sentence offers one", async (profile) => {
        mockStarting = profile;
        await mount();
        expect(texts(/universit/i)).toEqual([]);
      });

    it.each([
      ["js3", "ss1", /No matches for/, 0], ["senior_secondary", "ss1", /No matches for/, 1],
    ])("a link that asks for universities: %s", async (userType, ssClass, none, shown) => {
      mockParams = { q: "test", scope: "universities" };
      mockFound = { domains: [], roles: [], programmes: [], universities: [{ id: "s1", name: "Test University" }] };
      mockStarting = { userType, ssClass };
      await mount();
      await act(async () => { await new Promise((r) => setTimeout(r, 320)); });
      expect(texts("Test University")).toHaveLength(shown);
      expect(texts(none)).toHaveLength(1 - shown);
    });

    it("that link still shows a JS student the programmes it finds", async () => {
      mockParams = { q: "test", scope: "universities" };
      mockFound = { domains: [], roles: [], programmes: [{ id: "p1", name: "Test Programme" }], universities: [{ id: "s1", name: "Test University" }] };
      mockStarting = { userType: "js3" };
      await mount();
      await act(async () => { await new Promise((r) => setTimeout(r, 320)); });
      expect(screen.getByText("Test Programme")).toBeTruthy();
      expect(screen.getAllByText("Programmes")).toHaveLength(2); // the filter and the group
      expect(screen.queryByText("Universities")).toBeNull();
    });

    it("not before it is known who is reading", async () => {
      mockHold = true;
      mockStarting = { userType: "js3" };
      await mount();
      expect(screen.queryByText("Universities")).toBeNull();
    });

    it.each([[{ userType: "senior_secondary", ssClass: "ss1" }], [{ userType: "jamb" }], [{ userType: "graduate" }], [null]])(
      "%j keeps them", async (profile) => {
        mockStarting = profile;
        await mount();
        expect(texts(/universit/i)).toContain("Search a programme, job or university");
        mockParams = { q: "test" };
        screen.unmount();
        await mount();
        expect(screen.getByText("Universities")).toBeTruthy(); // the filter, with a search open
      });
  });

  describe("with a search open", () => {
    const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 320)); });
    beforeEach(() => {
      mockSetParams.mockClear();
      mockClearField.mockClear();
      mockParams = { q: "computer", scope: "programmes" };
      mockFound = { domains: [], roles: [], programmes: [{ id: "p2", name: "Computer Engineering" }, { id: "p1", name: "Computer" }] };
    });

    it.each([[{ userType: "senior_secondary", ssClass: "ss1" }], [{ userType: "js1" }]])("%j: shows the words, a way out and the results, exact name first", async (profile) => {
      mockStarting = profile;
      await mount();
      await wait();
      expect(screen.getByRole("header", { name: "Results for \u201ccomputer\u201d" })).toBeTruthy();
      expect(texts(/^Computer/)).toEqual(["Computer", "Computer Engineering"]);
      for (const landing of [ADMISSION, "See all fields"]) expect(screen.queryByText(landing)).toBeNull();
      expect(screen.queryByTestId("byc-panel")).toBeNull();
    });

    it("Clear brings the landing back and empties the address", async () => {
      mockStarting = { userType: "js1" };
      await mount();
      await wait();
      fireEvent.press(screen.getByRole("button", { name: "Clear search results" }));
      expect(mockClearField).toHaveBeenCalledTimes(1);
      expect(mockSetParams).toHaveBeenCalledWith({ q: undefined, scope: undefined });
      expect(screen.queryByText(/Results for/)).toBeNull();
      expect(screen.getByText("See all fields")).toBeTruthy();
      expect(screen.getByTestId("byc-panel")).toBeTruthy();
    });

    it("a failed search can be tried again, and then shows its results", async () => {
      mockFails = true;
      mockStarting = { userType: "jamb" };
      await mount();
      await wait();
      expect(texts(/^Computer/)).toEqual([]);
      mockFails = false;
      fireEvent.press(screen.getByText("Try again"));
      expect(screen.queryByText("Try again")).toBeNull();
      expect(screen.getByText("Searching")).toBeTruthy();
      await wait();
      expect(texts(/^Computer/)).toEqual(["Computer", "Computer Engineering"]);
    });

    describe("a link to the stream comparison", () => {
      const comeBack = async (params: Record<string, string>) => {
        await mount();
        await wait();
        screen.unmount();
        mockSetParams.mockClear();
        mockClearField.mockClear();
        mockParams = params;
        await mount();
      };

      it("shows the step in place of a search left open, which does not come back", async () => {
        mockStarting = { userType: "js3" };
        await comeBack({ before: "compare_streams" });
        expect(screen.queryByText(/Results for/)).toBeNull();
        expect(screen.getByTestId("byc-panel")).toBeTruthy();
        expect(mockClearField).toHaveBeenCalledTimes(1);
        screen.unmount();
        mockParams = {};
        await mount();
        expect(screen.queryByText(/Results for/)).toBeNull();
      });

      it("works on a page that is already open", async () => {
        mockStarting = { userType: "js3" };
        await mount();
        await wait();
        expect(screen.queryByTestId("byc-panel")).toBeNull();
        mockParams = { before: "compare_streams" };
        screen.rerender(<ThemeProvider><ExploreScreen /></ThemeProvider>);
        expect(screen.getByTestId("byc-panel")).toBeTruthy();
      });

      it.each([
        ["no such link", { userType: "js3" }, {}], ["another step", { userType: "js3" }, { before: "discover" }],
        ["a reader without the step", { userType: "jamb" }, { before: "compare_streams" }],
      ])("keeps the search: %s", async (_name, profile, params) => {
        mockStarting = profile;
        await comeBack(params as Record<string, string>);
        expect(screen.getByText(/Results for/)).toBeTruthy();
        expect(mockClearField).not.toHaveBeenCalled();
      });
    });

    it("Clear also returns to all kinds of result, so the next search is not narrowed", async () => {
      mockStarting = { userType: "senior_secondary", ssClass: "ss1" };
      await mount();
      await wait();
      const on = (label: string) => screen.getAllByText(label)[0].props.accessibilityState?.selected;
      expect([on("All"), on("Programmes")]).toEqual([false, true]);
      fireEvent.press(screen.getByRole("button", { name: "Clear search results" }));
      screen.unmount();
      mockParams = { q: "nursing" };
      await mount();
      expect([on("All"), on("Programmes")]).toEqual([true, false]);
    });
  });

  it("guest: no panel", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    mockStarting = { userType: "senior_secondary", ssClass: "js1" };
    await mount();
    expect(screen.queryByTestId("byc-panel")).toBeNull();
  });

  it("admin audience: no panel and no student entry cards", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "js1" };
    await mount({ adminAudience: "school" });
    expect(screen.queryByTestId("byc-panel")).toBeNull();
    expect(screen.queryByText(ADMISSION)).toBeNull();
  });

  it("does not show the panel until the saved profile has resolved", async () => {
    mockHold = true;
    mockStarting = { userType: "senior_secondary", ssClass: "js2" };
    await mount();
    expect(screen.queryByTestId("byc-panel")).toBeNull();
    // No admission-first flash while the profile is still loading.
    expect(screen.queryByText(ADMISSION)).toBeNull();
    await act(async () => { mockResolve?.(); await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.getByTestId("byc-panel").props.children).toBe("js2");
    expect(screen.queryByText(ADMISSION)).toBeNull();
  });

  it.each([
    [{ userType: "senior_secondary", ssClass: "ss2" }, ADMISSION],
    [{ userType: "graduate" }, /Find my programme/],
  ])(
    "holds the ways in until the profile resolves, then shows it for %j", async (profile, expected) => {
      mockHold = true;
      mockStarting = profile;
      await mount();
      expect(screen.queryByText(ADMISSION)).toBeNull();
      expect(screen.queryByText(expected as RegExp)).toBeNull();
      await act(async () => { mockResolve?.(); await new Promise((r) => setTimeout(r, 0)); });
      expect(screen.getAllByText(expected as RegExp).length).toBeGreaterThan(0);
    });

  it("guests see the ways in at once", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    mockHold = true;
    await mount();
    expect(screen.getAllByText(ADMISSION).length).toBeGreaterThan(0);
  });
});
