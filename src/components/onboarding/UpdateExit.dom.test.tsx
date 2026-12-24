/**
 * @jest-environment jsdom
 *
 * Someone whose set-up is complete can leave the set-up pages: browser Back and
 * the Cancel button go back where they came from, nothing they changed is kept,
 * and they are asked first when they changed something. First set-up keeps its
 * guard (OnboardingBackGuard.dom.test.tsx).
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  const web = jest.requireActual("react-native-web");
  // The web Modal keeps its content until a CSS animation ends, which jsdom never reports.
  return { ...web, Modal: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? <div>{children}</div> : null) };
});
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockNavigation = { addListener: () => () => undefined, dispatch: jest.fn() };
jest.mock("@react-navigation/native", () => ({ useNavigation: () => mockNavigation }));
const mockRouter = { canGoBack: jest.fn(() => true), replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
const COMPLETE = { id: "u1", auth_provider: "email", onboarding_completed: true, account_type: "student", account_type_selected_at: "2026-12-01" };
let mockUser: Record<string, unknown> = COMPLETE;
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, signOut: jest.fn(), deleteAccount: jest.fn(), clearDeleteAttempt: jest.fn() }) }));
jest.mock("../ui", () => ({ SifterButton: ({ label }: { label: string }) => <button type="button">{label}</button> }));
jest.mock("@/lib/professionalLeave", () => ({ professionalLeftOnDevice: async () => false }));
const mockRequest = jest.fn(async (..._a: unknown[]) => null);
jest.mock("@/lib/api", () => ({ request: (...a: unknown[]) => mockRequest(...a), API: {} }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
    removeItem: async (k: string) => void mockStore.delete(k),
  },
}));

import { OnboardingBackGuard } from "./OnboardingBackGuard";
import { KEEP_ACCOUNT_LABEL, KEEP_STARTING_POINT_LABEL, LEAVE_UPDATE_TITLE } from "./UpdateExit";
import { cancelPendingOnboardingDraft, saveOnboardingDraft, watchOnboardingDraft } from "@/lib/onboardingDraft";
import { click, flush, mount as mountUi, qa, type, type Mounted } from "./domTestHarness";

let live: Mounted[] = [];
const mount = () => {
  const m = mountUi(<OnboardingBackGuard />);
  live.push(m);
  return m;
};
const text = () => document.body.textContent ?? "";
const press = async (label: string) => {
  const target = qa(document.body, "button, [role='button']").find((b) => b.textContent === label);
  if (!target) throw new Error(`no ${label}`);
  click(target);
  await flush(150);
};
const back = async () => {
  await act(async () => { window.history.back(); });
  await flush(150);
};
const write = (subjects: string[], more: object = {}) =>
  act(async () => { await saveOnboardingDraft({ userId: "u1", mode: "student", step: 1, studentProfile: { userType: "jamb", olevelSubjects: subjects, ...more } as never }); });
const touch = () => window.dispatchEvent(new Event("pointerdown"));
/** The form opened with saved answers and the person then changed one. */
const edit = async () => {
  await write(["Biology"]);
  touch();
  await write(["Biology", "Physics"]);
};
const drafts = () => [...mockStore.keys()].filter((k) => k.includes("draft"));

beforeEach(() => {
  mockUser = COMPLETE;
  mockStore.clear();
  cancelPendingOnboardingDraft();
  Object.values(mockRouter).forEach((fn) => fn.mockClear());
  mockRouter.canGoBack.mockReturnValue(true);
  window.history.pushState({ page: "profile" }, "", "/profile");
  window.history.pushState({ page: "onboarding" }, "", "/onboarding?restart=1");
});
afterEach(async () => {
  live.forEach((m) => { try { m.unmount(); } catch { /* unmounted by the test */ } });
  live = [];
  await flush(50);
  document.body.innerHTML = "";
});

it("Back with nothing changed leaves at once, and keeps no draft", async () => {
  mount();
  await write(["Biology"]);
  expect(drafts()).toHaveLength(1);
  await back();
  expect(window.location.pathname).toBe("/profile");
  expect(text()).not.toContain("Leave");
  expect(drafts()).toEqual([]);
});

