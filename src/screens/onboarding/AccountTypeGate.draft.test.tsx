/**
 * Draft round-trip for every stage (SS1, SS2, SS3, JAMB, undergraduate).
 * "Refresh" = unmount and mount a fresh AccountTypeGate over the same storage.
 * Draft storage is real (src/lib/onboardingDraft); only AsyncStorage and the
 * network are in-memory fakes. Setup forms are probes that expose/patch the
 * profile the flow holds.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

import AsyncStorage from "@react-native-async-storage/async-storage";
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
  OptionCard: ({ title, onPress }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(TouchableOpacity, { onPress }, R.createElement(Text, null, title));
  },
}));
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

const SS1_DRAFT = {
  mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
  studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
};
const puts = () =>
  (jest.requireMock("@/lib/api").request as jest.Mock).mock.calls.filter(([, o]) => o?.method === "PUT");
const lastPut = () => JSON.parse(puts().slice(-1)[0][1].body);
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const saved = () => JSON.parse(mockStore.get(KEY) ?? "null");
const shownProfile = () => JSON.parse(screen.getByTestId("profile").props.children);

async function pickAndContinue(title: string) {
  fireEvent.press(screen.getByText(title));
  fireEvent.press(screen.getByText("Continue"));
  await flush();
}

beforeEach(() => {
  mockStore.clear();
  mockServer.get = null;
  mockAuth.id = "u1";
  delete mockParams.restart;
  (jest.requireMock("@/lib/api").request as jest.Mock).mockClear();
});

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
    expect(screen.queryByText("Choose your starting point")).toBeNull();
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
    expect(screen.getByText("Choose your starting point")).toBeTruthy();
  });

  it("is ignored safely when the stored draft has no profile at all", async () => {
    mockStore.set(KEY, JSON.stringify({ mode: "student", choice: "senior_secondary", updatedAt: "x" }));
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Choose your starting point")).toBeTruthy();
  });
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}
const pick = (title: string) => {
  fireEvent.press(screen.getAllByText(title).slice(-1)[0]);
};
// Handler of the (mock) Continue button as captured by this render.
const continueHandler = () => {
  let n: any = screen.getByText("Continue");
  while (n && typeof n.props.onPress !== "function") n = n.parent;
  return n.props.onPress as () => void;
};

describe("Continue never waits on the network", () => {
  it("opens the form while the draft GET is still pending and does not overwrite", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(screen.getByTestId("form").props.children).toBe("ss");
    expect(shownProfile()).toMatchObject({ userType: "senior_secondary", ssClass: "ss1" });
    expect(mockStore.get(KEY)).toBeUndefined(); // no preset save before the draft is known
    expect(puts()).toHaveLength(0);
  });

  it("slow GET + same-stage Continue keeps a LOCAL draft and shows it after the GET arrives", async () => {
    mockStore.set(KEY, JSON.stringify(SS1_DRAFT));
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(saved().studentProfile.preferredSchool).toBe("Probe School"); // untouched while pending
    expect(puts()).toHaveLength(0);
    await act(async () => { gate.resolve(null); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    expect(shownProfile()).toMatchObject({ ssClass: "ss1", ...FILLED });
    expect(saved().studentProfile).toMatchObject(FILLED);
    expect(lastPut().studentProfile).toMatchObject(FILLED);
  });

  it("slow GET + same-stage Continue keeps a SERVER-ONLY draft in the form and both stores", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(puts()).toHaveLength(0);
    await act(async () => { gate.resolve(SS1_DRAFT); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    expect(screen.getByTestId("form").props.children).toBe("ss");
    expect(shownProfile()).toMatchObject({ ssClass: "ss1", ...FILLED });
    expect(saved().studentProfile).toMatchObject(FILLED);
    expect(saved().choice).toBe("ss1_secondary");
    expect(lastPut().studentProfile).toMatchObject(FILLED);
  });

  it("slow GET with no draft at all: the flow writes the stage key and preset once the GET settles", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(mockStore.get(KEY)).toBeUndefined();
    await act(async () => { gate.resolve(null); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    expect(saved().choice).toBe("ss1_secondary");
    expect(saved().studentProfile).toMatchObject({ userType: "senior_secondary", ssClass: "ss1" });
    expect(lastPut().choice).toBe("ss1_secondary");
  });

  it("a different stage still saves its preset once the draft load has settled", async () => {
    mockServer.get = Promise.resolve(null);
    render(<AccountTypeGate />);
    await flush();
    pick("SS2 Student");
    act(() => { continueHandler()(); });
    // The gate's own write, before the flow has mounted any effect.
    expect(saved().choice).toBe("ss2_secondary");
    expect(saved().studentProfile).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    await flush();
  });

  it("a different-stage draft arriving late resets to the opened stage's preset and is written by the flow", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS2 Student");
    await act(async () => { gate.resolve(SS1_DRAFT); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    expect(shownProfile()).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    expect(shownProfile().preferredSchool).toBeUndefined();
    await flush();
    expect(saved().choice).toBe("ss2_secondary");
    expect(saved().studentProfile.preferredSchool).toBeUndefined();
  });

  it("a late draft for another stage does not hijack the stage already opened", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    await act(async () => {
      gate.resolve({
        mode: "student", choice: "jamb", step: 2, updatedAt: "2999-01-01T00:00:00.000Z",
        studentProfile: { userType: "jamb", ...FILLED },
      });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(screen.getByTestId("form").props.children).toBe("ss");
    expect(shownProfile().userType).toBe("senior_secondary");
  });

  it("uses the latest selection even from a handler captured before the change", async () => {
    render(<AccountTypeGate />);
    await flush();
    pick("SS1 Student");
    const staleOnPress = continueHandler();
    pick("SS2 Student");
    act(() => { staleOnPress(); });
    expect(saved().choice).toBe("ss2_secondary"); // the gate's own write, before the flow mounts any effect
    await flush();
    expect(shownProfile()).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    expect(saved().choice).toBe("ss2_secondary");
  });

  it("repeated presses make one save", async () => {
    render(<AccountTypeGate />);
    await flush();
    pick("SS1 Student");
    const onPress = continueHandler();
    const spy = jest.spyOn(AsyncStorage, "setItem");
    spy.mockClear();
    act(() => { onPress(); onPress(); onPress(); });
    expect(spy).toHaveBeenCalledTimes(1); // synchronous: only the first press saved
    await flush();
    spy.mockRestore();
  });

  it("writes only for the current user, never the one that was signed in before", async () => {
    const view = render(<AccountTypeGate />);
    await flush();
    pick("SS1 Student");
    const onPress = continueHandler();
    mockAuth.id = null; // sign-out before the (stale) handler runs
    view.rerender(<AccountTypeGate />);
    await act(async () => { onPress(); });
    await flush();
    expect(mockStore.get(KEY)).toBeUndefined(); // nothing under the old user id
  });

  it("does not apply the previous user's known draft to a different user", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    const view = render(<AccountTypeGate />);
    await flush();
    expect(screen.getByTestId("form").props.children).toBe("ss"); // u1 resumed
    mockAuth.id = "u2";
    view.unmount();
    render(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Choose your starting point")).toBeTruthy();
    await pickAndContinue("SS1 Student");
    expect(shownProfile().preferredSchool).toBeUndefined();
    expect(JSON.parse(mockStore.get("@levelup_onboarding_draft_v1:u2")!).choice).toBe("ss1_secondary");
    expect(saved().studentProfile.preferredSchool).toBe("Probe School"); // u1 untouched
  });
});

describe("Continue lock is released by Back and by ?restart=1", () => {
  it("Continue -> Back -> Continue again opens the form again", async () => {
    render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(screen.getByTestId("form")).toBeTruthy();
    fireEvent.press(screen.getByText("Back to user selection"));
    await flush();
    expect(screen.getByText("Choose your starting point")).toBeTruthy();
    await pickAndContinue("SS2 Student");
    expect(shownProfile()).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
  });

  it("Continue -> ?restart=1 -> Continue again opens the form again", async () => {
    const view = render(<AccountTypeGate />);
    await flush();
    await pickAndContinue("SS1 Student");
    expect(screen.getByTestId("form")).toBeTruthy();
    mockParams.restart = "1";
    view.rerender(<AccountTypeGate />);
    await flush();
    expect(screen.getByText("Choose your starting point")).toBeTruthy();
    await pickAndContinue("SS2 Student");
    expect(shownProfile()).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    expect(saved().choice).toBe("ss2_secondary"); // restart: nothing to wait for, preset saved
  });
});

describe("user change resets the draft-settled state", () => {
  it("a new user whose draft load is pending does not get a preset write on Continue", async () => {
    const view = render(<AccountTypeGate />);
    await flush(); // u1 settled (no draft)
    pick("SS1 Student");
    mockAuth.id = "u2";
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    view.rerender(<AccountTypeGate />);
    await flush();
    await act(async () => { continueHandler()(); });
    await flush();
    expect(mockStore.get("@levelup_onboarding_draft_v1:u2")).toBeUndefined();
    expect(mockStore.get(KEY)).toBeUndefined();
    expect(puts()).toHaveLength(0);
  });
});

describe("chooser with an existing draft for another stage", () => {
  it("starts clean when a different stage is picked", async () => {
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

describe("OnboardingFlow step order and unresolvable stage", () => {
  it("does not take another stage's step (SS1 draft at step 3, SS2 opened)", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 3, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(
      <OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary", ssClass: "ss2" }} />,
    );
    await flush();
    await flush();
    expect(saved().step).toBe(1);
  });

  it("keeps the same-stage step", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 2, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(
      <OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary", ssClass: "ss1" }} />,
    );
    await flush();
    await flush();
    expect(saved().step).toBe(2);
  });

  it("does not write an unresumable choice key when ssClass is missing", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary" }} />);
    await flush();
    await flush();
    expect(saved().choice).not.toBe("senior_secondary");
  });

  it("never writes an undefined choice: the previous resumable key is kept (a)", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "student", choice: "ss1_secondary", step: 1, updatedAt: "2026-01-01T00:00:00.000Z",
        studentProfile: { userType: "senior_secondary", ssClass: "ss1", ...FILLED },
      }),
    );
    render(<OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary" }} />);
    await flush();
    await flush();
    expect(saved().choice).toBe("ss1_secondary"); // not erased by an undefined stage key
    expect(puts().length).toBeGreaterThan(0);
    for (const [, o] of puts()) {
      expect(JSON.parse(o.body).choice).toBe("ss1_secondary");
    }
  });

  it("restores the step when a same-stage draft has no profile (b)", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({ mode: "student", choice: "ss1_secondary", step: 3, updatedAt: "2026-01-01T00:00:00.000Z" }),
    );
    render(
      <OnboardingFlow initialPersona="senior_secondary" initialProfile={{ userType: "senior_secondary", ssClass: "ss1" }} />,
    );
    await flush();
    await flush();
    expect(saved().step).toBe(3);
    expect(saved().choice).toBe("ss1_secondary");
  });
});

describe("?restart=1 marks the draft settled (c)", () => {
  it("Continue after restart saves the preset immediately, with the draft GET still pending", async () => {
    mockParams.restart = "1";
    mockServer.get = new Promise(() => {}); // a GET that never settles
    render(<AccountTypeGate />);
    await flush();
    pick("SS2 Student");
    act(() => { continueHandler()(); });
    // Synchronous gate write: nothing was left to load after the restart.
    expect(saved().choice).toBe("ss2_secondary");
    expect(saved().studentProfile).toMatchObject({ userType: "senior_secondary", ssClass: "ss2" });
    await flush();
  });
});
