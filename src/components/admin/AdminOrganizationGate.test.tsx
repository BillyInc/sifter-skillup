/** No admin page renders until the server has confirmed the organisation. */
import React, { useContext, useEffect } from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { AdminOrganizationContext } from "@/hooks/useAdminOrganization";
import { AdminOrganizationGate, AdminOrganizationPage, AdminOrganizationProvider } from "./AdminOrganizationGate";

const mockProfile = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSignOut = jest.fn();
let mockPath = "/students";
let mockUser: Record<string, unknown> = { id: "a1" };
const mockRouter = { replace: (href: string) => mockReplace(href), push: (href: string) => mockPush(href) };
jest.mock("expo-router", () => ({ usePathname: () => mockPath, useRouter: () => mockRouter }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, signOut: mockSignOut }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: (...args: unknown[]) => mockProfile(...args) }));
jest.mock("@/screens/admin/AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

function Page() {
  return <Text>page for {useContext(AdminOrganizationContext)?.organizationType ?? "nobody"}</Text>;
}
const tree = () => <ThemeProvider><AdminOrganizationGate><Page /></AdminOrganizationGate></ThemeProvider>;
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.mockReset();
  mockPath = "/students";
  mockUser = { id: "a1" };
});

it("waits, then opens the page with the confirmed type already known", async () => {
  mockProfile.mockResolvedValue({ organizationType: "tutorial_centre", role: "owner" });
  render(tree());
  expect(screen.getByText("Loading your organisation…")).toBeTruthy();
  expect(screen.queryByText(/page for/)).toBeNull();
  await settle();
  expect(screen.getByText("page for tutorial_centre")).toBeTruthy();
});

it("shows no page on failure, and asks the server again on Try again", async () => {
  mockProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ organizationType: "secondary_school", role: "owner" });
  render(tree());
  await settle();
  expect(screen.getByText("We could not load your organisation")).toBeTruthy();
  expect(screen.queryByText(/page for/)).toBeNull();
  fireEvent.press(screen.getByText("Try again"));
  await settle();
  expect(mockProfile).toHaveBeenLastCalledWith("a1", { refresh: true });
  expect(screen.getByText("page for secondary_school")).toBeTruthy();
});

it("lets a person sign out from the failure", async () => {
  mockProfile.mockRejectedValue(new Error("offline"));
  render(tree());
  await settle();
  fireEvent.press(screen.getByText("Sign out"));
  await settle();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
});

it("without a seat, holds type-dependent pages and opens the ones every type shares", async () => {
  mockProfile.mockResolvedValue(null);
  const view = render(tree());
  await settle();
  for (const path of ["/students", "/guidance", "/dashboard", "/session", "/affiliation", "/students/s1/guidance", "/admin/students"]) {
    mockPath = path;
    view.rerender(tree());
    expect(screen.getByText("No active organisation on this account")).toBeTruthy();
    expect(screen.queryByText(/page for/)).toBeNull();
  }
  for (const path of ["/verify", "/workspace-explore/domain/D001", "/feedback", "/admin/verify"]) {
    mockPath = path;
    view.rerender(tree());
    expect(screen.getByText("page for nobody")).toBeTruthy();
  }
});

it("sends a university from the advisory Home to its own, and only from there", async () => {
  mockProfile.mockResolvedValue({ organizationType: "university", role: "owner" });
  mockPath = "/guidance";
  const view = render(tree());
  await settle();
  expect(mockReplace.mock.calls).toEqual([["/(admin)/dashboard"]]);
  expect(screen.queryByText(/page for/)).toBeNull();
  mockPath = "/students/s1/guidance";
  view.rerender(tree());
  expect(screen.getByText("page for university")).toBeTruthy();
  expect(mockReplace).toHaveBeenCalledTimes(1);
});

it("never shows the previous account's organisation after an account switch", async () => {
  mockProfile.mockResolvedValueOnce({ organizationType: "secondary_school", role: "owner" });
  const view = render(tree());
  await settle();
  mockProfile.mockReturnValue(new Promise(() => undefined));
  mockUser = { id: "a2" };
  view.rerender(tree());
  expect(screen.queryByText(/page for/)).toBeNull();
  expect(screen.getByText("Loading your organisation…")).toBeTruthy();
});

it("keeps the navigator mounted from the start and through a failure and a retry", async () => {
  // Without it the router rewrites the address, and a reload opens another page.
  const mounted = jest.fn();
  function Navigator({ children }: { children: React.ReactNode }) {
    useEffect(() => { mounted(); }, []);
    return <>{children}</>;
  }
  mockProfile.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ organizationType: "university", role: "owner" });
  render(<ThemeProvider><AdminOrganizationProvider><Navigator><AdminOrganizationPage><Page /></AdminOrganizationPage></Navigator></AdminOrganizationProvider></ThemeProvider>);
  expect(mounted).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Loading your organisation…")).toBeTruthy();
  expect(screen.queryByText(/page for/)).toBeNull();
  await settle();
  fireEvent.press(screen.getByText("Try again"));
  await settle();
  expect(screen.getByText("We could not load your organisation")).toBeTruthy();
  fireEvent.press(screen.getByText("Try again"));
  await settle();
  expect(screen.getByText("page for university")).toBeTruthy();
  expect(mounted).toHaveBeenCalledTimes(1);
});

it("lets internal staff without a seat through", async () => {
  mockUser = { id: "a1", is_internal_staff: true };
  mockProfile.mockRejectedValue(new Error("403"));
  render(tree());
  await settle();
  expect(screen.getByText("page for nobody")).toBeTruthy();
});
