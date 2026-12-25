/**
 * Educator onboarding mounts the same OnboardingBackGuard as the student flow,
 * so Android hardware back (and browser Back, covered by the guard's DOM suite)
 * opens "Leave onboarding?" instead of dropping the person out of the flow.
 * "Continue later" signs out keeping this device's draft, exactly as in the
 * student flow; the guard never runs the full-wipe sign-out. The guard, the
 * draft storage and EducatorOnboarding are real; AsyncStorage, the network and
 * navigation are fakes.
 */
import React from "react";
import { BackHandler, Modal, Platform } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";

import EducatorOnboarding from "./EducatorOnboarding";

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
const mockSignOut = jest.fn(async () => undefined);
const mockDeleteAccount = jest.fn(async () => undefined);
let mockUser: { id: string; auth_provider: string } | null = { id: "u1", auth_provider: "email" };
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mockUser, refreshUser: jest.fn(), signOut: mockSignOut, deleteAccount: mockDeleteAccount }),
}));
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
}));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: {} }));
jest.mock("@/lib/adminAudience", () => ({ adminHomeForProfile: jest.fn() }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/components/onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("@/components/onboarding/primitives", () => ({
  Stepper: () => null,
  OptionCard: () => null,
  ChoiceChips: () => null,
  SearchField: () => null,
}));
jest.mock("@/components/ui", () => ({
  SifterButton: ({ label, onPress }: { label: string; onPress: () => void }) => {
    const { Text, TouchableOpacity } = jest.requireActual("react-native");
    const R = jest.requireActual("react");
    return R.createElement(TouchableOpacity, { onPress }, R.createElement(Text, null, label));
  },
}));

const DRAFT_KEY = "@levelup_onboarding_draft_v1:u1";
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

let press: (() => boolean | null | undefined) | undefined;
let restorePlatform: { restore: () => void };
let add: jest.SpyInstance;

beforeEach(() => {
  mockStore.clear();
  mockSignOut.mockClear();
  mockDeleteAccount.mockClear();
  mockUser = { id: "u1", auth_provider: "email" };
  press = undefined;
  restorePlatform = jest.replaceProperty(Platform, "OS", "android");
  add = jest.spyOn(BackHandler, "addEventListener").mockImplementation(((_e: string, cb: () => boolean) => {
    press = cb;
    return { remove: jest.fn() };
  }) as never);
});
afterEach(() => {
  add.mockRestore();
  restorePlatform.restore();
});

async function mountAndPressBack() {
  const view = render(<EducatorOnboarding />);
  await flush();
  expect(view.queryByText("Leave onboarding?")).toBeNull();
  let consumed: boolean | null | undefined;
  act(() => {
    consumed = press!();
  });
  return { view, consumed };
}

describe("EducatorOnboarding back guard", () => {
  it("registers the hardware-back guard and shows the leave dialog with the student flow's actions", async () => {
    const { view, consumed } = await mountAndPressBack();
    expect(add).toHaveBeenCalledWith("hardwareBackPress", expect.any(Function));
    expect(consumed).toBe(true);
    expect(view.getByText("Leave onboarding?")).toBeTruthy();
    for (const label of ["Delete account", "Continue later", "Continue onboarding"]) {
      expect(view.getByText(label)).toBeTruthy();
    }
  });

  it("Continue onboarding and the Modal's close request (Escape / system back) dismiss it without signing out", async () => {
    const { view } = await mountAndPressBack();
    fireEvent.press(view.getByText("Continue onboarding"));
    expect(view.queryByText("Leave onboarding?")).toBeNull();

    act(() => {
      press!();
    });
    expect(view.getByText("Leave onboarding?")).toBeTruthy();
    act(() => {
      view.UNSAFE_getByType(Modal).props.onRequestClose();
    });
    expect(view.queryByText("Leave onboarding?")).toBeNull();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockDeleteAccount).not.toHaveBeenCalled();
  });

  it("Continue later signs out keeping local state, and leaves the saved draft in place (same as the student flow)", async () => {
    mockStore.set(DRAFT_KEY, JSON.stringify({ mode: "educator", choice: "educator", step: 2, educatorProfile: { organizationName: "Kept Uni" } }));
    const { view } = await mountAndPressBack();
    await act(async () => {
      fireEvent.press(view.getByText("Continue later"));
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledWith({ preserveLocalUserState: true });
    expect(mockDeleteAccount).not.toHaveBeenCalled();
    expect(mockStore.get(DRAFT_KEY)).toContain("Kept Uni");
  });

  it("Delete account runs deleteAccount only, never signOut", async () => {
    const { view } = await mountAndPressBack();
    await act(async () => {
      fireEvent.press(view.getByText("Delete account"));
    });
    expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it("does not guard a guest session", async () => {
    mockUser = { id: "g1", auth_provider: "guest" };
    render(<EducatorOnboarding />);
    await flush();
    expect(add).not.toHaveBeenCalled();
  });
});
