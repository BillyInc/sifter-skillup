import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { DomainDetailScreen, domainBackLabel } from "./DomainDetailScreen";
import { careerData } from "@/lib/careerData";
import { ThemeProvider } from "@/theme";

let mockParams: Record<string, string> = {};
let mockHasHistory = false;
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => mockHasHistory };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/domain/D001",
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getDomainV2ForStudent: jest.fn() } }));
jest.mock("@/components/careerIntelligence/GuidanceReportButton", () => ({ GuidanceReportButton: () => null }));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));
jest.mock("@/screens/careerIntelligence/D078MethodAwareJourney", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    D078MethodAwareJourney: () => ReactActual.createElement(Text, null, "D078 journey"),
    parseD078Selection: () => ({ methodIds: [], combinationIds: [], componentMethodIds: {}, addedItemIds: [] }),
  };
});

const EMPTY_LINE = /No reviewed skills, tools or credentials are listed for this whole field yet/;
const SECTION_TITLES = [
  "Your shared starting point",
  "Foundations for this field",
  "How this path builds",
  "Build further across the field",
  "Optional field learning choices",
  "Tools used in this field",
  "Credentials and professional routes",
];

const domain = (over: Record<string, unknown> = {}) => ({
  id: "D001",
  name: "Test Domain",
  clusters: [],
  description: "Test description.",
  institutionType: [],
  eliteDomain: false,
  // Legacy names with no reviewed item behind them are never listed.
  foundationSkills: [{ skill: "Unlisted legacy skill" }],
  tools: { common: [], distinctive: [] },
  gatewayCertifications: [],
  roleHintCertifications: [],
  subgroups: [{ id: "a1", name: "Test Area", roleCount: 1 }],
  roles: [],
  resources: [],
  contextItems: [],
  ...over,
});

const claim = { source_references: ["Source"], source_locators: ["p. 1"] };
const item = (name: string, over: Record<string, unknown> = {}) => ({
  contextLevel: "domain",
  contextKey: "D001",
  guidanceOwner: "domain",
  domainId: "D001",
  itemType: "skill",
  itemKey: name.toLowerCase(),
  name,
  plainMeaning: `${name} meaning.`,
  contextualUse: `${name} use.`,
  requirementLevel: "needed",
  dataState: "source_backed",
  sourceConfidence: "high",
  claimReviewState: "approved",
  linkState: "linked",
  linkUrl: "https://example.org/learn",
  linkAccessedAt: "2026-10-01",
  linkSourceReference: { title: "Source", url: "https://example.org/learn" },
  linkEvidence: { supports: "Teaches it." },
  claimEvidence: { claims: { item_identity: claim, checkpoint_fit: claim, plain_meaning: claim, contextual_use: claim } },
  sourceReferences: [{ title: "Source", url: "https://example.org/source" }],
  ...over,
});

const connection = (over: Record<string, unknown> = {}) => ({
  programmeId: "p1",
  programmeName: "Nursing Science",
  relationship: "direct",
  explanation: "Test connection.",
  curriculumAvailable: true,
  courseAnchors: [{ title: "Test Course", matchedAnchors: [] }],
  ...over,
});

async function open(data: unknown) {
  (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data });
  render(<ThemeProvider><DomainDetailScreen domainId={(data as { id: string }).id} /></ThemeProvider>);
  await screen.findAllByText("Test description.");
}

const pageText = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockHasHistory = false;
});

