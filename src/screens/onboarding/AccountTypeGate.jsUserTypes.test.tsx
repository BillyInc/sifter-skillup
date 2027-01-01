/**
 * JS1 / JS2 / JS3 chooser cards and draft resume, behind featureFlags.jsUserTypes.
 * Draft storage is real (src/lib/onboardingDraft); AsyncStorage and the network
 * are in-memory fakes; the JS setup form is a probe.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import { GROUP_OF } from "@/lib/testing/whoAreYou";
import AccountTypeGate from "./AccountTypeGate";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
// mockServer.get: when set, the draft GET resolves only when the test says so.
const mockServer: { get: Promise<any> | null } = { get: null };
const mockAuth: { id: string | null } = { id: "u1" };
const mockParams: { restart?: string } = {};
jest.mock("@/lib/api", () => ({
  request: jest.fn(async (_path: string, opts?: { method?: string }) =>
    !opts?.method && mockServer.get ? mockServer.get : null,
  ),
  API: { completeOnboarding: jest.fn() },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockAuth.id ? { id: mockAuth.id } : null, refreshUser: jest.fn() }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/screens/admin/EducatorOnboarding", () => () => null);
jest.mock("@/lib/startingPoint", () => ({ saveStartingPoint: jest.fn() }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("@/lib/postAuthRedirect", () => ({ setPendingPostAuthRedirect: jest.fn() }));
jest.mock("@/components/ui", () => ({
  SifterButton: ({ label, onPress, disabled }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      TouchableOpacity,
      { onPress: disabled ? undefined : onPress, accessibilityState: { disabled } },
      R.createElement(Text, null, label),
    );
  },
}));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: ({ title, subtitle, onPress }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      TouchableOpacity,
      { onPress },
      R.createElement(Text, null, title),
      R.createElement(Text, null, subtitle),
    );
  },
}));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: false, learningGameEnabled: false, myWorldLive: false } }));
const setFlag = (on: boolean) => { jest.requireMock("@/lib/featureFlags").featureFlags.jsUserTypes = on; };
jest.mock("@/components/onboarding/JuniorSecondarySetupForm", () => ({
  JuniorSecondarySetupForm: ({ value, onChange }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "form" }, "js"),
      R.createElement(Text, { testID: "profile" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        { testID: "fill", onPress: () => onChange({ interestAreas: ["Drawing"], secondarySchoolName: "Probe JSS" }) },
        R.createElement(Text, null, "fill"),
      ),
    );
  },
}));
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({ SeniorSecondaryExploreSetupForm: () => null }));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: () => null }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({ CurrentStudentSetupForm: () => null }));

const KEY = "@levelup_onboarding_draft_v1:u1";
const JS = [
  { title: "JS1", key: "js1", outlook: "Explore fields and careers without pressure" },
  { title: "JS2", key: "js2", outlook: "Compare fields, programmes and possible subject routes" },
  { title: "JS3", key: "js3", outlook: "Check school-confirmed streams and verified programme requirements" },
] as const;

/** Answers the questions: one press for each. */
const pick = (title: string) => {
  if (GROUP_OF[title] && !screen.queryByText(title)) fireEvent.press(screen.getByText(GROUP_OF[title]));
  fireEvent.press(screen.getByText(title));
};
/** Every answer there is, from both questions. */
const offered = () => {
  const found: string[] = [];
  for (const group of ["Secondary school", "University or graduate"]) {
    fireEvent.press(screen.getByText(group));
    found.push(...Object.keys(GROUP_OF).filter((title) => screen.queryByText(title)));
    if (group === "Secondary school") for (const j of JS) if (screen.queryByText(j.outlook)) found.push(j.outlook);
    fireEvent.press(screen.getByText("Back"));
  }
  return found;
};
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const saved = () => JSON.parse(mockStore.get(KEY) ?? "null");
const shownProfile = () => JSON.parse(screen.getByTestId("profile").props.children);

beforeEach(() => {
  mockStore.clear();
  mockServer.get = null;
  mockAuth.id = "u1";
  delete mockParams.restart;
  setFlag(false);
  (jest.requireMock("@/lib/api").request as jest.Mock).mockClear();
});

describe("flag off (the default)", () => {
  it("shows no JS card and the SS/graduate cards are unchanged", async () => {
    render(<AccountTypeGate />);
    await flush();
    expect(offered()).toEqual(["SS1", "SS2", "SS3", "I am at university now", "I have graduated"]);
  });

  it("does not resume a saved JS draft: the chooser is shown", async () => {
    mockStore.set(KEY, JSON.stringify({
      mode: "student", choice: "js2", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
      studentProfile: { userType: "js2" },
    }));
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Who are you?")).toBeTruthy();
    expect(screen.queryByTestId("form")).toBeNull();
  });
});

describe("flag on", () => {
  beforeEach(() => setFlag(true));

  it("offers the three JS cards with the brief's wording, and still the other cards", async () => {
    render(<AccountTypeGate />);
    await flush();
    expect(offered()).toEqual(["JS1", "JS2", "JS3", "SS1", "SS2", "SS3", ...JS.map((j) => j.outlook), "I am at university now", "I have graduated"]);
  });

  it.each(JS)("$title: opens the JS form with userType $key and no ssClass, and resumes after a refresh", async (stage) => {
    const first = render(<AccountTypeGate />);
    await flush();
    pick(stage.title);
    await flush();
    expect(screen.getByTestId("form").props.children).toBe("js");
    expect(shownProfile().userType).toBe(stage.key);
    expect(shownProfile().ssClass).toBeUndefined();
    fireEvent.press(screen.getByTestId("fill"));
    await flush();
    expect(saved().choice).toBe(stage.key);
    first.unmount();

    render(<AccountTypeGate />); // refresh
    await flush();
    expect(screen.queryByText("Who are you?")).toBeNull();
    expect(screen.getByTestId("form").props.children).toBe("js");
    expect(shownProfile()).toMatchObject({ userType: stage.key, interestAreas: ["Drawing"], secondarySchoolName: "Probe JSS" });
    expect(shownProfile().ssClass).toBeUndefined();
  });

  it("a JS draft is not merged into a different stage (JS1 draft, JS2 chosen)", async () => {
    mockStore.set(KEY, JSON.stringify({
      mode: "student", choice: "js1", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
      studentProfile: { userType: "js1", interestAreas: ["Drawing"] },
    }));
    render(<AccountTypeGate />);
    await flush();
    // resumed as JS1; going back and choosing JS2 starts clean
    fireEvent.press(screen.getByText("Back"));
    await flush();
    pick("JS2");
    await flush();
    expect(shownProfile().userType).toBe("js2");
    expect(shownProfile().interestAreas).toBeUndefined();
  });
});
