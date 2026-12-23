/**
 * @jest-environment jsdom
 *
 * Two people, one browser tab. The real root layout and the router's real web
 * history code; the providers around them and the pages are fake. Each page has
 * one text box, so whatever is still typed in one of them can be read back. Like
 * My school and Explore, a page fills its box from its parameter and uses it.
 */
import React from "react";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { Platform, TextInput } from "react-native";
import { router, Stack, Tabs, useLocalSearchParams } from "expo-router";

jest.mock("expo-router/testing-library", () => {
  // Used by the router and React Native, and missing in jsdom.
  const { TextDecoder, TextEncoder } = jest.requireActual("util");
  const { setImmediate, clearImmediate } = jest.requireActual("timers");
  Object.assign(globalThis, { TextDecoder, TextEncoder, setImmediate, clearImmediate });
  return jest.requireActual("expo-router/testing-library");
});
jest.mock("expo-router", () => jest.requireActual("expo-router"));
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

// Who is signed in. The rest of the root layout has no part in this.
let mockSetUser: (id: string | null) => void = () => undefined;
let mockFirstUser: string | null = null;
jest.mock("@/hooks/useAuth", () => {
  const R = jest.requireActual("react");
  const { setTabPerson } = jest.requireActual("../../lib/tabPerson");
  const Auth = R.createContext({ user: null });
  return {
    useAuth: () => R.useContext(Auth),
    AuthProvider: ({ children }: { children: React.ReactNode }) => {
      const [id, setId] = R.useState(mockFirstUser);
      const [visit, setVisit] = R.useState(0);
      // A new object each time, as after a profile refresh.
      mockSetUser = (next) => { setTabPerson(next); setId(next); setVisit(visit + 1); };
      return R.createElement(Auth.Provider, { value: { user: id ? { id, visit } : null } }, children);
    },
  };
});
const mockAround = ({ children }: { children?: React.ReactNode }) => children ?? null;
const mockNothing = () => null;
jest.mock("react-native-get-random-values", () => ({}));
jest.mock("fast-text-encoding", () => ({}));
jest.mock("@ethersproject/shims", () => ({}));
jest.mock("react-native-url-polyfill/auto", () => ({}));
jest.mock("react-native-gesture-handler", () => ({ GestureHandlerRootView: (p: object) => mockAround(p) }));
jest.mock("@tanstack/react-query", () => ({ QueryClientProvider: (p: object) => mockAround(p) }));
jest.mock("../AppErrorBoundary", () => ({ AppErrorBoundary: (p: object) => mockAround(p) }));
jest.mock("../OfflineBanner", () => ({ OfflineBanner: () => mockNothing() }));
jest.mock("../DatabaseProvider", () => ({ DatabaseProvider: (p: object) => mockAround(p) }));
jest.mock("../../theme", () => ({ ThemeProvider: (p: object) => mockAround(p) }));
jest.mock("../animations", () => ({ ThemeCrossfade: (p: object) => mockAround(p), SharedElementProvider: (p: object) => mockAround(p) }));
jest.mock("../../theme/fonts", () => ({ useCompassFonts: () => true }));
jest.mock("../../lib/queryClient", () => ({ queryClient: {} }));
jest.mock("../../lib/config", () => ({ PRIVY_ENABLED: false }));
jest.mock("../../lib/privy", () => ({ AppPrivyProvider: (p: object) => mockAround(p) }));
jest.mock("../careerIntelligence/Toast", () => ({ ToastProvider: (p: object) => mockAround(p) }));
jest.mock("../RefusalToasts", () => ({ RefusalToasts: () => mockNothing() }));
jest.mock("../RouteIntegrityGuard", () => ({ RouteIntegrityGuard: () => mockNothing() }));
jest.mock("../LegalAcceptanceGate", () => ({ __esModule: true, default: () => mockNothing() }));

/* eslint-disable-next-line import/first */
import { useAuth } from "@/hooks/useAuth";
/* eslint-disable-next-line import/first */
import { setTabPerson } from "@/lib/tabPerson";
/* eslint-disable-next-line import/first */
import RootLayout from "../../../app/_layout";

/** Everything a page or the frame around it showed, with who it was shown to. */
let shown: string[] = [];
let used: string[] = [];
function Box({ name }: { name: string }) {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ claim?: string; q?: string }>();
  const given = (name === "shell" ? undefined : params.claim ?? params.q) ?? "";
  const [text, setText] = React.useState(given);
  React.useEffect(() => { if (given) setText(given); }, [given]);
  React.useEffect(() => { if (text) used.push(`${user?.id ?? "nobody"} searches "${text}"`); }, [text, user?.id]);
  if (text) shown.push(`${user?.id ?? "nobody"} sees "${text}" in ${name}`);
  return <TextInput testID={name} value={text} onChangeText={setText} />;
}
const page = (name: string) => function Page() { return <Box name={name} />; };
const pages = () => <Stack screenOptions={{ headerShown: false }} />;

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 40)); });
const browser = async (step: "back" | "forward") => { window.history[step](); await settle(); };
const visit = async (href: string) => { act(() => router.push(href as never)); await settle(); };
const signIn = async (id: string | null) => { act(() => mockSetUser(id)); await settle(); };
const type = (name: string, text: string) => fireEvent.changeText(screen.getByTestId(name, { includeHiddenElements: true }), text);
const typed = () => screen.UNSAFE_queryAllByType(TextInput).map((box) => box.props.value).filter(Boolean).sort();
const address = () => window.location.pathname;

