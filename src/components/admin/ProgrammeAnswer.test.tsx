import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { careerData } from "@/lib/careerData";
import { withoutCapitals } from "@/lib/programmeName";
import type { ProgrammeSkillCoverage } from "@/types/institution";
import { OwnProgrammes } from "./OwnProgrammes";
import { ProgrammeAnswer } from "./ProgrammeAnswer";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getSchoolProgrammes: jest.fn() } }));

const tool = (name: string, more: object = {}) => ({ name, kind: "tool", source: "role", guidanceOwner: "role", state: "bridge", evidenceState: "verified", dataState: "source_backed", contextKey: "D1|auditor", ...more });
const report = (more: object = {}) => ({
  programmeId: "p1", programmeName: "ACCOUNTING AND FINANCE", jambProgrammeId: "j1",
  curriculumEvidence: [
    { courseCode: "FIN101", courseTitle: "Foundations", studentText: "You will learn to read a balance sheet", studentDisplay: true, dataState: "source_backed" },
    { courseCode: "FIN102", courseTitle: "Unchecked", studentText: "x", studentDisplay: false, dataState: "source_review" },
  ],
  programmeAbilities: [],
  programmeEvidence: [tool("Excel"), tool("Covered tool", { state: "covered" }), tool("Unchecked tool", { evidenceState: "review_required" })],
  domains: [{ domainId: "D2", domainName: "Law", matchType: "adjacent", resources: [] }, { domainId: "D1", domainName: "Finance", matchType: "direct", resources: [] }],
  ...more,
}) as unknown as ProgrammeSkillCoverage;
const show = (value: ProgrammeSkillCoverage) => render(<ThemeProvider><ProgrammeAnswer report={value} /></ThemeProvider>);

it("says what it teaches, where it leads with the closest first, and only checked items it leaves out", () => {
  show(report());
  expect(screen.getByText("Accounting and Finance")).toBeTruthy();
  expect(screen.getByText("Students will learn to read a balance sheet")).toBeTruthy();
  expect(screen.queryByText("Unchecked")).toBeNull();
  expect(screen.getAllByRole("button").map((node) => node.props.accessibilityLabel)).toEqual(["Finance. Leads here directly. Open the field", "Law. Possible with more learning. Open the field"]);
  expect(screen.getByText("Excel")).toBeTruthy();
  expect(screen.getByText("Tool · auditor")).toBeTruthy();
  expect(screen.queryByText(/Covered tool|Unchecked tool/)).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: /^Finance/ }));
  expect(mockPush).toHaveBeenCalledWith("/(admin)/workspace-explore/domain/D1");
});

it("leaves out the sections with nothing on record", () => {
  show(report({ curriculumEvidence: [], programmeEvidence: [], domains: [] }));
  expect(screen.getByText("The courses in this programme are not recorded yet.")).toBeTruthy();
  expect(screen.queryByText("Where it leads")).toBeNull();
  expect(screen.queryByText(/What connected jobs need/)).toBeNull();
});

it("lists a university's own programmes once each, a few at first, and opens one", async () => {
  const rows = ["Zoology", "PHYSICS", "Law", "Music", "Art", "Botany", "Dance", "Law"].map((jambName) => ({ jambName, jambProgrammeId: `id-${jambName}` }));
  (careerData.getSchoolProgrammes as jest.Mock).mockResolvedValue({ status: "real", data: rows });
  const open = jest.fn();
  render(<ThemeProvider><OwnProgrammes organizationId="u1" onOpen={open} /></ThemeProvider>);
  expect(await screen.findByText("Art")).toBeTruthy();
  expect(screen.queryByText("Zoology")).toBeNull();
  fireEvent.press(screen.getByText("Show all 7"));
  expect(screen.getByText("Zoology")).toBeTruthy();
  fireEvent.changeText(screen.getByLabelText("Search your programmes"), "phy");
  fireEvent.press(screen.getByRole("button", { name: "Physics" }));
  expect(open).toHaveBeenCalledWith("id-PHYSICS");
});

it("writes a name stored in capitals as people write it, and leaves others alone", () => {
  expect(withoutCapitals("CELL BIOLOGY & GENETICS")).toBe("Cell Biology & Genetics");
  expect(withoutCapitals("INFORMATION AND COMMUNICATION TECHNOLOGY")).toBe("Information and Communication Technology");
  expect(withoutCapitals("LLB")).toBe("LLB");
  expect(withoutCapitals("Mass Communication")).toBe("Mass Communication");
});
