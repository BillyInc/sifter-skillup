/**
 * Draft round-trip for every stage (SS1, SS2, SS3, JAMB, undergraduate).
 * "Refresh" = unmount and mount a fresh AccountTypeGate over the same storage.
 * Draft storage is real (src/lib/onboardingDraft); only AsyncStorage and the
 * network are in-memory fakes. Setup forms are probes that expose/patch the
 * profile the flow holds.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import AccountTypeGate from "./AccountTypeGate";
import OnboardingFlow from "@/screens/OnboardingFlow";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => (mockStore.has(k) ? mockStore.get(k)! : null),
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));
jest.mock("@/lib/api", () => ({
  request: jest.fn(async () => null),
  API: { completeOnboarding: jest.fn() },
}));
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn() }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isDesktop: false }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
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
jest.mock("@/components/onboarding/primitives", () => ({ Stepper: () => null }));
function mockProbe(name: string) {
  return ({ value, onChange }: any) => {
    const { Text, TouchableOpacity, View } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(
      View,
      null,
      R.createElement(Text, { testID: "form" }, name),
      R.createElement(Text, { testID: "profile" }, JSON.stringify(value)),
      R.createElement(
        TouchableOpacity,
        {
          testID: "fill",
          onPress: () =>
            onChange({
              preferredSchool: "Probe School",
              preferredSchoolId: "probe-1",
              stream: "science",
              olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
            }),
        },
        R.createElement(Text, null, "fill"),
      ),
    );
  };
}
jest.mock("@/components/onboarding/SeniorSecondaryExploreSetupForm", () => ({
  SeniorSecondaryExploreSetupForm: mockProbe("ss"),
}));
jest.mock("@/components/onboarding/JambSetupForm", () => ({ JambSetupForm: mockProbe("jamb") }));
jest.mock("@/components/onboarding/CurrentStudentSetupForm", () => ({
  CurrentStudentSetupForm: mockProbe("ug"),
}));

const KEY = "@levelup_onboarding_draft_v1:u1";
const FILLED = {
  preferredSchool: "Probe School",
  preferredSchoolId: "probe-1",
  stream: "science",
  olevelSubjects: ["English Language", "Mathematics", "Biology", "Chemistry", "Physics"],
};

const STAGES = [
  { title: "SS1 Student", key: "ss1_secondary", userType: "senior_secondary", ssClass: "ss1", form: "ss" },
  { title: "SS2 Student", key: "ss2_secondary", userType: "senior_secondary", ssClass: "ss2", form: "ss" },
  { title: "SS3 Student", key: "ss3_secondary", userType: "ss3_secondary", ssClass: "ss3", form: "jamb" },
  { title: "JAMB Candidate", key: "jamb", userType: "jamb", ssClass: undefined, form: "jamb" },
  { title: "Undergraduate Student", key: "student", userType: "student", ssClass: undefined, form: "ug" },
] as const;

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const saved = () => JSON.parse(mockStore.get(KEY) ?? "null");
const shownProfile = () => JSON.parse(screen.getByTestId("profile").props.children);

async function pickAndContinue(title: string) {
  fireEvent.press(screen.getByText("Select your user type"));
  fireEvent.press(screen.getByText(title));
  fireEvent.press(screen.getByText("Continue"));
  await flush();
}

beforeEach(() => mockStore.clear());

describe.each(STAGES)("draft round-trip: $title", (stage) => {
  it("saves the chooser key and resumes the same stage with entered values after a refresh", async () => {
    const first = render(<AccountTypeGate />);
    await flush();
    await pickAndContinue(stage.title);
    expect(screen.getByTestId("form").props.children).toBe(stage.form);
    fireEvent.press(screen.getByTestId("fill"));
    await flush();
    expect(saved().choice).toBe(stage.key);
    first.unmount();

    render(<AccountTypeGate />); // refresh
    await flush();
    expect(screen.queryByText("Select your user type")).toBeNull();
    expect(screen.getByTestId("form").props.children).toBe(stage.form);
    const p = shownProfile();
    expect(p.userType).toBe(stage.userType);
    expect(p.ssClass).toBe(stage.ssClass);
    expect(p).toMatchObject(FILLED);
  });
});

describe("same-stage / different-stage rule from the chooser", () => {
  it("a different stage starts clean", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(<AccountTypeGate />);
    await flush();
    fireEvent.press(screen.getByText("Back to user selection"));
    await flush();
    expect(mockStore.get(KEY)).toBeUndefined(); // Back clears the draft
    await pickAndContinue("SS2 Student");
    const p = shownProfile();
    expect(p).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    expect(p.preferredSchool).toBeUndefined();
    expect(saved().choice).toBe("ss2_secondary");
  });
});

describe("legacy draft saved under the old key", () => {
  it.each([
    ["ss1", "ss1_secondary"],
    ["ss2", "ss2_secondary"],
  ])("choice 'senior_secondary' with ssClass %s resumes as %s", async (ssClass, key) => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "senior_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass, ...FILLED },
      }),
    );
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByTestId("form").props.children).toBe("ss");
    expect(shownProfile()).toMatchObject({ ssClass, ...FILLED });
    await flush();
    expect(saved().choice).toBe(key); // rewritten under the new key
  });

  it("is ignored safely (chooser shown, no crash) when the stage cannot be determined", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "senior_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ...FILLED },
      }),
    );
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Select your user type")).toBeTruthy();
  });

  it("is ignored safely when the stored draft has no profile at all", async () => {
    mockStore.set(KEY, JSON.stringify({ mode: "student", choice: "senior_secondary", updatedAt: "x" }));
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Select your user type")).toBeTruthy();
  });
});

describe("chooser re-select with an existing same-stage draft", () => {
  it("keeps the draft when the same stage is picked again (legacy draft, no auto-resume path)", async () => {
    // An unresumable legacy draft is not auto-restored; a stage picked from
    // the chooser that matches a resumable draft must keep it. Simulate by
    // mounting with no draft, saving one for SS1 behind the gate's back, then
    // re-picking SS1.
    render(<AccountTypeGate />);
    await flush();
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    await pickAndContinue("SS1 Student");
    expect(shownProfile()).toMatchObject(FILLED);
    expect(saved().studentProfile).toMatchObject(FILLED);
  });

  it("starts clean when a different stage is picked over an existing draft", async () => {
    render(<AccountTypeGate />);
    await flush();
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    await pickAndContinue("SS2 Student");
    const p = shownProfile();
    expect(p).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    expect(p.preferredSchool).toBeUndefined();
    expect(saved().choice).toBe("ss2_secondary");
    expect(saved().studentProfile.preferredSchool).toBeUndefined();
  });
});

describe("OnboardingFlow itself", () => {
  it("does not merge another stage's draft (SS1 draft, SS2 opened)", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(
      <OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary", ssClass: "ss2" }} />,
    );
    await flush();
    const p = shownProfile();
    expect(p.ssClass).toBe("ss2");
    expect(p.preferredSchool).toBeUndefined();
  });
});
