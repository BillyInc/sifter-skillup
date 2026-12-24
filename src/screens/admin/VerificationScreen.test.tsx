/** Verification states what the server confirmed, and nothing when it did not. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { VerificationScreen } from "./VerificationScreen";

const mockProfile = jest.fn();
jest.mock("expo-router", () => ({ usePathname: () => "/verify", useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => ({}) }));
const mockClaim = jest.fn();
const mockPick = jest.fn().mockResolvedValue({ granted: false });
jest.mock("expo-image-picker", () => ({ requestMediaLibraryPermissionsAsync: () => mockPick() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ needsSecurityCode: (error: { status?: number }) => error?.status === 428, getEducatorProfile: () => mockProfile(), typedOrganizationName: async () => "Testville College" }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/lib/adminData", () => ({ adminData: { getMyOrganization: () => Promise.resolve({ status: "coming_soon", data: null }), getVerificationProof: () => Promise.resolve(null), getWaitingClaim: () => mockClaim() } }));

beforeEach(() => mockClaim.mockReset().mockResolvedValue("none"));

const open = () => render(<ThemeProvider><VerificationScreen /></ThemeProvider>);

it.each([
  ["secondary_school", "Claimed secondary school"],
  ["tutorial_centre", "Claimed tutorial provider"],
  ["university", "Claimed university"],
])("a verified %s reads Verified with its own tiers", async (organizationType, tier) => {
  mockProfile.mockResolvedValue({ organizationType, organizationName: "Test Org", role: "owner", verificationStatus: "verified" });
  open();
  expect(await screen.findByText(tier)).toBeTruthy();
  expect(screen.getByText("Test Org")).toBeTruthy();
  expect(screen.queryByText("Unverified")).toBeNull();
  for (const other of ["Claimed secondary school", "Claimed tutorial provider", "Claimed university"].filter((x) => x !== tier)) expect(screen.queryByText(other)).toBeNull();
});

it("claims no type or status without an active organisation, but still takes proof", async () => {
  mockProfile.mockResolvedValue(null);
  open();
  expect(await screen.findByText("No active organisation")).toBeTruthy();
  expect(screen.getByText("Not confirmed yet")).toBeTruthy();
  expect(screen.queryByText("Unverified")).toBeNull();
  expect(screen.queryByText(/^Claimed /)).toBeNull();
  fireEvent.press(screen.getByText("Upload proof document"));
  await waitFor(() => expect(mockPick).toHaveBeenCalled());
});

it.each(["needs-proof", "proof-sent", "proof-rejected"])("names the claimed organisation while the claim waits (%s)", async (claim) => {
  mockProfile.mockResolvedValue(null);
  mockClaim.mockResolvedValue(claim);
  open();
  expect(await screen.findByText("Testville College")).toBeTruthy();
  expect(screen.getByText("Organisation you claimed")).toBeTruthy();
  expect(screen.queryByText("No active organisation")).toBeNull();
});

it.each([["suspended", "Suspended"], ["revoked", "Verification withdrawn"], ["a_later_status", "Not verified"]])("opens for the status %s", async (verificationStatus, label) => {
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role: "owner", verificationStatus });
  open();
  expect(await screen.findByText(label)).toBeTruthy();
  expect(screen.getByText("Test Org")).toBeTruthy();
});

it("offers a retry when the organisation cannot be read", async () => {
  mockProfile.mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ organizationType: "university", organizationName: "Test Org", role: "owner", verificationStatus: "verified" });
  open();
  fireEvent.press(await screen.findByText("Try again"));
  expect(await screen.findByText("Claimed university")).toBeTruthy();
});

it("asks for the security code when the server wants one", async () => {
  mockProfile.mockRejectedValue(Object.assign(new Error("Admin MFA verification required."), { status: 428 }));
  open();
  expect(await screen.findByText("Enter your security code")).toBeTruthy();
  expect(screen.queryByText(/Check your connection/)).toBeNull();
});
