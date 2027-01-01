import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { adminData } from "@/lib/adminData";
import { getEducatorProfile } from "@/lib/educatorProfile";
import type { ProgrammeSkillCoverage } from "@/types/institution";
import { programmeCoverageCsv } from "@/lib/programmeIntelligenceExport";
import { JAMB_COURSES_MEANING } from "@/lib/programmeCounts";
import { SkillsGapScreen } from "./SkillsGapScreen";

let mockUser: { id: string; is_internal_staff?: boolean } = { id: "uni-user" };
// The three answers have their own test; this file reads the full record below them.
jest.mock("@/components/admin/ProgrammeAnswer", () => ({ ProgrammeAnswer: () => null }));
jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({}) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: { getProgrammeSkillCoverage: jest.fn(), getJambProgrammeOptions: jest.fn() } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/admin/AdminGuidanceEvidencePanel", () => ({ AdminGuidanceEvidencePanel: () => {
  const { Text } = jest.requireActual("react-native");
  return <Text>Review rows panel</Text>;
} }));
jest.mock("@/components/careerIntelligence/ExternalLinkGuard", () => ({ ExternalLinkGuard: ({ url }: { url: string }) => {
  const { Text } = jest.requireActual("react-native");
  return <Text>open {url}</Text>;
} }));

