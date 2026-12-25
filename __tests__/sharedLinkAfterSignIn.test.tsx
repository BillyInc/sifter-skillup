/** The two layouts that send a signed-out person away, and open the link once they are back. */
import { act, render } from "@testing-library/react-native";
import React from "react";

const mockReplace = jest.fn();
let mockUser: Record<string, unknown> | null = null;
let mockLoading = false;
let mockLink: string | null = null;
let mockOpened = false;
const mockNote = jest.fn();
const mockForget = jest.fn();
const mockShell = jest.fn();
jest.mock("@/lib/sharedLink", () => ({
  isOpenedLink: () => mockOpened,
  noteSharedLink: () => mockNote(),
  forgetSharedLink: () => mockForget(),
  useSharedLink: () => mockLink,
}));
jest.mock("expo-router", () => {
  const Tabs = Object.assign(() => null, { Screen: () => null });
  const Stack = Object.assign(() => null, { Screen: () => null });
  const router = { replace: (href: string) => mockReplace(href) };
  return { Tabs, Stack, useRouter: () => router, usePathname: () => "/explore", useGlobalSearchParams: () => ({}) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, loading: mockLoading }) }));
jest.mock("../src/lib/accountType", () => ({
  ...jest.requireActual("../src/lib/accountType"),
  useEffectiveAccountType: (type?: string) => ({ accountType: type ?? "pending", hydrated: true }),
}));
jest.mock("@/hooks/useResponsive", () => ({ useSidebarNav: () => true }));
jest.mock("../src/components/shell/ReferenceShell", () => ({ ReferenceShell: () => { mockShell(); return null; } }));
jest.mock("../src/components/shell/SkipToContent", () => ({ SkipToContent: () => null }));
jest.mock("../src/components/shell/WebPageRegions", () => ({ TabPage: () => null, WebMainRegion: () => null }));
jest.mock("@/components/admin/AdminOrganizationGate", () => ({
  AdminOrganizationPage: () => null,
  AdminOrganizationProvider: () => { mockShell(); return null; },
}));

/* eslint-disable import/first */
import AdminStack from "../app/(admin)/_layout";
import TabsLayout from "../app/(tabs)/_layout";
/* eslint-enable import/first */

const LINK = "/explore/role/D001%7Cdev?focus=guidance";
const student = { id: "s1", auth_provider: "email", account_type: "student", onboarding_completed: true, account_type_selected_at: "2026-11-01" };
const show = async (el: React.ReactElement) => {
  const view = render(el);
  await act(async () => undefined);
  return view;
};
beforeEach(() => {
  mockUser = null; mockLoading = false; mockLink = null; mockOpened = false;
  for (const m of [mockReplace, mockNote, mockForget, mockShell]) m.mockClear();
});

it("signed out on the link: keeps it, then goes to sign-in", async () => {
  mockOpened = true;
  mockLoading = true;
  const view = await show(<TabsLayout />);
  // The router has changed the address by the time the session check is done.
  mockOpened = false;
  mockLoading = false;
  view.rerender(<TabsLayout />);
  expect(mockNote).toHaveBeenCalledTimes(1);
  expect(mockReplace.mock.calls).toEqual([["/(auth)/sign-in"]]);
});

it("signed out on any other page: keeps nothing", async () => {
  await show(<TabsLayout />);
  expect(mockNote).not.toHaveBeenCalled();
});

it("setup still to do: goes to setup first and leaves the link waiting", async () => {
  mockUser = { ...student, onboarding_completed: false };
  mockLink = LINK;
  await show(<TabsLayout />);
  expect(mockReplace.mock.calls).toEqual([["/(auth)/onboarding"]]);
  expect(mockForget).not.toHaveBeenCalled();
});

it.each([
  ["student", TabsLayout, student],
  ["administrator", AdminStack, { ...student, account_type: "institution_admin" }],
])("a signed-in %s is sent to the link once, before any other page shows", async (_who, Layout, user) => {
  mockUser = user;
  mockLink = LINK;
  const view = await show(<Layout />);
  expect(mockReplace.mock.calls).toEqual([[LINK]]);
  expect(mockForget).toHaveBeenCalledTimes(1);
  expect(mockShell).not.toHaveBeenCalled();
  mockLink = null;
  view.rerender(<Layout />);
  expect(mockShell).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledTimes(1);
});
