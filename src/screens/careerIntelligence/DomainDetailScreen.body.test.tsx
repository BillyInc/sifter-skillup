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

/** Open every line of the page that has more behind it. */
const openAll = () => screen.queryAllByRole("button", { name: /^(More about|See what to learn)/ }).forEach((button) => fireEvent.press(button));
async function openFully(data: unknown) {
  await open(data);
  openAll();
}

const pageText = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockHasHistory = false;
});

describe("domain page for fields other than Social Sciences", () => {
  it("leaves out every line with nothing to say, with no placeholder in its place", async () => {
    await openFully(domain());

    for (const title of SECTION_TITLES) expect(screen.queryByText(title)).toBeNull();
    for (const line of ["What you already have", "What you may need to add"]) expect(screen.queryByText(line)).toBeNull();
    expect(pageText()).not.toMatch(/not available yet|No reviewed|No connected|No named/);
    expect(pageText()).not.toMatch(/sociology|social question/i);
    expect(pageText().indexOf("What this is")).toBeLessThan(pageText().indexOf("Test Area"));
  });

  it("has the domain name as its one page heading", async () => {
    await open(domain());
    expect(screen.getAllByRole("header").filter((node) => node.props["aria-level"] === undefined).map((node) => node.props.children)).toEqual(["Test Domain"]);
  });

  it("keeps the description's sources when the field also has an orientation", async () => {
    (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data: domain({
      studentOrientation: { whatItStudies: "How the field works." },
      descriptionSources: [{ title: "Field handbook", url: "https://example.org/field", locator: "p. 1" }],
    }) });
    render(<ThemeProvider><DomainDetailScreen /></ThemeProvider>);
    fireEvent.press(await screen.findByRole("button", { name: "More about this field" }));
    expect(screen.getByText("Sources for the description of this field")).toBeTruthy();
    expect(screen.getAllByText(/Field handbook/).length).toBeGreaterThan(0);
  });

  it("says nothing about a description or a specialisation that is missing", async () => {
    (careerData.getDomainV2ForStudent as jest.Mock).mockResolvedValue({ status: "real", data: domain({ description: "", subgroups: [], roles: [{ key: "D001|a", name: "starter role" }] }) });
    render(<ThemeProvider><DomainDetailScreen domainId="D001" /></ThemeProvider>);
    expect(await screen.findByText("Jobs here include Starter Role.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "More about this field" })).toBeNull();
    expect(screen.queryByText("Specialisations")).toBeNull();
  });

  it("lists the jobs of a field and opens one", async () => {
    await open(domain({ subgroups: [], roles: [{ key: "D001|b", name: "senior role", tier: "senior" }, { key: "D001|a", name: "starter role", tier: "entry" }, { key: "D001|c", name: "held role", guidanceAvailable: false }] }));
    expect(screen.getByRole("header", { name: "Jobs in this field" })).toBeTruthy();
    expect(pageText().indexOf("Starter Role")).toBeLessThan(pageText().indexOf("Senior Role"));
    expect(screen.queryByText("Held Role")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: /Starter Role/ }));
    expect(mockRouter.push).toHaveBeenLastCalledWith(expect.stringContaining("/role/D001|a"));
  });

  it("goes straight to the jobs of a group that is only a job category", async () => {
    await open(domain({
      subgroups: [{ id: "a1", name: "Health professionals", iscoSubmajor: "22" }, { id: "a2", name: "Clerks", iscoSubmajor: "41" }],
      roles: [{ key: "D001|a", name: "area role", subgroupId: "a1" }, { key: "D001|b", name: "desk role", subgroupId: "a2" }],
    }));
    expect(screen.queryByText("Specialisations")).toBeNull();
    expect(screen.queryByText("Health Professionals")).toBeNull();
    expect(screen.getByText("Area Role")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See what people do" }));
    expect(screen.getByText("Health Professionals")).toBeTruthy();
  });

  it("beside real specialisations, lists only the jobs none of them leads to", async () => {
    await open(domain({ roles: [{ key: "D001|a", name: "area role", subgroupId: "a1" }, { key: "D001|b", name: "field role" }] }));
    expect(screen.getByText("Other jobs in this field")).toBeTruthy();
    expect(screen.getByText("Field Role")).toBeTruthy();
    expect(screen.queryByText("Area Role")).toBeNull();
  });

  it("starts a long list with five jobs, then shows all with a search", async () => {
    await open(domain({ subgroups: [], roles: Array.from({ length: 20 }, (_, i) => ({ key: `D001|r${i}`, name: `role ${i}`, description: i === 7 ? "Looks after bees." : "WEF Future of Jobs 2025 role. Classification: growing." })) }));
    const rows = () => screen.getAllByRole("button", { name: /^Role \d/ });
    expect(rows()).toHaveLength(5);
    expect(screen.queryByText(/WEF/)).toBeNull();
    // The one that says what the work is comes first.
    expect(screen.getByText("Looks after bees.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See all 20 jobs" }));
    expect(rows()).toHaveLength(20);
    fireEvent.changeText(screen.getByLabelText("Search these jobs"), "bees");
    expect(rows()).toHaveLength(1);
    fireEvent.changeText(screen.getByLabelText("Search these jobs"), "zzz");
    expect(screen.getByText("No job here matches “zzz”. Try another word.")).toBeTruthy();
  });

  it("shows only the sections that have items, including optional items without a display band", async () => {
    await openFully(domain({ contextItems: [
      item("Foundation Skill"),
      item("Optional Skill", { requirementLevel: "useful" }),
    ] }));

    expect(screen.getByText("Foundation Skill")).toBeTruthy();
    expect(screen.getByText("Optional Skill")).toBeTruthy();
    expect(screen.getByText("Optional field learning choices")).toBeTruthy();
    expect(screen.getByText(/^These shared foundations help with work across this field/)).toBeTruthy();
    expect(screen.queryByText("Tools used in this field")).toBeNull();
    expect(screen.queryByText("Credentials and professional routes")).toBeNull();
    expect(pageText()).not.toMatch(/sociology|social question/i);
  });

  it("does not mention foundations when only optional items or tools exist", async () => {
    await openFully(domain({ contextItems: [item("Test Tool", { itemType: "tool", requirementLevel: "optional" })] }));
    expect(screen.getByText("Tools used in this field")).toBeTruthy();
    expect(screen.queryByText("Your shared starting point")).toBeNull();
    expect(pageText()).not.toContain("The foundations above");
    expect(pageText()).not.toMatch(/compulsory/i);
  });

  it("shows credentials when a reviewed one exists", async () => {
    await openFully(domain({
      gatewayCertifications: [{ name: "Test Licence", guidanceOwner: "domain" }],
      contextItems: [item("Test Licence", { itemType: "certification", requirementLevel: "optional" })],
    }));
    expect(screen.getByText("Credentials and professional routes")).toBeTruthy();
    expect(screen.getByText("Test Licence")).toBeTruthy();
    // A credential alone still counts as learning beyond the foundations.
    expect(screen.getByText("Build further across the field")).toBeTruthy();
  });

  it("does not open a credentials section for one with no approved record", async () => {
    await openFully(domain({ gatewayCertifications: [{ name: "Unreviewed Licence", guidanceOwner: "domain" }] }));
    expect(screen.queryByText("Credentials and professional routes")).toBeNull();
    expect(screen.queryByText("What you may need to add")).toBeNull();
  });

  it("does not open a tools section for one without approved evidence", async () => {
    await openFully(domain({ contextItems: [item("Unproven Tool", { itemType: "tool", requirementLevel: "optional", claimEvidence: {} })] }));
    expect(screen.queryByText("Tools used in this field")).toBeNull();
    expect(screen.queryByText("What you may need to add")).toBeNull();
  });

  it("does not count items that are not approved for students", async () => {
    await openFully(domain({ contextItems: [
      item("Draft Skill", { claimReviewState: "pending" }),
      item("Unlinked Skill", { linkUrl: "http://example.org/not-secure" }),
    ] }));
    expect(screen.queryByText("Draft Skill")).toBeNull();
    expect(screen.queryByText("What you may need to add")).toBeNull();
  });

  it("names the student's own programme from the connection", async () => {
    await openFully(domain({ programmeConnection: connection(), contextItems: [item("Foundation Skill")] }));
    expect(screen.getByText("Why your Nursing Science programme connects to this field")).toBeTruthy();
    expect(screen.getByText(/^Your Nursing Science studies are the starting point/)).toBeTruthy();
    expect(pageText()).not.toMatch(/sociology/i);
  });

  it.each([
    ["compulsory items only", [item("Foundation Skill")], true, false],
    ["optional items only", [item("Optional Skill", { requirementLevel: "useful" })], false, true],
    ["both", [item("Foundation Skill"), item("Optional Skill", { requirementLevel: "useful" })], true, true],
  ])("describes only the path that is below: %s", async (_name, contextItems, compulsory, optional) => {
    await openFully(domain({ programmeConnection: connection(), contextItems }));
    expect(Boolean(screen.queryByText("Foundations for this field"))).toBe(compulsory);
    expect(Boolean(screen.queryByText("Optional field learning choices"))).toBe(optional);
    expect(screen.getByText(compulsory ? "Required across this field: Foundation Skill." : "Optional: choose what fits the work you want.")).toBeTruthy();
    expect(screen.getByText("This does not mean that your course teaches everything used in this field.")).toBeTruthy();
    // The connected course title is shown once, whichever block carries it.
    expect(pageText().split("Test Course")).toHaveLength(2);
  });

  it("keeps the connected course titles, without promising a path below, when learning is empty", async () => {
    await openFully(domain({ programmeConnection: connection() }));
    expect(pageText()).toContain("Test Course");
    expect(pageText()).not.toContain("path below");
  });

  it("does not name a programme whose connection is still under review", async () => {
    await openFully(domain({ programmeConnection: connection({ reviewRequired: true }), contextItems: [item("Foundation Skill")] }));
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