describe("domain page for fields other than Social Sciences", () => {
  it("hides every empty learning section, shows one empty line and puts the areas right after the overview", async () => {
    await open(domain());

    for (const title of SECTION_TITLES) expect(screen.queryByText(title)).toBeNull();
    expect(screen.queryByText(/No connected learning items|No named tools/)).toBeNull();
    expect(screen.getAllByText(EMPTY_LINE)).toHaveLength(1);
    const text = pageText();
    expect(text).not.toMatch(/sociology|social question/i);
    expect(text.indexOf("Understand ")).toBeLessThan(text.indexOf("Choose a focused area"));
    expect(text.indexOf("Test Area")).toBeLessThan(text.search(EMPTY_LINE));
  });

  it("does not point to areas when there are none", async () => {
    await open(domain({ subgroups: [] }));
    expect(screen.getByText("No reviewed areas are available yet.")).toBeTruthy();
    expect(pageText()).not.toContain("You can still open an area above");
  });

  it("shows only the sections that have items, including optional items without a display band", async () => {
    await open(domain({ contextItems: [
      item("Foundation Skill"),
      item("Optional Skill", { requirementLevel: "useful" }),
    ] }));

    expect(screen.getByText("Foundation Skill")).toBeTruthy();
    expect(screen.getByText("Optional Skill")).toBeTruthy();
    expect(screen.getByText("Optional field learning choices")).toBeTruthy();
    expect(screen.getByText(/^These shared foundations help with work across this field/)).toBeTruthy();
    expect(screen.queryByText("Tools used in this field")).toBeNull();
    expect(screen.queryByText("Credentials and professional routes")).toBeNull();
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
    expect(pageText()).not.toMatch(/sociology|social question/i);
  });

  it("does not mention foundations when only optional items or tools exist", async () => {
    await open(domain({ contextItems: [item("Test Tool", { itemType: "tool", requirementLevel: "optional" })] }));
    expect(screen.getByText("Tools used in this field")).toBeTruthy();
    expect(screen.queryByText("Your shared starting point")).toBeNull();
    expect(pageText()).not.toContain("The foundations above");
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
  });

  it("shows credentials when a reviewed one exists", async () => {
    await open(domain({
      gatewayCertifications: [{ name: "Test Licence", guidanceOwner: "domain" }],
      contextItems: [item("Test Licence", { itemType: "certification", requirementLevel: "optional" })],
    }));
    expect(screen.getByText("Credentials and professional routes")).toBeTruthy();
    expect(screen.getByText("Test Licence")).toBeTruthy();
  });

  it("does not count items that are not approved for students", async () => {
    await open(domain({ contextItems: [
      item("Draft Skill", { claimReviewState: "pending" }),
      item("Unlinked Skill", { linkUrl: "http://example.org/not-secure" }),
    ] }));
    expect(screen.queryByText("Draft Skill")).toBeNull();
    expect(screen.getByText(EMPTY_LINE)).toBeTruthy();
  });

  it("names the student's own programme from the connection", async () => {
    await open(domain({ programmeConnection: connection(), contextItems: [item("Foundation Skill")] }));
    expect(screen.getByText("Why your Nursing Science programme connects to this field")).toBeTruthy();
    expect(screen.getByText(/^Your Nursing Science studies are the starting point/)).toBeTruthy();
    expect(pageText()).not.toMatch(/sociology/i);
  });

  it("keeps the connected course titles, without promising a path below, when learning is empty", async () => {
    await open(domain({ programmeConnection: connection() }));
    expect(pageText()).toContain("Test Course");
    expect(pageText()).not.toContain("path below");
  });

  it("does not name a programme whose connection is still under review", async () => {
    await open(domain({ programmeConnection: connection({ reviewRequired: true }), contextItems: [item("Foundation Skill")] }));
    expect(pageText()).not.toContain("Nursing Science");
  });

  it("opens the domain list, and says so, when there is no page to go back to", async () => {
    mockParams = { programme_id: "p1" };
    await open(domain());
    fireEvent.press(screen.getByText("Back to all domains"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)/explore/domains");
  });

  it("goes back in history with a label that matches the origin", async () => {
    mockHasHistory = true;
    mockParams = { programme_id: "p1" };
    await open(domain());
    fireEvent.press(screen.getByText("Back to programme"));
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe("D078", () => {
  it("still opens its own journey with the same Back label", async () => {
    (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data: domain({ id: "D078" }) });
    render(<ThemeProvider><DomainDetailScreen domainId="D078" /></ThemeProvider>);
    expect(await screen.findByText("D078 journey")).toBeTruthy();
    expect(screen.getByText("Back to programme")).toBeTruthy();
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
  });
});

describe("domainBackLabel", () => {
  const base = { domainKey: "D001", hasHistory: true, openedFromDeeperPage: false };
  it.each([
    ["no programme", base, "Back"],
    ["programme page", { ...base, programmeId: "p1" }, "Back to programme"],
    ["role page that carries the programme", { ...base, programmeId: "p1", openedFromDeeperPage: true }, "Back"],
    ["guided student", { ...base, targetStudentId: "s1" }, "Back to student guidance"],
    ["shared link", { ...base, hasHistory: false, targetStudentId: "s1", programmeId: "p1" }, "Back to all domains"],
    ["D078 shared link", { ...base, domainKey: "D078", hasHistory: false }, "Back to programme"],
    ["D078 guided student", { ...base, domainKey: "D078", targetStudentId: "s1" }, "Back to student guidance"],
  ])("%s", (_name, input, expected) => {
    expect(domainBackLabel(input)).toBe(expected);
  });
});