describe("university Programme Intelligence reports", () => {
  /** Staff see the record at once; everyone else opens it. */
  const openRecord = async () => fireEvent.press(await screen.findByRole("button", { name: "The full record" }));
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
    await waitFor(() => expect(screen.getByText("Your programmes (1)")).toBeTruthy());
    fireEvent.press(screen.getByText("Accounting and Finance"));
    await openRecord();
    await waitFor(() => expect(screen.getByText(/Back to your programmes/)).toBeTruthy());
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
    await waitFor(() => expect(screen.getByText(`Your programmes (${rows.length})`)).toBeTruthy());
  };
  afterEach(() => { mockUser = { id: "uni-user" }; });

  it("lists the reports by name, twenty at a time, and says what is counted", async () => {
    await show(Array.from({ length: 45 }, (_, at) => report(45 - at)));
    expect(screen.getByText(JAMB_COURSES_MEANING)).toBeTruthy();
    expect(screen.getAllByText(/^Course \d/).map((node) => node.props.children)).toEqual(Array.from({ length: 20 }, (_, at) => `Course ${String(at + 1).padStart(2, "0")}`));
    fireEvent.press(screen.getByRole("button", { name: "Show 20 more programmes (25 left)" }));
    fireEvent.press(screen.getByRole("button", { name: "Show 5 more programmes (5 left)" }));
    expect(screen.getAllByText(/^Course \d/)).toHaveLength(45);
    expect(screen.queryByText(/more programmes/)).toBeNull();
  });

  it("gives a university the finished report, and says how many records are still being checked", async () => {
    await show([report(1)]);
    fireEvent.press(screen.getByText("Course 01"));
    await openRecord();
    fireEvent.press(screen.getByRole("button", { name: /Finance/ }));
    expect(screen.getAllByText("Budgeting").length).toBeGreaterThan(0);
    expect(screen.getByText(/Read a balance sheet/)).toBeTruthy();
    expect(screen.getByText("12 more records are still being checked and not listed yet.")).toBeTruthy();
    expect(screen.queryByText(/Pending \d/)).toBeNull();
    expect(screen.queryByText(/Review rows panel|held for review|Source review|student-displayable|Unchecked line/)).toBeNull();
  });

  const ability = (name: string, more: object = {}) => ({
    kind: "ability", name, source: "programme", state: "bridge", evidenceState: "no_link", dataState: "source_backed",
    guidanceOwner: "programme", contextKey: "p1", description: `You will learn to ${name.toLowerCase()}.`,
    noLinkReason: "No item-specific learning link is recorded.", explanation: "Internal comparison text", ...more,
  });
  const field = (kind: string, name: string, source: string, contextKey: string, more: object = {}) =>
    ability(name, { kind, source, guidanceOwner: source, contextKey, scopeName: contextKey, evidenceState: "verified", description: "Imported meaning", ...more });
  const kept = [ability("Investigate problems"), ability("Programme ability record", { dataState: "review_only" })];

  it("lists the records with a source in plain words, and counts the ones still being checked", async () => {
    await show([report(1, {
      programmeAbilities: [...kept, ability("Programme ability record", { dataState: "review_only", description: "another" })],
      programmeEvidence: [
        ...kept,
        field("tool", "SPSS", "domain", "D1", { url: "https://example.test/spss" }),
        field("competency", "Interviewing", "subgroup", "D1|sg:24", { evidenceState: "no_link" }),
        field("competency", "Interviewing", "subgroup", "D1|sg:25", { url: "https://example.test/interviewing" }),
        ...["analyst", "auditor", "banker", "broker", "clerk"].map((role) => field("skill", "Reading accounts", "role", `D1|${role}`)),
        field("skill", "Awaiting a check", "role", "D1|clerk", { evidenceState: "review_required" }),
        field("skill", "Of another owner", "role", "D1|clerk", { evidenceState: "no_link", guidanceOwner: "domain" }),
        field("skill", "Set aside", "role", "D1|clerk", { evidenceState: "audit_only" }),
        field("relationship", "SPSS link", "domain", "D1"),
        field("relationship", "Unknown link", "domain", "D1", { evidenceState: "not_established", dataState: "not_established" }),
      ],
    })]);
    fireEvent.press(screen.getByText("Course 01"));
    await openRecord();
    expect(screen.getByText("What the programme prepares students to do")).toBeTruthy();
    expect(screen.getAllByText("Investigate problems")).toHaveLength(1);
    expect(screen.getByText("You will learn to investigate problems.")).toBeTruthy();
    expect(screen.getByText("Tool · Finance")).toBeTruthy();
    expect(screen.getByText("Skill · Finance")).toBeTruthy();
    expect(screen.getAllByText("Reading accounts")).toHaveLength(1);
    expect(screen.getByText("Skill · analyst, auditor, banker and 2 more")).toBeTruthy();
    // The link of the second place it is recorded for.
    expect(screen.getAllByText("open https://example.test/interviewing")).toHaveLength(1);
    // Two abilities, one role skill, and one kept under another owner.
    expect(screen.getByText("4 more programme records are still being checked and not listed yet.")).toBeTruthy();
    expect(screen.queryByText(/Programme ability record|Awaiting a check|Of another owner|Set aside|link$|D1|No item-specific|Internal comparison|Imported meaning|source_backed/)).toBeNull();
  });

  it("lists what belongs to a direct connection first, then functional and adjacent, whatever order the server sends", async () => {
    const link = (domainId: string, domainName: string, matchType: string) => ({ domainId, domainName, matchType, resources: [] });
    await show([report(1, {
      domains: [link("D3", "Law", "functional"), link("D2", "Social Work", "adjacent"), link("D1", "Finance", "direct"), link("D9", "Elsewhere", "unclassified")],
      programmeEvidence: ["domain", "subgroup", "role"].flatMap((source) => {
        const of = (kind: string, name: string, at: string) => field(kind, `${name} (${source})`, source, source === "domain" ? at : `${at}|${source === "role" ? `worker ${at}` : "sg:1"}`);
        return [of("skill", "Contracts", "D3"), of("skill", "Casework", "D2"), of("skill", "Reports", "D2"), of("skill", "Unplaced", "D9"), of("skill", "Budgets", "D1"), of("skill", "Reports", "D1")];
      }),
    })]);
    fireEvent.press(screen.getByText("Course 01"));
    await openRecord();
    for (const source of ["domain", "subgroup", "role"]) {
      const names = screen.getAllByText(new RegExp(`\\(${source}\\)$`)).map((node) => String(node.props.children).split(" ")[0]);
      expect(names).toEqual(["Budgets", "Reports", "Contracts", "Casework", "Unplaced"]);
    }
    expect(screen.getAllByText("Skill · Finance, Social Work").length).toBeGreaterThan(0);
    expect(screen.getByText("Skill · worker D1, worker D2")).toBeTruthy();
  });

  it("does not speak of saved items while the reports load", async () => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationType: "university", organizationId: "uni-1" });
    (adminData.getProgrammeSkillCoverage as jest.Mock).mockReturnValue(new Promise(() => undefined));
    render(<ThemeProvider><SkillsGapScreen /></ThemeProvider>);
    expect(await screen.findByText("Loading")).toBeTruthy();
    expect(screen.queryByText(/saved items/)).toBeNull();
  });

  it("says one record is being checked, and nothing when none is", async () => {
    await show([report(1, { programmeAbilities: [kept[1]] }), report(2, { programmeAbilities: [kept[0]] })]);
    fireEvent.press(screen.getByText("Course 01"));
    await openRecord();
    expect(screen.getByText("1 more programme record is still being checked and not listed yet.")).toBeTruthy();
    expect(screen.queryByText(/prepares students|of the connected fields/)).toBeNull();
    fireEvent.press(screen.getByText(/Back to your programmes/));
    fireEvent.press(screen.getByText("Course 02"));
    await openRecord();
    expect(screen.getByText("Investigate problems")).toBeTruthy();
    expect(screen.queryByText(/more programme record/)).toBeNull();
  });

  it("says when the reports could not be loaded, and tries again", async () => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationType: "university", organizationId: "uni-1" });
    const read = adminData.getProgrammeSkillCoverage as jest.Mock;
    read.mockResolvedValue({ status: "error", data: null, meta: { notice: "We could not load it." } });
    render(<ThemeProvider><SkillsGapScreen /></ThemeProvider>);
    await waitFor(() => expect(screen.getByText("We could not load it.")).toBeTruthy());
    read.mockResolvedValue({ status: "real", data: [report(1)] });
    fireEvent.press(screen.getByText("Try again"));
    await waitFor(() => expect(screen.getByText("Your programmes (1)")).toBeTruthy());
    expect(read).toHaveBeenLastCalledWith(undefined);
  });

  it("tries again with the programme that was chosen, and keeps only the last answer", async () => {
    (getEducatorProfile as jest.Mock).mockResolvedValue({ organizationType: "secondary_school", organizationId: "s-1" });
    (adminData.getJambProgrammeOptions as jest.Mock).mockResolvedValue({ status: "real", data: [{ id: "j7", name: "Law" }, { id: "j8", name: "Law and Policy" }] });
    const read = adminData.getProgrammeSkillCoverage as jest.Mock;
    read.mockResolvedValue({ status: "error", data: null });
    render(<ThemeProvider><SkillsGapScreen /></ThemeProvider>);
    fireEvent.changeText(screen.getByLabelText("Search all JAMB programmes"), "law");
    fireEvent.press(await screen.findByLabelText(/^Select Law,/));
    fireEvent.press(await screen.findByText("Try again"));
    expect(read).toHaveBeenLastCalledWith("j7");
    let late: (value: unknown) => void = () => undefined;
    read.mockReturnValueOnce(new Promise((resolve) => { late = resolve; }));
    fireEvent.press(await screen.findByText("Try again"));
    read.mockResolvedValue({ status: "real", data: [report(8)] });
    fireEvent.press(screen.getByLabelText(/^Select Law,/));
    await openRecord();
    await waitFor(() => expect(screen.getByText("Course 08")).toBeTruthy());
    await act(async () => late({ status: "real", data: [report(7)] }));
    expect(screen.queryByText("Course 07")).toBeNull();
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
