/**
 * A school's login card opens /settings/my-school?claim=CODE. Signed out, the
 * code goes with the student to sign-up and sign-in, is used once, and is never
 * left where the next person on the device would find it.
 * The address is a fake with the same rules as the router: replace changes it,
 * setParams edits it.
 */
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

const mockUrl = { path: "/", query: {} as Record<string, string> };
const mockListeners = new Set<() => void>();
const mockReplace = jest.fn();
const mockStored: string[] = [];
let mockUser: Record<string, unknown> | null = null;
const mockGo = (href: string) => {
  const [path, query = ""] = href.split("?");
  mockUrl.path = path.replace(/\/\([a-z]+\)/g, "") || "/";
  mockUrl.query = Object.fromEntries(new URLSearchParams(query));
  mockListeners.forEach((l) => l());
};
const mockRouter = {
  replace: (href: string) => { mockReplace(href); mockGo(href); },
  push: jest.fn(),
  back: jest.fn(),
  setParams: (patch: Record<string, string | undefined>) => {
    mockUrl.query = Object.fromEntries(Object.entries({ ...mockUrl.query, ...patch }).filter(([, v]) => v !== undefined)) as Record<string, string>;
    mockListeners.forEach((l) => l());
  },
};
jest.mock("expo-router", () => {
  const R = jest.requireActual("react");
  const useQuery = () => {
    const [, bump] = R.useReducer((n: number) => n + 1, 0);
    R.useEffect(() => { mockListeners.add(bump); return () => { mockListeners.delete(bump); }; }, []);
    return mockUrl.query;
  };
  function Tabs() { return null; }
  Tabs.Screen = function Screen() { return null; };
  function Stack() { return null; }
  Stack.Screen = function Screen() { return null; };
  return {
    Stack,
    useRouter: () => mockRouter,
    usePathname: () => mockUrl.path,
    useLocalSearchParams: useQuery,
    useGlobalSearchParams: useQuery,
    useFocusEffect: (cb: () => void) => R.useEffect(cb, [cb]),
    Tabs,
  };
});
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (cb: () => void) => jest.requireActual("react").useEffect(cb, [cb]),
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async () => null,
    setItem: async (k: string, v: string) => void mockStored.push(k, v),
    removeItem: async () => {},
    multiRemove: async () => {},
  },
}));
const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
const mockGuest = jest.fn();
const mockClaim = jest.fn();
let mockLoading = false;
let mockSignedInAs: Record<string, unknown> | null = null;
jest.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: mockUser, loading: mockLoading, refreshUser: jest.fn(),
    signInEmail: (...a: unknown[]) => mockSignIn(...a),
    signUpEmail: (...a: unknown[]) => mockSignUp(...a),
    signInGuest: () => mockGuest(),
  }),
}));
jest.mock("@/lib/sessionProfile", () => ({ getSavedSessionProfile: async () => mockSignedInAs }));
jest.mock("@/lib/provisioningData", () => ({
  studentAccountApi: {
    claim: (...a: unknown[]) => mockClaim(...a),
    affiliate: jest.fn(),
    listConsentRequests: async () => [],
    getConsentRequests: async () => [],
  },
}));
jest.mock("@/lib/api", () => ({
  request: jest.fn(async () => null),
  API: { requestEmailVerificationCode: async () => ({}), requestPasswordReset: async () => ({}), confirmPasswordReset: async () => ({}) },
}));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: () => null }));
jest.mock("../src/components/shell/ReferenceShell", () => ({ ReferenceShell: () => null }));
jest.mock("../src/components/shell/SkipToContent", () => ({ SkipToContent: () => null }));
jest.mock("../src/components/shell/WebPageRegions", () => ({
  TabPage: () => null,
  WebMainRegion: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/hooks/useResponsive", () => ({
  useSidebarNav: () => false,
  useResponsive: () => ({ isDesktop: false, isTablet: false, isMobile: true, width: 390, height: 844 }),
}));
jest.mock("@/hooks/useAdminLanding", () => ({ useAdminLanding: () => ({ ready: true, adminHref: "/dashboard" }) }));
jest.mock("../src/lib/accountType", () => ({
  ...jest.requireActual("../src/lib/accountType"),
  useEffectiveAccountType: () => ({ accountType: "student", hydrated: true }),
}));

