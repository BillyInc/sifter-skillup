import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { careerData } from "@/lib/careerData";
import { ThemeProvider } from "@/theme";
import { SkillDiscoveryPanel } from "./SkillDiscoveryPanel";

const mockNav = { domain: jest.fn(), subgroup: jest.fn(), role: jest.fn() };
let mockUser: { id: string; auth_provider: string } | null = { id: "u1", auth_provider: "email" };

jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/hooks/useResponsive", () => ({ useResponsive: () => ({ isMobile: true }) }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => mockNav }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn().mockResolvedValue(null) }));
jest.mock("./index", () => ({ SectionLabel: ({ children }: { children: React.ReactNode }) => {
  const { Text } = jest.requireActual("react-native");
  return <Text>{children}</Text>;
} }));
jest.mock("./ExternalLinkGuard", () => ({ ExternalLinkGuard: () => null }));
jest.mock("./MappingFeedbackButton", () => ({ MappingFeedbackButton: () => null }));
jest.mock("@/lib/careerData", () => ({
  ...jest.requireActual("@/lib/careerData"),
  careerData: { discoverBySkills: jest.fn(), getSavedItems: jest.fn(), saveItem: jest.fn(), removeSavedItem: jest.fn() },
}));

const match = { matchedSkills: ["Python"], unmatchedSkills: [], gaps: [] as string[], matchScore: 1, matchLabel: "Direct match", matchExplanation: "" };
const result = (terms: string[], matchMode = "both", empty = false) => ({
  status: "real",
  data: {
    terms, matchMode, audience: "student", categories: [],
    domains: empty ? [] : [{ id: "D001", name: "Test Domain", ...match }],
    subgroups: empty ? [] : [{ id: "sg1", name: "Test Area", domainId: "D001", domainName: "Test Domain", ...match }],
    roles: empty ? [] : [
      { key: "D001::r1", name: "Test Role", domainId: "D001", domainName: "Test Domain", tier: "entry", ...match },
      { key: null, name: "Keyless Role", domainId: "D001", domainName: "Test Domain", tier: "entry", ...match },
    ],
    competencies: [], tools: [], certifications: [], resources: [], paths: [],
    suggestedNext: [{ name: "Git", itemType: "tool", contextLevel: "domain", contextKey: "D001", domainName: "Test Domain", why: "Useful next.", sourceBacked: true }],
  },
});
const discover = careerData.discoverBySkills as jest.Mock;
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(300); });

async function open(adminType?: string | null) {
  render(<ThemeProvider><SkillDiscoveryPanel adminType={adminType} /></ThemeProvider>);
  await settle();
}
async function add(label: string) {
  fireEvent.changeText(screen.getByPlaceholderText(/Python or Excel/), label);
  fireEvent.press(screen.getByLabelText("Add"));
  await settle();
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockUser = { id: "u1", auth_provider: "email" };
  discover.mockImplementation(async ({ skills, match: mode }) => result(skills, mode));
  (careerData.getSavedItems as jest.Mock).mockResolvedValue({ status: "real", data: [] });
  (careerData.saveItem as jest.Mock).mockImplementation(async (entityType, entityId, label) => ({
    status: "real", data: { id: `sv-${entityId}`, entityType, entityId, label, createdAt: "2026-01-01T00:00:00Z" },
  }));
});
afterEach(() => jest.useRealTimers());

