/** No admin page renders until the server has confirmed the organisation. */
import React, { useContext, useEffect } from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import * as careerCache from "@/lib/careerCache";
import { AdminOrganizationContext, AdminOrganizationStatusContext } from "@/hooks/useAdminOrganization";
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
const mockClaim = jest.fn();
const mockTypedName = jest.fn();
jest.mock("@/lib/adminData", () => ({ adminData: { getWaitingClaim: () => mockClaim() } }));
jest.mock("@/lib/educatorProfile", () => ({
  ...jest.requireActual("@/lib/educatorProfile"),
  getEducatorProfile: (...args: unknown[]) => mockProfile(...args),
  typedOrganizationName: (userId: string) => mockTypedName(userId),
}));
jest.mock("@/lib/api", () => ({ API: {}, request: jest.fn() }));
jest.mock("@/screens/admin/AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

function Page() {
  return <Text>page for {useContext(AdminOrganizationContext)?.organizationType ?? "nobody"}</Text>;
}
const tree = () => <ThemeProvider><AdminOrganizationGate><Page /></AdminOrganizationGate></ThemeProvider>;
const settle = () => act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); });

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.mockReset();
  mockClaim.mockReset().mockResolvedValue("none");
  mockTypedName.mockReset().mockResolvedValue(null);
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

it("names what the account has not confirmed before signing out, and lets the person go", async () => {
  const send = jest.spyOn(careerCache, "flushQueue").mockResolvedValue(0 as never);
  const waits = jest.spyOn(careerCache, "unsentWork").mockResolvedValue({ saves: 1, removals: 0, notes: 0, guidance: false });
  mockProfile.mockRejectedValue(new Error("offline"));
  render(tree());
  await settle();
  expect(screen.queryByTestId("sign-out-warning")).toBeNull();
  fireEvent.press(screen.getByText("Sign out"));
  await settle();
  expect(screen.getByTestId("sign-out-warning").props.children).toMatch(/^Not confirmed on your account yet: 1 saved item\./);
  expect(mockSignOut).not.toHaveBeenCalled();
  expect(send).toHaveBeenCalledTimes(1); // with a connection it can still be sent
  send.mockRestore();
  fireEvent.press(screen.getByText("Sign out anyway"));
  await settle();
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledWith("/(auth)/sign-in");
  waits.mockRestore();
});

it("without a seat, holds type-dependent pages and opens the ones every type shares", async () => {
  mockProfile.mockResolvedValue(null);
  const view = render(tree());
  await settle();
  for (const path of ["/students", "/guidance", "/dashboard", "/session", "/affiliation", "/students/s1/guidance", "/admin/students"]) {
    mockPath = path;
    view.rerender(tree());
    await settle();
    expect(screen.getByText("No active organisation on this account")).toBeTruthy();
    expect(screen.queryByText(/page for/)).toBeNull();
  }
  for (const path of ["/verify", "/workspace-explore/domain/D001", "/feedback", "/admin/verify", "/guidance-start"]) {
    mockPath = path;
    view.rerender(tree());
    expect(screen.getByText("page for nobody")).toBeTruthy();
  }
});

const buttons = () => screen.getAllByRole("button").map((node) => node.props.accessibilityLabel ?? (node.findAllByType(Text)[0]?.props.children as string));

it.each([
  ["needs-proof", "My New School", "Your claim for My New School is waiting", /We need proof that you work there/],
  ["needs-proof", null, "Your organisation claim is waiting", /We need proof that you work there/],
  ["proof-sent", "My New School", "Your claim for My New School is waiting", /^We have your proof/],
  ["proof-rejected", null, "Your organisation claim is waiting", /was not accepted/],
  // No claim on the server: a name left on the device says nothing.
  ["none", "My New School", "No active organisation on this account", /after we approve proof/],
  ["unknown", "My New School", "No active organisation on this account", /after we approve proof/],
])("says truthfully where a claim stands: %s, typed name %s", async (claim, name, title, body) => {
  mockProfile.mockResolvedValue(null);
  mockClaim.mockResolvedValue(claim);
  mockTypedName.mockResolvedValue(name);
  render(tree());
  await settle();
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText(body)).toBeTruthy();
  expect(mockTypedName).toHaveBeenCalledWith("a1");
  expect(screen.queryByText(/JS ?[123]/)).toBeNull();
  expect(buttons()).toEqual(["Open Verification", "Start anonymous guidance", "Try again"]);
  fireEvent.press(screen.getByText("Open Verification"));
  fireEvent.press(screen.getByText("Start anonymous guidance"));
  expect(mockPush.mock.calls).toEqual([["/(admin)/verify"], ["/(admin)/guidance-start"]]);
});

it("never shows one account's typed name to the next", async () => {
  mockProfile.mockResolvedValue(null);
  mockClaim.mockResolvedValue("needs-proof");
  mockTypedName.mockImplementation((userId: string) => (userId === "a1" ? Promise.resolve("My New School") : new Promise(() => undefined)));
  const view = render(tree());
  await settle();
  expect(screen.getByText(/My New School/)).toBeTruthy();
  mockUser = { id: "a2" };
  view.rerender(tree());
  expect(screen.queryByText(/My New School/)).toBeNull();
  await settle();
  expect(screen.queryByText(/My New School/)).toBeNull();
});

