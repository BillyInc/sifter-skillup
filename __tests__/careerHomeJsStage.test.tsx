import React from "react";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";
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

let mockRequests: () => Promise<unknown[]> = async () => [];
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: { listConsentRequests: () => mockRequests() } }));
let mockUser: any = { id: "u1", username: "Ada Obi", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));

let mockStarting: any = null;
let mockHoldStarting: ((v: any) => void) | null = null;
let mockHold = false;
jest.mock("../src/lib/startingPoint", () => ({
  getStartingPoint: jest.fn(() =>
    mockHold ? new Promise((r) => { mockHoldStarting = r; }) : Promise.resolve(mockStarting)),
}));
let mockDraft: any = null;
jest.mock("../src/lib/onboardingDraft", () => ({ getOnboardingDraft: jest.fn(() => Promise.resolve(mockDraft)) }));

let mockGuidance: any = { status: "real", data: null };
let mockDomains: any = { status: "real", data: { jambName: "Sociology", domains: [] } };
const mockGetDomains = jest.fn((_id: string) => Promise.resolve(mockDomains));
jest.mock("../src/lib/careerData", () => ({
  careerData: {
    getJambProgrammeDomains: (id: string) => mockGetDomains(id),
    getSavedItems: jest.fn(() => Promise.resolve({ status: "real", data: [] })),
    getGuidancePath: jest.fn(() => Promise.resolve(mockGuidance)),
  },
}));

import CareerHomeScreen from "../src/screens/CareerHomeScreen";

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
  mockDraft = null;
  mockHold = false;
  mockHoldStarting = null;
});

const CARD_ID = "before-you-choose-home-card";

describe("Home Before You Choose gate", () => {
  it.each(["js1", "js2", "js3"])("%s: shows the card and no admission-first prompt, even with a programme and school on file", async (ssClass) => {
    mockStarting = {
      userType: "senior_secondary", ssClass, intendedProgramme: "Sociology", intendedProgrammeId: "p1", preferredSchoolId: "s1",
      olevelSubjects: ["Biology"],
    };
    renderHome();
    expect(await screen.findByTestId(CARD_ID)).toBeTruthy();
    expect(screen.queryByTestId("stage-home")).toBeNull();
    expect(screen.queryByText("Choose university")).toBeNull();
    expect(screen.queryByText("Continue", { exact: true })).toBeNull();
    // The generic starting-point action must not route to admission or a programme page.
    fireEvent.press(await screen.findByText("Explore career intelligence"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore");
    expect(mockPush).not.toHaveBeenCalledWith(expect.stringContaining("/admission"));
    expect(mockPush).not.toHaveBeenCalledWith(expect.stringContaining("/programme/"));
  });

  it.each(["ss1", "ss2", "ss3"])("%s: no Before You Choose card", async (ssClass) => {
    mockStarting = { userType: "senior_secondary", ssClass };
    renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
  });

  it("graduate and guest: no card", async () => {
    mockStarting = { userType: "graduate", ssClass: "js1" };
    const first = renderHome();
    await screen.findByText("Your starting point");
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
    first.unmount();
    mockUser = { id: "g", username: "Guest", auth_provider: "guest" };
    mockStarting = { userType: "senior_secondary", ssClass: "js1" };
    renderHome();
    await screen.findByText("Build your starting point");
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
  });

  it("an unsaved onboarding draft never decides the stage", async () => {
    mockHold = true;
    mockDraft = { choice: "student", studentProfile: { userType: "senior_secondary", ssClass: "js1" } };
    renderHome();
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
    await act(async () => { mockHoldStarting?.(null); await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
  });

  it.each(["js1", "js2", "js3"])("%s: Explore next offers fields and roles and the Skills Matcher, nothing about admission or applying", async (ssClass) => {
    mockStarting = { userType: "senior_secondary", ssClass };
    renderHome();
    await screen.findByTestId(CARD_ID);
    expect(screen.queryByText("Opportunities")).toBeNull();
    expect(screen.queryByText("Explore programmes")).toBeNull();
    expect(screen.queryByText("Profile")).toBeNull();
    expect(screen.getByText("Explore next")).toBeTruthy();
    fireEvent.press(screen.getByText("Fields and roles"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/domains");
    fireEvent.press(screen.getByText("Skills Matcher"));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore/skills-matcher");
    expect(mockPush).not.toHaveBeenCalledWith(expect.stringMatching(/admission|programme/));
  });

  it("ss1 keeps the Explore programmes tile (only JS drops it)", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "ss1" };
    renderHome();
    await screen.findByTestId("stage-home");
    expect(screen.getByText("Explore programmes")).toBeTruthy();
  });

  it("a failed profile fetch for the next user does not keep the previous user's JS card", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "js1" };
    const view = renderHome();
    await screen.findByTestId(CARD_ID);
    const { getStartingPoint } = require("../src/lib/startingPoint");
    (getStartingPoint as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error("offline")));
    mockUser = { id: "u2", username: "Bola", auth_provider: "email" };
    view.rerender(<ThemeProvider><CareerHomeScreen /></ThemeProvider>);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(screen.queryByTestId(CARD_ID)).toBeNull();
  });

  it("js3 goes straight to the stream comparison; js1 and js2 are not asked to compare", async () => {
    mockStarting = { userType: "js3" };
    const js3 = renderHome();
    fireEvent.press(within(await screen.findByTestId(CARD_ID)).getByRole("button", { name: "Compare streams" }));
    expect(mockPush).toHaveBeenLastCalledWith("/(tabs)/explore?before=compare_streams");
    expect(within(screen.getByTestId(CARD_ID)).getByRole("button", { name: "Open Explore" })).toBeTruthy();
    js3.unmount();
    for (const userType of ["js1", "js2"]) {
      mockStarting = { userType };
      const view = renderHome();
      await screen.findByTestId(CARD_ID);
      expect(screen.queryByText("Compare streams")).toBeNull();
      view.unmount();
    }
  });

  it("opens Explore from the card", async () => {
    mockStarting = { userType: "senior_secondary", ssClass: "js2" };
    renderHome();
    await screen.findByTestId(CARD_ID);
    fireEvent.press(within(screen.getByTestId(CARD_ID)).getByRole("button", { name: "Open Explore" }));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore");
  });
});
