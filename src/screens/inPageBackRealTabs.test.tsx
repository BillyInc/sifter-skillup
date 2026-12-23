/**
 * The in-page Back on My school and Application windows, run inside the real
 * tabs layout and the real expo-router history. Nothing about the router is
 * mocked: the tab history starts at Explore, so after a link or a refresh
 * canGoBack() is true and router.back() would land on Explore.
 */
import React from "react";
import { Text } from "react-native";
// Before expo-router/testing-library, which swaps the Reanimated mock for an empty one.
import { ThemeProvider, useTheme } from "@/theme";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { router, Stack } from "expo-router";
import { AA_NORMAL_TEXT, contrastRatio } from "@/theme/contrast";

// jest.setup.ts stubs expo-router for every suite; this one needs the real one.
jest.mock("expo-router", () => jest.requireActual("expo-router"));
// react-native-screens does not load under Jest here. Drawing only: the
// navigators and their history are the real ones.
jest.mock("react-native-screens", () => {
  const { View } = jest.requireActual("react-native");
  const known: Record<string, unknown> = {
    __esModule: true,
    featureFlags: { experiment: {} },
    compatibilityFlags: {},
    enableScreens: () => undefined,
    screensEnabled: () => true,
    isSearchBarAvailableForCurrentPlatform: false,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as string] : View) });
});
jest.mock("expo-glass-effect", () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
jest.mock("@/hooks/useAuth", () => {
  const user = {
    id: "u1", email: "a@b.c", auth_provider: "email", account_type: "student", onboarding_completed: true,
  };
  return { useAuth: () => ({ user, loading: false, refreshUser: jest.fn() }) };
});
jest.mock("@/lib/accountType", () => ({
  useEffectiveAccountType: () => ({ accountType: "student", hydrated: true }),
  needsLegacyTypeSelection: () => false,
}));
jest.mock("@/components/shell/ReferenceShell", () => ({
  ReferenceShell: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/lib/provisioningData", () => ({
  studentAccountApi: {
    listConsentRequests: jest.fn().mockResolvedValue([
      { id: "r1", schoolId: "s1", schoolName: "Test school", scope: "progress" },
    ]),
    affiliate: jest.fn().mockResolvedValue({ schoolId: "s1", schoolName: "Test school" }),
    grantConsent: jest.fn().mockResolvedValue(undefined),
  },
}));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getApplicationWindows: jest.fn().mockResolvedValue({ status: "real", data: [] }),
    getMyAffiliations: jest.fn().mockResolvedValue({ status: "real", data: [] }),
  },
}));
jest.mock("@/components/careerIntelligence", () => ({
  DataStateView: () => null,
  ApplicationWindowCard: () => null,
  SubscribeButton: () => null,
}));
jest.mock("@/components/careerIntelligence/CareerDisclaimer", () => () => null);

import TabsLayout, { unstable_settings } from "../../app/(tabs)/_layout";
import OpportunitiesStack from "../../app/(tabs)/opportunities/_layout";
import MySchoolScreen from "./MySchoolScreen";
import ApplicationWindowsScreen from "./careerIntelligence/ApplicationWindowsScreen";

let setMode: ReturnType<typeof useTheme>["setMode"];
let palette: ReturnType<typeof useTheme>["colors"];
function ThemeProbe() {
  const theme = useTheme();
  palette = theme.colors;
  setMode = theme.setMode;
  return null;
}
const hubMounts = jest.fn();
function Hub() {
  React.useEffect(() => { hubMounts(); }, []);
  return <Text>hub</Text>;
}
const page = (name: string) => function Page() { return <Text>{name}</Text>; };

let pathname: () => string;
const settle = () => act(async () => { await Promise.resolve(); });
const open = async (initialUrl: string) => {
  const app = renderRouter({
    "(tabs)/_layout": { default: TabsLayout, unstable_settings },
    "(tabs)/explore/_layout": () => <Stack screenOptions={{ headerShown: false }} />,
    "(tabs)/explore/index": page("explore"),
    "(tabs)/settings/index": page("settings"),
    "(tabs)/settings/my-school": MySchoolScreen,
    "(tabs)/opportunities/_layout": OpportunitiesStack,
    "(tabs)/opportunities/index": Hub,
    "(tabs)/opportunities/windows": ApplicationWindowsScreen,
  } as never, {
    initialUrl,
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <ThemeProvider><ThemeProbe />{children}</ThemeProvider>
    ),
  });
  pathname = () => app.getPathname();
  await settle();
};
const pressBack = async () => {
  fireEvent.press(screen.getByRole("button", { name: "Back" }));
  await settle();
};

beforeEach(() => hubMounts.mockClear());

describe.each([
  ["My school", "/settings/my-school", "/settings"],
  ["Application windows", "/opportunities/windows", "/opportunities"],
])("%s Back in the real tabs", (_name, path, parent) => {
  it("goes to its parent, not Explore, when opened from a link", async () => {
    await open(path);
    expect(pathname()).toBe(path);
    // The state that made the old canGoBack() fallback unreachable.
    expect(router.canGoBack()).toBe(true);
    await pressBack();
    expect(pathname()).toBe(parent);
  });

  it("goes to its parent when opened from there", async () => {
    await open(parent);
    act(() => router.push(path as never));
    await settle();
    expect(pathname()).toBe(path);
    await pressBack();
    expect(pathname()).toBe(parent);
  });
});

it("Application windows returns to the hub already open, so its filters are kept", async () => {
  await open("/opportunities");
  act(() => router.push("/opportunities/windows" as never));
  await settle();
  await pressBack();
  expect(pathname()).toBe("/opportunities");
  expect(hubMounts).toHaveBeenCalledTimes(1);
});

describe.each(["light", "dark"] as const)("My school buttons in %s mode", (mode) => {
  const flat = (style: unknown): Record<string, any> => Object.assign({}, ...[style].flat(Infinity as 1).filter(Boolean) as object[]);
  const ratio = (label: string) => {
    const text = screen.getAllByText(label).at(-1)!;
    let node = text.parent;
    while (node && !flat(node.props.style).backgroundColor) node = node.parent;
    const fill = flat(node!.props.style).backgroundColor;
    return contrastRatio(flat(text.props.style).color, fill === "transparent" ? palette.surface.subtle : fill);
  };

  it("have readable labels", async () => {
    await open("/settings/my-school");
    act(() => setMode(mode));
    for (const label of ["Claim my account", "Link school", "Share", "Keep private"]) {
      expect([label, ratio(label) >= AA_NORMAL_TEXT]).toEqual([label, true]);
    }
    // Once linked, the chosen sharing option is the filled one.
    fireEvent.changeText(screen.getByPlaceholderText("School code"), "ABC");
    fireEvent.press(screen.getByText("Link school"));
    await settle();
    expect([ratio("Share"), ratio("Keep private")].every((r) => r >= AA_NORMAL_TEXT)).toBe(true);
    fireEvent.press(screen.getAllByText("Share").at(-1)!);
    await settle();
    expect([ratio("Share"), ratio("Keep private")].every((r) => r >= AA_NORMAL_TEXT)).toBe(true);
  });
});