/* eslint-disable import/first */
import AuthLayout from "../app/(auth)/_layout";
import SignUpPage from "../app/(auth)/signup";
import TabsLayout from "../app/(tabs)/_layout";
import {
  CLAIM_LEGAL_NOTE, CLAIM_SIGN_IN_NOTE, CLAIM_SIGN_UP_NOTE, normaliseClaimCode, withClaimCode,
} from "../src/lib/claimLink";
import AuthScreen from "../src/screens/AuthScreen";
import ForgotPasswordScreen from "../src/screens/ForgotPasswordScreen";
import MySchoolScreen from "../src/screens/MySchoolScreen";
import SignUpScreen from "../src/screens/SignUpScreen";
import { ThemeProvider } from "../src/theme";
/* eslint-enable import/first */

const CODE = "PROBE-SS2-0123456789AB";
const FIELD = "SCHOOL-SS1-XXXXXXXX";
const flush = () => act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
const open = async (el: React.ReactElement, href: string) => {
  mockGo(href);
  mockReplace.mockClear();
  const view = render(<ThemeProvider>{el}</ThemeProvider>);
  await flush();
  return view;
};
const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getByText(name)); });
  await flush();
};
const field = () => screen.getByPlaceholderText(FIELD).props.value;
const lastHref = () => mockReplace.mock.calls.at(-1)?.[0];
const student = { id: "s1", auth_provider: "email", account_type: "student", onboarding_completed: true, account_type_selected_at: "2026-11-01" };

beforeEach(() => {
  mockUser = null;
  mockLoading = false;
  mockSignedInAs = null;
  mockStored.length = 0;
  mockReplace.mockClear();
  for (const m of [mockSignIn, mockSignUp, mockGuest, mockClaim]) m.mockReset().mockResolvedValue(undefined);
});
// Whatever a test did, the code was never written to storage on the device.
afterEach(() => expect(mockStored.join(" ")).not.toContain(CODE));

describe("which values count as a claim code", () => {
  it.each([CODE, "PROBE-JS1-1A2B3C4D", "ÉCOLE-SS1-1A2B3C4D5E6F"])("accepts %s", (code) => {
    expect(normaliseClaimCode(` ${code.toLowerCase()} `)).toBe(code);
  });
  it.each(["", "A", "../../admin", "https://x.test", "A B C D E F", "<script>", "A&next=/admin", `A${"B".repeat(64)}`, undefined, null])("refuses %s", (value) => {
    expect(normaliseClaimCode(value)).toBe("");
    expect(withClaimCode("/x", value)).toBe("/x");
  });
});

describe("opening the card's link", () => {
  it("signed out: goes to sign-up with the code and nothing else from the address", async () => {
    await open(<TabsLayout />, `/settings/my-school?claim=${CODE}&utm=x&next=/admin`);
    expect(mockReplace.mock.calls).toEqual([[`/(auth)/signup?claim=${CODE}`]]);
  });
  it.each([
    ["a value that is not a code", "/settings/my-school?claim=../../admin"],
    ["another page", `/explore?claim=${CODE}`],
    ["no code", "/settings/my-school"],
  ])("signed out, %s: plain sign-in", async (_n, href) => {
    await open(<TabsLayout />, href);
    expect(mockReplace.mock.calls).toEqual([["/(auth)/sign-in"]]);
  });
  it("signed in but not set up yet: setup keeps the code", async () => {
    mockUser = { ...student, onboarding_completed: false };
    await open(<TabsLayout />, `/settings/my-school?claim=${CODE}`);
    expect(mockReplace.mock.calls).toEqual([[`/(auth)/onboarding?claim=${CODE}`]]);
  });
  // What the browser does on a cold load: with no tab on screen yet the router
  // rewrites the address to the first tab before the session check has finished.
  const coldLoad = async (user: Record<string, unknown> | null) => {
    mockLoading = true;
    const view = await open(<TabsLayout />, `/settings/my-school?claim=${CODE}`);
    await act(async () => mockGo("/build"));
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.getByText("Loading your account…")).toBeTruthy();
    mockLoading = false;
    mockUser = user;
    view.rerender(<ThemeProvider><TabsLayout /></ThemeProvider>);
    await flush();
    return view;
  };
  it("signed out, cold load: the code outlasts the session check", async () => {
    await coldLoad(null);
    expect(mockReplace.mock.calls).toEqual([[`/(auth)/signup?claim=${CODE}`]]);
  });
  it("signed in, cold load, then signed out: the code is not handed on", async () => {
    const view = await coldLoad(student);
    expect(mockReplace).not.toHaveBeenCalled();
    mockUser = null;
    view.rerender(<ThemeProvider><TabsLayout /></ThemeProvider>);
    await flush();
    expect(mockReplace.mock.calls).toEqual([["/(auth)/sign-in"]]);
  });
  it("signing out there does not hand the code to the next person", async () => {
    mockUser = student;
    const view = await open(<TabsLayout />, `/settings/my-school?claim=${CODE}`);
    expect(mockReplace).not.toHaveBeenCalled();
    mockUser = null;
    view.rerender(<ThemeProvider><TabsLayout /></ThemeProvider>);
    await flush();
    expect(mockReplace.mock.calls).toEqual([["/(auth)/sign-in"]]);
  });
});

