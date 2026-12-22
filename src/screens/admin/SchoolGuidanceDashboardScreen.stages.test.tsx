/**
 * School / tutorial-centre Home: students by stage, the create action and the
 * honest copy. JS1-JS3 counts may reach a write-role seat in a secondary school
 * only, and only when the server itself returned them.
 */
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { SchoolGuidanceDashboardScreen } from "./SchoolGuidanceDashboardScreen";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("./AdminShell", () => ({
  AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn() }));
jest.mock("@/lib/adminResume", () => ({
  getAdminResume: jest.fn().mockResolvedValue(null),
  getAdminTask: jest.fn().mockResolvedValue(null),
}));
jest.mock("@/lib/adminData", () => ({
  adminData: {
    getInstitutionSummary: jest.fn(),
    getIntelligenceAlerts: jest.fn(),
    getStudentIntelligenceSummary: jest.fn(),
  },
}));

const JS2 = { stage: "js2", total: 4, selfSignedUp: 1, provisionedByYou: 3 };
const SS = { stage: "senior_secondary", total: 8, selfSignedUp: 4, provisionedByYou: 4 };
const summary = (stageCounts: unknown, totalAffiliated = 12) => ({
  status: "real",
  data: { organizationId: "o1", totalAffiliated, selfSignedUp: 5, provisionedByYou: 7, stageCounts, topDomains: [] },
});

async function open(
  profile: Record<string, unknown>,
  students: unknown = summary([JS2, SS]),
  alerts: unknown = { status: "real", data: [] },
) {
  (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationName: "Test Org", ...profile });
  (adminData.getInstitutionSummary as jest.Mock).mockResolvedValue({ status: "coming_soon", data: null });
  (adminData.getIntelligenceAlerts as jest.Mock).mockResolvedValue(alerts);
  (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue(students);
  render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
  await screen.findAllByText("Test Org");
  // Profile, students and alerts have all settled.
  await waitFor(() => expect(screen.queryByText("Checking for guidance signals.")).toBeNull());
}

const owner = { organizationType: "secondary_school", role: "owner" };
const tutorial = { organizationType: "tutorial_centre", role: "owner", providerSessionOnly: true };

beforeEach(() => jest.clearAllMocks());

describe("students by stage", () => {
  it("shows a school owner the JS and senior rows from the one student response", async () => {
    await open(owner);
    expect(screen.getByText("Students by stage")).toBeTruthy();
    expect(screen.getByTestId("js-stage-group")).toBeTruthy();
    expect(screen.getByText("JS2 student")).toBeTruthy();
    expect(screen.getByText("Senior secondary (SS1/SS2)")).toBeTruthy();
    expect(adminData.getStudentIntelligenceSummary).toHaveBeenCalledTimes(1);
  });

  it("says nothing about JS when the server returned no JS row", async () => {
    await open(owner, summary([SS]));
    expect(screen.getByText("Senior secondary (SS1/SS2)")).toBeTruthy();
    expect(screen.queryByText(/JS\d/)).toBeNull();
  });

  it.each([
    ["tutorial centre", tutorial],
    ["tutorial centre without the session flag", { organizationType: "tutorial_centre", role: "owner" }],
    ["JAMB cafe", { organizationType: "jamb_cafe", role: "owner", providerSessionOnly: true }],
    ["secondary-school profile marked session-only", { ...owner, providerSessionOnly: true }],
    ["read-only school seat", { organizationType: "secondary_school", role: "counsellor" }],
    ["school seat with no role", { organizationType: "secondary_school" }],
    ["unknown organisation type", { role: "owner" }],
  ])("drops JS rows for a %s even if a response carries them", async (_name, profile) => {
    await open(profile);
    expect(screen.getByText("Senior secondary (SS1/SS2)")).toBeTruthy();
    expect(screen.queryByText(/JS\d/)).toBeNull();
  });

  it("leaves no empty heading when only hidden JS rows came back", async () => {
    await open(tutorial, summary([JS2]));
    expect(screen.queryByText("Students by stage")).toBeNull();
    expect(screen.queryByText(/JS\d/)).toBeNull();
  });

  it.each([
    ["no stage rows", summary([])],
    ["an older server without stage counts", summary(undefined)],
    ["no students", summary([JS2, SS], 0)],
    ["an unavailable response", { status: "coming_soon", data: null }],
  ])("hides the section for %s instead of drawing zeros", async (_name, students) => {
    await open(owner, students);
    expect(screen.queryByText("Students by stage")).toBeNull();
  });
});

describe("create student accounts", () => {
  it.each([
    ["school", owner, "/(admin)/students"],
    ["tutorial centre", tutorial, "/(admin)/students?mode=jamb"],
    ["tutorial centre without the session flag", { organizationType: "tutorial_centre", role: "owner" }, "/(admin)/students?mode=jamb"],
  ])("takes a %s to its own account page", async (_name, profile, href) => {
    await open(profile);
    fireEvent.press(screen.getByRole("button", { name: /Create student accounts/ }));
    expect(mockPush).toHaveBeenCalledWith(href);
  });
});

describe("copy", () => {
  it.each([["school", owner], ["tutorial centre", tutorial]])(
    "does not contradict the page for a %s",
    async (_name, profile) => {
      await open(profile);
      expect(screen.queryByText(/home page|persistent roster|Session students|Explore/)).toBeNull();
      fireEvent.press(screen.getByRole("button", { name: /Open Knowledge library/ }));
      expect(mockPush).toHaveBeenCalledWith("/(admin)/workspace-explore");
    },
  );

  it("keeps missing market data and no signals to one line each", async () => {
    await open(owner);
    expect(screen.getByText("No guidance signals right now.")).toBeTruthy();
    expect(screen.getByText("Job-market data is not available yet.")).toBeTruthy();
    expect(screen.queryByText("No alerts right now")).toBeNull();
    expect(screen.queryByText("Guidance signals")).toBeNull();
    expect(screen.queryByText("Guidance market intelligence")).toBeNull();
  });

  it("does not report unavailable signals as an empty list", async () => {
    await open(owner, undefined, { status: "coming_soon", data: null });
    expect(screen.getByText("Guidance signals are not available yet.")).toBeTruthy();
    expect(screen.queryByText("No guidance signals right now.")).toBeNull();
  });

  it("still shows real signals and errors in full", async () => {
    await open(owner, undefined, {
      status: "real",
      data: [{ id: "a1", severity: "info", title: "Test signal", body: "Test body" }],
    });
    expect(screen.getByText("Guidance signals")).toBeTruthy();
    expect(screen.getByText("Test signal")).toBeTruthy();
    screen.unmount();
    await open(owner, undefined, { status: "error", data: null });
    expect(screen.getByText("Something went wrong")).toBeTruthy();
  });
});