const jump = async (steps: number) => { window.history.go(steps); await settle(); };

const open = async (initialUrl: string, user: string | null) => {
  mockFirstUser = user;
  setTabPerson(user);
  renderRouter({
    _layout: RootLayout,
    "(tabs)/_layout": () => <><Box name="shell" /><Tabs backBehavior="fullHistory" screenOptions={{ headerShown: false }} /></>,
    "(tabs)/explore/_layout": pages,
    "(tabs)/explore/index": page("explore"),
    "(tabs)/explore/domain/[id]": page("field"),
    "(tabs)/profile": page("profile"),
    "(tabs)/settings/my-school": page("my-school"),
    "(auth)/_layout": pages,
    "(auth)/sign-in": page("sign-in"),
    "(auth)/signup": page("signup"),
    "(admin)/_layout": pages,
    "(admin)/students": page("students"),
    "merchandise/index": page("merchandise"),
    index: page("front page"),
  } as never, { initialUrl });
  jest.useRealTimers(); // renderRouter turns fake ones on; the browser history needs time to pass.
  await settle();
};

const all = ["secret filter", "secret note", "secret search"];

/** Types in the frame, a tab and a page opened in it, then goes on to `next`. */
const useTheApp = async (next: string) => {
  type("shell", "secret search");
  type("explore", "secret filter");
  await visit("/explore/domain/D078");
  type("field", "secret note");
  await visit("/profile");
  await browser("back");
  await browser("forward");
  await visit(next);
  expect(typed()).toEqual(all);
};
const os = Platform.OS;
beforeEach(() => {
  Platform.OS = "web";
  shown = [];
  used = [];
  sessionStorage.setItem("sifter_tab_person", JSON.stringify({ visit: 0, from: 0 }));
  window.history.pushState(null, "", "/start");
});
afterEach(() => { Platform.OS = os; });

/** The next person looks around: at once, through Back and Forward, and in the tabs. */
const expectNothingOf = async (next: string) => {
  expect(typed()).toEqual([]);
  for (const step of ["back", "forward", "back", "back", "back", "forward"] as const) {
    await browser(step);
    expect([step, address(), typed()]).toEqual([step, address(), []]);
  }
  await visit("/explore");
  expect(typed()).toEqual([]);
  // Not even for one render.
  expect(shown.filter((line) => line.startsWith(next))).toEqual([]);
};

it.each([
  ["signs in", "/sign-in", "ben", "/profile"],
  ["creates an account", "/signup", "ben", "/explore"],
  ["signs in to a workspace", "/sign-in", "admin", "/students"],
])("shows nothing a guest typed to the person who then %s", async (_how, through, next, home) => {
  await open("/explore", "guest_1");
  await useTheApp(through);
  await signIn(next);
  act(() => router.replace(home as never));
  await settle();
  expect(address()).toBe(home);
  await expectNothingOf(next);
});

it.each([
  ["signed out", [null, "ben"]],
  ["was replaced from another tab, without a sign-out here", ["ben"]],
])("shows nothing of one account to the next after the first %s", async (_how, users) => {
  await open("/explore", "ada");
  await useTheApp("/sign-in");
  for (const user of users) await signIn(user);
  await expectNothingOf("ben");
});

it("opens the next person's tabs at their start, not on the page the last one left open", async () => {
  await open("/explore", "guest_1");
  await useTheApp("/sign-in");
  await signIn("ben");
  await browser("back");
  expect(address()).toBe("/profile");
  expect(screen.queryByTestId("field", { includeHiddenElements: true })).toBeNull();
});

it.each([
  ["the admin pages", "/students", "students"],
  ["a page outside every group", "/merchandise", "merchandise"],
  ["the sign-up form", "/signup", "signup"],
])("covers %s", async (_what, path, box) => {
  await open(path, "ada");
  type(box, "secret pupil");
  await signIn("ben");
  expect(typed()).toEqual([]);
  expect(shown.filter((line) => line.startsWith("ben"))).toEqual([]);
});

it("keeps the same person's text through Back, Forward and a refreshed profile", async () => {
  await open("/explore", "ada");
  type("shell", "secret search");
  type("explore", "secret filter");
  await visit("/profile");
  type("profile", "secret note");
  for (const step of ["back", "forward", "back"] as const) {
    await browser(step);
    await signIn("ada");
    expect([address(), typed()]).toEqual([address(), all]);
  }
});

