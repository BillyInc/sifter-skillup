/** A view-only seat reads the student list; it is never offered an action the server refuses. */
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { resetRememberedRosterFilters } from "@/lib/rosterFilters";
import { StudentProvisioningScreen } from "./StudentProvisioningScreen";

const mockProfile = jest.fn();
const mockStudent = (id: string, over: object) => ({ userId: id, fullName: `Student ${id}`, provenance: "provisioned", claimState: "unclaimed", visible: true, hasConsent: false, studentClass: "SS2", studentType: "ss2", guidanceComplete: false, ...over });
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-clipboard", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "admin-1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/adminResume", () => ({ getAdminProvisioningDrafts: jest.fn().mockResolvedValue([]), saveAdminProvisioningDrafts: jest.fn(), saveAdminTask: jest.fn() }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/lib/provisioningData", () => ({
  provisioningData: {
    getRoster: () => Promise.resolve({
      students: [mockStudent("a", {}), mockStudent("b", { claimState: "claimed", guidanceComplete: true, hasConsent: true })],
      totalAffiliated: 2, aggregateOnly: 0, sharedWithYou: 1,
    }),
    listMergeCandidates: () => Promise.resolve([{ id: "m1", confidence: 0.9, provisionedName: "Student a", selfSignedUpName: "Student z", provisionedUserId: "a", selfUserId: "z" }]),
  },
}));

const ACTIONS = /^(Add students|Create student account|Request student consent|Guide|Guide .*|Review guidance|.*[Cc]laim card.*|Select .*|Remove .*|Delete .*)$/;
const offered = () => screen.queryAllByRole("button").map((node) => String(node.props.accessibilityLabel ?? "")).filter((label) => ACTIONS.test(label));

const open = async (role: string, tab: "add" | "roster") => {
  resetRememberedRosterFilters();
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationId: "org-1", role });
  render(<ThemeProvider><StudentProvisioningScreen initialTab={tab} /></ThemeProvider>);
  await screen.findByText("Student a");
};

it.each(["add", "roster"] as const)("viewer opening the %s tab gets the list, a reason, and no write action", async (tab) => {
  await open("data_viewer", tab);
  expect(screen.getByText(/Your seat can view students but cannot add, change or remove them/)).toBeTruthy();
  expect(screen.queryAllByText(ACTIONS)).toEqual([]);
  expect(offered()).toEqual([]);
  expect(screen.queryAllByRole("checkbox")).toEqual([]);
});

it("an owner keeps every action", async () => {
  await open("owner", "roster");
  expect(screen.getByText("Request student consent")).toBeTruthy();
  expect(screen.getByText("Review guidance")).toBeTruthy();
  expect(screen.queryAllByRole("checkbox").length).toBeGreaterThan(0);
  expect(screen.queryByText(/Your seat can view students/)).toBeNull();
});
