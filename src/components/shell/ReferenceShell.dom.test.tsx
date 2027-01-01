/**
 * @jest-environment jsdom
 *
 * The app shell on web: the selected tab is in the DOM for a screen reader, and
 * the desktop search field does not reopen the overlay it was just closed from,
 * and the page ends above the learning-plan dock on phones and desktop.
 */
import React, { act } from "react";

jest.mock("react-native", () => {
  // jsdom has no matchMedia, which the reduced-motion hook subscribes to.
  (globalThis as any).matchMedia = (() => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
  return jest.requireActual("react-native-web");
});
let mockWidth = 390;
let mockPath = "/explore";
/** A page where the learning plan floats. */
const ROUTE_PAGE = "/explore/domain/D078";
let mockSegments = ["(tabs)", "explore"];
jest.mock("react-native-web/dist/cjs/exports/useWindowDimensions", () => ({ __esModule: true, default: () => ({ width: mockWidth, height: 844, scale: 2, fontScale: 1 }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  usePathname: () => mockPath,
  useSegments: () => mockSegments,
  useLocalSearchParams: () => ({}),
  useGlobalSearchParams: () => ({}),
}));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("../careerIntelligence/PersistentLearningPlanDockPortal", () => jest.requireActual("../careerIntelligence/PersistentLearningPlanDockPortal.web"));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", username: "tester" } }) }));
jest.mock("@/components/account/Avatar", () => () => null);
let mockProfile: unknown = null;
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => mockProfile), wasProfessional: async () => mockWasProfessional }));
let mockWasProfessional = false;
let mockFound: unknown = { status: "empty", data: null };
jest.mock("@/lib/careerData", () => ({ careerData: { searchCareer: jest.fn(async () => mockFound) } }));
jest.mock("@/components/careerIntelligence", () => ({
  ...jest.requireActual("@/components/careerIntelligence/SearchComponents"),
  SearchBar: jest.requireActual("@/components/careerIntelligence/RedesignPrimitives").SearchBar,
}));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));

import { ReferenceShell } from "./ReferenceShell";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DarkColors, LightColors, ThemeProvider } from "@/theme";
import { featureFlags } from "@/lib/featureFlags";
import { CareerDisclaimer } from "../careerIntelligence/CareerDisclaimer";
import { DOCK_GAP, DOCK_SPACE, DockRoomContext } from "../careerIntelligence/floatingClearance";
import { useClearSearchField } from "./searchLauncher";
import { usePersistentLearningPlanDock } from "../careerIntelligence/PersistentLearningPlanDock";
import { click, mount, q, qa, type, type Mounted } from "../onboarding/domTestHarness";

let m: Mounted;
const show = async (width: number, page: React.ReactNode = null) => {
  mockWidth = width;
  m = mount(<ReferenceShell>{page}</ReferenceShell>);
  await act(async () => undefined);
  return m.container;
};
afterEach(() => {
  m.unmount();
  mockPath = "/explore";
  mockSegments = ["(tabs)", "explore"];
});
const dialog = () => q(document.body, '[role="dialog"][aria-label="Search"]');
const escape = () => act(async () => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });

it.each([390, 1280])("marks the current tab as selected at %ipx", async (width) => {
  const c = await show(width);
  const tabs = qa(c, '[role="tab"]');
  expect(tabs.length).toBe(3);
  expect(tabs.filter((t) => t.getAttribute("aria-selected") === "true").map((t) => t.getAttribute("aria-label"))).toEqual(["Explore"]);
  expect(tabs.filter((t) => t.getAttribute("aria-selected") === null)).toEqual([]);
});

it("opens the overlay from the desktop field on click, and Escape closes it for good", async () => {
  const c = await show(1280);
  const field = q(c, 'input[placeholder="What do you want to find or do?"]')!;
  act(() => field.focus());
  expect(dialog()).toBeNull();
  click(field);
  await act(async () => undefined);
  expect(dialog()).not.toBeNull();
  await escape();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(field);
  click(field); // and it can be opened again without leaving the field first
  expect(dialog()).not.toBeNull();
});

it("keeps the words in the header field with the results open in Explore, until the page clears them", async () => {
  globalThis.TextEncoder ??= jest.requireActual("util").TextEncoder; // the address is built with it; jsdom has none
  function Page() { const clear = useClearSearchField(); return <button id="page-clear" onClick={clear}>Clear</button>; }
  const c = await show(1280, <Page />);
  const field = q(c, 'input[placeholder="What do you want to find or do?"]') as HTMLInputElement;
  click(field);
  await act(async () => undefined);
  type(q(dialog()!, "input") as HTMLInputElement, "law");
  await act(async () => undefined);
  click(qa(dialog()!, "button").find((el) => /See all results in Explore$/.test(el.textContent!))!);
  expect(dialog()).toBeNull();
  expect(field.value).toBe("law");
  click(q(c, "#page-clear")!);
  expect(field.value).toBe("");
  expect(dialog()).toBeNull();
});

