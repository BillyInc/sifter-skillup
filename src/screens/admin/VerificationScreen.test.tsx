/** Verification states what the server confirmed, and nothing when it did not. */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { VerificationScreen } from "./VerificationScreen";

const mockProfile = jest.fn();
jest.mock("expo-router", () => ({ usePathname: () => "/verify", useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), useLocalSearchParams: () => ({}) }));
const mockClaim = jest.fn();
const mockPick = jest.fn().mockResolvedValue({ granted: false });
jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: () => mockPick(),
  launchImageLibraryAsync: async () => ({ canceled: false, assets: [{ uri: "file:///cac.jpg", fileName: "cac.jpg", mimeType: "image/jpeg" }] }),
  MediaTypeOptions: { Images: "Images" },
}));
const mockOrg = jest.fn();
const mockUpload = jest.fn();
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ needsSecurityCode: (error: { status?: number }) => error?.status === 428, getEducatorProfile: () => mockProfile(), typedOrganizationName: async () => "Testville College" }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/lib/adminData", () => ({ adminData: { getMyOrganization: () => mockOrg(), getVerificationProof: () => Promise.resolve(null), getWaitingClaim: () => mockClaim(), uploadVerificationProof: () => mockUpload() } }));

beforeEach(() => {
  mockClaim.mockReset().mockResolvedValue("none");
  mockOrg.mockReset().mockResolvedValue({ status: "coming_soon", data: null });
  mockUpload.mockReset().mockResolvedValue({ fileName: "cac.jpg", verificationMethod: "document_upload", submittedAt: "2026-12-24T10:00:00Z" });
});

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

it.each([
  ["owner", true], ["institution_admin", true], ["admin", true], [undefined, true],
  ["counsellor", false], ["dean", false], ["data_viewer", false], ["provisioning_manager", false],
])("offers the document button only to a seat that can send one (%s)", async (role, offered) => {
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role, verificationStatus: "verified" });
  open();
  await screen.findByText("Test Org");
  expect(Boolean(screen.queryByText("Upload proof document"))).toBe(offered);
  expect(Boolean(screen.queryByText(/Accepted formats/))).toBe(offered);
  expect(Boolean(screen.queryByText(/starts a new review/))).toBe(offered);
  expect(Boolean(screen.queryByText(/owner or an administrator can send/))).toBe(!offered);
});

it.each([
  ["secondary_school", "verified", true], ["secondary_school", "rejected", false],
  ["tutorial_centre", "verified", false], ["university", "verified", false],
])("names class subjects before a new review for a school that has them (%s, %s)", async (organizationType, verificationStatus, named) => {
  mockProfile.mockResolvedValue({ organizationType, organizationName: "Test Org", role: "owner", verificationStatus });
  open();
  await screen.findByText("Test Org");
  expect(Boolean(screen.queryByText(/Class subjects are unavailable to your students during the review/))).toBe(named);
});

describe("sending a document", () => {
  const STARTS = /A successful upload starts a review\./;
  const KEPT = "Proof stored for the Sifter team. Your organisation";
  const REVIEW = "Proof submitted. Your organisation is now under review.";
  const org = (verificationStatus: string) => ({ status: "real", data: { id: "o1", verificationStatus } });

  beforeEach(() => {
    mockPick.mockResolvedValueOnce({ granted: true });
    global.fetch = jest.fn().mockResolvedValue({ blob: async () => ({ type: "image/jpeg" }) });
  });

  it.each([
    ["claimed", "pending", STARTS, "Under review", REVIEW],
    ["rejected", "pending", STARTS, "Under review", REVIEW],
    ["revoked", "pending", STARTS, "Under review", REVIEW],
    ["pending", "pending", /already under review/, "Under review", REVIEW],
    ["verified", "pending", /reads Under review instead of Verified/, "Under review", REVIEW],
    ["suspended", "suspended", /does not lift the suspension/, "Suspended", `${KEPT} is still suspended.`],
    ["claimed", "verified", STARTS, "Verified", `${KEPT}’s status is shown above.`],
  ])("a %s organisation that then reads %s is told so", async (before, after, hint, label, feedback) => {
    mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role: "owner", verificationStatus: before, verificationProofSubmittedAt: "2026-12-01T10:00:00Z" });
    mockOrg.mockResolvedValueOnce(org(before)).mockResolvedValue(org(after));
    open();
    expect(await screen.findByText(hint)).toBeTruthy();
    fireEvent.press(screen.getByText("Upload proof document"));
    expect(await screen.findByText(feedback)).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText("Send another document")).toBeTruthy();
  });

  it("claims no status when it cannot be read afterwards", async () => {
    mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role: "owner", verificationStatus: "suspended" });
    open();
    fireEvent.press(await screen.findByText("Upload proof document"));
    expect(await screen.findByText(/Open this page again to see your organisation’s status/)).toBeTruthy();
    expect(screen.getByText("Suspended")).toBeTruthy();
  });

  it("tells a waiting claimant only that the document was sent", async () => {
    mockProfile.mockResolvedValue(null);
    open();
    expect(await screen.findByText(/kept for the Sifter team to review/)).toBeTruthy();
    fireEvent.press(screen.getByText("Upload proof document"));
    expect(await screen.findByText("Proof submitted. We will review it.")).toBeTruthy();
  });

  it("changes nothing when the document is refused", async () => {
    mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role: "owner", verificationStatus: "rejected" });
    mockUpload.mockRejectedValue(new Error("The proof could not be recorded."));
    open();
    fireEvent.press(await screen.findByText("Upload proof document"));
    expect(await screen.findByText("The proof could not be recorded.")).toBeTruthy();
    expect(screen.getByText("Rejected")).toBeTruthy();
    expect(screen.getByText("Upload proof document")).toBeTruthy();
  });
});

it.each([["verified", 0], ["pending", 1], ["unverified", 1]])("says that proof is not approved only while that is so (%s)", async (verificationStatus, times) => {
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test Org", role: "owner", verificationStatus });
  open();
  expect(await screen.findByText("Claimed secondary school")).toBeTruthy();
  expect(screen.queryAllByText(/Proof has not yet been approved/)).toHaveLength(times);
  expect(screen.getByRole("button", { name: /proof document/i })).toBeTruthy();
});
