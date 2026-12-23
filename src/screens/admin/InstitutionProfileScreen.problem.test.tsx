/** Profile + team opens when the organisation cannot be read, and claims nothing about it. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { InstitutionProfileScreen } from "./InstitutionProfileScreen";

const mockProfile = jest.fn();
const mockTeam = jest.fn();
jest.mock("expo-router", () => ({ usePathname: () => "/workspace-profile", useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/api", () => ({ API: {}, request: jest.fn() }));
jest.mock("@/lib/educatorProfile", () => ({ ...jest.requireActual("@/lib/educatorProfile"), getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/adminData", () => ({ adminData: { getOrganizationTeam: () => mockTeam() } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/admin/DeleteAccountSection", () => {
  const { Text } = jest.requireActual("react-native");
  return { DeleteAccountSection: () => <Text>Delete account section</Text> };
});

const organization = { id: "o1", type: "secondary_school", name: "Testville", verificationStatus: "verified" };
const open = () => render(<ThemeProvider><InstitutionProfileScreen /></ThemeProvider>);
beforeEach(() => { mockTeam.mockReset().mockResolvedValue({ status: "coming_soon", data: null }); mockProfile.mockReset(); });

it("says it could not load, keeps account deletion, and recovers on Try again", async () => {
  mockProfile.mockRejectedValueOnce(new Error("503")).mockResolvedValue({ organizationType: "secondary_school" });
  open();
  expect(await screen.findByText("We could not load your organisation")).toBeTruthy();
  expect(screen.queryByText("unverified")).toBeNull();
  expect(screen.getByText("Delete account section")).toBeTruthy();
  mockTeam.mockResolvedValue({ status: "real", data: { organization, members: [], invites: [], canInvite: false } });
  fireEvent.press(screen.getByText("Try again"));
  expect(await screen.findByText("verified")).toBeTruthy();
});

it("asks for the security code when that is what is missing", async () => {
  mockProfile.mockRejectedValue(Object.assign(new Error("x"), { status: 428 }));
  open();
  expect(await screen.findByText("Enter your security code")).toBeTruthy();
});

it("shows no verification badge without an organisation", async () => {
  mockProfile.mockResolvedValue(null);
  mockTeam.mockResolvedValue({ status: "real", data: { organization: null, members: [], invites: [], canInvite: false } });
  open();
  expect(await screen.findByText("Not set")).toBeTruthy();
  expect(screen.queryByText("unverified")).toBeNull();
});