const codeNeeded = () => Object.assign(new Error("Admin MFA verification required."), { status: 428 });

it("asks for the security code instead of blaming the connection", async () => {
  mockProfile.mockRejectedValue(codeNeeded());
  render(tree());
  await settle();
  expect(screen.getByText("Enter your security code")).toBeTruthy();
  expect(screen.queryByText(/Check your connection/)).toBeNull();
  expect(screen.queryByText(/page for/)).toBeNull();
  expect(buttons()).toEqual(["Open Settings", "Try again", "Sign out"]);
  fireEvent.press(screen.getByText("Open Settings"));
  expect(mockPush).toHaveBeenCalledWith("/settings");
});

it.each([["a failure", () => new Error("offline")], ["a missing security code", codeNeeded]])("opens only the pages every type shares after %s", async (_name, error) => {
  mockProfile.mockRejectedValue(error());
  mockPath = "/workspace-explore";
  const view = render(tree());
  await settle();
  for (const path of ["/workspace-explore/domain/D001", "/market-intelligence", "/feedback", "/workspace-profile", "/verify"]) {
    mockPath = path;
    view.rerender(tree());
    expect(screen.getByText("page for nobody")).toBeTruthy();
  }
  for (const path of ["/students", "/guidance", "/guidance-start", "/dashboard", "/session"]) {
    mockPath = path;
    view.rerender(tree());
    expect(screen.queryByText(/page for/)).toBeNull();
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

it.each(["/analytics", "/market-intelligence", "/workspace-explore/domains", "/feedback"])("opens %s for internal staff without a seat", async (path) => {
  mockPath = path;
  mockUser = { id: "a1", is_internal_staff: true };
  mockProfile.mockRejectedValue(new Error("403"));
  render(tree());
  await settle();
  expect(screen.getByText("page for nobody")).toBeTruthy();
});

it.each(["/guidance", "/students", "/session", "/verify", "/workspace-profile"])("sends internal staff without a seat from %s to a page they can use", async (path) => {
  mockPath = path;
  mockUser = { id: "a1", is_internal_staff: true };
  mockProfile.mockRejectedValue(new Error("403"));
  render(tree());
  await settle();
  expect(screen.queryByText(/page for/)).toBeNull();
  fireEvent.press(screen.getByText("Open Learner interest"));
  expect(mockPush).toHaveBeenCalledWith("/(admin)/analytics");
  fireEvent.press(screen.getByText("Open Organisation reviews"));
  expect(mockPush).toHaveBeenLastCalledWith("/(admin)/organisation-reviews");
});

it("leaves Organisation reviews to the page itself, whatever the seat", async () => {
  mockPath = "/organisation-reviews/o1";
  for (const [user, profile] of [
    [{ id: "a1", is_internal_staff: true }, null],
    [{ id: "a1", is_internal_staff: true }, { organizationType: "university", role: "owner" }],
    [{ id: "a1" }, { organizationType: "secondary_school", role: "owner" }],
  ] as const) {
    mockUser = user;
    mockProfile.mockResolvedValue(profile);
    const view = render(tree());
    await settle();
    expect(screen.getByText(/page for/)).toBeTruthy();
    view.unmount();
  }
});

it("keeps every page for internal staff who hold a seat", async () => {
  mockUser = { id: "a1", is_internal_staff: true };
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", role: "owner" });
  render(tree());
  await settle();
  expect(screen.getByText("page for secondary_school")).toBeTruthy();
});

it.each([
  ["cannot be loaded", () => mockProfile.mockRejectedValue(new Error("offline")), "We could not load your organisation", /Check your connection and try again\./, /found no organisation/],
  ["is not there", () => mockProfile.mockResolvedValue(null), "This page belongs to an organisation", /We found no organisation for this staff account\./, /connection/],
])("tells staff when their organisation %s", async (_name, answer, title, says, notThis) => {
  mockUser = { id: "a1", is_internal_staff: true };
  answer();
  render(tree());
  await settle();
  expect(screen.getByText(title)).toBeTruthy();
  expect(screen.getByText(says)).toBeTruthy();
  expect(screen.queryByText(notThis)).toBeNull();
  expect(buttons()).toEqual(["Open Learner interest", "Open Organisation reviews", "Try again"]);
});

it.each([
  ["no organisation", () => mockProfile.mockResolvedValue(null)],
  ["an organisation that cannot be loaded", () => mockProfile.mockRejectedValue(new Error("offline"))],
])("offers Organisation reviews to nobody else: %s", async (_name, answer) => {
  mockUser = { id: "a1", is_internal_staff: false };
  answer();
  render(tree());
  await settle();
  expect(buttons()).toContain("Try again");
  expect(screen.queryByText(/Organisation reviews/)).toBeNull();
});

it("tells the pages below what is known about the organisation", async () => {
  mockProfile.mockResolvedValue(null);
  mockPath = "/analytics";
  const Seat = () => <Text>seat: {useContext(AdminOrganizationStatusContext)}</Text>;
  render(<ThemeProvider><AdminOrganizationGate><Seat /></AdminOrganizationGate></ThemeProvider>);
  await settle();
  expect(screen.getByText("seat: none")).toBeTruthy();
});
