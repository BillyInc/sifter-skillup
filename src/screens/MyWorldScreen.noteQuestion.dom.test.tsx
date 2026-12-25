/**
 * @jest-environment jsdom
 *
 * The question before a changed note is dropped, with the keyboard: Escape,
 * where the focus goes, and leaving the page itself.
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  return jest.requireActual("react-native-web");
});
jest.mock("@expo/vector-icons", () => ({ Feather: Object.assign(() => null, { glyphMap: {} }) }));
jest.mock("react-native-safe-area-context", () => ({ SafeAreaInsetsContext: jest.requireActual("react").createContext(null), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/lib/startingPoint", () => ({ readStartingPoint: async () => ({ profile: { userType: "jamb" }, answered: true }) }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
const mockNote = { id: "n1", entityType: "global", entityId: null, body: "Ask my teacher", category: null, entityLabel: null, createdAt: "2026-12-01T00:00:00Z", updatedAt: "2026-12-01T00:00:00Z" };
jest.mock("@/lib/api", () => ({ ...jest.requireActual("@/lib/api"), request: async (path: string) => ({ status: "real", data: path.startsWith("/api/career/notes") ? [mockNote] : path === "/api/career/saved" ? [] : null }) }));

import { ThemeProvider } from "@/theme";
import { click, flush, mount, q, qa, type Mounted } from "@/components/onboarding/domTestHarness";
import MyWorldScreen from "./MyWorldScreen";

let m: Mounted;
const settle = async () => {
  await flush(50);
  act(() => { qa(document.body, "body > div > div").forEach((el) => el.dispatchEvent(new Event("animationend", { bubbles: true }))); });
  await flush();
};
const press = async (name: string) => {
  click(qa(document.body, "button,[role='button']").find((el) => (el.getAttribute("aria-label") ?? el.textContent) === name)!);
  await settle();
};
const escape = async () => { act(() => { document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape" })); }); await settle(); };
const sheet = () => q(document.body, '[aria-modal="true"]');
const words = () => q(sheet()!, "textarea") as HTMLTextAreaElement;
const change = (text: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(words(), text);
  words().dispatchEvent(new Event("input", { bubbles: true }));
});
const pageAsks = () => { const leave = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(leave); return leave.defaultPrevented; };

beforeEach(async () => {
  m = mount(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  await settle();
  await press("Edit quick note: Ask my teacher");
});
afterEach(() => m.unmount());

it.each([["Keep editing", () => press("Keep editing")], ["Escape", escape]])("asks with the focus on Keep editing, and %s goes back to the text", async (_name, back) => {
  change("Ask on Monday");
  await escape();
  expect(sheet()!.textContent).toContain("Leave without saving?");
  expect(document.activeElement?.textContent).toBe("Keep editing");
  await back();
  expect(sheet()!.textContent).not.toContain("Leave without saving?");
  expect(words().value).toBe("Ask on Monday");
  expect(document.activeElement).toBe(words());
});

it("makes the browser ask before the page is left, only while a change is not saved", async () => {
  expect(pageAsks()).toBe(false);
  change("Ask on Monday");
  expect(pageAsks()).toBe(true);
  change("Ask my teacher");
  expect(pageAsks()).toBe(false);
});