describe("refreshing during setup", () => {
  const refresh = async (user: Record<string, unknown> | null, during = "/onboarding") => {
    mockLoading = true;
    const view = await open(<AuthLayout />, `/onboarding?claim=${CODE}`);
    await act(async () => mockGo(during));
    mockLoading = false;
    mockUser = user;
    view.rerender(<ThemeProvider><AuthLayout /></ThemeProvider>);
    await flush();
    return view;
  };
  it("the redirect back to setup keeps the code", async () => {
    await refresh({ ...student, onboarding_completed: false }, "/");
    expect(mockReplace.mock.calls[0]).toEqual([`/(auth)/onboarding?claim=${CODE}`]);
    expect(mockUrl).toEqual({ path: "/onboarding", query: { claim: CODE } });
  });
  it("puts the code back for the signed-in student", async () => {
    await refresh({ ...student, onboarding_completed: false });
    expect(mockUrl).toEqual({ path: "/onboarding", query: { claim: CODE } });
    expect(mockReplace).not.toHaveBeenCalled();
  });
  it("does not when nobody is signed in any more", async () => {
    await refresh(null);
    expect(mockReplace.mock.calls).toEqual([["/(auth)/sign-in"]]);
    expect(mockUrl.query).toEqual({});
  });
  it("the next person to sign in on the same page is not given it", async () => {
    const view = await refresh(null);
    mockUser = { ...student, id: "s2", onboarding_completed: false };
    view.rerender(<ThemeProvider><AuthLayout /></ThemeProvider>);
    await flush();
    expect(lastHref()).toBe("/(auth)/onboarding");
    expect(mockUrl.query).toEqual({});
  });
});

describe("sign-up", () => {
  it("the first page says what the code is for and offers sign-in with it", async () => {
    await open(<SignUpPage />, `/signup?claim=${CODE}`);
    expect(screen.getByText(CLAIM_LEGAL_NOTE)).toBeTruthy();
    await press("Already have an account? Sign in");
    expect(lastHref()).toBe(`/(auth)/sign-in?claim=${CODE}`);
  });
  it("without a code the first page is as before", async () => {
    await open(<SignUpPage />, "/signup");
    expect(screen.queryByText(CLAIM_LEGAL_NOTE)).toBeNull();
    expect(screen.queryByText("Already have an account? Sign in")).toBeNull();
  });
  const create = async () => {
    for (const [label, value] of [["First name", "Ada"], ["Last name", "Obi"], ["Email address", "a@example.test"], ["Password", "Example-1234"], ["Confirm password", "Example-1234"]]) {
      fireEvent.changeText(screen.getByLabelText(new RegExp(`^${label}`)), value);
    }
    fireEvent.changeText(screen.getByPlaceholderText("DD/MM/YYYY"), "01/01/2008");
    await press(/Send email code/);
    fireEvent.changeText(screen.getByPlaceholderText("123456"), "000000");
    await press(/Verify & create/);
  };
  it("uses the code once and leaves it out of the next address", async () => {
    await open(<SignUpScreen />, `/signup?claim=${CODE}`);
    expect(field()).toBe(CODE);
    expect(screen.getByText(CLAIM_SIGN_UP_NOTE)).toBeTruthy();
    await create();
    expect(mockClaim.mock.calls).toEqual([[{ code: CODE }]]);
    expect(lastHref()).toBe("/(auth)/onboarding");
  });
  it("keeps the code through setup when it could not be used", async () => {
    mockClaim.mockRejectedValue(new Error("offline"));
    await open(<SignUpScreen />, `/signup?claim=${CODE}`);
    await create();
    expect(lastHref()).toBe(`/(auth)/onboarding?claim=${CODE}`);
  });
  it("Sign in and Back keep it; clearing the field removes it from the address", async () => {
    await open(<SignUpScreen />, `/signup?claim=${CODE}`);
    await press("Log in");
    expect(lastHref()).toBe(`/(auth)/sign-in?claim=${CODE}`);
    mockGo(`/signup?claim=${CODE}`);
    await press(/Back/);
    expect(lastHref()).toBe(`/?claim=${CODE}`);
    await act(async () => mockGo(`/signup?claim=${CODE}`));
    fireEvent.changeText(screen.getByPlaceholderText(FIELD), "");
    expect(mockUrl.query).toEqual({});
    expect(field()).toBe("");
    expect(screen.queryByText(CLAIM_SIGN_UP_NOTE)).toBeNull();
  });
});

