import React from "react";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react-native";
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

jest.mock("../src/components/careerIntelligence/SavePlanSheet", () => {
  const { Text } = require("react-native");
  return { SavePlanButton: ({ target }: any) => <Text testID="save-plan">{JSON.stringify(target)}</Text> };
});

let mockUser: any = { id: "u1", username: "Ada Obi", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));

let mockStarting: any = null;
jest.mock("../src/lib/startingPoint", () => ({ getStartingPoint: jest.fn(() => Promise.resolve(mockStarting)) }));
jest.mock("../src/lib/onboardingDraft", () => ({ getOnboardingDraft: jest.fn(() => Promise.resolve(null)) }));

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

import AsyncStorage from "@react-native-async-storage/async-storage";
import { reconcileProfessional, writeProfessional } from "../src/lib/professionalStack";
import CareerHomeScreen from "../src/screens/CareerHomeScreen";
import { getStartingPoint } from "../src/lib/startingPoint";

const renderHome = () =>
  render(
    <ThemeProvider>
      <CareerHomeScreen />
    </ThemeProvider>,
  );

beforeEach(async () => {
  mockPush.mockClear();
  await AsyncStorage.clear();
  mockUser = { id: "u1", username: "Ada Obi", auth_provider: "email" };
  mockGuidance = { status: "real", data: null };
  mockStarting = { userType: "professional" };
});

describe("professional Home (its own user type)", () => {
  it("shows the on-device stack and goal, separate from the student and graduate Homes", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Data analyst", items: ["SQL"] }, professionalGoal: "grow_current_role" });
    renderHome();
    await screen.findByTestId("professional-home");
    expect(screen.queryByTestId("stage-home")).toBeNull();
    expect(screen.queryByTestId("graduate-home")).toBeNull();
    await screen.findByTestId("professional-role");
    expect(screen.getByTestId("professional-role").props.children.join("")).toBe("Current role: Data analyst");
    expect(screen.getByTestId("professional-goal").props.children.join("")).toContain("Grow in my current role");
    // No admission tile for a professional; the other quick actions remain.
    expect(screen.queryByText("Explore programmes")).toBeNull();
    // Home has no one role or field, so a plan started here has no target yet.
    expect(screen.getByTestId("save-plan").props.children).toBe("null");
    expect(mockGetDomains).not.toHaveBeenCalled();
  });

  it("grow: the next step searches Explore roles for the typed role; edit restarts setup", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Data analyst", items: [] }, professionalGoal: "grow_current_role" });
    renderHome();
    await screen.findByTestId("professional-role");
    fireEvent.press(screen.getByTestId("professional-next-action"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore?q=Data+analyst&scope=roles");
    fireEvent.press(screen.getByTestId("professional-skills-matcher"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/skills-matcher");
    fireEvent.press(screen.getByTestId("professional-edit"));
    expect(mockPush).toHaveBeenCalledWith("/(auth)/onboarding?restart=1");
  });

  it("transition: the next step opens the domains list", async () => {
    await writeProfessional("u1", { professionalStack: { items: ["SQL"] }, professionalGoal: "explore_transition" });
    renderHome();
    await screen.findByTestId("professional-items");
    fireEvent.press(screen.getByTestId("professional-next-action"));
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/explore/domains");
  });

  it("nothing on this device: honest empty state, no invented stack", async () => {
    renderHome();
    await screen.findByTestId("professional-empty");
    expect(screen.queryByTestId("professional-role")).toBeNull();
    expect(screen.queryByTestId("professional-items")).toBeNull();
  });

  it("another user's stack is never shown", async () => {
    await writeProfessional("u2", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" });
    renderHome();
    await screen.findByTestId("professional-empty");
    expect(screen.queryByText(/Nurse/)).toBeNull();
  });

  it("omits saved guidance from another journey (programme, subjects) from the professional Home", async () => {
    mockGuidance = {
      status: "real",
      data: { path: { academicContext: { userType: "jamb" }, subjects: { olevel: ["Biology"], utme: ["Physics"] }, programmes: [{ name: "Medicine" }] } },
    };
    renderHome();
    await screen.findByTestId("professional-empty");
    await waitFor(() => expect(mockUser).toBeTruthy());
    expect(screen.queryByText("Your saved guidance")).toBeNull();
    expect(screen.queryByText(/Medicine/)).toBeNull();
  });

  it("a device stack that differs from the account is labelled and can be swapped", async () => {
    await writeProfessional("u1", { professionalStack: { role: "Nurse", items: [] }, professionalGoal: "grow_current_role" });
    await reconcileProfessional("u1", {
      status: "real",
      meta: { accountFields: ["professionalStack", "professionalGoal"] },
      data: { userId: "u1", userType: "professional", professionalStack: { role: "Welder", items: [] }, professionalGoal: "explore_transition" },
    });
    renderHome();
    await screen.findByText(/Your account has a different version\. This stack and goal are on this device only/);
    expect(screen.getByTestId("professional-role").props.children.join("")).toBe("Current role: Nurse");
    fireEvent.press(screen.getByTestId("professional-use-account"));
    await screen.findByText(/are saved to your account/);
    expect(screen.getByTestId("professional-role").props.children.join("")).toBe("Current role: Welder");
    expect(screen.queryByTestId("professional-use-account")).toBeNull();
  });

  it("a guest never gets the professional Home", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    renderHome();
    await waitFor(() => expect(getStartingPoint).toHaveBeenCalled());
    expect(screen.queryByTestId("professional-home")).toBeNull();
  });
});
