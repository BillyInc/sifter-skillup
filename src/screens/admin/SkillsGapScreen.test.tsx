import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getEducatorProfile } from "@/lib/educatorProfile";
import type { ProgrammeSkillCoverage } from "@/types/institution";
import { programmeCoverageCsv } from "@/lib/programmeIntelligenceExport";
import { JAMB_COURSES_MEANING } from "@/lib/programmeCounts";
import { SkillsGapScreen } from "./SkillsGapScreen";

let mockUser: { id: string; is_internal_staff?: boolean } = { id: "uni-user" };
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: { getProgrammeSkillCoverage: jest.fn(), getJambProgrammeOptions: jest.fn() } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("./ComingSoonPanel", () => ({ ComingSoonPanel: ({ state, children }: { state: { status: string; data?: unknown }; children: (rows: ProgrammeSkillCoverage[]) => React.ReactNode }) => state.status === "real" ? <>{children((state.data ?? []) as ProgrammeSkillCoverage[])}</> : null }));
jest.mock("@/components/admin/AdminGuidanceEvidencePanel", () => ({ AdminGuidanceEvidencePanel: () => {
  const { Text } = jest.requireActual("react-native");
  return <Text>Review rows panel</Text>;
} }));
jest.mock("@/components/careerIntelligence/ExternalLinkGuard", () => ({ ExternalLinkGuard: () => null }));

