/**
 * Educator stage draft: the stage key must be written as soon as the draft has
 * been read, even when the draft GET is slow and the user has not edited yet.
 * Draft storage is real; only AsyncStorage and the network are in-memory fakes.
 */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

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
const mockServer: { get: Promise<any> | null } = { get: null };
jest.mock("@/lib/api", () => ({
  request: jest.fn(async (_path: string, opts?: { method?: string }) =>
    !opts?.method && mockServer.get ? mockServer.get : null,
  ),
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
jest.mock("@/screens/OnboardingFlow", () => ({
  __esModule: true,
  default: () => null,
  onboardingDraftChoiceKey: () => null,
}));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: {} }));
jest.mock("@/lib/adminAudience", () => ({ adminHomeForProfile: jest.fn() }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: ({ title, onPress }: any) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(TouchableOpacity, { onPress }, R.createElement(Text, null, title));
  },
  ChoiceChips: () => null,
  SearchField: () => null,
}));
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

const KEY = "@levelup_onboarding_draft_v1:u1";
const puts = () =>
  (jest.requireMock("@/lib/api").request as jest.Mock).mock.calls.filter(([, o]) => o?.method === "PUT");
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const saved = () => JSON.parse(mockStore.get(KEY) ?? "null");
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  mockStore.clear();
  mockServer.get = null;
  (jest.requireMock("@/lib/api").request as jest.Mock).mockClear();
});

describe("educator stage draft with a slow draft GET", () => {
  it("writes the educator key once the draft has been read, without any edit, and does not loop", async () => {
    const gate = deferred<any>();
    mockServer.get = gate.promise;
    const first = render(<AccountTypeGate />);
    await flush();
    fireEvent.press(screen.getAllByText("Educator / Institution").slice(-1)[0]);
    fireEvent.press(screen.getByText("Continue"));
    await flush();
    expect(mockStore.get(KEY)).toBeUndefined(); // nothing written while the GET is pending
    expect(puts()).toHaveLength(0);

    await act(async () => { gate.resolve(null); await new Promise((r) => setTimeout(r, 0)); });
    await flush();
    await flush();
    expect(saved().choice).toBe("educator");
    expect(saved().mode).toBe("educator");
    expect(puts()).toHaveLength(1); // one write, no loop
    first.unmount();

    mockServer.get = null;
    render(<AccountTypeGate />); // refresh, still no edit
    await flush();
    expect(screen.queryByText("Choose your starting point")).toBeNull();
  });

  it("restores the educator draft and the write count settles (no loop)", async () => {
    mockStore.set(
      KEY,
      JSON.stringify({
        mode: "educator", choice: "educator", step: 2, updatedAt: "2026-01-01T00:00:00.000Z",
        educatorProfile: { organizationType: "university", organizationName: "Kept Uni", accessGranted: false },
      }),
    );
    render(<AccountTypeGate />);
    await flush();
    await flush();
    expect(saved().step).toBe(2);
    expect(saved().educatorProfile.organizationName).toBe("Kept Uni");
    const settled = puts().length;
    await flush();
    await flush();
    expect(puts()).toHaveLength(settled);
  });

  it("slow GET with an educator draft held only on the server: Continue during the GET keeps the restored values, one write, no overwrite", async () => {
    // A real 3 s GET: the educator form is already open and untouched when it lands.
    mockServer.get = new Promise((r) =>
      setTimeout(
        () =>
          r({
            mode: "educator", choice: "educator", step: 2, updatedAt: "2026-01-01T00:00:00.000Z",
            educatorProfile: { organizationType: "university", organizationName: "Server Uni", accessGranted: false },
          }),
        3000,
      ),
    );
    render(<AccountTypeGate />);
    await flush();
    fireEvent.press(screen.getAllByText("Educator / Institution").slice(-1)[0]);
    fireEvent.press(screen.getByText("Continue"));
    await flush();
    expect(mockStore.get(KEY)).toBeUndefined(); // nothing written while the GET is pending
    expect(puts()).toHaveLength(0);

    await act(async () => { await new Promise((r) => setTimeout(r, 3100)); });
    await flush();
    await flush();
    expect(saved().step).toBe(2);
    expect(saved().educatorProfile.organizationName).toBe("Server Uni");
    expect(puts()).toHaveLength(1); // exactly one write
    expect(JSON.parse(puts()[0][1].body).educatorProfile.organizationName).toBe("Server Uni");
  });
});
