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
  const R = jest.requireActual("react");
  // Emulates the real web Modal's focus trap, as observed in a browser: it notes
  // the element focused when it mounts, and if that was a real element (not
  // <body>) it moves focus there and then to its first control (Delete account).
  function TrapModal({ children }: { children: React.ReactNode }) {
    const box = R.useRef(null);
    R.useEffect(() => {
      const doc = globalThis.document;
      const prev = doc.activeElement as HTMLElement | null;
      if (!prev || prev === doc.body) return undefined;
      const timer = setTimeout(() => {
        prev.focus();
        (box.current as HTMLElement | null)?.querySelector("button")?.focus();
      }, 0);
      return () => clearTimeout(timer);
    }, []);
    return <div ref={box}>{children}</div>;
  }
  return { ...web, Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <TrapModal>{children}</TrapModal> : null) };
});
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ addListener: () => () => undefined, dispatch: jest.fn() }),
}));
const mockSignOut = jest.fn(async () => undefined);
const mockDeleteAccount = jest.fn(async () => undefined);
const mockClearDeleteAttempt = jest.fn();
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "u1", auth_provider: "email" },
    signOut: mockSignOut,
    deleteAccount: mockDeleteAccount,
    clearDeleteAttempt: mockClearDeleteAttempt,
  }),
}));
jest.mock("../ui", () => ({
  SifterButton: ({ label, onPress, buttonRef }: { label: string; onPress: () => void; buttonRef?: React.Ref<HTMLButtonElement> }) => (
    <button type="button" ref={buttonRef} onClick={onPress}>{label}</button>
  ),
}));

const mockLeft = jest.fn(async (_u?: string | null) => false);
jest.mock("@/lib/professionalLeave", () => ({ professionalLeftOnDevice: (u?: string | null) => mockLeft(u) }));

