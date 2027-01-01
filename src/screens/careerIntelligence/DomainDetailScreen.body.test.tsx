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
  useFocusEffect: () => undefined,
  useLocalSearchParams: () => mockParams,
  usePathname: () => "/explore/domain/D001",
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getDomainV2ForStudent: jest.fn() } }));
jest.mock("@/components/careerIntelligence/GuidanceReportButton", () => ({ GuidanceReportButton: () => null, useTellGuidanceButtons: () => undefined }));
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
    expect(text.indexOf("Understand ")).toBeLessThan(text.indexOf("Choose a focused specialisation"));
    expect(text.indexOf("Test Area")).toBeLessThan(text.search(EMPTY_LINE));
  });

  it("has the domain name as its one page heading", async () => {
    await open(domain());
    expect(screen.getAllByRole("header").map((node) => node.props.children)).toEqual(["Test Domain"]);
  });

  it("does not point to areas when there are none", async () => {
    await open(domain({ subgroups: [] }));
    expect(screen.getByText("No reviewed specialisations are available yet.")).toBeTruthy();
    expect(pageText()).not.toContain("You can still open a specialisation above");
  });

  it("lists the roles of a field without areas, and opens one", async () => {
    await open(domain({ subgroups: [], roles: [{ key: "D001|b", name: "senior role", tier: "senior" }, { key: "D001|a", name: "starter role", tier: "entry" }, { key: "D001|c", name: "held role", guidanceAvailable: false }] }));
    expect(screen.getByRole("header", { name: "Jobs in this field" })).toBeTruthy();
    expect(pageText().indexOf("Starter Role")).toBeLessThan(pageText().indexOf("Senior Role"));
    expect(screen.queryByText("Held Role")).toBeNull();
    expect(screen.queryByText("Choose a focused specialisation")).toBeNull();
    expect(screen.queryByText(/before choosing a specialisation/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: /Starter Role/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith(expect.stringContaining("/role/D001|a"));
  });

  it("draws the overview only when there is something in it", async () => {
    (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data: domain({ description: "" }) });
    render(<ThemeProvider><DomainDetailScreen domainId="D001" /></ThemeProvider>);
    await screen.findByText("Choose a focused specialisation");
    expect(screen.queryByText(/^Understand Test Domain/)).toBeNull();
    screen.unmount();
    await open(domain());
    expect(screen.getByText(/^Understand Test Domain/)).toBeTruthy();
  });

  it("beside areas, lists only the roles no area leads to", async () => {
    await open(domain({ roles: [{ key: "D001|a", name: "area role", subgroupId: "a1" }, { key: "D001|b", name: "field role" }] }));
    expect(screen.getByText("Other jobs in this field")).toBeTruthy();
    expect(screen.getByText("Field Role")).toBeTruthy();
    expect(screen.queryByText("Area Role")).toBeNull();
  });

  it("shows a long role list in part, with a button for the rest", async () => {
    await open(domain({ subgroups: [], roles: Array.from({ length: 20 }, (_, i) => ({ key: `D001|r${i}`, name: `role ${i}` })) }));
    expect(screen.getAllByText("Explore job →")).toHaveLength(12);
    fireEvent.press(screen.getByRole("button", { name: "Show all 20 jobs" }));
    expect(screen.getAllByText("Explore job →")).toHaveLength(20);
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
    expect(pageText()).not.toMatch(/compulsory/i);
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
  });

  it("shows credentials when a reviewed one exists", async () => {
    await open(domain({
      gatewayCertifications: [{ name: "Test Licence", guidanceOwner: "domain" }],
      contextItems: [item("Test Licence", { itemType: "certification", requirementLevel: "optional" })],
    }));
    expect(screen.getByText("Credentials and professional routes")).toBeTruthy();
    expect(screen.getByText("Test Licence")).toBeTruthy();
    // A credential alone still counts as learning beyond the foundations.
    expect(screen.getByText("Build further across the field")).toBeTruthy();
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
  });

  it("does not open a credentials section for one with no approved record", async () => {
    await open(domain({ gatewayCertifications: [{ name: "Unreviewed Licence", guidanceOwner: "domain" }] }));
    expect(screen.queryByText("Credentials and professional routes")).toBeNull();
    expect(screen.getByText(EMPTY_LINE)).toBeTruthy();
  });

  it("does not open a tools section for one without approved evidence", async () => {
    await open(domain({ contextItems: [item("Unproven Tool", { itemType: "tool", requirementLevel: "optional", claimEvidence: {} })] }));
    expect(screen.queryByText("Tools used in this field")).toBeNull();
    expect(screen.getByText(EMPTY_LINE)).toBeTruthy();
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

  it.each([
    ["compulsory items only", [item("Foundation Skill")], true, false],
    ["optional items only", [item("Optional Skill", { requirementLevel: "useful" })], false, true],
    ["both", [item("Foundation Skill"), item("Optional Skill", { requirementLevel: "useful" })], true, true],
  ])("describes only the path that is below: %s", async (_name, contextItems, compulsory, optional) => {
    await open(domain({ programmeConnection: connection(), contextItems }));
    const note = screen.getByText(/^Your programme provides a starting point\./).props.children as string;
    expect(note.includes("compulsory field path below")).toBe(compulsory);
    expect(note.includes("optional choices below")).toBe(optional);
    expect(/compulsory/i.test(pageText())).toBe(compulsory);
    // The connected course title is shown once, whichever block carries it.
    expect(pageText().split("Test Course")).toHaveLength(2);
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
    fireEvent.press(screen.getByText("Back to all fields"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)/explore/domains");
  });

  it("goes back in history, naming the programme page only when it opened this one", async () => {
    mockHasHistory = true;
    mockParams = { programme_id: "p1", opened_from: "programme" };
    await open(domain());
    fireEvent.press(screen.getByText("Back to programme"));
    expect(mockRouter.back).toHaveBeenCalled();
  });

  it.each([
    ["a programme id", { programme_id: "p1" }],
    ["a student id", { programme_id: "p1", guidance_student_id: "s1" }],
  ])("just says Back when the route carries %s but no origin", async (_name, params) => {
    mockHasHistory = true;
    mockParams = params;
    await open(domain());
    fireEvent.press(screen.getByText("Back"));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(pageText()).not.toMatch(/Back to /);
  });
});

describe("D078", () => {
  it.each([
    [{ opened_from: "programme" }, "Back to programme"],
    [{ programme_id: "p1" }, "Back"],
  ])("still opens its own journey, with the same Back rule", async (params, label) => {
    mockHasHistory = true;
    mockParams = params as Record<string, string>;
    (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data: domain({ id: "D078" }) });
    render(<ThemeProvider><DomainDetailScreen domainId="D078" /></ThemeProvider>);
    expect(await screen.findByText("D078 journey")).toBeTruthy();
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText(EMPTY_LINE)).toBeNull();
  });
});

describe("domainBackLabel", () => {
  it.each([
    ["unknown origin", { hasHistory: true }, "Back"],
    ["programme page", { hasHistory: true, openedFrom: "programme" }, "Back to programme"],
    ["programme page while guiding a student", { hasHistory: true, openedFrom: "programme", targetStudentId: "s1" }, "Back to programme"],
    ["a student's own guidance", { hasHistory: true, openedFrom: "guidance" }, "Back"],
    ["guidance for a student", { hasHistory: true, openedFrom: "guidance", targetStudentId: "s1" }, "Back to student guidance"],
    ["unrecognised origin in the URL", { hasHistory: true, openedFrom: "anything" }, "Back"],
    ["shared link", { hasHistory: false, openedFrom: "programme", targetStudentId: "s1" }, "Back to all fields"],
  ])("%s", (_name, input, expected) => {
    expect(domainBackLabel(input)).toBe(expected);
  });
});