describe("university Programme Intelligence reports", () => {
  it("lists institution offerings and drills into the selected JAMB offering without claiming external or institution-specific curriculum", async () => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationType: "university", organizationId: "uni-1" });
    (adminData.getJambProgrammeOptions as jest.Mock).mockResolvedValue({ status: "real", data: [] });
    (adminData.getProgrammeSkillCoverage as jest.Mock).mockResolvedValue({
      status: "real",
      data: [{
        programmeId: "offering:17:jamb-3",
        programmeName: "Accounting and Finance",
        jambProgrammeId: "jamb-3",
        jambProgrammeName: "Accounting and Finance",
        jambFaculty: "Social Sciences",
        offeringId: "17",
        jambAnchorState: "mapped",
        comparisonScope: "jamb_ccmas_baseline",
        curriculumContractState: "available",
        curriculumSkills: ["Financial reporting"],
        curriculumTechnical: [],
        curriculumTransferable: [],
        curriculumStatus: "complete",
        curriculumEvidence: [{ courseCode: "FIN101", courseTitle: "Foundations", studentText: "Understand financial reporting", studentDisplay: true, dataState: "source_backed", sourceLocator: "page 3" }],
        domains: [],
      } as ProgrammeSkillCoverage],
    });

    render(<ThemeProvider><SkillsGapScreen /></ThemeProvider>);
    await waitFor(() => expect(screen.getByText("Your offering reports (1)")).toBeTruthy());
    fireEvent.press(screen.getByText("Accounting and Finance"));
    await waitFor(() => expect(screen.getByText(/Back to offering reports/)).toBeTruthy());
    expect(screen.getByText("Mapped CCMAS curriculum baseline")).toBeTruthy();
    // jambFaculty is still returned by the API but is no longer shown (owner decision).
    expect(screen.queryByText(/Social Sciences/)).toBeNull();
    expect(screen.getByText(/not verified teaching delivery at this specific university/)).toBeTruthy();
    expect(screen.getByText(/separate external-curriculum comparison is not supplied/)).toBeTruthy();
    expect(screen.getByText("FIN101 · Foundations")).toBeTruthy();
    expect(screen.getByText(/Understand financial reporting/)).toBeTruthy();
  });

  const resource = (kind: string, name: string, more: object = {}) => ({
    kind, name, state: "covered", source: "domain", scopeName: "Finance",
    studentDisplay: true, dataState: "source_backed", ...more,
  });
  const report = (index: number, more: object = {}) => ({
    programmeId: `p${index}`, programmeName: `Course ${String(index).padStart(2, "0")}`,
    jambProgrammeId: `j${index}`, jambProgrammeName: `Course ${String(index).padStart(2, "0")}`,
    curriculumSkills: [], curriculumTechnical: [], curriculumTransferable: [], curriculumStatus: "complete",
    curriculumEvidence: [
      { courseCode: "FIN101", studentText: "Read a balance sheet", studentDisplay: true, dataState: "source_backed" },
      { courseCode: "FIN102", studentText: "Unchecked line", studentDisplay: false, dataState: "source_review" },
    ],
    domains: [{
      domainId: "D1", domainName: "Finance", matchType: "direct",
      resources: [resource("skill", "Budgeting"), ...Array.from({ length: 12 }, (_, at) => resource("tool", `Pending ${at}`, { curriculumState: "source_review" }))],
    }],
    ...more,
  }) as unknown as ProgrammeSkillCoverage;
  const show = async (rows: ProgrammeSkillCoverage[]) => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationType: "university", organizationId: "uni-1" });
    (adminData.getProgrammeSkillCoverage as jest.Mock).mockResolvedValue({ status: "real", data: rows });
    render(<ThemeProvider><SkillsGapScreen /></ThemeProvider>);
    await waitFor(() => expect(screen.getByText(`Your offering reports (${rows.length})`)).toBeTruthy());
  };
  afterEach(() => { mockUser = { id: "uni-user" }; });

  it("lists the reports by name, twenty at a time, and says what is counted", async () => {
    await show(Array.from({ length: 45 }, (_, at) => report(45 - at)));
    expect(screen.getByText(JAMB_COURSES_MEANING)).toBeTruthy();
    expect(screen.getAllByText(/^Course \d/).map((node) => node.props.children)).toEqual(Array.from({ length: 20 }, (_, at) => `Course ${String(at + 1).padStart(2, "0")}`));
    fireEvent.press(screen.getByRole("button", { name: "Show 20 more reports (25 left)" }));
    fireEvent.press(screen.getByRole("button", { name: "Show 5 more reports (5 left)" }));
    expect(screen.getAllByText(/^Course \d/)).toHaveLength(45);
    expect(screen.queryByText(/more reports/)).toBeNull();
  });

  it("gives a university the finished report, and says how many records are still being checked", async () => {
    await show([report(1)]);
    fireEvent.press(screen.getByText("Course 01"));
    fireEvent.press(screen.getByRole("button", { name: /Finance/ }));
    expect(screen.getAllByText("Budgeting").length).toBeGreaterThan(0);
    expect(screen.getByText(/Read a balance sheet/)).toBeTruthy();
    expect(screen.getByText("12 more records are still being checked and not listed yet.")).toBeTruthy();
    expect(screen.queryByText(/Pending \d/)).toBeNull();
    expect(screen.queryByText(/Review rows panel|held for review|Source review|student-displayable|Unchecked line/)).toBeNull();
  });

  it("keeps the review rows for Sifter's own staff", async () => {
    mockUser = { id: "staff", is_internal_staff: true };
    await show([report(1)]);
    fireEvent.press(screen.getByText("Course 01"));
    fireEvent.press(screen.getByRole("button", { name: /Finance/ }));
    expect(screen.getByText("Review rows panel")).toBeTruthy();
    expect(screen.getByText(/1 held for review/)).toBeTruthy();
    expect(screen.getAllByText(/^Pending \d/)).toHaveLength(10);
    fireEvent.press(screen.getByRole("button", { name: "Show 2 more items (2 left)" }));
    expect(screen.getAllByText(/^Pending \d/)).toHaveLength(12);
  });

  it("leaves the review rows out of the file, except for Sifter's own staff", () => {
    const rows = (withReview?: boolean) => programmeCoverageCsv([report(1)], withReview);
    expect(rows()).toContain("Budgeting");
    expect(rows()).not.toContain("Pending");
    expect(rows(true)).toContain("Pending 11");
  });
});
