import React from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { render, screen, fireEvent, waitFor, act, within } from "@testing-library/react-native";
import { ThemeProvider } from "../src/theme";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }), useFocusEffect: (run: () => void) => require("react").useEffect(run, [run]) }));
jest.mock("@/lib/adminData", () => ({ adminData: { getMyOrganization: async () => ({ status: "real", data: null }) } }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true }) }));
// The real barrel pulls in large data-backed components; Home only needs this one.
jest.mock("../src/components/careerIntelligence", () => ({
  DataStateView: ({ state, children }: any) => (state.data ? children(state.data) : null),
}));
jest.mock("../src/components/brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));
jest.mock("../src/components/animations/StaggerReveal", () => {
  const { View } = require("react-native");
  return { StaggerReveal: ({ children }: any) => <View>{children}</View> };
});

jest.mock("../src/components/home/GraduateProfileEditor", () => {
  const { View, Text, TouchableOpacity } = require("react-native");
  return {
    GraduateProfileEditor: (p: any) => (
      <View testID="graduate-editor">
        <Text testID="editor-saved">{p.saved.programmeName}</Text>
        <TouchableOpacity testID="editor-cancel" onPress={p.onCancel} />
        <TouchableOpacity testID="editor-save" onPress={() => p.onSaved({ ...p.saved, programmeName: "Law", schoolName: "UI" })} />
      </View>
    ),
  };
});

let mockRequests: () => Promise<unknown[]> = async () => [];
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: { listConsentRequests: () => mockRequests() } }));
let mockUser: any = { id: "u1", username: "Ada Obi", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));

let mockStarting: any = null;
jest.mock("../src/lib/startingPoint", () => ({ getStartingPoint: jest.fn(() => Promise.resolve(mockStarting)) }));
jest.mock("../src/lib/onboardingDraft", () => ({ getOnboardingDraft: jest.fn(() => Promise.resolve(null)), checkedWriteHeaders: async () => undefined }));

let mockSavedItems: any[] = [];
let mockGuidance: any = { status: "real", data: null };
let mockDomains: any = { status: "real", data: { jambName: "Sociology", domains: [] } };
const mockGetDomains = jest.fn((_id: string) => Promise.resolve(mockDomains));
const mockMatch = jest.fn((..._args: unknown[]): Promise<any> => Promise.resolve({ status: "real", data: [] }));
jest.mock("../src/lib/careerData", () => ({
  careerData: {
    getJambProgrammeDomains: (id: string) => mockGetDomains(id),
    getProgrammesBySubjects: (...args: unknown[]) => mockMatch(...args),
    getSavedItems: jest.fn(() => Promise.resolve({ status: "real", data: mockSavedItems })),
    getGuidancePath: jest.fn(() => Promise.resolve(mockGuidance)),
  },
}));

import CareerHomeScreen from "../src/screens/CareerHomeScreen";
import { careerData } from "../src/lib/careerData";
import { getStartingPoint } from "../src/lib/startingPoint";
import { forgetThisVisit } from "../src/lib/homeVisit";

const renderHome = () =>
  render(
    <ThemeProvider>
      <CareerHomeScreen />
    </ThemeProvider>,
  );

beforeEach(() => {
  mockPush.mockClear();
  mockUser = { id: "u1", username: "Ada Obi", auth_provider: "email" };
  mockGuidance = { status: "real", data: null };
  mockDomains = { status: "real", data: { jambName: "Sociology", domains: [] } };
  mockGetDomains.mockClear();
});

it("shows icons, not words, beside saved items", async () => {
  mockStarting = null;
  mockSavedItems = [
    { id: "a", entityType: "domain", entityId: "D001", label: "Software" },
    { id: "b", entityType: "role", entityId: "D001|dev", label: "Developer" },
  ];
  renderHome();
  await screen.findByText("Software");
  expect(screen.queryByText("Map")).toBeNull();
  expect(screen.getAllByText("Job")).toHaveLength(1); // the type line only
  mockSavedItems = [];
});

