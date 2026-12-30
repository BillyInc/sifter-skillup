/** Referrals shows the same student count as Home, however small. */
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { AffiliationScreen } from "./AffiliationScreen";

jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/lib/adminData", () => ({ adminData: { getAffiliationStats: jest.fn(), getMyOrganization: jest.fn(), getStudentIntelligenceSummary: jest.fn() } }));

beforeEach(() => {
  (adminData.getAffiliationStats as jest.Mock).mockResolvedValue({ status: "real", data: { schoolCode: "SEC-001", affiliatedStudents: null, belowThreshold: true } });
  (adminData.getMyOrganization as jest.Mock).mockResolvedValue({ status: "real", data: null });
});
const open = () => render(<ThemeProvider><AffiliationScreen /></ThemeProvider>);

it.each([
  [4, 1, 3, "4 students: 1 signed up themselves, 3 added by your organisation."],
  [1, 1, 0, "1 student: 1 signed up themselves, 0 added by your organisation."],
  [0, 0, 0, "No students are linked yet."],
])("shows the exact total %i", async (totalAffiliated, selfSignedUp, provisionedByYou, text) => {
  (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({ status: "real", data: { totalAffiliated, selfSignedUp, provisionedByYou } });
  open();
  expect(await screen.findByText(text)).toBeTruthy();
  expect(screen.queryByText(/hidden|suppressed|anonymised/i)).toBeNull();
});

it("says so when the count cannot be read, and never shows zero for it", async () => {
  (adminData.getStudentIntelligenceSummary as jest.Mock).mockResolvedValue({ status: "coming_soon", data: null });
  open();
  expect(await screen.findByText(/We could not load the count/)).toBeTruthy();
  expect(screen.queryByText(/No students|0 students/)).toBeNull();
});
