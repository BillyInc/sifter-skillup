import React from "react";
import { render, screen } from "@testing-library/react-native";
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

const soon = { status: "coming_soon", data: null };
const real = (data: unknown) => ({ status: "real", data });
const badges = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ domainId: `D${i}`, shortLabel: `Area ${i}`, matchType: "direct" }));
const programme = (id: string, domains: number, domainOverflow?: number | null) => ({
  id, programmeName: `Programme ${id}`, domains: badges(domains), domainOverflow,
});
const reach = (direct: unknown, functional: unknown, adjacent: unknown, unreached: unknown) =>
  real({ directDomains: direct, functionalDomains: functional, adjacentDomains: adjacent, unreachedDomains: unreached });
const set = (name: keyof typeof adminData, value: unknown) =>
  (adminData[name] as jest.Mock).mockResolvedValue(value);

beforeEach(() => {
  (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationName: "Test University", role: "owner" });
  (getAdminTask as jest.Mock).mockResolvedValue(null);
  (getAdminResume as jest.Mock).mockResolvedValue(null);
  set("getInstitutionSummary", soon);
  set("getProgrammeIntelligence", real([programme("A", 1)]));
  set("getIntelligenceAlerts", real([]));
  set("getDomainRanking", soon);
  set("getDomainReachAudit", reach(3, 2, 1, 10));
  set("getStudentIntelligenceSummary", real({
    organizationId: "org-1", totalAffiliated: 9, selfSignedUp: 4, provisionedByYou: 5, unclaimedCodes: 1,
    stageCounts: [], topDomains: [], claimedCount: 2, activeInWindow: 3, activeWindowDays: 30,
  }));
});

const open = async () => {
  render(<ThemeProvider><GeneralDashboardScreen /></ThemeProvider>);
  await screen.findByText("Programme intelligence");
};

describe("university Home shows real values or nothing", () => {
  it("counts each programme's mapped domains, including those the API cut off", async () => {
    set("getProgrammeIntelligence", real([programme("A", 1), programme("B", 8, 4), programme("C", 0)]));
    await open();
    expect(await screen.findByText("1 mapped domain")).toBeTruthy();
    expect(screen.getByText("12 mapped domains")).toBeTruthy();
    expect(screen.getByText("Programme C")).toBeTruthy();
    // C has no recorded mapping: no figure, no zero, no placeholder.
    expect(screen.getAllByText(/mapped domain/i)).toHaveLength(2);
  });

  it("says which student figures are exact and when the field mix appears", async () => {
    await open();
    expect(await screen.findByText(
      "Totals only. Counts are exact, even when they are small. The field mix appears once at least 5 students are linked and a field has been chosen. No individual record is shown here.",
    )).toBeTruthy();
    expect(screen.queryByText(/Field mix among your students/)).toBeNull();
  });

  it("keeps market data and alerts to one line each while there is nothing to show", async () => {
    await open();
    expect(await screen.findByText("Job-market data is not available yet.")).toBeTruthy();
    expect(await screen.findByText("No alerts right now.")).toBeTruthy();
    expect(screen.queryByText("Market intelligence")).toBeNull();
    expect(screen.queryByText("Intelligence alerts")).toBeNull();
    expect(screen.queryByText("Not available yet")).toBeNull();
  });

  it("says alerts are unavailable, not that there are none, when they could not load", async () => {
    set("getIntelligenceAlerts", soon);
    await open();
    expect(await screen.findByText("Alerts are not available yet.")).toBeTruthy();
    expect(screen.queryByText("No alerts right now.")).toBeNull();
  });

  it("shows the alerts section again once there is an alert", async () => {
    set("getIntelligenceAlerts", real([{ id: "a", severity: "info", title: "Test alert", body: "Body" }]));
    await open();
    expect(await screen.findByText("Test alert")).toBeTruthy();
    expect(screen.getByText("Intelligence alerts")).toBeTruthy();
    expect(screen.queryByText("No alerts right now.")).toBeNull();
  });

  it("shows the market panel with real posting counts once rows exist", async () => {
    set("getDomainRanking", real([
      { rank: 1, domainId: "D1", domainName: "First", postingsPerMonth: 40 },
      { rank: 2, domainId: "D2", domainName: "Second", postingsPerMonth: 0 },
    ]));
    await open();
    expect(await screen.findByText("Market intelligence")).toBeTruthy();
    expect(screen.getByText("40 postings a month")).toBeTruthy();
    expect(screen.getByText("2. Second")).toBeTruthy();
    expect(screen.getAllByText(/postings a month/)).toHaveLength(1);
    expect(screen.queryByText(/unavailable|not available yet/i)).toBeNull();
  });

  it.each([
    ["blank", reach(undefined, null, undefined, null)],
    ["all zero, which is what a failed audit sends", reach(0, 0, 0, 0)],
  ])("hides the reach tiles when they are %s", async (_name, state) => {
    set("getDomainReachAudit", state);
    await open();
    expect(await screen.findByText("Domain reach figures are not available yet.")).toBeTruthy();
    expect(screen.queryByText("Direct")).toBeNull();
    expect(screen.queryByText("Unreached")).toBeNull();
    expect(screen.getByRole("button", { name: "Open full audit: Domain reach audit" })).toBeTruthy();
  });

  it("keeps the reach tiles, with a real zero, when any figure is known", async () => {
    set("getDomainReachAudit", reach(0, 0, 0, 160));
    await open();
    expect(await screen.findByText("160")).toBeTruthy();
    expect(screen.getAllByText("0")).toHaveLength(3);
    expect(screen.queryByText("Domain reach figures are not available yet.")).toBeNull();
  });
});
