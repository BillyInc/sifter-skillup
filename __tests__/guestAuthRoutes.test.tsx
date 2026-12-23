/**
 * Who may stay on the sign-in, sign-up and forgot-password pages, and where a
 * signed-in person is sent from them and from `/`.
 * Guests are created with onboarding completed, like a finished account.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, waitFor } from "@testing-library/react-native";
import React from "react";

const mockReplace = jest.fn();
const mockRedirect = jest.fn();
const mockPagesMounted = jest.fn();
let mockPath = "/signup";
let mockUser: Record<string, unknown> | null = null;
let mockLoading = false;
jest.mock("expo-router", () => {
  const router = { replace: (href: string) => mockReplace(href) };
  const { Text } = jest.requireActual("react-native");
  const { useEffect } = jest.requireActual("react");
  function Stack() {
    useEffect(() => { mockPagesMounted(); }, []);
    return <Text>auth pages</Text>;
  }
  Stack.Screen = function Screen() { return null; };
  return {
    usePathname: () => mockPath,
    useRouter: () => router,
    useLocalSearchParams: () => ({}),
    useGlobalSearchParams: () => ({}),
    Stack,
    Redirect: function Redirect({ href }: { href: string }) { mockRedirect(href); return null; },
  };
});
const mockTeam = jest.fn();
jest.mock("@/lib/api", () => ({ ...jest.requireActual("@/lib/api"), request: (...args: unknown[]) => mockTeam(...args) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, loading: mockLoading, signOut: jest.fn() }) }));
jest.mock("../src/screens/AuthScreen", () => function AuthScreen() { return null; });
jest.mock("../src/components/brand/IntroCarousel", () => ({ IntroCarousel: () => null }));
jest.mock("../src/components/brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));

import AuthLayout from "../app/(auth)/_layout";
import LandingPage from "../app/index";
import { RouteIntegrityGuard } from "../src/components/RouteIntegrityGuard";
import { clearEducatorProfile } from "../src/lib/educatorProfile";
import { ThemeProvider } from "../src/theme";

const guest = { id: "g1", auth_provider: "guest", account_type: "student", onboarding_completed: true };
const offlineGuest = { id: "guest_1", auth_provider: "guest", onboarding_completed: true };
const done = { auth_provider: "email", onboarding_completed: true, account_type_selected_at: "2026-11-01" };
const student = { id: "s1", ...done, account_type: "student" };
const admin = { id: "a1", ...done, account_type: "institution_admin" };
const fresh = { id: "n1", auth_provider: "email", account_type: "pending", onboarding_completed: false };

const teamOf = (type: string) => ({ organization: { id: "org-1", type, name: "Test Org" }, members: [{ userId: "a1", role: "owner" }] });

const settle = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
const page = (el: React.ReactElement) => <ThemeProvider>{el}</ThemeProvider>;

// The guard listens for browser navigation, which this test window lacks.
const win = globalThis as unknown as Record<string, unknown>;
const listeners = { add: win.addEventListener, remove: win.removeEventListener };
beforeAll(() => { win.addEventListener = jest.fn(); win.removeEventListener = jest.fn(); });
afterAll(() => { win.addEventListener = listeners.add; win.removeEventListener = listeners.remove; });

beforeEach(async () => {
  await AsyncStorage.clear();
  mockReplace.mockClear();
  mockRedirect.mockClear();
  mockPagesMounted.mockClear();
  mockTeam.mockReset().mockRejectedValue(new Error("offline"));
  await clearEducatorProfile("a1");
  mockUser = null;
  mockLoading = false;
});

describe("auth layout", () => {
  it.each([["server guest", guest], ["offline guest", offlineGuest]])("lets a %s stay on every sign-in and sign-up page", async (_n, user) => {
    mockUser = user;
    for (const path of ["/sign-in", "/signup", "/forgot-password"]) {
      mockPath = path;
      const view = render(page(<AuthLayout />));
      await settle();
      expect([path, mockReplace.mock.calls]).toEqual([path, []]);
      expect(view.getByText("auth pages")).toBeTruthy();
      view.unmount();
    }
  });

  it("keeps the sign-up page mounted while a saved guest session loads", async () => {
    // Remounting the pages loses the address: a sign-up link then ended on Explore.
    mockPath = "/signup";
    mockLoading = true;
    const view = render(page(<AuthLayout />));
    await settle();
    mockLoading = false;
    mockUser = guest;
    view.rerender(page(<AuthLayout />));
    await settle();
    expect(mockPagesMounted).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("keeps a guest out of onboarding, which needs an account", async () => {
    mockUser = guest;
    mockPath = "/onboarding";
    render(page(<AuthLayout />));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)/explore"));
  });

  it("sends the new account a guest creates to onboarding", async () => {
    mockUser = guest;
    mockPath = "/signup";
    const view = render(page(<AuthLayout />));
    await settle();
    mockUser = fresh;
    view.rerender(page(<AuthLayout />));
    await settle();
    expect(mockReplace.mock.calls).toEqual([["/(auth)/onboarding"]]);
  });

  it("sends a finished student who opens sign-up to Home", async () => {
    mockUser = student;
    mockPath = "/signup";
    render(page(<AuthLayout />));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)/home"));
  });

  it("sends a guest who signs in to a university workspace straight to its dashboard", async () => {
    mockTeam.mockResolvedValue(teamOf("university"));
    mockUser = guest;
    mockPath = "/sign-in";
    const view = render(page(<AuthLayout />));
    await settle();
    mockUser = admin;
    view.rerender(page(<AuthLayout />));
    await settle();
    // Never the school home first: that is the previous user's empty profile.
    expect(mockReplace.mock.calls).toEqual([["/(admin)/dashboard"]]);
  });
});

describe("front page after logging in there", () => {
  it.each([
    ["school admin", admin, "secondary_school", "/(admin)/guidance"],
    ["admin whose organisation cannot be read", admin, null, "/(admin)/guidance"],
    ["university admin", admin, "university", "/(admin)/dashboard"],
    ["student", student, null, "/(tabs)/home"],
    ["unfinished account", fresh, null, "/(auth)/onboarding"],
  ])("sends a %s to their own home", async (_n, user, org, href) => {
    // What this browser stored earlier never decides; the server does.
    await AsyncStorage.setItem("@levelup_educator_profile_v1:a1", JSON.stringify({ organizationType: org === "university" ? "secondary_school" : "university" }));
    if (org) mockTeam.mockResolvedValue(teamOf(org));
    const view = render(page(<LandingPage />));
    await settle();
    expect(mockRedirect).not.toHaveBeenCalled();
    mockUser = user;
    view.rerender(page(<LandingPage />));
    await settle();
    expect([...new Set(mockRedirect.mock.calls.map(([to]) => to))]).toEqual([href]);
    // Only an admin has an organisation to ask about.
    expect(mockTeam.mock.calls.length > 0).toBe(user === admin);
  });
});

it("lets a guest reset the password of an account they have", async () => {
  mockPath = "/forgot-password";
  mockUser = guest;
  const view = render(<RouteIntegrityGuard />);
  await settle();
  expect(mockReplace).not.toHaveBeenCalled();
  mockUser = student;
  view.rerender(<RouteIntegrityGuard />);
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/(tabs)/home"));
});
