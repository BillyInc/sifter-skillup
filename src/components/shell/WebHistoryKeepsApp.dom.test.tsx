/**
 * @jest-environment jsdom
 *
 * Browser Back and Forward with the router's real web history code. Only the
 * pages are fake: they count how often they are mounted and keep typed text.
 */
import React from "react";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Platform, Text, TextInput } from "react-native";
import { router, Stack, Tabs, useLocalSearchParams } from "expo-router";
import { WebHistoryKeepsApp } from "./WebHistoryKeepsApp";

jest.mock("expo-router/testing-library", () => {
  // Used by the router and React Native, and missing in jsdom.
  const { TextDecoder, TextEncoder } = jest.requireActual("util");
  const { setImmediate, clearImmediate } = jest.requireActual("timers");
  Object.assign(globalThis, { TextDecoder, TextEncoder, setImmediate, clearImmediate });
  return jest.requireActual("expo-router/testing-library");
});
jest.mock("expo-router", () => jest.requireActual("expo-router"));
// Jest picks the phone file; this is the one the website uses.
jest.mock("expo-router/build/fork/useLinking", () => jest.requireActual("expo-router/build/fork/useLinking.js"));
jest.mock("react-native-screens", () => {
  const { View } = jest.requireActual("react-native");
  const known: Record<string, unknown> = {
    __esModule: true, featureFlags: { experiment: {} }, compatibilityFlags: {},
    enableScreens: () => undefined, screensEnabled: () => true, isSearchBarAvailableForCurrentPlatform: false,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as string] : View) });
});
jest.mock("expo-glass-effect", () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));

const mounted: Record<string, number> = {};
function useCountMount(name: string) {
  // Once per mount, under the name the page had then.
  React.useState(() => { mounted[name] = (mounted[name] ?? 0) + 1; });
}
let withFix = true;
function Root() {
  useCountMount("app");
  return <>{withFix ? <WebHistoryKeepsApp /> : null}<Stack screenOptions={{ headerShown: false }} /></>;
}
function TabsLayout() {
  useCountMount("tabs");
  return <Tabs backBehavior="fullHistory" screenOptions={{ headerShown: false }} />;
}
function Explore() {
  useCountMount("explore");
  const [text, setText] = React.useState("");
  return <TextInput testID="search" value={text} onChangeText={setText} />;
}
const page = (name: string) => function Page() { useCountMount(name); return <Text>{name}</Text>; };
function Field() {
  const { id } = useLocalSearchParams<{ id: string }>();
  useCountMount(`field ${id}`);
  return <Text>{`field ${id}`}</Text>;
}

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 40)); });
const browser = async (step: "back" | "forward") => { window.history[step](); await settle(); };
const visit = async (href: string) => { act(() => router.push(href as never)); await settle(); };
const address = () => window.location.pathname;
let app: ReturnType<typeof renderRouter>;
const load = async (initialUrl: string) => {
  app = renderRouter({
    _layout: Root,
    "(tabs)/_layout": TabsLayout,
    "(tabs)/explore/_layout": () => <Stack screenOptions={{ headerShown: false }} />,
    "(tabs)/explore/index": Explore,
    "(tabs)/explore/field/[id]": Field,
    "(tabs)/myworld": page("myworld"),
    "(tabs)/profile": page("profile"),
    "sign-in": page("sign-in"),
  } as never, { initialUrl });
  jest.useRealTimers(); // renderRouter turns fake ones on; the browser history needs time to pass.
  await settle();
};
const os = Platform.OS;
beforeEach(() => {
  Platform.OS = "web";
  withFix = true;
  for (const name of Object.keys(mounted)) delete mounted[name];
  window.history.pushState(null, "", "/start");
});
afterEach(() => { Platform.OS = os; });

const threeTabs = async () => {
  await load("/explore");
  fireEvent.changeText(screen.getByTestId("search"), "sociology");
  await visit("/myworld");
  await visit("/profile");
};

it("is still needed: without it the router mounts the whole app again on Forward", async () => {
  withFix = false;
  await threeTabs();
  await browser("back");
  expect(mounted.app).toBe(1);
  await browser("forward");
  expect(address()).toBe("/profile");
  // If this fails after an Expo Router upgrade, the router was fixed and WebHistoryKeepsApp can go.
  expect(mounted.app).toBe(2);
});

it("keeps the app and typed text through Back and Forward", async () => {
  await threeTabs();
  for (const [step, path] of [["back", "/myworld"], ["forward", "/profile"], ["back", "/myworld"], ["back", "/explore"]] as const) {
    await browser(step);
    expect(address()).toBe(path);
  }
  expect(screen.getByTestId("search").props.value).toBe("sociology");
  expect(mounted).toMatchObject({ app: 1, tabs: 1, explore: 1 });
});

it("keeps the app after a refresh, when the router knows no earlier page", async () => {
  await threeTabs();
  // The page starts again; the browser keeps its history.
  app.unmount();
  for (const name of Object.keys(mounted)) delete mounted[name];
  await load(address());
  for (const [step, path] of [["back", "/myworld"], ["back", "/explore"], ["forward", "/myworld"], ["forward", "/profile"]] as const) {
    await browser(step);
    expect(address()).toBe(path);
  }
  expect(mounted).toEqual({ app: 1, tabs: 1, profile: 1, myworld: 1, explore: 1 });
});

it("opens another field as a new page and keeps the layouts around it", async () => {
  await load("/explore/field/A");
  await visit("/explore/field/B");
  await browser("back");
  await browser("forward");
  expect(address()).toBe("/explore/field/B");
  expect(screen.getByText("field B")).toBeTruthy();
  expect(mounted).toMatchObject({ app: 1, tabs: 1, "field A": 1, "field B": 2 });
});

it("does nothing in the phone app", async () => {
  Platform.OS = "ios";
  await threeTabs();
  await browser("back");
  await browser("forward");
  expect(address()).toBe("/profile");
  expect(mounted.app).toBe(2);
});
