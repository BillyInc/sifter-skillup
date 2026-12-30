/** A read-only seat sees Home and a student's guidance page without the actions the server refuses. */
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { SchoolGuidanceDashboardScreen } from "./SchoolGuidanceDashboardScreen";
import AdminStudentGuidance from "../../../app/(admin)/students/[userId]/guidance";

const mockProfile = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ userId: "s1", student_class: "ss2", stream: "science" }),
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/adminResume", () => ({ getAdminResume: jest.fn().mockResolvedValue(null), getAdminTask: jest.fn().mockResolvedValue(null) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: jest.fn().mockResolvedValue({ students: [] }), getGuidancePath: () => Promise.resolve(null) } }));
jest.mock("@/components/LocalLegalNotice", () => () => null);
jest.mock("@/screens/admin/AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/lib/adminData", () => {
  const empty = () => Promise.resolve({ status: "coming_soon", data: null });
  return { adminData: { getInstitutionSummary: empty, getIntelligenceAlerts: empty, getStudentIntelligenceSummary: empty } };
});

const open = (role: string, page: React.ReactElement) => {
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", organizationName: "Test School", role });
  render(<ThemeProvider>{page}</ThemeProvider>);
};

it.each([["owner", true], ["educator", true], ["data_viewer", false], ["counsellor", false]])("Home for %s offers Create: %s", async (role, offered) => {
  open(role, <SchoolGuidanceDashboardScreen />);
  await screen.findByText(new RegExp(`${offered ? "Admin" : "Your role"}: `));
  expect(Boolean(screen.queryByText("Create student accounts"))).toBe(offered);
  expect(screen.getByText("Skip to guidance")).toBeTruthy();
});

it.each([["owner", true], ["counsellor", true], ["data_viewer", false], ["admissions_officer", false]])("student guidance for %s offers Start: %s", async (role, offered) => {
  open(role, <AdminStudentGuidance />);
  if (offered) {
    expect(await screen.findByText("Start student guidance")).toBeTruthy();
    expect(screen.queryByText(/cannot save guidance/)).toBeNull();
  } else {
    expect(await screen.findByText(/Your seat can view students but cannot save guidance/)).toBeTruthy();
    expect(screen.queryByText(/(Start|Resume|Review) student guidance/)).toBeNull();
  }
});