describe("Skills Matcher panel", () => {
  it("does not call a skill that is partly covered a gap", async () => {
    discover.mockImplementation(async ({ skills, match: mode }) => {
      const found = result(skills, mode);
      const partly = { gaps: ["use spreadsheets software"], matchLabel: "Partial match", matchExplanation: "Lists 1 of 1 selected skills; review the gaps below." };
      found.data.domains = found.data.domains.map((row) => ({ ...row, ...partly }));
      found.data.roles = found.data.roles.map((row) => ({ ...row, ...partly }));
      const route = { domainId: "D001", domainName: "Test Domain", roleKey: "D001::r1", roleName: "Test Role", matchedSkills: ["Excel"], matchScore: 1 };
      return { ...found, data: { ...found.data, paths: [{ ...route, ...partly, explanation: "Your selected skills are used in this route; build the listed gaps next. For Excel, the listed skill is about spreadsheets." }] } };
    });
    await open();
    await add("Excel");
    expect(screen.getByText(/learn or deepen the listed items next\. For Excel/)).toBeTruthy();
    expect(screen.getAllByText("Still to learn or deepen: use spreadsheets software").length).toBeGreaterThan(1);
    expect(screen.getAllByText("Partial match").length).toBeGreaterThan(0);
    expect(screen.queryByText(/gaps/i)).toBeNull();
  });

  it.each([
    ["nothing", false],
    ["only a cluster", true],
  ])("offers to try again after a failed read with %s chosen", async (_chosen, cluster) => {
    const browse = () => { const found = result([], "both", true); return { ...found, data: { ...found.data, categories: ["Science"] as string[] } }; };
    const failed = { status: "coming_soon", data: null, meta: { notice: "Skill discovery is temporarily unavailable." } };
    if (cluster) {
      discover.mockImplementation(async () => browse());
      await open();
      discover.mockResolvedValueOnce(failed);
      fireEvent.press(screen.getByRole("button", { name: "Science" }));
      await settle();
    } else {
      discover.mockResolvedValueOnce(failed).mockImplementation(async () => browse());
      await open();
    }
    expect(screen.getByText("Skill discovery is temporarily unavailable.")).toBeTruthy();
    expect(screen.queryByText("Explore the skill map")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.queryByText("Skill discovery is temporarily unavailable.")).toBeNull();
    expect(screen.getByRole("button", { name: "Science" })).toBeTruthy();
    expect(discover).toHaveBeenLastCalledWith(expect.objectContaining({ skills: [], category: cluster ? "Science" : undefined }));
  });

  it("does not offer to try again for something that is not published", async () => {
    discover.mockResolvedValue({ status: "coming_soon", data: null, meta: { notice: "Not published yet." } });
    await open();
    expect(screen.getByText("Not published yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("asks whether Word alone means the program, and swaps it when pressed", async () => {
    await open();
    await add("Microsoft Word");
    expect(screen.queryByText(/Do you mean the program/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Remove Microsoft Word" }));
    await settle();
    await add("word");
    expect(discover.mock.calls.at(-1)![0].skills).toEqual(["word"]);
    expect(screen.getByText(/Do you mean the program Microsoft Word/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Use Microsoft Word" }));
    await settle();
    expect(discover.mock.calls.at(-1)![0].skills).toEqual(["Microsoft Word"]);
    expect(screen.queryByText(/Do you mean the program/)).toBeNull();
  });

  it.each([
    ["Test Domain", "domain", "D001"],
    ["Test Area", "subgroup", "sg1"],
    ["Test Role", "role", "D001::r1"],
  ])("saves %s as a %s without opening it", async (label, type, id) => {
    await open();
    await add("Python");
    fireEvent.press(screen.getByLabelText(`${label}, save`));
    await settle();
    expect(careerData.saveItem).toHaveBeenCalledTimes(1);
    expect(careerData.saveItem).toHaveBeenCalledWith(type, id, label);
    expect(screen.getByLabelText(`${label}, saved`)).toBeTruthy();
    expect(mockNav.domain).not.toHaveBeenCalled();
    expect(mockNav.subgroup).not.toHaveBeenCalled();
    expect(mockNav.role).not.toHaveBeenCalled();
  });

  it("still opens each result, and offers no save on a role that has no record", async () => {
    await open();
    await add("Python");
    fireEvent.press(screen.getByText(/Open domain explanation/));
    fireEvent.press(screen.getByText("Test Area"));
    fireEvent.press(screen.getByText("Test Role"));
    expect(mockNav.domain).toHaveBeenCalledWith(expect.anything(), "D001");
    expect(mockNav.subgroup).toHaveBeenCalledWith(expect.anything(), "D001", "sg1");
    expect(mockNav.role).toHaveBeenCalledWith(expect.anything(), "D001::r1");
    expect(screen.getByText("Keyless Role")).toBeTruthy();
    expect(screen.queryByLabelText(/Keyless Role, save/)).toBeNull();
  });

  it.each(["secondary_school", "tutorial_centre", "jamb_cafe", "university"])("offers no save to %s staff", async (adminType) => {
    await open(adminType);
    await add("Python");
    expect(screen.getByText("Test Area")).toBeTruthy();
    expect(screen.queryByLabelText(/, saved?$/)).toBeNull();
  });

  it("introduces the input briefly and names only what a student can add", async () => {
    await open();
    expect(screen.getByText("Add a skill, competency, tool, method, area of knowledge or certification, one at a time.")).toBeTruthy();
    expect(screen.queryByText(/item types/i)).toBeNull();
    expect(screen.queryByText("Resource")).toBeNull();
    expect(screen.queryByText("Read the connection")).toBeNull();
    expect(screen.queryByText(/We will treat these/)).toBeNull();
  });

  it("asks how to combine items only once there are two", async () => {
    await open();
    await add("Python");
    expect(screen.queryByText(/How should the map combine/)).toBeNull();
    await add("Excel");
    expect(screen.getByText(/How should the map combine/)).toBeTruthy();
  });

  it("suggests a control that exists when nothing matches", async () => {
    discover.mockImplementation(async ({ skills, match: mode }) => result(skills, mode, true));
    await open();
    await add("Zzz");
    expect(screen.getByText(/Check the spelling/)).toBeTruthy();
    await add("Yyy");
    expect(screen.getByText(/choose “Any selected item”/)).toBeTruthy();
    fireEvent.press(screen.getByText("Any selected item"));
    await settle();
    expect(screen.getByText(/Check the spelling/)).toBeTruthy();
  });

  it("says results lead with the closest match, in the order the server gave, and never claims an entry-level order", async () => {
    const path = (roleKey: string, roleName: string, matchLabel: string) => ({ domainId: "D001", domainName: "Test Domain", roleKey, roleName, matchedSkills: [], gaps: [], matchScore: 0, matchLabel, explanation: "" });
    discover.mockImplementation(async ({ skills, match: mode }) => {
      const answer = result(skills, mode);
      return { ...answer, data: { ...answer.data, paths: [path("r1", "Zoo Planner", "Direct match"), path("r2", "Archivist", "Partial match")] } };
    });
    await open();
    await add("Python");
    expect(screen.getByText(/The closest matches to your skills are placed first/)).toBeTruthy();
    expect(screen.getByText(/with the closest matches to your skills first/)).toBeTruthy();
    expect(screen.queryByText(/entry-level/i)).toBeNull();
    const shown = screen.getAllByText(/^(Direct|Partial) match$/).map((node) => node.props.children);
    expect(shown.indexOf("Partial match")).toBeGreaterThan(shown.indexOf("Direct match"));
    expect(screen.getByText(/Zoo Planner/)).toBeTruthy();
  });

  it("shows no confidence or source labels on results", async () => {
    await open();
    await add("Python");
    expect(screen.getByText("Git")).toBeTruthy();
    expect(screen.queryByText(/source-backed|confidence|evidence/i)).toBeNull();
  });

  it.each([["no session", null], ["a guest", { id: "g1", auth_provider: "guest" }]])("matches skills without an account (%s)", async (_who, reader) => {
    mockUser = reader as never;
    await open();
    expect(screen.queryByText(/Create an account/)).toBeNull();
    expect(discover).toHaveBeenCalled();
  });
});
