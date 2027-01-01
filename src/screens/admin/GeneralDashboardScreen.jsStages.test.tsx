import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { getAdminResume, getAdminTask } from "@/lib/adminResume";
import { GeneralDashboardScreen } from "./GeneralDashboardScreen";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("./AdminShell", () => ({
  AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn() }));
jest.mock("@/lib/adminResume", () => ({ getAdminResume: jest.fn(), getAdminTask: jest.fn() }));
jest.mock("@/lib/adminData", () => ({
  adminData: {
    getInstitutionSummary: jest.fn(),
    getProgrammeIntelligence: jest.fn(),
    getIntelligenceAlerts: jest.fn(),
    getDomainRanking: jest.fn(),
    getDomainReachAudit: jest.fn(),
    getStudentIntelligenceSummary: jest.fn(),
  },
}));

const pending = { status: "coming_soon", data: null };
const stageCounts = [
  { stage: "js1", total: 2, selfSignedUp: 1, provisionedByYou: 1 },
  { stage: "ss3_secondary", total: 3, selfSignedUp: 2, provisionedByYou: 1 },
];

function setup(profile: unknown, ...rest: [unknown?]) {
  const stage = rest.length ? rest[0] : stageCounts;
  (getEducatorProfile as jest.Mock).mockResolvedValue(profile);
  (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({
    status: "real",
    data: {
      organizationId: "org-1", totalAffiliated: 5, selfSignedUp: 3, provisionedByYou: 2, unclaimedCodes: 0,
      stageCounts: stage, topDomains: [],
    },
  });
}

beforeEach(() => {
  for (const fn of [
    adminData.getInstitutionSummary,
    adminData.getProgrammeIntelligence,
    adminData.getDomainRanking,
    adminData.getDomainReachAudit,
  ]) (fn as jest.Mock).mockResolvedValue(pending);
  (adminData.getIntelligenceAlerts as jest.Mock).mockResolvedValue({ status: "real", data: [] });
  (getAdminTask as jest.Mock).mockResolvedValue(null);
  (getAdminResume as jest.Mock).mockResolvedValue(null);
});

const renderScreen = () => {
  render(<ThemeProvider><GeneralDashboardScreen /></ThemeProvider>);
  fireEvent.press(screen.getByRole("button", { name: "See the numbers" }));
};

describe("Institution Intelligence: JS1-JS3 for school owners only", () => {
  it("shows JS1-JS3 counts to an owner of a secondary school", async () => {
    setup({ organizationType: "secondary_school", role: "owner" });
    renderScreen();
    expect(await screen.findByText("JS1 student")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("JS3 student")).toBeTruthy());
    expect(screen.getByText("JS2 student")).toBeTruthy();
  });

  it.each(["tutorial_centre", "jamb_cafe", "university"])("shows no JS stage to a %s owner", async (organizationType) => {
    setup({ organizationType, role: "owner" });
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.queryByText("JS1 student")).toBeNull();
    expect(screen.queryByText("JS2 student")).toBeNull();
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
  });

  it("shows no JS stage to a read-only seat in a secondary school", async () => {
    setup({ organizationType: "secondary_school", role: "data_viewer" });
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.queryByText("JS1 student")).toBeNull();
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
  });

  it("shows no JS stage while the profile is unknown", async () => {
    setup(null);
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.queryByText("JS1 student")).toBeNull();
  });

  it("does not assert a JS zero when an older server sends no stage counts", async () => {
    setup({ organizationType: "secondary_school", role: "owner" }, undefined);
    renderScreen();
    await screen.findByText("Affiliated");
    expect(screen.queryByText("JS1 student")).toBeNull();
    expect(screen.queryByText(/No JS1-JS3 students are recorded yet/)).toBeNull();
  });

  it("draws nothing about JS for an apparent owner when the server returned no JS row", async () => {
    setup({ organizationType: "secondary_school", role: "owner" }, [stageCounts[1]]);
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
    expect(screen.queryByText("JS1 student")).toBeNull();
  });

  it("draws nothing about JS on the server's error path (empty stageCounts)", async () => {
    setup({ organizationType: "secondary_school", role: "owner" }, []);
    renderScreen();
    await screen.findByText("Affiliated");
    expect(screen.queryByText(/JS1-JS3/)).toBeNull();
    expect(screen.queryByText("JS1 student")).toBeNull();
  });

  it("shows no JS stage for a legacy school with no organisation type, even with JS rows", async () => {
    setup({ role: "owner" });
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.queryByText("JS1 student")).toBeNull();
  });

  it("draws nothing when no student is affiliated", async () => {
    setup({ organizationType: "secondary_school", role: "owner" });
    (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({
      status: "real",
      data: {
        organizationId: "org-1", totalAffiliated: 0, selfSignedUp: 0, provisionedByYou: 0, unclaimedCodes: 0,
        stageCounts, topDomains: [],
      },
    });
    renderScreen();
    await waitFor(() => expect(adminData.getStudentIntelligenceSummary).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText("JS1 student")).toBeNull();
  });
});

describe("Programme counts belong to an organisation that offers programmes", () => {
  const summary = { status: "real", data: { institutionName: "Example", activeProgrammes: 0, domainsAccessible: 0 } };

  it.each(["secondary_school", "tutorial_centre", "jamb_cafe"])("does not speak of the JAMB courses of a %s", async (organizationType) => {
    setup({ organizationType, role: "owner" });
    (adminData.getInstitutionSummary as jest.Mock).mockResolvedValue(summary);
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(/your JAMB courses/)).toBeNull());
    expect(screen.queryByText("Curriculum programmes")).toBeNull();
    expect(screen.queryByText("Fields reached")).toBeNull();
  });

  it("keeps both counts and what they mean for a university", async () => {
    setup({ organizationType: "university", role: "owner" });
    (adminData.getInstitutionSummary as jest.Mock).mockResolvedValue(summary);
    renderScreen();
    expect(await screen.findByText("Senior secondary (SS3)")).toBeTruthy();
    expect(screen.getByText("Curriculum programmes")).toBeTruthy();
    expect(screen.getByText("Fields reached")).toBeTruthy();
    expect(screen.getByText(/your JAMB courses/)).toBeTruthy();
  });
});
