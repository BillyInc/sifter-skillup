/**
 * The admin shell around focused guidance: Exit reaches a real page, the menu
 * and Sign out open at any width, and only a student this admin may see is named.
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { AdminShell } from "../src/screens/admin/AdminShell";
import { guidedSession } from "../src/lib/guidedSession";

const mockReplace = jest.fn();
const mockSetParams = jest.fn();
const mockRoster = jest.fn();
const mockProfile = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: (href: string) => mockReplace(href), back: jest.fn(), canGoBack: () => true, setParams: (params: object) => mockSetParams(params) };
  return { useRouter: () => router, usePathname: () => "/workspace-explore/admission", useGlobalSearchParams: () => mockParams };
});
jest.mock("../src/hooks/useAuth", () => {
  const auth = { user: { id: "a1" }, signOut: jest.fn() };
  return { useAuth: () => auth };
});
jest.mock("../src/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("../src/lib/provisioningData", () => ({ provisioningData: { getRoster: () => mockRoster() } }));
jest.mock("../src/lib/guidancePathNames", () => ({ useGuidancePathNames: () => "" }));
jest.mock("../src/components/icons/GlyphIcon", () => ({ GlyphIcon: () => null }));
jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  const Platform = { ...actual.Platform, OS: "web" };
  return new Proxy(actual, { get: (target, key) => (key === "Image" ? () => null : key === "Platform" ? Platform : target[key]) });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
let host: HTMLElement;

async function open(params: Record<string, string>, { narrow = false, org = "secondary_school" } = {}) {
  mockParams = params;
  mockProfile.mockResolvedValue({ organizationType: org, role: "owner" });
  window.matchMedia = (() => ({ matches: narrow, addEventListener: jest.fn(), removeEventListener: jest.fn() })) as unknown as typeof window.matchMedia;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AdminShell><p>Page</p></AdminShell>));
}
const button = (name: string) => Array.from(document.querySelectorAll("button")).find((b) => b.textContent === name);
const menu = () => act(() => (document.querySelector(".web-admin-menu") as HTMLButtonElement).click());

beforeEach(() => {
  mockReplace.mockClear();
  mockRoster.mockReset().mockResolvedValue({ students: [{ userId: "s1", fullName: "Bisi Roster", visible: true }] });
});
afterEach(async () => {
  act(() => root.unmount());
  host.remove();
  await AsyncStorage.clear();
});

describe("Exit guidance", () => {
  it.each([
    ["/(admin)/guidance-start", "secondary_school", "/(admin)/guidance-start"],
    ["/(admin)/session", "tutorial_centre", "/(admin)/session"],
    // Written by older versions; the exported website has no /admin path.
    ["/admin/guidance-start", "university", "/(admin)/guidance-start"],
    ["/admin/session", "tutorial_centre", "/(admin)/session"],
    // Anything else, such as a student page or no entry (Knowledge library), goes Home.
    ["/(tabs)/home", "secondary_school", "/(admin)/guidance"],
    ["//example.test/guidance-start", "secondary_school", "/(admin)/guidance"],
    ["", "university", "/(admin)/dashboard"],
  ])("from %p for a %s goes to %s", async (entry, org, expected) => {
    await open({ focus: "guidance", guidance_entry: entry }, { org });
    act(() => button("Exit guidance")!.click());
    expect(mockReplace.mock.calls).toEqual([[expected]]);
  });
});

describe("menu", () => {
  it.each([true, false])("opens in focused guidance with Sign out (phone: %p) and gives focus back", async (narrow) => {
    await open({ focus: "guidance" }, { narrow });
    expect(document.querySelector(".web-admin-sidebar")).toBeNull();
    (document.querySelector(".web-admin-menu") as HTMLButtonElement).focus();
    menu();
    expect(document.querySelectorAll("nav")).toHaveLength(1);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector(".web-admin-drawer")).toBeNull();
    expect(document.activeElement).toBe(document.querySelector(".web-admin-menu"));
    menu();
    act(() => button("Sign out")!.click());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Sign out?");
  });

  it("never opens beside the sidebar of an ordinary wide page", async () => {
    await open({});
    menu();
    expect(document.querySelectorAll("nav")).toHaveLength(1);
    expect(document.querySelector(".web-admin-drawer")).toBeNull();
  });
});

describe("the student's name", () => {
  const banner = () => document.querySelector(".web-admin-context")?.textContent ?? "";

  it("is shown for a student in this admin's roster, but not in the tab title or on the device", async () => {
    await open({ focus: "guidance", guidance_student_id: "s1" });
    expect(banner()).toContain("Guiding Bisi Roster");
    expect(document.title).not.toContain("Bisi");
    expect(JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()))).not.toContain("Bisi");
  });

  it.each([
    ["is not in the roster", { students: [] }],
    ["is not visible", { students: [{ userId: "s1", fullName: "Bisi Roster", visible: false }] }],
  ])("is not shown when the student %s", async (_, roster) => {
    mockRoster.mockResolvedValue(roster);
    await open({ focus: "guidance", guidance_student_id: "s1" });
    expect(document.body.textContent).not.toContain("Bisi");
    expect(banner()).toContain("Focused guidance workspace");
  });

  it("does not stay when the address moves to another student", async () => {
    await open({ focus: "guidance", guidance_student_id: "s1" });
    mockRoster.mockReturnValue(new Promise(() => undefined)); // the next answer is still on its way
    mockParams = { focus: "guidance", guidance_student_id: "s2" };
    await act(async () => root.render(<AdminShell><p>Page</p></AdminShell>));
    expect(document.body.textContent).not.toContain("Bisi");
  });

  it("asks for no roster in anonymous guidance or on ordinary pages", async () => {
    await open({ focus: "guidance" });
    expect(mockRoster).not.toHaveBeenCalled();
  });
});

describe("the guided session that links and saves go by", () => {
  it("is the one the banner is about, from before the page inside runs", async () => {
    const seen: unknown[] = [];
    const Page = () => { React.useEffect(() => void seen.push(guidedSession()?.studentId)); return null; };
    await open({});
    mockParams = { focus: "guidance", guidance_student_id: "s1", guidance_target: "authorised_student", class_name: "SS2" };
    await act(async () => root.render(<AdminShell><Page /></AdminShell>));
    expect(new Set(seen)).toEqual(new Set(["s1"]));
    expect(guidedSession()?.params).toMatchObject({ guidance_student_id: "s1", class_name: "SS2", admin_type: "secondary_school" });
  });

  it("changes with the address, and ends on an ordinary page and when the shell closes", async () => {
    await open({ focus: "guidance", guidance_target: "provider_session" }, { org: "tutorial_centre" });
    expect(guidedSession()).toMatchObject({ params: { guidance_target: "provider_session" } });
    mockParams = {};
    await act(async () => root.render(<AdminShell><p>Another page</p></AdminShell>));
    expect(guidedSession()).toBeNull();
    mockParams = { focus: "guidance", guidance_student_id: "s1" };
    await act(async () => root.render(<AdminShell><p>Guided</p></AdminShell>));
    expect(guidedSession()?.studentId).toBe("s1");
    act(() => root.render(null));
    expect(guidedSession()).toBeNull();
  });
});

it.each([[true, 1], [false, 0]])("the shell around a stack (%s) has the router write the full address again when it opens", async (nestedStack, times) => {
  await open({});
  mockSetParams.mockClear();
  await act(async () => root.render(<AdminShell key="again" nestedStack={nestedStack}><p>Page</p></AdminShell>));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 5)); });
  expect(mockSetParams.mock.calls).toEqual(Array(times).fill([{}]));
});