it("closes the phone overlay on Escape and returns to the search button", async () => {
  const c = await show(390);
  const button = q(c, '[aria-label="Open contextual search"]')!;
  act(() => button.focus());
  click(button);
  await act(async () => undefined);
  expect(dialog()).not.toBeNull();
  await escape();
  expect(dialog()).toBeNull();
  expect(document.activeElement).toBe(button);
});

/** Stands in for the tray, which reports to the dock that it is open. */
function Tray({ open }: { open: boolean }) {
  const setOpen = React.useContext(DockRoomContext)!.setOpen;
  React.useLayoutEffect(() => setOpen(open), [open, setOpen]);
  return <span>Plan</span>;
}
function DockPage({ open = false }: { open?: boolean }) {
  const dock = usePersistentLearningPlanDock();
  React.useEffect(() => { dock?.register(() => <Tray open={open} />, "k"); }, [dock, open]);
  return <CareerDisclaimer />;
}

const dockBottom = () => {
  const anchor = q(document.body, '[data-testid="persistent-learning-plan-dock-viewport-anchor"]')!;
  return parseFloat(anchor.style.bottom) + parseFloat(getComputedStyle(anchor.firstElementChild!.firstElementChild!).bottom);
};

it.each([
  ["just above the phone tab bar", 390, 6 + 44 + 6 + DOCK_GAP],
  ["near the bottom of a wide window", 1280, 16],
])("puts an open tray %s", async (_name, width, bottom) => {
  mockPath = ROUTE_PAGE;
  await show(width, <DockPage open />);
  expect(dockBottom()).toBe(bottom);
});

it.each([
  ["a phone", 390, 6 + 44 + 6 + DOCK_GAP, DOCK_GAP],
  ["desktop", 1280, 16, 16],
])("on %s the dock's distance from the bottom counts its web anchor once, and the page ends above it", async (_name, width, bottom, gap) => {
  mockPath = ROUTE_PAGE;
  const c = await show(width, <DockPage />);
  expect(dockBottom()).toBe(bottom);
  expect(getComputedStyle(q(c, '[role="main"]')!).paddingBottom).toBe(`${gap + DOCK_SPACE}px`);
});

it("hides the dock while sign-in or sign-up is open over the shell, and shows it again after", async () => {
  mockPath = ROUTE_PAGE;
  await show(390, <DockPage />);
  const docked = () => q(document.body, '[data-testid="persistent-learning-plan-dock-viewport-anchor"]');
  expect(docked()).not.toBeNull();
  mockSegments = ["(auth)", "sign-in"];
  m.rerender(<ReferenceShell><DockPage /></ReferenceShell>);
  expect(docked()).toBeNull();
  mockSegments = ["(tabs)", "explore"];
  m.rerender(<ReferenceShell><DockPage /></ReferenceShell>);
  expect(docked()).not.toBeNull();
});

it("floats the learning plan only where a route is put together, and keeps no room for it elsewhere", async () => {
  mockPath = "/myworld";
  const c = await show(390, <DockPage />);
  // Read before a dock is drawn: jsdom never clears an inline padding.
  expect(getComputedStyle(q(c, '[role="main"]')!).paddingBottom).not.toBe(`${DOCK_GAP + DOCK_SPACE}px`);
  const docked = () => q(document.body, '[data-testid="persistent-learning-plan-dock-viewport-anchor"]');
  for (const [path, there] of [["/explore/domain/D024", false], [ROUTE_PAGE, true], ["/explore/programme/p1", false], ["/explore/domain/D0780", false], ["/myworld", false]] as const) {
    mockPath = path;
    m.rerender(<ReferenceShell><DockPage /></ReferenceShell>);
    expect([path, docked() !== null]).toEqual([path, there]);
  }
});

it("tells the tray which part of the app it is in", async () => {
  function Section() { return <span id="section">{React.useContext(DockRoomContext)!.section}</span>; }
  function Page() {
    const dock = usePersistentLearningPlanDock();
    React.useEffect(() => { dock?.register(() => <Section />, "k"); }, [dock]);
    return null;
  }
  await show(390, <Page />);
  const goTo = (path: string) => {
    mockPath = path;
    m.rerender(<ReferenceShell><Page /></ReferenceShell>);
    return q(document.body, "#section")!.textContent;
  };
  const explore = goTo(ROUTE_PAGE);
  expect(explore).toBeTruthy();
  expect(goTo("/explore/domain-guidance")).toBe(explore);
});