it("Cancel with nothing changed goes back where they came from", async () => {
  mount();
  await press(KEEP_STARTING_POINT_LABEL);
  expect(window.location.pathname).toBe("/profile");
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it("Cancel goes home when there is nothing behind the page", async () => {
  mockRouter.canGoBack.mockReturnValue(false);
  mount();
  await press(KEEP_STARTING_POINT_LABEL);
  expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)/home");
  expect(window.location.pathname).toBe("/onboarding");
});

it.each([["Back", back], ["Cancel", () => press(KEEP_STARTING_POINT_LABEL)]])("%s asks before losing a change; staying keeps the form and its answers", async (_way, leave) => {
  mount();
  await edit();
  await leave();
  expect(text()).toContain(LEAVE_UPDATE_TITLE);
  expect(window.location.pathname).toBe("/onboarding");
  await press("Keep editing");
  expect(text()).not.toContain(LEAVE_UPDATE_TITLE);
  expect(drafts()).toHaveLength(1);
  // The next Back asks again.
  await back();
  expect(text()).toContain(LEAVE_UPDATE_TITLE);
  await press("Leave without saving");
  expect(window.location.pathname).toBe("/profile");
  expect(drafts()).toEqual([]);
  expect(mockRequest.mock.calls.at(-1)?.[1]).toMatchObject({ method: "DELETE" });
});

it("a draft the form writes while the page is going away is removed with it", async () => {
  const m = mount();
  await write(["Biology"]);
  await back();
  await write(["Biology"]);
  m.unmount();
  await flush(20);
  expect(drafts()).toEqual([]);
});

it("browser Back that takes the page away before the way out hears of it still leaves no draft", async () => {
  const routerFirst = () => m.unmount();
  window.addEventListener("popstate", routerFirst);
  const m = mount();
  await write(["Biology"]);
  await back();
  window.removeEventListener("popstate", routerFirst);
  expect(drafts()).toEqual([]);
});

it("a finished form that opens the next page, and the chooser making room for the form, keep the draft", async () => {
  await write(["Biology"]);
  mount().unmount();
  await flush(20);
  expect(drafts()).toHaveLength(1);
  const m = mount();
  window.history.replaceState({}, "", "/explore/admission");
  m.unmount();
  await flush(20);
  // A later Back is no business of a page that is gone.
  await back();
  expect(drafts()).toHaveLength(1);
});

it("asks about text typed in a field the form has not taken yet, until it is taken", async () => {
  const field = document.createElement("input");
  document.body.appendChild(field);
  mount();
  act(() => field.focus());
  type(field, "Excel");
  await flush(20);
  await press(KEEP_STARTING_POINT_LABEL);
  expect(text()).toContain(LEAVE_UPDATE_TITLE);
  await press("Keep editing");
  type(field, "");
  await flush(20);
  await press(KEEP_STARTING_POINT_LABEL);
  expect(text()).not.toContain(LEAVE_UPDATE_TITLE);
  expect(window.location.pathname).toBe("/profile");
});

it("does not ask when the change was undone, and one Back is enough", async () => {
  mount();
  await edit();
  await write(["Biology"]);
  await back();
  expect(text()).not.toContain(LEAVE_UPDATE_TITLE);
  expect(window.location.pathname).toBe("/profile");
});

it("answers the form fills in by itself, and fields that only say how it is shown, are not a change", async () => {
  mount();
  await write([]);
  await write(["Biology"]);
  touch();
  await write(["Biology"], { gradesShown: true, stream: "", jambSubjects: [] });
  await back();
  expect(text()).not.toContain(LEAVE_UPDATE_TITLE);
  expect(window.location.pathname).toBe("/profile");
});

it("an administrator leaves without losing the organisation form they started", async () => {
  mockUser = { ...COMPLETE, account_type: "institution_admin" };
  mount();
  await edit();
  expect(text()).not.toContain(KEEP_STARTING_POINT_LABEL);
  await press(KEEP_ACCOUNT_LABEL);
  expect(window.location.pathname).toBe("/profile");
  expect(drafts()).toHaveLength(1);
});

it.each([
  ["set-up is not finished", { onboarding_completed: false }],
  ["the account never chose a type", { account_type_selected_at: null, account_type: null }],
  ["it is a guest", { auth_provider: "guest" }],
])("offers no way out when %s", (_why, more) => {
  mockUser = { ...COMPLETE, ...more };
  mount();
  expect(text()).not.toContain("Cancel, keep");
});

it("finishing first set-up does not turn the guard into a way out while the form is still open", () => {
  mockUser = { ...COMPLETE, onboarding_completed: false };
  const m = mount();
  mockUser = COMPLETE;
  m.rerender(<OnboardingBackGuard />);
  expect(text()).not.toContain("Cancel, keep");
});

it("a draft is told only to its own person, and not after it was cleared", async () => {
  const heard = jest.fn();
  const stop = watchOnboardingDraft("u2", heard);
  await write(["Biology"]);
  expect(heard).not.toHaveBeenCalled();
  stop();
  const own = jest.fn();
  watchOnboardingDraft("u1", own)();
  expect(own).toHaveBeenCalledTimes(1);
  cancelPendingOnboardingDraft("u1");
  watchOnboardingDraft("u1", own)();
  expect(own).toHaveBeenCalledTimes(1);
});
