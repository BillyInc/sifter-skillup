/**
 * Web /admin/students honours ?tab and ?mode (allow-listed), mirrors tab
 * switches back into the URL with a replace, and survives refresh.
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot } from "react-dom/client";

import { pushWithDepth } from "../web/src/historyIndex";

const mockScreen = jest.fn((_props: unknown) => null);
jest.mock("../src/screens/admin/StudentProvisioningScreen", () => ({
  StudentProvisioningScreen: (props: unknown) => mockScreen(props),
}));
// Resolve the web router shim (as vite does) so the real URL behaviour runs.
jest.mock("expo-router", () => jest.requireActual("../web/src/expo-router"));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const StudentsRoute = require("../app/(admin)/students").default;

const last = () => mockScreen.mock.calls.at(-1)?.[0] as { initialTab: string; initialMode: string; onTabChange: (t: string) => void };
const open = (url: string) => { window.history.replaceState({ idx: 0 }, "", url); };
const popstate = () => act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });

// jest-expo replaces URLSearchParams with a native-only polyfill; use the Node (browser-equivalent) one.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// eslint-disable-next-line @typescript-eslint/no-require-imports
Object.defineProperty(globalThis, "URLSearchParams", { value: require("url").URLSearchParams, configurable: true, writable: true });

const roots: { unmount: () => void }[] = [];
const render = (el: React.ReactElement) => {
  const root = createRoot(document.createElement("div"));
  act(() => root.render(el));
  const handle = { unmount: () => act(() => root.unmount()) };
  roots.push(handle);
  return handle;
};
afterEach(() => { roots.splice(0).forEach((r) => r.unmount()); });

beforeEach(() => { mockScreen.mockClear(); open("/admin/students"); });

describe("/admin/students ?tab and ?mode", () => {
  it("opens the requested tab and mode", () => {
    open("/admin/students?tab=roster&mode=jamb");
    render(<StudentsRoute />);
    expect(last()).toMatchObject({ initialTab: "roster", initialMode: "jamb" });
  });
  it("defaults to add / school and ignores unknown values", () => {
    open("/admin/students?tab=nope&mode=admin");
    render(<StudentsRoute />);
    expect(last()).toMatchObject({ initialTab: "add", initialMode: "school" });
  });
  it("takes the FIRST value of a repeated key on the web path, like native", () => {
    open("/admin/students?tab=roster&tab=add&mode=jamb&mode=school");
    render(<StudentsRoute />);
    expect(last()).toMatchObject({ initialTab: "roster", initialMode: "jamb" });
  });
  it("passes only the allow-listed props to the screen", () => {
    open("/admin/students?tab=roster&id=x&return_to=%2F%2Fevil&q=1");
    render(<StudentsRoute />);
    expect(Object.keys(last()).sort()).toEqual(["closed", "initialMode", "initialTab", "onRefused", "onTabChange", "role"]);
  });
  it("mirrors a tab switch into the URL with replace (no new history entry)", () => {
    open("/admin/students?mode=jamb");
    render(<StudentsRoute />);
    const before = window.history.length;
    act(() => last().onTabChange("roster"));
    expect(window.location.search).toBe("?mode=jamb&tab=roster");
    expect(window.history.length).toBe(before);
    expect(last().initialTab).toBe("roster");
  });
  it("does not invent a mode and drops an invalid one when syncing", () => {
    open("/admin/students");
    const a = render(<StudentsRoute />);
    act(() => last().onTabChange("roster"));
    expect(window.location.search).toBe("?tab=roster");
    a.unmount();
    open("/admin/students?mode=bogus&tab=add");
    render(<StudentsRoute />);
    act(() => last().onTabChange("roster"));
    expect(window.location.search).toBe("?tab=roster");
  });
  it("survives a refresh: the synced URL reopens the same tab", () => {
    render(<StudentsRoute />);
    act(() => last().onTabChange("roster"));
    const url = `${window.location.pathname}${window.location.search}`;
    mockScreen.mockClear();
    open(url); // reload
    render(<StudentsRoute />);
    expect(last().initialTab).toBe("roster");
  });
  it("follows the URL on Back/Forward and in-app links", () => {
    open("/admin/students?tab=roster");
    render(<StudentsRoute />);
    act(() => pushWithDepth("/admin/students?tab=add&mode=jamb"));
    popstate();
    expect(last()).toMatchObject({ initialTab: "add", initialMode: "jamb" });
    act(() => window.history.back());
  });
  it("keeps the path while syncing", () => {
    render(<StudentsRoute />);
    act(() => last().onTabChange("roster"));
    expect(window.location.pathname).toBe("/admin/students");
  });
});

describe("web wiring (source pins so a bulk-merge revert fails)", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const read = (p: string): string => require("fs").readFileSync(require("path").join(__dirname, p), "utf8");
  const web = read("../web/src/WebApp.tsx");
  const route = read("../app/(admin)/students.tsx");
  const shim = read("../web/src/expo-router.tsx");
  const screen = read("../src/screens/admin/StudentProvisioningScreen.tsx");
  it("renders the students route through the shared route file, not the bare screen", () => {
    expect(web).toMatch(/const AdminStudentsScreen = lazy\(\(\) => import\("\.\.\/\.\.\/app\/\(admin\)\/students"\)\)/);
    expect(web).not.toMatch(/import\("\.\.\/\.\.\/src\/screens\/admin\/StudentProvisioningScreen"\)/);
    expect(web).toMatch(/path === "\/admin\/students"\) return <Suspense fallback=\{<RouteLoading \/>\}><AdminStudentsScreen \/><\/Suspense>/);
  });
  it("keeps the #368 admin gate in front of the admin routes", () => {
    expect(web).toMatch(/useWebRouteGate\(user, path\)/);
    expect(web.indexOf('gate.status !== "allow"')).toBeLessThan(web.indexOf('path === "/admin/students"'));
  });
  it("reads only the allow-listed params and syncs the tab with setParams", () => {
    expect(route).toMatch(/parseStudentsRouteParams\(params\)/);
    expect(route).not.toMatch(/useGlobalSearchParams/);
    expect(route).toMatch(/router\.setParams\(/);
    expect(shim).toMatch(/setParams: \(params\)/);
  });
  it("lets the screen follow the route and report tab switches", () => {
    expect(screen).toMatch(/useEffect\(\(\) => \{ setTab\(initialTab\); \}, \[initialTab\]\)/);
    expect(screen).toMatch(/<StudentsTabBar tab=\{tab\} onSelect=\{\(t\) => \{ setTab\(t\); onTabChange\?\.\(t\); \}\} \/>/);
  });
});
