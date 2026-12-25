/**
 * The pages people meet when something is missing, closed or broken, run in the
 * real expo-router: not-found, the closed shop, and the phone app's error screen.
 */
import fs from "fs";
import path from "path";
import React from "react";
import { Text } from "react-native";
// Before expo-router/testing-library, which swaps the Reanimated mock for an empty one.
import { ThemeProvider } from "@/theme";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Slot } from "expo-router";

// jest.setup.ts stubs expo-router for every suite; this one needs the real one.
jest.mock("expo-router", () => jest.requireActual("expo-router"));
jest.mock("react-native-screens", () => {
  const { View } = jest.requireActual("react-native");
  const known: Record<string, unknown> = {
    __esModule: true, featureFlags: { experiment: {} }, compatibilityFlags: {},
    enableScreens: () => undefined, screensEnabled: () => true, isSearchBarAvailableForCurrentPlatform: false,
  };
  return new Proxy(known, { get: (target, key) => (key in target ? target[key as string] : View) });
});
jest.mock("expo-glass-effect", () => ({ isLiquidGlassAvailable: () => false, GlassView: () => null }));
const mockReload = jest.fn();
jest.mock("expo", () => ({ ...jest.requireActual("expo"), reloadAppAsync: (reason: string) => mockReload(reason) }));
let mockUser: Record<string, unknown> | null = null;
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, loading: false }) }));
jest.mock("@/lib/accountType", () => ({
  ...jest.requireActual("@/lib/accountType"),
  useEffectiveAccountType: (type?: string) => ({ accountType: type ?? "student", hydrated: true }),
}));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { learningGameEnabled: false, myWorldLive: false, jsUserTypes: false } }));
jest.mock("@/screens/MerchandiseScreen", () => {
  const { Text: T } = jest.requireActual("react-native");
  return function Shop() { return <T>the shop</T>; };
});
jest.mock("@/lib/logger", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

import { AppErrorBoundary } from "../src/components/AppErrorBoundary";
import { featureFlags } from "../src/lib/featureFlags";
import { logger } from "../src/lib/logger";
import NotFoundRoute from "../app/+not-found";
import MerchandiseRoute from "../app/merchandise/index";

const flags = featureFlags as { learningGameEnabled: boolean };
const SECRET = "Cannot read 'x' of user ada@example.test";
let broken = true;
const page = (name: string) => function Page() { return <Text>{name}</Text>; };
function BrokenPage() {
  if (broken) throw new Error(SECRET);
  return <Text>repaired</Text>;
}
const settle = () => act(async () => { await Promise.resolve(); });

async function open(initialUrl: string) {
  const app = renderRouter({
    _layout: () => <AppErrorBoundary><ThemeProvider><Slot /></ThemeProvider></AppErrorBoundary>,
    index: page("front door"),
    "(tabs)/home/index": page("student home"),
    "merchandise/index": MerchandiseRoute,
    "broken/index": BrokenPage,
    "+not-found": NotFoundRoute,
  } as never, { initialUrl });
  await settle();
  return () => app.getPathname();
}
const press = async (name: string) => {
  fireEvent.press(screen.getByRole("button", { name }));
  await settle();
};

let consoleError: jest.SpyInstance;
beforeEach(() => {
  consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  mockUser = null;
  broken = true;
  flags.learningGameEnabled = false;
  mockReload.mockReset().mockResolvedValue(undefined);
  (logger.error as jest.Mock).mockClear();
});
afterEach(() => consoleError.mockRestore());

describe("unknown addresses", () => {
  it.each([
    ["a signed-out visitor", null, "/", "front door"],
    ["a student", "student", "/home", "student home"],
    // "/" is the app's own router to the admin home.
    ["a school admin", "institution_admin", "/", "front door"],
  ])("show Page not found and take %s Home", async (_who, accountType, path_, text) => {
    mockUser = accountType ? { id: "u1", account_type: accountType } : null;
    const pathname = await open("/no-such-page");
    expect(screen.getByRole("header", { name: "Page not found" })).toBeTruthy();
    expect(screen.queryByText(/Unmatched|sitemap/i)).toBeNull();
    await press("Go to Home");
    expect(pathname()).toBe(path_);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it("does not flash on a retired address the route guard is about to move", async () => {
    await open("/community");
    expect(screen.queryByText("Page not found")).toBeNull();
  });
});

it("keeps Expo Router's file-listing sitemap out of the app", () => {
  const { expo } = JSON.parse(fs.readFileSync(path.join(__dirname, "../app.json"), "utf8"));
  const router = expo.plugins.find((p: unknown) => (Array.isArray(p) ? p[0] : p) === "expo-router");
  expect(router[1].sitemap).toBe(false);
});

describe("merchandise", () => {
  it("never draws the shop while the learning game is off", async () => {
    await open("/merchandise");
    expect(screen.queryByText("the shop")).toBeNull();
    expect(screen.getByRole("header", { name: "This page is not open yet" })).toBeTruthy();
    expect(screen.queryByText(/not part of/)).toBeNull();
  });
  it("opens when the learning game is on", async () => {
    flags.learningGameEnabled = true;
    await open("/merchandise");
    expect(screen.getByText("the shop")).toBeTruthy();
  });
});

describe("phone app error screen", () => {
  it("is plain, hides the error text and logs it", async () => {
    await open("/broken");
    expect(screen.getByRole("header", { name: "Something went wrong" })).toBeTruthy();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/ada@example|Cannot read/);
    expect(logger.error).toHaveBeenCalledWith("ErrorBoundary caught error", expect.objectContaining({ errorMessage: SECRET }));
  });
  it("Go to Home leaves the broken page", async () => {
    const pathname = await open("/broken");
    await press("Go to Home");
    expect(pathname()).toBe("/home");
    expect(screen.getByText("student home")).toBeTruthy();
  });
  it("Reload restarts the app, and retries in place if that is refused", async () => {
    await open("/broken");
    await press("Reload app");
    expect(mockReload).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Something went wrong")).toBeTruthy();
    broken = false;
    mockReload.mockRejectedValue(new Error("no"));
    await press("Reload app");
    expect(screen.getByText("repaired")).toBeTruthy();
  });
});

it("wraps the whole app at the root", () => {
  const layout = fs.readFileSync(path.join(__dirname, "../app/_layout.tsx"), "utf8");
  expect(layout).toMatch(/<AppErrorBoundary>\s*<DatabaseProvider>[\s\S]*<\/DatabaseProvider>\s*<\/AppErrorBoundary>/);
});