describe("universities in header search", () => {
  const flags = featureFlags as { jsUserTypes: boolean };
  const before = flags.jsUserTypes;
  beforeEach(() => {
    flags.jsUserTypes = true;
    mockFound = { status: "real", data: { domains: [], roles: [], programmes: [{ id: "p1", name: "Law" }], universities: [{ id: "s1", name: "Test University" }] } };
  });
  afterEach(() => {
    flags.jsUserTypes = before;
    mockProfile = null;
    mockFound = { status: "empty", data: null };
  });
  const search = async (width: number) => {
    const c = await show(width);
    click(q(c, width < 1025 ? '[aria-label="Open contextual search"]' : 'input[placeholder="What do you want to find or do?"]')!);
    await act(async () => undefined);
    const idle = dialog()!.textContent + q(dialog()!, "input")!.getAttribute("placeholder")!;
    type(q(dialog()!, "input") as HTMLInputElement, "law");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    return idle + dialog()!.textContent;
  };

  it.each([
    [390, { userType: "js1" }], [1280, { userType: "js2" }], [390, { userType: "js3" }], [1280, { userType: "senior_secondary", ssClass: "js2" }],
  ])("at %ipx, %j is offered none, and still finds the programme", async (width, profile) => {
    mockProfile = profile;
    const text = await search(width);
    expect(text).toContain("Law");
    expect(text).toContain("Find a programme");
    expect(text).not.toMatch(/universit/i);
  });

  it.each([[{ userType: "senior_secondary", ssClass: "ss1" }], [{ userType: "jamb" }], [null]])("%j finds them as before", async (profile) => {
    mockProfile = profile;
    const text = await search(390);
    for (const words of ["Check a university", "Test University"]) expect(text).toContain(words);
  });

  it.each([[{ userType: "professional" }, false], [null, true]])("a professional is offered no study choice, also when the profile cannot be read (%j)", async (profile, known) => {
    mockProfile = profile;
    mockWasProfessional = known;
    const text = await search(390);
    mockWasProfessional = false;
    expect(text).toContain("Understand a field or job");
    expect(text).not.toMatch(/Find a programme|Check a university|AllProgrammes/);
  });

  it.each([[390, "error"], [1280, "coming_soon"]])("at %ipx a search that got no answer (%s) says so and can be tried again", async (width, status) => {
    const found = mockFound;
    mockFound = { status, data: null };
    const text = await search(width);
    expect(text).toContain("Search did not work");
    expect(text).not.toContain("No results");
    mockFound = found;
    const field = q(dialog()!, "input")!;
    click(qa(dialog()!, '[role="button"]').find((el) => el.textContent === "Try again")!);
    expect(document.activeElement).toBe(field);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    expect(dialog()!.textContent).toContain("Law");
    expect(dialog()!.textContent).not.toMatch(/Search did not work|Try again/);
  });

  it("a failed search is not said of the next words, also before they are enough to search with", async () => {
    mockFound = { status: "error", data: null };
    expect(await search(390)).toContain("Search did not work");
    type(q(dialog()!, "input") as HTMLInputElement, "l ");
    await act(async () => undefined);
    expect(dialog()!.textContent).not.toMatch(/Search did not work|Try again/);
  });

  it.each([
    [{ userType: "professional" }, ["Project management", "Data analyst", "Accounting", "Cybersecurity"]],
    [{ userType: "jamb" }, ["Law", "Engineering", "Accounting", "Nursing"]],
  ])("%j gets suggestions that fit", async (profile, terms) => {
    mockProfile = profile;
    const c = await show(390);
    click(q(c, '[aria-label="Open contextual search"]')!);
    await act(async () => undefined);
    expect(qa(dialog()!, '[aria-label^="Search for "]').map((el) => el.textContent)).toEqual(terms.map((term) => expect.stringContaining(term)));
  });

  it("with the JS user types off, a JS account finds them as before", async () => {
    flags.jsUserTypes = false;
    mockProfile = { userType: "js3" };
    expect(await search(390)).toContain("Test University");
  });

  it("a class chosen after the app opened counts the next time search opens", async () => {
    const c = await show(390);
    mockProfile = { userType: "js1" };
    click(q(c, '[aria-label="Open contextual search"]')!);
    await act(async () => undefined);
    expect(dialog()!.textContent).not.toMatch(/universit/i);
  });
});

it.each([["light", 1280], ["dark", 1280]] as const)("draws the logo letter in the colour made for its badge (%s, %i)", async (mode, width) => {
  mockWidth = width;
  m = mount(<ThemeProvider><ReferenceShell>{null}</ReferenceShell></ThemeProvider>);
  await act(async () => undefined);
  if (mode === "dark") click(q(m.container, '[aria-label="Switch to dark theme"]')!);
  const letter = qa(document.body, "*").find((el) => el.childElementCount === 0 && el.textContent === "S")!;
  const badge = getComputedStyle(letter.parentElement!).backgroundColor;
  const probe = document.createElement("i");
  const css = (color: string) => { probe.style.color = color; return probe.style.color; };
  const { textRole } = mode === "dark" ? DarkColors : LightColors;
  expect([getComputedStyle(letter).color, badge]).toEqual([css(textRole.inverse), css(textRole.primary)]);
  if (mode === "dark") await AsyncStorage.clear(); // the choice is kept for the next visit
});
