/**
 * @jest-environment jsdom
 *
 * Keyboard focus on the Expo web export: tabs the user has left cannot take
 * focus, and a route change moves focus to the new page. The tab navigator is
 * the real one.
 */
import React, { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { TabPage, WebMainRegion } from "./WebPageRegions";
import { WebRouteFocus, resetWebRouteFocus } from "./WebRouteFocus";

jest.mock("react-native", () => {
  const web = jest.requireActual("react-native-web");
  // Jest resolves the navigator's native files, which ask for this at import.
  return { ...web, UIManager: { ...web.UIManager, getViewManagerConfig: () => null } };
});
jest.mock("react-native-screens", () => ({ screensEnabled: () => false }));
jest.mock("react-native-safe-area-context", () => {
  const R = jest.requireActual("react");
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    initialWindowMetrics: { insets, frame },
    SafeAreaInsetsContext: R.createContext(insets),
    SafeAreaFrameContext: R.createContext(frame),
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
    SafeAreaListener: ({ children }: { children: React.ReactNode }) => children,
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
  };
});
let mockPath = "/home";
jest.mock("expo-router", () => ({ usePathname: () => mockPath }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
  (HTMLElement.prototype as unknown as { getClientRects: () => unknown[] }).getClientRects = () => [{}];
  // jsdom has neither layout nor ResizeObserver.
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
});

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  mockPath = "/home";
  resetWebRouteFocus();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

const Tab = createBottomTabNavigator();
const nav = createNavigationContainerRef<Record<string, undefined>>();
function HomePage() {
  const [count, setCount] = useState(0);
  return <button id="home" onClick={() => setCount(count + 1)}>{`Home ${count}`}</button>;
}
const ExplorePage = () => <><h1>Explore</h1><button id="explore">Explore card</button></>;

function App() {
  return (
    <>
      <WebRouteFocus />
      <WebMainRegion>
        <NavigationContainer ref={nav}>
          <Tab.Navigator tabBar={() => null} screenOptions={{ headerShown: false }} screenLayout={({ children }) => <TabPage>{children}</TabPage>}>
            <Tab.Screen name="home" component={HomePage} />
            <Tab.Screen name="explore" component={ExplorePage} />
          </Tab.Navigator>
        </NavigationContainer>
      </WebMainRegion>
    </>
  );
}
const show = () => act(async () => { root.render(<App />); });
const go = (name: string) => act(async () => { mockPath = `/${name}`; nav.navigate(name as never); root.render(<App />); });
const el = (id: string) => document.getElementById(id)!;
const press = () => document.dispatchEvent(new Event("keydown", { bubbles: true }));

it("makes a tab inert when it is left and restores it, with its state, on return", async () => {
  await show();
  expect(el("home").closest("[inert]")).toBeNull();
  act(() => el("home").click());
  await go("explore");
  expect(el("home").closest("[inert]")).not.toBeNull();
  expect(el("explore").closest("[inert]")).toBeNull();
  await go("home");
  expect(el("home").closest("[inert]")).toBeNull();
  expect(el("home").textContent).toBe("Home 1");
  expect(el("explore").closest("[inert]")).not.toBeNull();
});

it("focuses the new page's heading after a route change, without a focus ring", async () => {
  await show();
  press();
  el("home").focus();
  await go("explore");
  expect(document.activeElement?.tagName).toBe("H1");
  expect(document.head.querySelector("#route-focus-style")?.textContent).toContain("[data-route-focus]:focus");
});

it("does not move focus for the redirects of a first load", async () => {
  await show();
  await go("explore");
  expect(document.activeElement).toBe(document.body);
});

const frames = () => act(async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => requestAnimationFrame(() => r(null))); });

// Expo Router mounts the root layout again on Back or Forward after a refresh.
const remountAt = async (name: string) => {
  act(() => root.unmount());
  root = createRoot(host);
  mockPath = `/${name}`;
  await show();
  await act(async () => { nav.navigate(name as never); });
  await frames();
};

it("focuses the page when the whole layout is mounted again by Back or Forward", async () => {
  await show();
  press();
  await remountAt("explore");
  expect(document.activeElement?.tagName).toBe("H1");
});

it("does not move focus when the layout is mounted again on the same page or before any input", async () => {
  await show();
  await remountAt("explore");
  expect(document.activeElement).toBe(document.body);
  press();
  await remountAt("explore");
  expect(document.activeElement).toBe(document.body);
});

it("counts a pointer press as input", async () => {
  await show();
  document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  await go("explore");
  expect(document.activeElement?.tagName).toBe("H1");
});

it("focuses the next step's heading when a step on the page removes the focused control", async () => {
  await show();
  await go("explore");
  const step = () => { const b = document.querySelector("main")!.appendChild(document.createElement("button")); b.focus(); return b; };
  const button = step();
  expect(document.activeElement).toBe(button);
  button.remove();
  await frames();
  expect(document.activeElement?.tagName).toBe("H1");
});

it("leaves focus in an open dialog", async () => {
  await show();
  press();
  const dialog = document.body.appendChild(document.createElement("div"));
  dialog.innerHTML = '<div role="dialog"><button id="safe">Continue onboarding</button></div>';
  el("safe").focus();
  await go("explore");
  expect(document.activeElement?.id).toBe("safe");
  dialog.remove();
});

it("focuses the main region when the page has no heading", async () => {
  await show();
  press();
  await go("explore");
  await go("home");
  expect(document.activeElement?.id).toBe("main-content");
  expect(document.activeElement?.tagName).toBe("MAIN");
});
