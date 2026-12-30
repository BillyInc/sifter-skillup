/**
 * @jest-environment jsdom
 *
 * Explore stands under the header search. A scroll of the page that the reader
 * did not make (its results got shorter) must not close the field in use.
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  (globalThis as any).matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
  return jest.requireActual("react-native-web");
});
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/explore",
  useSegments: () => ["(tabs)", "explore"],
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => null), readStartingPoint: jest.fn(async () => null) }));
jest.mock("@/components/careerIntelligence", () => new Proxy({ __esModule: true }, { get: (_t, name) => (name === "__esModule" ? true : () => null) }));
jest.mock("@/lib/careerData", () => ({ careerData: new Proxy({}, { get: () => async () => ({ status: "empty", data: null }) }) }));

import { TextInput } from "react-native";
import { mount, qa } from "@/components/onboarding/domTestHarness";
import { ThemeProvider } from "../theme";
import ExploreScreen from "./ExploreScreen";

it("a scroll of the page leaves the focus in the header search", async () => {
  const { container, unmount } = mount(<ThemeProvider><TextInput aria-label="Header search" /><ExploreScreen /></ThemeProvider>);
  await act(async () => undefined);
  const input = container.querySelector("input")!;
  act(() => input.focus());
  expect(document.activeElement).toBe(input);
  const nodes = qa(container, "div");
  expect(nodes.length).toBeGreaterThan(5);
  act(() => nodes.forEach((node) => node.dispatchEvent(new Event("scroll"))));
  expect(document.activeElement).toBe(input);
  unmount();
});
