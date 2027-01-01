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
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: jest.fn().mockResolvedValue({ students: [] }) } }));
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
  // Profile, students and alerts have all settled.
  await waitFor(() => expect(screen.queryByText("Loading your page.")).toBeNull());
  fireEvent.press(screen.getByRole("button", { name: "See the numbers" }));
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

describe("add students", () => {
  it.each([
    ["school", owner, "/(admin)/students"],
    ["tutorial centre", tutorial, "/(admin)/students?mode=jamb"],
    ["tutorial centre without the session flag", { organizationType: "tutorial_centre", role: "owner" }, "/(admin)/students?mode=jamb"],
  ])("takes a %s to its own account page", async (_name, profile, href) => {
    await open(profile);
    fireEvent.press(screen.getByRole("button", { name: "Add students" }));
    expect(mockPush).toHaveBeenCalledWith(href);
  });
});

describe("what the page asks first", () => {
  it("asks a school who it is helping, and a centre what the student knows", async () => {
    await open(owner);
    expect(screen.getByText("Who are you helping?")).toBeTruthy();
    expect(screen.queryByText("What does the student already know?")).toBeNull();
    screen.unmount();
    await open(tutorial);
    expect(screen.queryByText("Who are you helping?")).toBeNull();
    expect(screen.getByText("Nothing about the student is saved.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: /^Neither yet/ }));
    const sent = new URLSearchParams(mockPush.mock.calls[0][0].split("?")[1]);
    expect([sent.get("journey"), sent.get("exam_type"), sent.get("guidance_target"), sent.get("guidance_entry")]).toEqual(["guided_subject_discovery", "combined", "provider_session", "/(admin)/guidance"]);
  });

  it("gives a school with no students three steps instead of an empty search", async () => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationName: "Test Org", ...owner });
    (adminData.getInstitutionSummary as jest.Mock).mockResolvedValue({ status: "real", data: { verificationStatus: "pending" } });
    (adminData.getIntelligenceAlerts as jest.Mock).mockResolvedValue({ status: "real", data: [] });
    (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({ status: "real", data: { totalAffiliated: 0, selfSignedUp: 0, provisionedByYou: 0, stageCounts: [], topDomains: [] } });
    render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
    expect(await screen.findByText("Three steps to start")).toBeTruthy();
    expect(screen.queryByText("Who are you helping?")).toBeNull();
    expect(screen.queryByText("See the numbers")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: /^Verify your school/ }));
    fireEvent.press(screen.getByRole("button", { name: /^Add students/ }));
    expect(mockPush.mock.calls.map(([href]) => href)).toEqual(["/(admin)/verify", "/(admin)/students"]);
  });
});

describe("signals", () => {
  it.each([["none", { status: "real", data: [] }], ["not available", { status: "coming_soon", data: null }]])("leaves the section out when there are %s", async (_name, alerts) => {
    await open(owner, undefined, alerts);
    expect(screen.queryByText(/signals|Job-market|not available/)).toBeNull();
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