describe("sign-in", () => {
  const logIn = async () => {
    fireEvent.changeText(screen.getByPlaceholderText("you@example.com"), "a@example.test");
    fireEvent.changeText(screen.getByPlaceholderText("Password"), "Example-1234");
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Log in" })); });
    await flush();
  };
  it("survives a wrong password, then is used once", async () => {
    mockSignIn.mockRejectedValueOnce(new Error("Invalid email or password"));
    await open(<AuthScreen />, `/sign-in?claim=${CODE}`);
    expect(screen.getByText(CLAIM_SIGN_IN_NOTE)).toBeTruthy();
    await logIn();
    expect(mockClaim).not.toHaveBeenCalled();
    expect(field()).toBe(CODE);
    expect(mockUrl.query).toEqual({ claim: CODE });
    await logIn();
    expect(mockClaim.mock.calls).toEqual([[{ code: CODE }]]);
    expect(lastHref()).toBe("/(tabs)/home");
  });
  it.each(["institution_admin", "educator"])("a %s who opens a card does not take over the student's account", async (account_type) => {
    mockSignedInAs = { account_type };
    await open(<AuthScreen />, `/sign-in?claim=${CODE}`);
    await logIn();
    expect(mockClaim).not.toHaveBeenCalled();
  });
  it("goes with the student to the reset page and back", async () => {
    const view = await open(<AuthScreen />, `/sign-in?claim=${CODE}`);
    await press("Forgot password?");
    expect(lastHref()).toBe(`/(auth)/forgot-password?intent=reset&claim=${CODE}`);
    view.unmount();
    await open(<ForgotPasswordScreen />, lastHref());
    await press("Back");
    expect(lastHref()).toBe(`/(auth)/sign-in?claim=${CODE}`);
  });
  it("a guest is shown the code on My school, not Explore", async () => {
    await open(<AuthScreen initialMode="welcome" />, `/?claim=${CODE}`);
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Search" })); });
    await flush();
    expect(lastHref()).toBe(`/(tabs)/settings/my-school?from=guest&claim=${CODE}`);
  });
  it("a guest without a code still opens Explore", async () => {
    await open(<AuthScreen initialMode="welcome" />, "/");
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Search" })); });
    await flush();
    expect(lastHref()).toBe("/(tabs)/explore");
  });
});

describe("My school", () => {
  it("clears the field and the address once the code is used", async () => {
    mockUser = student;
    await open(<MySchoolScreen />, `/settings/my-school?claim=${CODE}`);
    expect(screen.getByPlaceholderText("Claim code").props.value).toBe(CODE);
    await press("Claim my account");
    expect(mockClaim).toHaveBeenCalledTimes(1);
    expect(screen.getByPlaceholderText("Claim code").props.value).toBe("");
    expect(mockUrl.query).toEqual({});
  });
  it("keeps the code when it could not be used, and takes a second card's code", async () => {
    mockUser = student;
    mockClaim.mockRejectedValue(new Error("offline"));
    await open(<MySchoolScreen />, `/settings/my-school?claim=${CODE}`);
    await press("Claim my account");
    expect(screen.getByPlaceholderText("Claim code").props.value).toBe(CODE);
    await act(async () => mockGo("/settings/my-school?claim=PROBE-SS3-AAAABBBBCCCC"));
    expect(screen.getByPlaceholderText("Claim code").props.value).toBe("PROBE-SS3-AAAABBBBCCCC");
  });
});