it("does not take signing out and in again as the same person for a new one", async () => {
  await open("/explore", "ada");
  await useTheApp("/sign-in");
  await signIn(null);
  await signIn("ada");
  await browser("back");
  expect([address(), typed()]).toEqual(["/profile", all]);
});

it("still takes the next account for a new person after a refresh", async () => {
  sessionStorage.setItem("sifter_tab_person", JSON.stringify({ person: "ada", visit: 0, from: 0 }));
  await open("/signup", null);
  type("signup", "secret note");
  await signIn("ben");
  expect(typed()).toEqual([]);
  expect(shown.filter((line) => line.startsWith("ben"))).toEqual([]);
});

it("does not take the first sign-in after opening the app for a new person", async () => {
  await open("/signup", null);
  type("signup", "my name");
  await signIn("ada");
  expect(typed()).toEqual(["my name"]);
});

describe("what is in the address", () => {
  const CLAIM = "/settings/my-school?claim=SECRET-1";
  const SEARCH = "/explore?q=secret";
  const fullAddress = () => window.location.pathname + window.location.search;
  const replace = async (href: string) => { act(() => router.replace(href as never)); await settle(); };
  /** The next person goes through the whole history of the tab. */
  const expectNoneOf = async (next: string, steps: number[]) => {
    for (const step of steps) {
      await jump(step);
      expect([step, fullAddress(), typed()]).toEqual([step, address(), []]);
    }
    expect([...shown, ...used].filter((line) => line.startsWith(next))).toEqual([]);
  };

  it("does not hand a refused claim code or a search to the next account", async () => {
    await open("/sign-in?claim=SECRET-1", null);
    await signIn("ada");
    await replace(CLAIM);
    await visit(SEARCH);
    await visit("/profile");
    await replace("/sign-in");
    await signIn(null);
    await signIn("ben");
    await replace("/profile");
    await expectNoneOf("ben", [-1, -1, 1, 1, -2, 2]);
    expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toMatch(/secret/i);
  });

  it("does not hand a guest's search to the account the guest signs in to", async () => {
    await open(SEARCH, "guest_1");
    await visit("/profile");
    await visit("/sign-in");
    await signIn("ben");
    await replace("/profile");
    await expectNoneOf("ben", [-1, -1, 2, -2]);
  });

  it.each([[[]], [[-1]], [[-1, -1]]])("does not have it under a page either, where the address does not show it (Back in the app after %j)", async (steps) => {
    await open(SEARCH, "ada");
    await visit("/explore/domain/D078");
    await visit("/profile");
    await visit("/sign-in");
    await signIn(null);
    await signIn("ben");
    await replace("/profile");
    for (const step of steps) await jump(step);
    for (let i = 0; i < 3 && router.canGoBack(); i++) {
      act(() => router.back());
      await settle();
      expect([fullAddress(), typed()]).toEqual([address(), []]);
    }
    await expectNoneOf("ben", []);
  });

  it.each([["search", SEARCH], ["claim code", CLAIM]])("takes a %s off the page on screen when another tab changes the account", async (_what, href) => {
    await open(href, "ada");
    await signIn("ben");
    expect([fullAddress(), typed()]).toEqual([address(), []]);
    await expectNoneOf("ben", []);
  });

  it("does not show the entries of who left while nobody is signed in", async () => {
    await open(CLAIM, "ada");
    await visit("/sign-in");
    await signIn(null);
    await jump(-1);
    expect(fullAddress()).toBe("/settings/my-school");
  });

  it.each([["a guest", false], ["an account that signed out", true]])("keeps the code the next person after %s goes on with", async (_who, left) => {
    await open("/explore", "guest_1");
    await visit("/sign-in?claim=MY-CODE");
    if (left) await signIn(null);
    act(() => {
      mockSetUser("ben");
      // As AuthScreen does with the code it holds.
      router.replace("/settings/my-school?claim=MY-CODE" as never);
    });
    await settle();
    expect([fullAddress(), typed()]).toEqual(["/settings/my-school?claim=MY-CODE", ["MY-CODE"]]);
    await visit("/profile");
    await jump(-1);
    expect([fullAddress(), typed()]).toEqual(["/settings/my-school?claim=MY-CODE", ["MY-CODE"]]);
  });

  it("keeps everything for the same person, also after signing out and in again", async () => {
    await open(SEARCH, "ada");
    await visit("/profile");
    await jump(-1);
    expect([fullAddress(), typed()]).toEqual([SEARCH, ["secret"]]);
    await jump(1);
    await visit("/sign-in");
    await signIn(null);
    await signIn("ada");
    await jump(-2);
    expect([fullAddress(), typed()]).toEqual([SEARCH, ["secret"]]);
  });
});