it("lists a saved programme, and every other saved kind, instead of saying nothing is saved", async () => {
  mockStarting = null;
  mockSavedItems = [
    { id: "p", entityType: "programme", entityId: "p1", label: "Computer Science" },
    { id: "d", entityType: "domain", entityId: "D001", label: "Software" },
    { id: "o", entityType: "opportunity", entityId: "o1", label: "Trainee scheme" },
  ];
  renderHome();
  fireEvent.press(await screen.findByText("Computer Science"));
  expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/programme/p1");
  expect(screen.getByText("Programme")).toBeTruthy();
  fireEvent.press(screen.getByText("Software"));
  expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/domain/D001?focus=guidance");
  fireEvent.press(screen.getByText("Trainee scheme"));
  expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/myworld");
  mockSavedItems = [];
});

it("shows saved items while saved guidance hangs, and the account's list when it comes later", async () => {
  mockStarting = null;
  (careerData.getGuidancePath as jest.Mock).mockReturnValueOnce(new Promise(() => undefined));
  let late: (state: unknown) => void = () => undefined;
  const list = (label: string) => ({ status: "real", data: [{ id: label, entityType: "domain", entityId: "D001", label }] });
  (careerData.getSavedItems as jest.Mock).mockImplementationOnce(({ onLate }) => { late = onLate; return Promise.resolve(list("Software")); });
  renderHome();
  await screen.findByText("Software");
  await act(async () => late(list("Banking")));
  expect(screen.getByText("Banking")).toBeTruthy();
  expect(screen.queryByText("Software")).toBeNull();
});

it.each(["institution_admin", "educator"])("offers a %s the way back, never the student setup", async (account_type) => {
  // Left behind by a setup that the server then refused.
  mockStarting = { userType: "graduate", programmeName: "Law" };
  mockUser = { id: "u1", username: "Bola", auth_provider: "email", account_type };
  const look = jest.fn(async () => []);
  mockRequests = look;
  renderHome();
  await screen.findByText("Back to my workspace");
  await act(async () => undefined);
  mockRequests = async () => [];
  expect(look).not.toHaveBeenCalled(); // a permission request is a learner's
  expect(screen.queryByText("Start onboarding")).toBeNull();
  expect(screen.queryByText("Your starting point")).toBeNull();
  expect(screen.queryByTestId("graduate-home")).toBeNull();
  expect(screen.getByText("Look around")).toBeTruthy();
});

describe("greeting", () => {
  beforeEach(async () => {
    mockStarting = { userType: "jamb" };
    await AsyncStorage.clear();
    forgetThisVisit();
  });
  const settled = async () => { await screen.findByTestId("stage-home"); await act(async () => undefined); };

  it("says Welcome on the first visit, also when Home is opened again in it, and Welcome back on the next", async () => {
    for (let i = 0; i < 2; i += 1) {
      const view = renderHome();
      await settled();
      expect(screen.getByText("Welcome,")).toBeTruthy();
      expect(screen.queryByText(/Welcome back/)).toBeNull();
      view.unmount();
    }
    forgetThisVisit(); // the app was closed and opened
    renderHome();
    expect(await screen.findByText("Welcome back,")).toBeTruthy();
  });

  it("does not tell the next person on this device that they are back", async () => {
    renderHome().unmount();
    await act(async () => undefined);
    forgetThisVisit();
    const view = renderHome();
    await screen.findByText("Welcome back,");
    mockUser = { id: "u2", username: "Bola", auth_provider: "email" };
    view.rerender(<ThemeProvider><CareerHomeScreen /></ThemeProvider>);
    expect(screen.queryByText("Welcome back,")).toBeNull();
    await settled();
    expect(screen.getByText("Bola")).toBeTruthy();
    expect(screen.getByText("Welcome,")).toBeTruthy();
  });
});

