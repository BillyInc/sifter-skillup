import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { getAdminResume, getAdminTask } from "@/lib/adminResume";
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
jest.mock("@/lib/adminResume", () => ({ getAdminResume: jest.fn(), getAdminTask: jest.fn() }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: jest.fn().mockResolvedValue({ students: [] }) } }));
jest.mock("@/lib/adminData", () => ({
  adminData: {
    getInstitutionSummary: jest.fn(),
    getIntelligenceAlerts: jest.fn(),
    getStudentIntelligenceSummary: jest.fn(),
  },
}));

const students = {
  organizationId: "org-1",
  totalAffiliated: 12,
  selfSignedUp: 5,
  provisionedByYou: 7,
  unclaimedCodes: 3,
  stageCounts: [{ stage: "not_recorded", total: 2, selfSignedUp: 1, provisionedByYou: 1 }],
  topDomains: [{ domainKey: "D078", label: "Social Sciences", pct: 40 }],
};

beforeEach(() => {
  mockPush.mockClear();
  (getEducatorProfile as jest.Mock).mockResolvedValue({
    organizationName: "Test School",
    organizationType: "secondary_school",
    role: "owner",
  });
  (adminData.getInstitutionSummary as jest.Mock).mockResolvedValue({ status: "coming_soon", data: null });
  (adminData.getIntelligenceAlerts as jest.Mock).mockResolvedValue({ status: "real", data: [] });
  (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({ status: "real", data: students });
  (getAdminTask as jest.Mock).mockResolvedValue(null);
  (getAdminResume as jest.Mock).mockResolvedValue({
    href: "/(admin)/verify",
    label: "Verification",
    updatedAt: "2026-11-20T12:00:00.000Z",
  });
});

const openNumbers = async () => fireEvent.press(await screen.findByRole("button", { name: "See the numbers" }));

describe("SchoolGuidanceDashboardScreen workbench", () => {
  it("renders attention items and a resume card from the loaded payload", async () => {
    render(
      <ThemeProvider>
        <SchoolGuidanceDashboardScreen />
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByText("Attention needed")).toBeTruthy());
    expect(screen.getByText("3 students have not joined yet")).toBeTruthy();
    expect(screen.getByText("2 students have not recorded a stage yet")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Pick up where you left off")).toBeTruthy());
    // The real payload field names now reach the existing cards and list.
    await openNumbers();
    expect(screen.getByText("Social Sciences")).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/^Continue: Verification/));
    expect(mockPush).toHaveBeenCalledWith("/(admin)/verify");
  });

  it("says why a small school sees its counts but no field mix", async () => {
    (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({
      status: "real", data: { ...students, totalAffiliated: 3, topDomains: [], belowThreshold: true },
    });
    render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
    await openNumbers();
    expect(await screen.findByText("Not shown for fewer than 5 linked students.")).toBeTruthy();
    expect(screen.getByText(
      "Totals only. Small counts are not rounded or hidden. A field mix is never shown for fewer than 5 linked students.",
    )).toBeTruthy();
  });

  it("shows no attention module while the student payload is unavailable", async () => {
    (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({ status: "coming_soon", data: null });
    render(
      <ThemeProvider>
        <SchoolGuidanceDashboardScreen />
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByText("Pick up where you left off")).toBeTruthy());
    expect(screen.queryByText("Attention needed")).toBeNull();
  });

  describe("student KPI denominators", () => {
    it("shows claimed and signed-in as X of Y with the window, and opens the definitions", async () => {
      (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({
        status: "real",
        data: { ...students, claimedCount: 4, activeInWindow: 6, activeWindowDays: 30 },
      });
      render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
      await openNumbers();
      expect(await screen.findByText("of 7 accounts you added (57%)")).toBeTruthy();
      expect(screen.getByText("of 12 students (50%) in the last 30 days")).toBeTruthy();
      expect(screen.queryByText(/Only the latest sign-in is recorded/)).toBeNull();
      fireEvent.press(screen.getByRole("button", { name: "What \u201CSigned in recently\u201D means" }));
      expect(screen.getByText(/Only the latest sign-in is recorded/)).toBeTruthy();
      expect(screen.getByText(/Accounts you created that have not been claimed, and deleted accounts, are never counted/)).toBeTruthy();
    });

    it("is honest when the server does not send the new counts", async () => {
      render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
      await openNumbers();
      await screen.findByText("Claimed accounts");
      expect(screen.getAllByText("Not available right now").length).toBe(2);
    });

    it("says there is nothing to compare when no accounts were added", async () => {
      (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({
        status: "real",
        data: { ...students, provisionedByYou: 0, selfSignedUp: 12, claimedCount: 0, activeInWindow: 0, activeWindowDays: 30 },
      });
      render(<ThemeProvider><SchoolGuidanceDashboardScreen /></ThemeProvider>);
      await openNumbers();
      expect(await screen.findByText("You have not added any accounts yet")).toBeTruthy();
      expect(screen.getByText("of 12 students (0%) in the last 30 days")).toBeTruthy();
    });
  });
});
