/**
 * @jest-environment jsdom
 *
 * Browser Back on the web onboarding route. The guard must (1) keep exactly one
 * guard entry in history however many steps mount it, (2) open the leave dialog
 * and return to the onboarding page when the person presses Back, and (3) ignore
 * the synthetic `popstate` the web shell dispatches after its own navigation,
 * which is not Back and must neither open the dialog nor swallow the next Back.
 */
import React, { act } from "react";

// react-native-web's Modal keeps its content mounted until a CSS animationend
// event, which jsdom never fires, so render the content only while visible.
jest.mock("react-native", () => {
  const web = jest.requireActual("react-native-web");
  return { ...web, Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <>{children}</> : null) };
});
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
}));
const mockSignOut = jest.fn(async () => undefined);
const mockDeleteAccount = jest.fn(async () => undefined);
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", auth_provider: "email" },
    signOut: mockSignOut,
    deleteAccount: mockDeleteAccount,
  }),
}));
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress }: { label: string; onPress: () => void }) => (
    <button type="button" onClick={onPress}>{label}</button>
  ),
}));

import { BackHandler } from "react-native";
import { OnboardingBackGuard } from "./OnboardingBackGuard";
import { click, flush, mount as mountUi, qa, type Mounted } from "./domTestHarness";

// Every mount is unmounted after the test, so a failing test cannot leave a
// guard (and its popstate listener) behind for the next one.
const live: Mounted[] = [];
function mount(ui: React.ReactElement) {
  const m = mountUi(ui);
  live.push(m);
  return m;
}

const dialogOpen = () => document.body.textContent?.includes("Leave onboarding?") ?? false;
const buttonLabels = () => qa(document.body, "button").map((b) => b.textContent);

async function pressBack() {
  await act(async () => {
    window.history.back();
  });
  await flush(150);
}

beforeEach(() => {
  window.history.replaceState({ idx: 1 }, "", "/onboarding");
});

afterEach(() => {
  for (const m of live.splice(0)) {
    try { m.unmount(); } catch { /* already unmounted by the test */ }
  }
  document.body.innerHTML = "";
});

describe("OnboardingBackGuard on web", () => {
  it("does not touch BackHandler, which only logs an error on web", () => {
    const add = jest.spyOn(BackHandler, "addEventListener");
    const m = mount(<OnboardingBackGuard />);
    expect(add).not.toHaveBeenCalled();
    m.unmount();
    add.mockRestore();
  });

  it("pushes one guard entry and does not stack another when a later step mounts a guard", () => {
    const before = window.history.length;
    const first = mount(<OnboardingBackGuard />);
    expect(window.history.length).toBe(before + 1);
    expect(window.history.state).toMatchObject({ idx: 1 });
    expect(typeof (window.history.state as { onboardingGuard?: unknown }).onboardingGuard).toBe("string");
    first.unmount();

    // Chooser -> setup form: a new guard mounts while the guard entry is current.
    const second = mount(<OnboardingBackGuard />);
    expect(window.history.length).toBe(before + 1);
    second.unmount();
  });

  it("opens the dialog on Back and returns to the onboarding page", async () => {
    const m = mount(<OnboardingBackGuard />);
    const guardState = window.history.state;
    expect(dialogOpen()).toBe(false);

    await pressBack();

    expect(dialogOpen()).toBe(true);
    expect(window.location.pathname).toBe("/onboarding");
    expect(window.history.state).toEqual(guardState);
    expect(buttonLabels()).toEqual(["Delete account", "Continue later", "Continue onboarding"]);
    m.unmount();
  });

  it("closes the dialog with Continue onboarding and guards the next Back too", async () => {
    const m = mount(<OnboardingBackGuard />);
    await pressBack();
    expect(dialogOpen()).toBe(true);

    click(qa(document.body, "button").find((b) => b.textContent === "Continue onboarding")!);
    await flush(50);
    expect(dialogOpen()).toBe(false);

    await pressBack();
    expect(dialogOpen()).toBe(true);
    expect(window.location.pathname).toBe("/onboarding");
    m.unmount();
  });

  it("does not treat the shell's synthetic popstate as Back, and still guards the next real Back", async () => {
    const m = mount(<OnboardingBackGuard />);
    const forwardBefore = window.history.length;

    // What WebApp.go() does after pushState/replaceState.
    const spy = jest.spyOn(window.history, "go");
    await act(async () => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    await flush(50);
    expect(dialogOpen()).toBe(false);
    expect(spy).not.toHaveBeenCalled();
    expect(window.history.length).toBe(forwardBefore);
    spy.mockRestore();

    await pressBack();
    expect(dialogOpen()).toBe(true);
    m.unmount();
  });

  it("removes its listener on unmount so a later Back is not intercepted", async () => {
    const m = mount(<OnboardingBackGuard />);
    m.unmount();
    const spy = jest.spyOn(window.history, "go");
    await pressBack();
    expect(spy).not.toHaveBeenCalled();
    expect(dialogOpen()).toBe(false);
    spy.mockRestore();
  });

  it("Continue later signs out keeping this device's draft", async () => {
    const m = mount(<OnboardingBackGuard />);
    await pressBack();
    click(qa(document.body, "button").find((b) => b.textContent === "Continue later")!);
    await flush(50);
    expect(mockSignOut).toHaveBeenCalledWith({ preserveLocalUserState: true });
    m.unmount();
  });
});