import { BackHandler } from "react-native";
import { CONTINUE_LATER_NOTE, OnboardingBackGuard } from "./OnboardingBackGuard";
import { focusContentHeading } from "@/lib/routeFocus";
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

  it.each([true, false])("the leave dialog says when an unsaved work stack stays on the device (%s)", async (stays) => {
    mockLeft.mockResolvedValue(stays);
    mount(<OnboardingBackGuard />);
    await pressBack();
    expect(dialogOpen()).toBe(true);
    expect(document.body.textContent?.includes("Your latest work stack is on this device only")).toBe(stays);
    // Always said: unsent work waits, but not past someone else using the device.
    expect(document.body.textContent).toContain(CONTINUE_LATER_NOTE);
    expect(CONTINUE_LATER_NOTE).toMatch(/your interests and unsent notes, stays on this device until you come back or someone else signs in\./);
    expect(mockLeft).toHaveBeenLastCalledWith("u1");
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

  it("puts initial focus on the safe Continue onboarding action, not Delete account", async () => {
    const m = mount(<OnboardingBackGuard />);
    await pressBack();
    expect(dialogOpen()).toBe(true);
    expect(document.activeElement?.textContent).toBe("Continue onboarding");
    m.unmount();
  });

  it("keeps focus on Continue onboarding when the page heading held route focus before Back", async () => {
    // routeFocus.ts focuses the page heading on entering /onboarding. The Modal's
    // focus trap must not treat it as the element to return to, or it pulls
    // focus to the first control, Delete account.
    // jsdom has no layout, so every element reports no client rects.
    jest.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([{}] as unknown as DOMRectList);
    document.body.insertAdjacentHTML("afterbegin", '<div id="main-content" tabindex="-1"><h1>Choose your starting point</h1></div>');
    expect(focusContentHeading()).toBe("heading");
    expect(document.activeElement?.hasAttribute("data-route-focus")).toBe(true);
    const m = mount(<OnboardingBackGuard />);
    await pressBack();
    expect(dialogOpen()).toBe(true);
    expect(document.activeElement?.textContent).toBe("Continue onboarding");
    m.unmount();
    jest.restoreAllMocks();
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

  describe("Delete account", () => {
    const labelled = (label: string) => qa(document.body, "button").find((b) => b.textContent === label)!;
    const alertEl = () => document.body.querySelector<HTMLElement>('[role="alert"]');

    it("on failure keeps the dialog open, focuses an accurate alert and retries with Try again", async () => {
      const unhandled = jest.fn();
      process.on("unhandledRejection", unhandled);
      mockDeleteAccount.mockReset().mockRejectedValueOnce(Object.assign(new Error("Server error"), { status: 500 })).mockResolvedValueOnce(undefined);
      const m = mount(<OnboardingBackGuard />);
      await pressBack();
      click(labelled("Delete account"));
      await flush(50);
      expect(dialogOpen()).toBe(true);
      expect(alertEl()?.textContent).toMatch(/couldn't confirm that your account was deleted.*may already be deleted/);
      expect(document.activeElement).toBe(alertEl());
      expect(buttonLabels()).toEqual(["Try again", "Continue later", "Continue onboarding"]);
      expect(mockSignOut).not.toHaveBeenCalled();

      click(labelled("Try again"));
      await flush(50);
      expect(mockDeleteAccount).toHaveBeenCalledTimes(2);
      expect(dialogOpen()).toBe(false);
      expect(alertEl()).toBeNull();
      expect(unhandled).not.toHaveBeenCalled();
      process.off("unhandledRejection", unhandled);
      m.unmount();
    });

    it("ignores a second Delete tap and Continue onboarding while the request is in flight", async () => {
      let release!: () => void;
      mockDeleteAccount.mockReset().mockImplementationOnce(() => new Promise<undefined>((r) => { release = () => r(undefined); }));
      const m = mount(<OnboardingBackGuard />);
      await pressBack();
      click(labelled("Delete account"));
      click(labelled("Delete account"));
      await flush(20);
      expect(mockDeleteAccount).toHaveBeenCalledTimes(1);
      click(labelled("Continue onboarding"));
      await flush(20);
      expect(dialogOpen()).toBe(true);
      await act(async () => { release(); });
      await flush(20);
      expect(dialogOpen()).toBe(false);
      m.unmount();
    });

    it("forgets a failed attempt when the dialog is closed", async () => {
      mockDeleteAccount.mockReset().mockRejectedValueOnce(Object.assign(new Error("x"), { status: 500 }));
      const m = mount(<OnboardingBackGuard />);
      await pressBack();
      click(labelled("Delete account"));
      await flush(50);
      mockClearDeleteAttempt.mockClear();
      click(labelled("Continue onboarding"));
      await flush(50);
      expect(dialogOpen()).toBe(false);
      expect(mockClearDeleteAttempt).toHaveBeenCalled();
      m.unmount();
    });

    it("on a 401 the dead session is already ended, so the dialog closes without an error", async () => {
      mockDeleteAccount.mockReset().mockRejectedValueOnce(Object.assign(new Error("Unauthorized"), { status: 401 }));
      const m = mount(<OnboardingBackGuard />);
      await pressBack();
      click(labelled("Delete account"));
      await flush(50);
      expect(dialogOpen()).toBe(false);
      expect(alertEl()).toBeNull();
      m.unmount();
    });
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

// jsdom marks every dispatched event untrusted and the flag cannot be
// redefined, so a real Back is simulated by calling the guard's own popstate
// listener with a trusted event.
let popstateListener: ((event: PopStateEvent) => void) | undefined;
function captureGuardListener() {
  const add = window.addEventListener.bind(window);
  jest.spyOn(window, "addEventListener").mockImplementation(((type: string, listener: EventListenerOrEventListenerObject, options?: unknown) => {
    if (type === "popstate") popstateListener = listener as (event: PopStateEvent) => void;
    return add(type, listener, options as AddEventListenerOptions);
  }) as typeof window.addEventListener);
}
function trustedPopState() {
  act(() => {
    popstateListener!({ isTrusted: true } as PopStateEvent);
  });
}

describe("OnboardingBackGuard restoring flag timer", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("clears the restoring flag after 500 ms when history.go(1) fires no popstate, so the next Back is guarded", () => {
    jest.useFakeTimers();
    // No forward entry to return to: go(1) does nothing and no event follows.
    const go = jest.spyOn(window.history, "go").mockImplementation(() => undefined);
    captureGuardListener();
    const m = mount(<OnboardingBackGuard />);

    trustedPopState();
    expect(go).toHaveBeenCalledWith(1);
    expect(dialogOpen()).toBe(true);
    click(qa(document.body, "button").find((b) => b.textContent === "Continue onboarding")!);
    expect(dialogOpen()).toBe(false);

    act(() => {
      jest.advanceTimersByTime(499);
    });
    expect(jest.getTimerCount()).toBe(1);
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(jest.getTimerCount()).toBe(0);

    // Without the timer this Back would be taken for the restore echo and swallowed.
    trustedPopState();
    expect(dialogOpen()).toBe(true);
    expect(go).toHaveBeenCalledTimes(2);
    m.unmount();
  });

  it("swallows only the restore echo, and cancels the pending timer when it arrives", () => {
    jest.useFakeTimers();
    jest.spyOn(window.history, "go").mockImplementation(() => undefined);
    captureGuardListener();
    const m = mount(<OnboardingBackGuard />);

    trustedPopState();
    expect(jest.getTimerCount()).toBe(1);
    trustedPopState(); // the echo from history.go(1)
    expect(jest.getTimerCount()).toBe(0);
    m.unmount();
  });

  it("clears the pending timer on unmount", () => {
    jest.useFakeTimers();
    jest.spyOn(window.history, "go").mockImplementation(() => undefined);
    const clear = jest.spyOn(globalThis, "clearTimeout");
    captureGuardListener();
    const m = mount(<OnboardingBackGuard />);

    trustedPopState();
    expect(jest.getTimerCount()).toBe(1);
    m.unmount();
    expect(clear).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("OnboardingBackGuard per-document guard id", () => {
  const guardId = () => (window.history.state as { onboardingGuard?: unknown } | null)?.onboardingGuard;

  it("pushes exactly one new guard entry when the stored entry carries another document's marker (reload)", () => {
    // After a refresh the entry state survives but the marker is from the
    // previous document, so it must not be trusted as this document's guard.
    window.history.replaceState({ idx: 1, onboardingGuard: "marker-from-previous-document" }, "", "/onboarding");
    const before = window.history.length;

    const m = mount(<OnboardingBackGuard />);
    expect(window.history.length).toBe(before + 1);
    expect(guardId()).not.toBe("marker-from-previous-document");
    expect(typeof guardId()).toBe("string");
    expect(window.history.state).toMatchObject({ idx: 1 });
    const current = guardId();
    m.unmount();

    // A later step in the same document reuses that entry.
    const again = mount(<OnboardingBackGuard />);
    expect(window.history.length).toBe(before + 1);
    expect(guardId()).toBe(current);
    again.unmount();
  });

  it("also replaces the legacy boolean marker with a single new entry", () => {
    window.history.replaceState({ idx: 1, onboardingGuard: true }, "", "/onboarding");
    const before = window.history.length;
    const m = mount(<OnboardingBackGuard />);
    expect(window.history.length).toBe(before + 1);
    expect(typeof guardId()).toBe("string");
    m.unmount();
  });
});