describe("a school's permission request", () => {
  const asked = { id: "r1", schoolId: "s1", schoolName: "Hill College", scope: "progress", status: "pending" };
  afterEach(() => { mockRequests = async () => []; });

  it.each([
    [{ userType: "js1" }], [{ userType: "senior_secondary", ssClass: "ss1" }], [{ userType: "jamb" }],
    [{ userType: "student" }], [{ userType: "graduate", programmeName: "Law" }], [{ userType: "professional" }], [null],
  ])("is on Home for %j, with the way to My School and no answer buttons", async (starting) => {
    mockStarting = starting;
    mockRequests = async () => [asked];
    renderHome();
    const notice = within(await screen.findByTestId("school-request-notice"));
    expect(notice.getByText("Hill College has sent you a permission request.")).toBeTruthy();
    expect(notice.getAllByRole("button")).toHaveLength(1);
    fireEvent.press(notice.getByText("Open My School"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/settings/my-school");
  });

  it("is not looked up for a guest", async () => {
    mockStarting = null;
    mockUser = { id: "g1", username: "Guest", auth_provider: "guest" };
    const look = jest.fn(async () => [asked]);
    mockRequests = look;
    renderHome();
    await screen.findByText("Welcome to");
    expect(look).not.toHaveBeenCalled();
    expect(screen.queryByTestId("school-request-notice")).toBeNull();
  });
});

it("does not greet a guest by the code the server gave them", async () => {
  mockStarting = null;
  mockUser = { id: "g1", username: "Guest_46ac3845", auth_provider: "guest" };
  renderHome();
  expect(await screen.findByText("Welcome to")).toBeTruthy();
  expect(screen.queryByText(/Guest_/)).toBeNull();
});

describe("CareerHomeScreen stage-aware Home", () => {
  it("SS1 shows two routes, the stage label and a data-backed reason", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1", olevelSubjects: ["Biology", "Chemistry"] };
    renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.getByText("My learning stage")).toBeTruthy();
    expect(screen.getByTestId("stage-label").props.children).toBe("SS1");
    expect(screen.getByTestId("home-route-subjects")).toBeTruthy();
    expect(screen.getByTestId("home-route-programme_in_mind")).toBeTruthy();
    expect(screen.queryByTestId("home-route-not_sure")).toBeNull();
    expect(screen.getByText("Because you selected Biology and Chemistry")).toBeTruthy();
    fireEvent.press(screen.getByTestId("home-route-programme_in_mind"));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/admission?mode=programme&entry=programme_search"));
    fireEvent.press(screen.getByTestId("stage-edit"));
    expect(mockPush).toHaveBeenCalledWith("/(auth)/onboarding?restart=1");
  });

  it("UTME shows three parallel routes and no percentages", async () => {
    mockStarting = { userType: "jamb" };
    renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.getByTestId("stage-label").props.children).toBe("UTME applicant");
    ["know_both", "know_programme", "not_sure"].forEach((k) => expect(screen.getByTestId(`home-route-${k}`)).toBeTruthy());
    expect(screen.queryByText(/Because you selected/)).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    fireEvent.press(screen.getByTestId("home-route-not_sure"));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("mode=subjects&entry=subject_match&user_type=jamb&exam_type=combined"));
  });

  it("Undergraduate shows university and programme without faculty or year", async () => {
    mockStarting = {
      userType: "student", schoolName: "UNILAG", programmeName: "Sociology", intendedProgrammeId: "p1",
      discipline: "Social Sciences", yearOfStudy: "3",
    };
    renderHome();
    await screen.findByTestId("home-programme");
    expect(screen.getByTestId("home-programme").props.children).toBe("UNILAG · Sociology");
    expect(screen.queryByText(/Social Sciences/)).toBeNull();
    expect(screen.queryByText(/year/i)).toBeNull();
    fireEvent.press(screen.getByTestId("home-open-programme"));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/(tabs)/explore/programme/p1"));
  });

  it("Undergraduate shows where the programme can take them, grouped from the stored link types", async () => {
    mockStarting = { userType: "student", schoolName: "UNILAG", programmeName: "Sociology", intendedJambProgrammeId: "J1" };
    mockDomains = {
      status: "real",
      data: {
        jambName: "Sociology",
        domains: [
          { domainId: "d3", domainName: "Public Policy", matchType: "adjacent" },
          { domainId: "d1", domainName: "Research", matchType: "direct" },
          { domainId: "d2", domainName: "Data", matchType: "functional" },
        ],
      },
    };
    renderHome();
    expect(await screen.findByText("Where can Sociology take you?")).toBeTruthy();
    expect(mockGetDomains).toHaveBeenCalledWith("J1");
    expect(screen.getByTestId("home-connections-direct")).toBeTruthy();
    expect(screen.getByTestId("home-connections-functional")).toBeTruthy();
    expect(screen.getByTestId("home-connections-adjacent")).toBeTruthy();
    expect(screen.getByText("Directly connected to your programme · 1")).toBeTruthy();
    expect(screen.getByText(/Choose a field to see what people do/)).toBeTruthy();
    fireEvent.press(screen.getByTestId("home-domain-d2"));
    expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/\/domain\/d2\?.*match_type=functional/));
  });

  it("Undergraduate hides the block without a JAMB programme id, and when no links come back", async () => {
    mockStarting = { userType: "student", schoolName: "UNILAG", programmeName: "Sociology", intendedProgrammeId: "ccmas-1" };
    const { unmount } = renderHome();
    await screen.findByTestId("home-programme");
    expect(mockGetDomains).not.toHaveBeenCalled();
    expect(screen.queryByTestId("home-connections")).toBeNull();
    unmount();

    mockStarting = { userType: "student", programmeName: "Sociology", intendedJambProgrammeId: "J1" };
    mockDomains = { status: "real", data: { jambName: "Sociology", domains: [] } };
    renderHome();
    await screen.findByTestId("home-programme");
    await waitFor(() => expect(mockGetDomains).toHaveBeenCalledWith("J1"));
    expect(screen.queryByTestId("home-connections")).toBeNull();
  });

  it("Undergraduate hides the block when the links are unavailable", async () => {
    mockStarting = { userType: "student", programmeName: "Sociology", intendedJambProgrammeId: "J1" };
    mockDomains = { status: "coming_soon", data: null };
    renderHome();
    await screen.findByTestId("home-programme");
    await waitFor(() => expect(mockGetDomains).toHaveBeenCalled());
    expect(screen.queryByTestId("home-connections")).toBeNull();
    expect(screen.queryByText("Where can Sociology take you?")).toBeNull();
  });

  it.each([
    ["ss1", { userType: "senior_secondary", ssClass: "ss1" }],
    ["ss3", { userType: "ss3_secondary", ssClass: "ss3" }],
    ["jamb", { userType: "jamb" }],
    ["undergraduate", { userType: "student", programmeName: "Sociology" }],
    ["graduate", { userType: "graduate", programmeName: "Law" }],
    ["professional", { userType: "professional" }],
  ])("%s: Home does not repeat the menu, and says nothing about saved items when there are none", async (_who, starting) => {
    mockStarting = starting;
    renderHome();
    await screen.findByText(/^Welcome/);
    await act(async () => undefined);
    for (const text of ["Explore next", "Opportunities", "My World", "In My World", "Profile"]) expect(screen.queryByText(text)).toBeNull();
  });

  it("a guest is offered only what opens without an account", async () => {
    mockStarting = null;
    mockUser = { id: "g1", username: "Guest", auth_provider: "guest" };
    renderHome();
    const grid = within(await screen.findByTestId("look-around"));
    expect(grid.getAllByRole("button")).toHaveLength(3);
    grid.getAllByRole("button").forEach((button) => fireEvent.press(button));
    expect(mockPush).not.toHaveBeenCalledWith("/(auth)/signup");
  });

  it("Home copy no longer mentions portfolio", async () => {
    mockStarting = { userType: "jamb" };
    renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.queryByText(/portfolio/i)).toBeNull();
  });

  it("shows Continue where you left off only when a real saved state exists", async () => {
    mockStarting = { userType: "jamb" };
    const { unmount } = renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.queryByText("Continue where you left off")).toBeNull();
    unmount();
    mockGuidance = { status: "real", data: { path: { resume: { status: "in_progress" }, subjects: { utme: ["Physics"] } } } };
    renderHome();
    expect(await screen.findByText("Continue where you left off")).toBeTruthy();
  });

  it("keeps today's Home for users without a recognised stage", async () => {
    mockStarting = { userType: "professional", currentField: "Finance" };
    renderHome();
    await screen.findByText("Your starting point");
    expect(screen.queryByTestId("stage-home")).toBeNull();
    expect(screen.queryByTestId("graduate-home")).toBeNull();
  });

  describe("graduate Home (its own user type)", () => {
    const GRAD = { userType: "graduate", schoolName: "UNILAG", programmeName: "Sociology", intendedJambProgrammeId: "J1" };

    it("is separate from the undergraduate stage Home and keeps programme and skills routes apart", async () => {
      mockStarting = GRAD;
      renderHome();
      await screen.findByTestId("graduate-home");
      expect(screen.queryByTestId("stage-home")).toBeNull();
      expect(screen.queryByText("My learning stage")).toBeNull();
      expect(screen.getByTestId("graduate-programme-name").props.children).toBe("UNILAG · Sociology");
      expect(screen.getByTestId("graduate-skills-matcher")).toBeTruthy();
      fireEvent.press(screen.getByTestId("graduate-skills-matcher"));
      expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/skills-matcher");
      // One control: a real Edit that opens the prefilled editor in place.
      expect(screen.queryByTestId("graduate-start-over")).toBeNull();
      expect(screen.queryByText(/start over/i)).toBeNull();
      mockPush.mockClear();
      fireEvent.press(screen.getByTestId("graduate-edit"));
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.getByTestId("graduate-editor")).toBeTruthy();
      expect(screen.getByTestId("editor-saved").props.children).toBe("Sociology");
    });

    it("Cancel closes the editor and keeps the saved programme; Save shows the new one", async () => {
      mockStarting = GRAD;
      renderHome();
      await screen.findByTestId("graduate-home");
      fireEvent.press(screen.getByTestId("graduate-edit"));
      fireEvent.press(screen.getByTestId("editor-cancel"));
      expect(screen.queryByTestId("graduate-editor")).toBeNull();
      expect(screen.getByTestId("graduate-programme-name").props.children).toBe("UNILAG · Sociology");
      fireEvent.press(screen.getByTestId("graduate-edit"));
      fireEvent.press(screen.getByTestId("editor-save"));
      expect(screen.queryByTestId("graduate-editor")).toBeNull();
      expect(screen.getByTestId("graduate-programme-name").props.children).toBe("UI · Law");
    });

    it("shows the programme's stored links as Direct / Functional / Adjacent and opens a domain in graduate context", async () => {
      mockStarting = GRAD;
      mockDomains = {
        status: "real",
        data: { jambName: "Sociology", domains: [
          { domainId: "d1", domainName: "Research", matchType: "direct" },
          { domainId: "d3", domainName: "Public Policy", matchType: "adjacent" },
        ] },
      };
      renderHome();
      await screen.findByTestId("graduate-connections");
      expect(mockGetDomains).toHaveBeenCalledWith("J1");
      expect(screen.getByTestId("home-connections-direct")).toBeTruthy();
      expect(screen.queryByTestId("home-connections-functional")).toBeNull();
      expect(screen.getByTestId("graduate-relationship-note")).toBeTruthy();
      fireEvent.press(screen.getByTestId("home-domain-d3"));
      const href = mockPush.mock.calls.at(-1)[0] as string;
      expect(href).toMatch(/\/domain\/d3\?/);
      expect(href).toContain("user_type=graduate");
      expect(href).toContain("match_type=adjacent");
    });

    it("graduate programme link is not an undergraduate journey", async () => {
      mockStarting = { ...GRAD, intendedProgrammeId: "p1" };
      renderHome();
      await screen.findByTestId("graduate-open-programme");
      fireEvent.press(screen.getByTestId("graduate-open-programme"));
      const href = mockPush.mock.calls.at(-1)[0] as string;
      expect(href).toContain("/(tabs)/explore/programme/");
      expect(href).toContain("user_type=graduate");
      expect(href).not.toContain("undergraduate_career");
      expect(href).not.toContain("resume=university_context");
    });

    it("does not carry a university into the graduate's programme link", async () => {
      mockStarting = { ...GRAD, preferredSchoolId: "U9" };
      renderHome();
      await screen.findByTestId("graduate-open-programme");
      fireEvent.press(screen.getByTestId("graduate-open-programme"));
      const href = mockPush.mock.calls.at(-1)[0] as string;
      expect(href).toContain("/(tabs)/explore/programme/");
      expect(href).not.toContain("school_id");
    });

    it("does not guess links for a programme saved by name only", async () => {
      mockStarting = { userType: "graduate", programmeName: "Law" };
      renderHome();
      await screen.findByTestId("graduate-programme-note");
      expect(screen.getByTestId("graduate-programme-note").props.children).toMatch(/added by name only/);
      expect(mockGetDomains).not.toHaveBeenCalled();
      expect(screen.queryByTestId("graduate-connections")).toBeNull();
    });

    it("says so when the links cannot be loaded and keeps the skills route", async () => {
      mockStarting = GRAD;
      mockDomains = { status: "coming_soon", data: null };
      renderHome();
      await waitFor(() => expect(screen.getByTestId("graduate-programme-note").props.children).toMatch(/could not be loaded/));
      expect(screen.queryByTestId("graduate-connections")).toBeNull();
      expect(screen.getByTestId("graduate-skills-matcher")).toBeTruthy();
    });

    it("with nothing saved still offers both entries and invents no programme", async () => {
      mockStarting = { userType: "graduate" };
      renderHome();
      await screen.findByTestId("graduate-programme-note");
      expect(screen.getByTestId("graduate-programme-note").props.children).toMatch(/Add it to see the fields/);
      expect(screen.queryByTestId("graduate-programme-name")).toBeNull();
      expect(screen.getByTestId("graduate-skills-matcher")).toBeTruthy();
    });

    it("never borrows another journey's saved programme for the graduate's link or connections", async () => {
      mockStarting = { userType: "graduate", schoolName: "UNILAG", programmeName: "Law" };
      mockGuidance = {
        status: "real",
        data: {
          path: {
            academicContext: { userType: "jamb" },
            programme: { id: "pA", jambProgrammeId: "JA", name: "Medicine" },
            university: { id: "uA", name: "Other University" },
          },
        },
      };
      renderHome();
      await screen.findByTestId("graduate-programme-note");
      expect(screen.getByTestId("graduate-programme-note").props.children).toMatch(/added by name only/);
      expect(mockGetDomains).not.toHaveBeenCalled();
      expect(screen.queryByTestId("graduate-open-programme")).toBeNull();
      expect(screen.queryByText(/Medicine/)).toBeNull();
    });

    it("omits saved guidance from another journey, and shows it only when it was saved as a graduate", async () => {
      mockStarting = GRAD;
      mockGuidance = {
        status: "real",
        data: {
          path: {
            academicContext: { userType: "jamb" },
            subjects: { olevel: ["Biology"], utme: ["Physics"] },
            programmes: [{ name: "Medicine" }],
          },
        },
      };
      const first = renderHome();
      await screen.findByTestId("graduate-home");
      await waitFor(() => expect(mockGetDomains).toHaveBeenCalled());
      expect(screen.queryByText("Your saved guidance")).toBeNull();
      expect(screen.queryByText(/Subjects:/)).toBeNull();
      expect(screen.queryByText(/Medicine/)).toBeNull();
      first.unmount();

      mockGuidance = {
        status: "real",
        data: { path: { academicContext: { userType: "graduate" }, programmes: [{ name: "Sociology" }] } },
      };
      renderHome();
      expect(await screen.findByText("Your saved guidance")).toBeTruthy();
      expect(screen.getByText(/Programme: Sociology/)).toBeTruthy();
    });

    it("offers a real retry after the links fail to load", async () => {
      mockStarting = GRAD;
      mockDomains = { status: "coming_soon", data: null };
      renderHome();
      const retry = await screen.findByTestId("graduate-retry-connections");
      expect(screen.getByTestId("graduate-programme-note").props.children).not.toMatch(/try again in a moment/i);
      mockDomains = {
        status: "real",
        data: { jambName: "Sociology", domains: [{ domainId: "d1", domainName: "Research", matchType: "direct" }] },
      };
      fireEvent.press(retry);
      await screen.findByTestId("graduate-connections");
      expect(mockGetDomains).toHaveBeenCalledTimes(2);
      expect(mockGetDomains).toHaveBeenLastCalledWith("J1");
      expect(screen.queryByTestId("graduate-retry-connections")).toBeNull();
    });

    it("ignores a late answer for a programme id that is no longer the current one", async () => {
      let resolveStale: (v: unknown) => void = () => undefined;
      const stale = new Promise((r) => { resolveStale = r; });
      mockGetDomains.mockImplementation((id: string) => (id === "J1" ? (stale as Promise<any>) : Promise.resolve(mockDomains)));
      try {
        mockStarting = GRAD;
        const view = renderHome();
        await screen.findByTestId("graduate-home");
        await waitFor(() => expect(mockGetDomains).toHaveBeenCalledWith("J1"));

        // The signed-in user changes while J1 is still in flight.
        mockUser = { id: "u2", username: "Bo", auth_provider: "email" };
        mockStarting = { ...GRAD, intendedJambProgrammeId: "J2" };
        mockDomains = {
          status: "real",
          data: { jambName: "Law", domains: [{ domainId: "dNew", domainName: "Current Domain", matchType: "direct" }] },
        };
        view.rerender(<ThemeProvider><CareerHomeScreen /></ThemeProvider>);
        await screen.findByText("Current Domain");

        await act(async () => {
          resolveStale({
            status: "real",
            data: { jambName: "Sociology", domains: [{ domainId: "dOld", domainName: "Stale Domain", matchType: "direct" }] },
          });
        });
        expect(screen.queryByText("Stale Field")).toBeNull();
        expect(screen.getByText("Current Domain")).toBeTruthy();
      } finally {
        mockGetDomains.mockImplementation((_id: string) => Promise.resolve(mockDomains));
      }
    });

    it("falls back to the ordinary Home, with no graduate content, when the starting point cannot be read", async () => {
      (getStartingPoint as jest.Mock).mockRejectedValueOnce(new Error("offline"));
      mockStarting = GRAD;
      renderHome();
      await screen.findByText("Your starting point");
      expect(screen.queryByTestId("graduate-home")).toBeNull();
      expect(mockGetDomains).not.toHaveBeenCalled();
    });

    it("guests never get the graduate Home", async () => {
      mockUser = { id: "g", username: "Guest", auth_provider: "guest" };
      mockStarting = GRAD;
      renderHome();
      await waitFor(() => expect(screen.getByText("Build your starting point")).toBeTruthy());
      expect(screen.queryByTestId("graduate-home")).toBeNull();
    });
  });

  it("keeps today's Home for guests", async () => {
    mockUser = { id: "g", username: "Guest", auth_provider: "guest" };
    mockStarting = { userType: "jamb" };
    renderHome();
    await waitFor(() => expect(screen.getByText("Build your starting point")).toBeTruthy());
    expect(screen.queryByTestId("stage-home")).toBeNull();
  });

  describe("reduced-guidance subject notice", () => {
    const NONE_BODY = "Programme and university requirements are still available. Add your subjects to see possible matches.";

    it("SS1 with no subjects shows the notice, and Add subjects opens the matcher in subject mode", async () => {
      mockStarting = { userType: "senior_secondary", ssClass: "ss1", stream: "art" };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.getByText("No subjects added yet")).toBeTruthy();
      expect(screen.getByText(NONE_BODY)).toBeTruthy();
      fireEvent.press(screen.getByTestId("home-subject-notice-action"));
      expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("/admission?mode=subjects&entry=subject_match&user_type=senior_secondary&class_name=ss1&stream=art&exam_type=olevel"));
    });

    it("only the automatically added English and Mathematics still reads as no subjects added, and is not called a choice", async () => {
      mockStarting = { userType: "senior_secondary", ssClass: "ss2", olevelSubjects: ["English Language", "Mathematics"] };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.getByText("No subjects added yet")).toBeTruthy();
      expect(screen.queryByText(/you chose/i)).toBeNull();
      // The route card does not claim the student selected the automatically added subjects.
      expect(screen.queryByText(/Because you selected/)).toBeNull();
    });

    it("a partial list is not enough to match; the matcher is opened without the lists in the URL", async () => {
      mockStarting = { userType: "jamb", ssDoor: "unsure", olevelSubjects: ["English Language", "Mathematics", "Biology"], jambSubjects: ["Use of English"] };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.getByText("Not enough subjects to match yet")).toBeTruthy();
      expect(screen.getByText(/3 O-level subjects \(5 needed\) and 1 UTME subject \(4 needed\)/)).toBeTruthy();
      fireEvent.press(screen.getByTestId("home-subject-notice-action"));
      expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/admission?mode=subjects&entry=subject_match&user_type=jamb&exam_type=combined");
    });

    it("enough subjects hide the notice and keep a way to change them", async () => {
      mockStarting = {
        userType: "ss3_secondary",
        ssDoor: "unsure",
        olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
        jambSubjects: ["Use of English", "Biology", "Chemistry", "Physics"],
      };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.queryByTestId("home-subject-notice")).toBeNull();
      expect(screen.queryByText("No subjects added yet")).toBeNull();
      fireEvent.press(screen.getByTestId("home-edit-subjects"));
      expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("mode=subjects&entry=subject_match&user_type=ss3_secondary&exam_type=combined"));
    });

    const ready = {
      userType: "senior_secondary", ssClass: "ss2", stream: "science",
      olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
    };
    const programme = (n: number) => ({ id: `p${n}`, jambProgrammeId: `p${n}`, jambName: `Programme ${n}`, matchBasis: "olevel", matchedSubjectCount: 5, matchedSubjects: ["Biology"] });

    it("SS2 sees the programmes that fit the saved subjects at once, and opens one or all of them", async () => {
      mockStarting = ready;
      mockMatch.mockResolvedValueOnce({ status: "real", data: [7, 3, 1, 6, 2, 5, 4].map(programme) });
      renderHome();
      await screen.findByText("Programme 1");
      expect(mockMatch).toHaveBeenLastCalledWith(ready.olevelSubjects, undefined, { examType: "olevel", olevelSubjects: ready.olevelSubjects });
      expect(screen.queryByText("Programme 6")).toBeNull();
      expect(screen.getByText("A match is not an admission. The university decides who gets in.")).toBeTruthy();
      expect(screen.queryByTestId("home-route-subjects")).toBeNull();
      expect(screen.getByTestId("home-route-programme_in_mind")).toBeTruthy();
      fireEvent.press(screen.getByText("Programme 1"));
      expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/\/programme\/p1\?.*olevel_subjects=/));
      fireEvent.press(screen.getByText("See all 7 programmes"));
      expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/mode=subjects&entry=subject_match&user_type=senior_secondary&class_name=ss2&stream=science&exam_type=olevel&results=1/));
    });

    it("says so when the subjects could not be checked, and checks them again", async () => {
      mockStarting = ready;
      mockMatch.mockRejectedValueOnce(new Error("offline"));
      renderHome();
      await screen.findByText("We could not check your subjects. They are still saved.");
      mockMatch.mockResolvedValueOnce({ status: "real", data: [programme(1)] });
      fireEvent.press(screen.getByText("Try again"));
      await screen.findByText("Programme 1");
    });

    it("offers a search when nothing fits", async () => {
      mockStarting = ready;
      renderHome();
      await screen.findByText(/No programme we have accepts exactly these subjects/);
      fireEvent.press(screen.getByText("Search for a programme"));
      expect(mockPush).toHaveBeenLastCalledWith(expect.stringContaining("mode=programme&entry=programme_search"));
    });

    it("undergraduates never see the notice", async () => {
      mockStarting = { userType: "student", schoolName: "UNILAG", programmeName: "Sociology", intendedProgrammeId: "p1" };
      renderHome();
      await screen.findByTestId("home-programme");
      expect(screen.queryByTestId("home-subject-notice")).toBeNull();
      expect(screen.queryByTestId("home-edit-subjects")).toBeNull();
    });

    it("students who chose a programme door were never asked for subjects: no notice and no edit link", async () => {
      mockStarting = { userType: "jamb", ssDoor: "know_what", intendedJambProgrammeId: "J1", intendedProgramme: "Law" };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.queryByTestId("home-subject-notice")).toBeNull();
      expect(screen.queryByText("No subjects added yet")).toBeNull();
      expect(screen.queryByTestId("home-edit-subjects")).toBeNull();
    });

    it("the Home reason lists only subjects beyond the automatic ones", async () => {
      mockStarting = { userType: "senior_secondary", ssClass: "ss1", olevelSubjects: ["English Language", "Mathematics", "Biology"] };
      renderHome();
      await screen.findByTestId("stage-home");
      expect(screen.getByText("Because you selected Biology")).toBeTruthy();
    });
  });
});
