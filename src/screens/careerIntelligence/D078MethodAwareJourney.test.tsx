jest.mock("@/components/careerIntelligence/SaveButton", () => jest.requireActual("@/components/careerIntelligence/planSaveDouble"));
jest.mock("@/theme/motion", () => ({ useReducedMotion: () => true }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "student-1" } }) }));
jest.mock("react-native-safe-area-context", () => ({
  ...jest.requireActual("react-native-safe-area-context"),
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
import React, { useState } from "react";
import { AccessibilityInfo, Dimensions, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { API } from "@/lib/api";
import { careerData } from "@/lib/careerData";
import { openDetailLines } from "@/lib/testing/openDetailLines";
import { ThemeProvider } from "@/theme";
import { PersistentLearningPlanDockProvider } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import { pending, real } from "@/types/career";
import type { GuidanceReportPath } from "@/lib/careerData";
import type { CareerLearningResource } from "@/types/career";
import { resourceTitle } from "@/lib/resourceTitle";
import { resourcesForItem } from "@/components/careerIntelligence/resourceLinks";
import { learningResourceMediaLabel } from "@/components/careerIntelligence/learningResourcePresentation";
import { d078ShareInputFromSnapshot } from "@/lib/d078Snapshot";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import {
  D078AreaResults,
  D078AreaRoute,
  D078MethodAwareJourney,
  D078JourneyPage,
  isWideD078Layout,
  shouldUseD078ViewportTrayDock,
  D078RelationshipNavigationProvider,
  D078RoleRoute,
  ItemCard,
  d078DefaultTrayMode,
  progressiveChoiceIds,
  d078PrimaryActionStyle,
  d078TraySheetStyle,
  d078ShareMessage,
  d078SelectionAnalyticsDelta,
  d078MotionOffset,
  d078RelationshipScrollOffset,
  d078PickerSelection,
  d078RoleStillVisible,
  resolveD078RoleRouteId,
  d078CatalogueRole,
  laneLabel,
  guidancePathPayload,
  savedD078Selection,
  buildD078SnapshotForSave,
} from "./D078MethodAwareJourney";
import { MethodChoicePanel } from "@/components/careerIntelligence/MethodChoicePanel";
import { DetailScaffold } from "@/components/careerIntelligence/DetailScaffold";
import {
  D078_SOCIETY_KNOWLEDGE_ITEM_ID,
  INITIAL_D078_SELECTION,
  d078Node,
  d078ApplicableLayerItems,
  d078GraphDataForTests,
  projectD078Route,
  isD078SelectableAlternativeEdge,
  selectD078Area,
  selectD078Role,
  toggleD078TaskFamily,
  toggleD078AddedItem,
  toggleD078Combination,
  toggleD078Method,
} from "@/lib/d078RouteProjection";

const INTERVIEWS = "domain-item:d078-interviews";
const ARCHIVAL_RESEARCH = "domain-item:archival-and-historical-research";
const CAUSAL_INFERENCE = "domain-item:experiments-quasi-experiments-and-causal-inference";
const CHI_SQUARE = "domain-item:d078-chi-square-tests";
const INTERVIEW_OBSERVATION = "combo:interview-and-observation";
const QUALITATIVE = "domain-item:d078-qualitative-approach";
const QUANTITATIVE = "domain-item:d078-quantitative-approach";
const SURVEY = "domain-item:d078-survey-method";
const SPATIAL_ANALYSIS = "domain-item:d078-spatial-social-analysis";
const isToolItemNode = (node?: { item_type?: string; kind?: string }) =>
  ["tool", "programming_language", "python_library", "computational_environment"].includes(node?.item_type ?? "")
  || node?.kind === "area_tool_option" || node?.kind === "area_tool_application_reference";
const hasReviewedAlternativeEvidence = isD078SelectableAlternativeEdge;
const hasExplicitAlternativeEdge = (leftId: string, rightId: string) => d078GraphDataForTests().typed_relationship_edges.some((edge) =>
  hasReviewedAlternativeEvidence(edge)
  && ((edge.sourceId === leftId && edge.targetId === rightId) || (edge.sourceId === rightId && edge.targetId === leftId)),
);
const hasProgressiveEdge = (leftId: string, rightId: string) => d078GraphDataForTests().typed_relationship_edges.some((edge) =>
  edge.status === "resolved_ready_for_use"
  && ["builds_on", "complements", "supports", "useful_for", "tool_for", "specialist_extension_of", "method_contribution_reveals_domain_item", "method_contribution_reveals_tool", "domain_item_supports_area_task", "task_has_area_learning_item", "method_applies_to_area_task", "method_contribution_applies_to_area_task", "area_task_family_supports_role_task", "tool_supports_role_task"].includes(edge.relationship)
  && ((edge.sourceId === leftId && edge.targetId === rightId) || (edge.sourceId === rightId && edge.targetId === leftId)),
);
const SOCIETY_KNOWLEDGE = "runtime-item:domain:d078:d078-society-and-social-world-knowledge";
const PROGRAMME_KEY = "programme-1::D078";

function focusAreaFamily(
  selection: typeof INITIAL_D078_SELECTION,
  areaId: string,
  familyId?: string,
) {
  const graph = d078GraphDataForTests();
  const preparedArea = selectD078Area(selection, areaId);
  const familyCandidates = familyId
    ? [familyId]
    : projectD078Route(preparedArea).taskFamilyIdsByArea[areaId] ?? [];
  for (const targetFamilyId of familyCandidates) {
    const requiredIds = graph.nodes_by_id[targetFamilyId]?.required_selected_domain_item_ids ?? [];
    const withRequirements = {
      ...preparedArea,
      addedItemIds: [...new Set([...preparedArea.addedItemIds, ...requiredIds])],
    };
    if (!projectD078Route(withRequirements).taskFamilyIdsByArea[areaId]?.includes(targetFamilyId)) continue;
    return toggleD078TaskFamily(withRequirements, areaId, targetFamilyId);
  }
  return preparedArea;
}

function focusFamilyForRole(
  selection: typeof INITIAL_D078_SELECTION,
  areaId: string,
  roleId: string,
) {
  const graph = d078GraphDataForTests();
  const availableFamilies = projectD078Route(selectD078Area(selection, areaId)).taskFamilyIdsByArea[areaId] ?? [];
  const familyId = graph.typed_relationship_edges.find((edge) => {
    if (edge.relationship !== "area_task_family_supports_role_task" || edge.status !== "resolved_ready_for_use") return false;
    if (!availableFamilies.includes(edge.sourceId)) return false;
    const task = graph.nodes_by_id[edge.targetId];
    return task?.role_id === roleId && Array.isArray(task.area_ids) && task.area_ids.includes(areaId);
  })?.sourceId;
  return focusAreaFamily(selection, areaId, familyId);
}

function focusFirstRole(selection: typeof INITIAL_D078_SELECTION, areaId: string) {
  const areaSelection = focusAreaFamily(selection, areaId);
  const role = projectD078Route(areaSelection).visibleRoles.find((candidate) => candidate.areaId === areaId);
  if (role) return { selection: areaSelection, role };
  const firstFamily = projectD078Route(selectD078Area(selection, areaId)).taskFamilyIdsByArea[areaId]?.[0];
  if (firstFamily) {
    const focused = focusAreaFamily(selection, areaId, firstFamily);
    const focusedRole = projectD078Route(focused).visibleRoles.find((candidate) => candidate.areaId === areaId);
    if (focusedRole) return { selection: focused, role: focusedRole };
  }
  return { selection: areaSelection, role: undefined };
}

function JourneyHarness({ initial = INITIAL_D078_SELECTION }: { initial?: typeof INITIAL_D078_SELECTION }) {
  const [selection, setSelection] = useState(initial);
  const projection = projectD078Route(selection);
  return <>
    <MethodChoicePanel
      selection={selection}
      onToggleMethod={(id) => setSelection((current) => toggleD078Method(current, id))}
      onToggleCombination={(id) => setSelection((current) => toggleD078Combination(current, id))}
      onToggleComponentMethod={() => undefined}
      onClear={() => setSelection(INITIAL_D078_SELECTION)}
    />
    {projection.hiddenBecause
      ? <Text>{"Choose one or more ways to investigate. Specialisations and jobs appear only for the methods or named design you select."}</Text>
      : <D078AreaResults projection={projection} onOpenArea={() => undefined} />}
  </>;
}

// The field overview now shows its own compact resource list (from the domain
// node's learningResourceBundles) above the selected item's cards, so the page
// holds two "See all N resources" controls. The item card's is the later one in
// document order; assert the overview's is present so this cannot pass vacuously.
function itemSeeAllResources() {
  const controls = screen.getAllByText(/^See all \d+ resources$/);
  expect(controls.length).toBeGreaterThanOrEqual(1);
  return controls[controls.length - 1];
}

// The plan opens by itself only on a wide screen.
const testWindow = Dimensions.get("window");
beforeAll(() => Dimensions.set({ window: { ...testWindow, width: 1280 }, screen: { ...testWindow, width: 1280 } }));
afterAll(() => Dimensions.set({ window: testWindow, screen: testWindow }));

describe("D078 method-aware journey UI acceptance", () => {
  it("records removals with the resulting route context for current-interest analytics", () => {
    const before = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const events = d078SelectionAnalyticsDelta(before, INITIAL_D078_SELECTION, {
      programmeId: "sociology", schoolId: "unilag", domainId: "D078",
    } satisfies GuidanceRouteContext, "stack-1");
    const removal = events.find((event) => event.action === "selection_removed" && event.entity_id === INTERVIEWS);

    expect(removal).toBeTruthy();
    expect(removal?.context.method_ids).toEqual([]);
    expect(removal?.context.route_label).not.toContain("Interviews");
  });

  it("tracks copied combined routes as current choices without counting copies as new add actions", () => {
    const design = d078GraphDataForTests().combination_designs.find((entry) => entry.id === INTERVIEW_OBSERVATION)!;
    const individualMethods = design.required_method_ids.reduce(
      (selection, methodId) => toggleD078Method(selection, methodId),
      INITIAL_D078_SELECTION,
    );
    const combined = toggleD078Combination(individualMethods, design.id);
    const combineEvents = d078SelectionAnalyticsDelta(
      individualMethods,
      combined,
      { programmeId: "sociology", schoolId: "unilag", domainId: "D078" },
      "d078-route-1",
    );
    expect(combineEvents.filter((event) => event.entity_type === "method")).toHaveLength(0);
    expect(combineEvents.map((event) => event.entity_type)).toEqual(["research_design"]);
    const events = d078SelectionAnalyticsDelta(
      INITIAL_D078_SELECTION,
      combined,
      { programmeId: "sociology", schoolId: "unilag", domainId: "D078" },
      "d078-route-2",
      "selection_copied",
    );

    expect(events.find((event) => event.entity_type === "research_design" && event.entity_id === design.id)?.action).toBe("selection_copied");
    expect(events.filter((event) => event.entity_type === "method").map((event) => event.entity_id).sort()).toEqual([...design.required_method_ids].sort());
    expect(events.every((event) => event.action === "selection_copied")).toBe(true);
    expect(events.every((event) => event.context.selection_scope_id.endsWith(":d078-route-2"))).toBe(true);
    expect(events[0]?.context.method_ids.sort()).toEqual([...design.required_method_ids].sort());
    expect(events[0]?.context.design_ids).toEqual([design.id]);
  });

  it("records an area-item selection from the area page for current-interest analytics", async () => {
    const analytics = jest.spyOn(API, "trackLearningInterest").mockResolvedValue(undefined as never);
    const areaId = "D078:sociology-social-anthropology";
    const selection = focusAreaFamily(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), areaId);
    const projection = projectD078Route(selection);
    const area = projection.visibleAreas.find((entry) => entry.areaId === areaId
      && (projection.areaItemIdsByArea[entry.areaId] ?? []).length > 0)!;
    const itemId = projection.areaItemIdsByArea[area.areaId][0];
    const item = d078Node(itemId)!;

    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={area.areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: area.areaId }}
    /></ThemeProvider>);
    openDetailLines();

    // Student-facing term expansion can add a short parenthetical to a title
    // (for example, "participant observation"); match the unchanged title
    // prefix instead of assuming the raw graph label is the whole accessible name.
    const escapedItemWords = item.label.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    fireEvent.press(screen.getByRole("button", {
      name: new RegExp(`^Add ${escapedItemWords.join(".*?")}.*to your learning$`),
    }));
    await waitFor(() => expect(analytics).toHaveBeenCalledWith(expect.objectContaining({
      action: "selection_added",
      entity_id: itemId,
      selection_scope_id: expect.stringContaining("d078:"),
      area_id: area.areaId,
    })));
    analytics.mockRestore();
  });

  it("records a role-item selection from the role page for current-interest analytics", async () => {
    const analytics = jest.spyOn(API, "trackLearningInterest").mockResolvedValue(undefined as never);
    const routedRole = focusFirstRole(
      toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS),
      "D078:sociology-social-anthropology",
    );
    let selection = routedRole.selection;
    const role = routedRole.role!;
    selection = selectD078Area(selection, role.areaId);
    selection = selectD078Role(selection, role.roleId);
    const itemId = projectD078Route(selection).roleItemIds[0];
    const item = d078Node(itemId)!;

    render(<ThemeProvider><D078RoleRoute
      areaId={role.areaId}
      roleId={role.roleId}
      roleName={role.label}
      roleKey={`D078|${role.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: role.areaId, roleId: role.roleId }}
    /></ThemeProvider>);
    openDetailLines();

    fireEvent.press(screen.getByRole("button", { name: `Add ${item.label} to your learning` }));
    await waitFor(() => expect(analytics).toHaveBeenCalledWith(expect.objectContaining({
      action: "selection_added",
      entity_id: itemId,
      selection_scope_id: expect.stringContaining("d078:"),
      area_id: role.areaId,
      role_id: role.roleId,
    })));
    analytics.mockRestore();
  });

  it("renders carried programme course titles at the card-title scale", () => {
    const themeKey = "ideas";
    const outcomeId = "programme-outcome:sociology:SOC 101:11";
    const programmeConnection = {
      programmeId: "programme:social-sciences:sociology",
      programmeName: "Sociology",
      relationship: "direct",
      explanation: "Your Sociology studies connect to this field.",
      curriculumAvailable: true,
      programmeCurriculumThemes: [{
        themeKey,
        title: "Ideas and foundations",
        summary: "Core sociological ideas.",
        narration: "Learn key sociological ideas.",
        connectionExplanation: "This theme is part of Sociology.",
        directTransferEvidenceStatus: "matched",
        matchedCourseCodes: ["SOC 101"],
        matchedOutcomeIds: [outcomeId],
        courseAnchors: [],
        matchedCourseAnchors: [],
        programmeOutcomes: [{ outcomeId, courseCode: "SOC 101", courseTitle: "Introduction to Sociology", studentText: "Explain sociological ideas.", sourceLocator: {} }],
        transferableEvidence: [],
      }],
    } as any;
    const initialSelection = { methodIds: [INTERVIEWS], combinationIds: [], componentMethodIds: {}, addedItemIds: [] };

    render(<ThemeProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      programmeConnection={programmeConnection}
      initialSelection={initialSelection}
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);

    expect(screen.queryByText("Introduction to Sociology")).toBeNull();
    openDetailLines();
    fireEvent.press(screen.getByRole("button", { name: "See 1 matched course outcomes" }));
    const courseTitle = screen.getByText("Introduction to Sociology");
    expect(StyleSheet.flatten(courseTitle.props.style)).toMatchObject({ fontSize: 16, lineHeight: 22 });
  });

  it("renders approved resource bundles inside the matching Sociology programme themes", () => {
    const themeKey = "ideas";
    const themeResources = d078Node(`programme-theme:sociology:${themeKey}`)?.resources as CareerLearningResource[] | undefined;
    expect(themeResources?.length).toBeGreaterThan(0);
    const programmeConnection = {
      programmeId: "programme:social-sciences:sociology",
      programmeName: "Sociology",
      relationship: "direct",
      explanation: "Your Sociology studies connect to this field.",
      curriculumAvailable: true,
      programmeCurriculumThemes: [{
        themeKey,
        title: "Ideas and foundations",
        summary: "Core sociological ideas.",
        narration: "Learn key sociological ideas.",
        connectionExplanation: "This theme is part of Sociology.",
        directTransferEvidenceStatus: "matched",
        matchedCourseCodes: [],
        matchedOutcomeIds: [],
        courseAnchors: [],
        matchedCourseAnchors: [],
        programmeOutcomes: [],
        transferableEvidence: [],
      }],
    } as any;

    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      programmeConnection={programmeConnection}
      guidanceContext={{ domainId: "D078", programmeId: "programme:social-sciences:sociology" }}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    openDetailLines();
    fireEvent.press(screen.getByRole("button", { name: "See all 1 programme themes" }));
    expect(screen.getByText("Learning resources for Ideas and foundations")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `See all ${themeResources!.length} resources` }));
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Save/ }).length).toBeGreaterThan(0);
  });

  it("uses full-screen journey stages without a non-actionable side rail", () => {
    expect(isWideD078Layout(1600, "web")).toBe(true);
    expect(isWideD078Layout(1366, "web")).toBe(true);
    expect(isWideD078Layout(1280, "web")).toBe(true);
    expect(isWideD078Layout(1279, "web")).toBe(false);
    expect(isWideD078Layout(1600, "ios")).toBe(false);
    expect(d078DefaultTrayMode(1600, "web")).toBe("icon");
    expect(d078DefaultTrayMode(1366, "web")).toBe("icon");
    expect(d078DefaultTrayMode(390, "ios")).toBe("icon");
    expect(d078PrimaryActionStyle(390, "ios")).toEqual({ width: "100%" });
    expect(d078PrimaryActionStyle(1024, "web")).toEqual({ width: "100%" });
    expect(d078PrimaryActionStyle(1366, "web")).toEqual({ minWidth: 160, alignSelf: "flex-start" });
    expect(d078PrimaryActionStyle(1600, "web")).toEqual({ minWidth: 160, alignSelf: "flex-start" });
    expect(d078TraySheetStyle(767)).toBeUndefined();
    expect(d078TraySheetStyle(768)).toMatchObject({ width: "100%", maxWidth: 560, alignSelf: "flex-end", marginRight: 16, marginBottom: 16 });
    expect(d078TraySheetStyle(390, "full")).toMatchObject({ width: "100%", height: "100%", maxHeight: "100%", flex: 1, margin: 0, borderRadius: 0 });
    expect(d078TraySheetStyle(768, "full")).toMatchObject({ width: "100%", height: "100%", flex: 1, maxWidth: "100%", alignSelf: "stretch" });
    expect(shouldUseD078ViewportTrayDock(390, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(767, "ios", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(768, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1024, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1279, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1280, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1439, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1440, "web", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(1440, "ios", true)).toBe(true);
    expect(shouldUseD078ViewportTrayDock(390, "web", false)).toBe(false);
    const priorWindow = Dimensions.get("window");
    const priorScreen = Dimensions.get("screen");
    Dimensions.set({
      window: { ...priorWindow, width: 390 },
      screen: { ...priorScreen, width: 390 },
    });
    const mobile = render(<ThemeProvider><D078JourneyPage stage="field" tray={<Text>Mobile plan tray</Text>}><Text>Mobile reading column</Text></D078JourneyPage></ThemeProvider>);
    try {
      const mobileRoot = mobile.UNSAFE_getByType(View);
      expect(StyleSheet.flatten(mobileRoot.props.style).flexDirection).not.toBe("row");
      expect(mobile.getByText("Mobile plan tray")).toBeTruthy();
      expect(mobile.getByTestId("d078-full-screen-field-stage")).toBeTruthy();
      expect(mobile.queryByText("What you study")).toBeNull();
      expect(mobile.queryByText("A specialisation")).toBeNull();
      expect(mobile.queryByText("A job")).toBeNull();
    } finally {
      mobile.unmount();
      Dimensions.set({ window: priorWindow, screen: priorScreen });
    }
  });

  it("keeps the collapsed mobile tray fixed outside the scrolling detail content", () => {
    const rendered = render(<ThemeProvider><DetailScaffold title="Social Sciences" state={real({})} disclaimer={false}>
      {() => <D078JourneyPage stage="field" tray={<Text>Persistent native learning plan</Text>}><Text>Scrollable journey content</Text></D078JourneyPage>}
    </DetailScaffold></ThemeProvider>);
    const hasScrollViewAncestor = (instance: ReturnType<typeof rendered.getByText>) => {
      let current: typeof instance | null = instance;
      while (current) {
        if (current.type === ScrollView) return true;
        current = current.parent;
      }
      return false;
    };
    const hasAbsolutePositionParent = (instance: ReturnType<typeof rendered.getByText>) => {
      let current: typeof instance | null = instance;
      while (current) {
        if (current.type === View && StyleSheet.flatten(current.props.style).position === "absolute") return true;
        current = current.parent;
      }
      return false;
    };
    expect(hasScrollViewAncestor(rendered.getByText("Scrollable journey content"))).toBe(true);
    const trayLabel = rendered.getByText("Persistent native learning plan");
    expect(hasScrollViewAncestor(trayLabel)).toBe(false);
    expect(hasAbsolutePositionParent(trayLabel)).toBe(true);
    const detailScroll = rendered.UNSAFE_getAllByType(ScrollView).find((instance) => StyleSheet.flatten(instance.props.contentContainerStyle).paddingBottom === 112);
    expect(detailScroll).toBeTruthy();
  });

  it("refreshes the fixed viewport tray when its selected content changes", () => {
    const priorWindow = Dimensions.get("window");
    const priorScreen = Dimensions.get("screen");
    Dimensions.set({ window: { ...priorWindow, width: 390 }, screen: { ...priorScreen, width: 390 } });
    function ChangingTrayContent() {
      const [selected, setSelected] = useState(false);
      return <>
        <D078JourneyPage stage="field" trayRevision={selected ? "selected" : "empty"} tray={<Text>{selected ? "1 selected item" : "0 selected items"}</Text>}>
          <Text>Scrollable route</Text>
        </D078JourneyPage>
        <TouchableOpacity onPress={() => setSelected(true)}><Text>Select an item</Text></TouchableOpacity>
      </>;
    }
    const rendered = render(<ThemeProvider><DetailScaffold title="Social Sciences" state={real({})} disclaimer={false}>
      {() => <ChangingTrayContent />}
    </DetailScaffold></ThemeProvider>);
    try {
      expect(screen.getByText("0 selected items")).toBeTruthy();
      fireEvent.press(screen.getByText("Select an item"));
      expect(screen.getByText("1 selected item")).toBeTruthy();
      expect(screen.queryByText("0 selected items")).toBeNull();
    } finally {
      rendered.unmount();
      Dimensions.set({ window: priorWindow, screen: priorScreen });
    }
  });

  it("shares the selected route layers and makes the saved stop point explicit", () => {
    const baseRoute = {
      routeLabel: "Sociology · Social Sciences",
      choices: [{ id: "interviews", label: "Interviews", kind: "method" as const }],
      foundations: ["Frame a researchable question", "Evaluate evidence", "Communicate findings"],
      selectedItems: [{ id: "guide", label: "Prepare an interview guide", lane: "Useful for interviews", contextLevel: "domain" as const }],
      onRemoveChoice: () => undefined,
      onRemoveItem: () => undefined,
    };
    const areaMessage = d078ShareMessage({ ...baseRoute, areaLabel: "Sociology and Social Anthropology" }, "Sociology");
    expect(areaMessage).toContain("Methods and designs selected: Interviews");
    expect(areaMessage).toContain("Specialisation: Sociology and Social Anthropology");
    expect(areaMessage).toContain("No job selected; this route stops at the selected level.");
    expect(areaMessage).toContain("Prepare an interview guide — Useful for interviews");
    const roleMessage = d078ShareMessage({ ...baseRoute, areaLabel: "Sociology and Social Anthropology", roleLabel: "Social Researcher" }, "Sociology");
    expect(roleMessage).toContain("Job explored: Social Researcher");
  });

  it("shows no areas at zero selection, then shows and removes Interviews areas", () => {
    render(<ThemeProvider><JourneyHarness /></ThemeProvider>);
    expect(screen.getByText("Choose one or more ways to investigate. Specialisations and jobs appear only for the methods or named design you select.")).toBeTruthy();
    expect(screen.queryByText("Economics and Applied Economic Analysis")).toBeNull();
    const select = screen.getByRole("button", { name: "Select Interviews" });
    expect(StyleSheet.flatten(select.props.style).minHeight).toBeGreaterThanOrEqual(44);
    fireEvent.press(select);
    expect(screen.getByText("Specialisations for what you selected")).toBeTruthy();
    const interviewAreas = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS)).visibleAreas;
    expect(interviewAreas).toHaveLength(4);
    interviewAreas.forEach((area) => expect(screen.getByText(area.label)).toBeTruthy());
    const openArea = screen.getByRole("button", { name: `Select specialisation ${interviewAreas[0].label}` });
    expect(StyleSheet.flatten(openArea.props.style).minHeight).toBeGreaterThanOrEqual(44);
    expect(StyleSheet.flatten(openArea.props.style).width).toBe("100%");
    expect(screen.queryByText("Economics and Applied Economic Analysis")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Deselect Interviews" }));
    expect(screen.queryByText("Specialisations for what you selected")).toBeNull();
    expect(screen.getByText("Choose one or more ways to investigate. Specialisations and jobs appear only for the methods or named design you select.")).toBeTruthy();
  });

  it("reveals only route-linked Layer 2/3 items after method selection", () => {
    const graph = d078GraphDataForTests();
    const layerIds = graph.domain_learning_layers.filter((layer) => layer.layer === 2 || layer.layer === 3).flatMap((layer) => layer.item_ids ?? []);
    const linkedToInterviews = new Set([
      ...d078ApplicableLayerItems(2, toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS)),
      ...d078ApplicableLayerItems(3, toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS)),
    ]);
    const rendered = render(<ThemeProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></ThemeProvider>);
    openDetailLines();
    const methodHeading = screen.getByText("Methods of research");
    expect(methodHeading).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Continue to methods after reviewing the three compulsory foundations" })).toBeNull();
    expect(screen.getByText(d078Node(SOCIETY_KNOWLEDGE)!.label)).toBeTruthy();
    layerIds.filter((id) => id !== SOCIETY_KNOWLEDGE).forEach((id) => expect(screen.queryByText(d078Node(id)?.label ?? id)).toBeNull());
    expect(screen.getByText("Choose one or more ways to investigate. Specialisations and jobs appear only for the methods or named design you select.")).toBeTruthy();
    expect(screen.queryByTestId("d078-intermediate-learning-layers")).toBeNull();

    fireEvent.press(screen.getByRole("button", { name: "Select Interviews" }));
    openDetailLines();
    expect(screen.getByText("Preparation for your selected method")).toBeTruthy();
    expect(screen.getByText("Field-wide knowledge and useful learning")).toBeTruthy();
    for (const id of layerIds.filter((candidate) => candidate !== SOCIETY_KNOWLEDGE)) {
      const label = d078Node(id)?.label ?? id;
      if (linkedToInterviews.has(id)) expect(screen.getAllByText(label).length).toBeGreaterThan(0);
      else expect(screen.queryByText(label)).toBeNull();
    }
    const renderedText = rendered.UNSAFE_getAllByType(Text);
    const methodIndex = renderedText.findIndex((entry) => entry.props.children === methodHeading.props.children);
    const preparationIndex = renderedText.findIndex((entry) => entry.props.children === "Preparation for your selected method");
    const societyIndex = renderedText.findIndex((entry) => entry.props.children === d078Node(SOCIETY_KNOWLEDGE)?.label);
    expect(preparationIndex).toBeGreaterThan(methodIndex);
    expect(societyIndex).toBeLessThan(methodIndex);
    expect(screen.getByText("Specialisations for what you selected")).toBeTruthy();

    const chosenLayer2Id = layerIds.find((id) => graph.domain_learning_layers.find((layer) => layer.layer === 2)?.item_ids?.includes(id) && linkedToInterviews.has(id));
    expect(chosenLayer2Id).toBeTruthy();
    const chosenLayer2Label = d078Node(chosenLayer2Id!)?.label ?? chosenLayer2Id!;
    fireEvent.press(screen.getByRole("button", { name: `Add ${chosenLayer2Label} to your learning` }));
    expect(screen.getByText("Field learning you added")).toBeTruthy();
    expect(screen.getAllByText(chosenLayer2Label).length).toBeGreaterThan(1);
    const otherLayer2Ids = layerIds.filter((id) => graph.domain_learning_layers.find((layer) => layer.layer === 2)?.item_ids?.includes(id)
      && linkedToInterviews.has(id) && id !== chosenLayer2Id);
    otherLayer2Ids.forEach((id) => {
      const label = d078Node(id)?.label ?? id;
      if (hasProgressiveEdge(chosenLayer2Id!, id) && !hasExplicitAlternativeEdge(chosenLayer2Id!, id)) {
        expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
      } else {
        const unexpectedSelectableButton = screen.queryByRole("button", { name: `Add ${label} to your learning` });
        if (unexpectedSelectableButton) throw new Error(`Unexpectedly selectable outside the selected work context: ${id} (${label})`);
      }
    });
    fireEvent.press(screen.getByRole("button", { name: `Remove ${chosenLayer2Label} from your learning` }));
    otherLayer2Ids.forEach((id) => {
      const label = d078Node(id)?.label ?? id;
      expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
    });
  });

  it("focuses a selected item on graph-connected choices and restores the full lane when deselected", () => {
    const graph = d078GraphDataForTests();
    const selection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const projection = projectD078Route(selection);
    const layerItemIds = new Set(graph.domain_learning_layers.flatMap((layer) => layer.item_ids ?? []));
    const candidateIds = new Set(projection.domainItemIds.filter((id) => !layerItemIds.has(id)));
    const laneFor = (id: string) => String(d078Node(id)?.requirement_lane ?? d078Node(id)?.requirement_level ?? "useful").toLowerCase();
    const pair = graph.typed_relationship_edges.find((edge) =>
      hasReviewedAlternativeEvidence(edge)
      && candidateIds.has(edge.sourceId)
      && candidateIds.has(edge.targetId)
      && laneFor(edge.sourceId) === laneFor(edge.targetId),
    );
    expect(pair).toBeTruthy();
    const sourceLabel = d078Node(pair!.sourceId)!.label;
    const targetLabel = d078Node(pair!.targetId)!.label;
    const alternativeButtonLabel = laneFor(pair!.sourceId) === "needed"
      ? "Show other items in Needed for what you selected and compare alternatives"
      : laneFor(pair!.sourceId) === "conditional"
        ? "Show other items in Use when this condition applies and compare alternatives"
        : laneFor(pair!.sourceId) === "optional"
          ? "Show other items in Optional. Open it if this question fits and compare alternatives"
          : "Show other items in Useful. You can skip it and compare alternatives";

    render(<ThemeProvider><D078MethodAwareJourney
      domainKey="D078"
      initialSelection={selection}
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);
    openDetailLines();
    expect(screen.getByRole("button", { name: `Add ${sourceLabel} to your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Add ${sourceLabel} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${sourceLabel} from your learning` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeNull();
    expect(screen.getAllByText(/Your selection is in focus across this stage/).length).toBeGreaterThan(0);
    const unrelated = [...candidateIds].find((id) => id !== pair!.sourceId && id !== pair!.targetId
      && laneFor(id) === laneFor(pair!.sourceId) && !hasProgressiveEdge(pair!.sourceId, id));
    expect(unrelated).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Add ${d078Node(unrelated!)!.label} to your learning` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: `See more about ${sourceLabel}` }));
    expect(screen.getByRole("button", { name: `Compare ${sourceLabel} with ${targetLabel}` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: alternativeButtonLabel }));
    expect(screen.getByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Add ${d078Node(unrelated!)!.label} to your learning` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Add ${d078Node(unrelated!)!.label} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${sourceLabel} from your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Remove ${d078Node(unrelated!)!.label} from your learning` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: alternativeButtonLabel }));
    fireEvent.press(screen.getByRole("button", { name: `Add ${targetLabel} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${sourceLabel} from your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Remove ${targetLabel} from your learning` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Remove ${targetLabel} from your learning` }));
    expect(screen.queryByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: `Remove ${d078Node(unrelated!)!.label} from your learning` }));
    fireEvent.press(screen.getByRole("button", { name: `Remove ${sourceLabel} from your learning` }));
    expect(screen.getByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Add ${d078Node(unrelated!)!.label} to your learning` })).toBeTruthy();
  });

  it("carries area-item focus across the area learning and tool groups", () => {
    const areaId = "D078:economics-applied-analysis";
    const areaItemTarget = "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting";
    // The item belongs to a work focus, so it is offered once that focus is selected.
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const owningFamilyId = (projectD078Route(methodSelection).taskFamilyIdsByArea[areaId] ?? []).find((familyId) =>
      d078GraphDataForTests().typed_relationship_edges.some((edge) => edge.sourceId === familyId
        && edge.targetId === areaItemTarget && edge.relationship === "task_has_area_learning_item"
        && edge.status === "resolved_ready_for_use"));
    expect(owningFamilyId).toBeTruthy();
    const selection = toggleD078TaskFamily(methodSelection, areaId, owningFamilyId!);
    const projection = projectD078Route(selection);
    const area = projection.visibleAreas.find((entry) => entry.areaId === areaId);
    const areaItemId = projection.areaItemIdsByArea[areaId]?.find((id) => id === areaItemTarget);
    const toolId = projection.visibleAreas.find((entry) => entry.areaId === areaId)?.methodContributions.flatMap((entry) => entry.toolIds).find((id) => id === "domain-item:d078-eviews-tool");
    expect(area).toBeTruthy();
    expect(areaItemId).toBeTruthy();
    expect(toolId).toBeTruthy();
    const toolLabel = d078Node(toolId!)!.label;
    const hasToolAction = (verb: "Add" | "Remove", id: string) => screen.getAllByRole("button").some((button) =>
      String(button.props.accessibilityLabel ?? "").startsWith(`${verb} ${d078Node(id)!.label.split(" for ")[0]}`),
    );

    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId }}
    /></ThemeProvider>);
    openDetailLines();

    expect(screen.getByRole("button", { name: `Add ${toolLabel} to your learning` })).toBeTruthy();
    // The selected work focus already limits the tools to those linked to its area
    // learning, so the tool set must be unchanged by selecting and removing the item
    // and must never gain a tool the item has no link to.
    const contributionToolIds = [...new Set(area!.methodContributions.flatMap((entry) => entry.toolIds))];
    const shownToolIds = () => contributionToolIds.filter((id) => hasToolAction("Add", id));
    const shownBefore = shownToolIds();
    expect(shownBefore).toContain(toolId);
    expect(shownBefore.length).toBeGreaterThan(0);
    expect(shownBefore.every((id) => hasProgressiveEdge(areaItemId!, id))).toBe(true);
    fireEvent.press(screen.getByRole("button", { name: `Add ${d078Node(areaItemId!)!.label} to your learning` }));
    expect(screen.getByRole("button", { name: `Add ${toolLabel} to your learning` })).toBeTruthy();
    expect(shownToolIds()).toEqual(shownBefore);
    fireEvent.press(screen.getByRole("button", { name: `Remove ${d078Node(areaItemId!)!.label} from your learning` }));
    expect(shownToolIds()).toEqual(shownBefore);
  });

  it("narrows choices to the selected item's connected options and restores them on removal", () => {
    const edges = d078GraphDataForTests().typed_relationship_edges.filter((edge) => edge.status === "resolved_ready_for_use");
    // Find a selected item with a connected option and a candidate it has no edge to.
    const candidates = [...new Set(edges.flatMap((edge) => [edge.sourceId, edge.targetId]))];
    let found: { selected: string; related: string; unrelated: string } | undefined;
    for (const edge of edges) {
      if (!hasProgressiveEdge(edge.sourceId, edge.targetId)) continue;
      const unrelated = candidates.find((id) => id !== edge.sourceId && id !== edge.targetId
        && !hasProgressiveEdge(edge.sourceId, id));
      if (unrelated) { found = { selected: edge.sourceId, related: edge.targetId, unrelated }; break; }
    }
    expect(found).toBeTruthy();
    const { selected, related, unrelated } = found!;
    const ids = [selected, related, unrelated];
    expect(progressiveChoiceIds(ids, [])).toEqual(ids);
    expect(progressiveChoiceIds(ids, [selected])).toEqual([selected, related]);
    expect(progressiveChoiceIds(ids, [])).toEqual(ids);
  });

  it("offers 'Add another work focus' when a work focus is chosen beside inherited work context", () => {
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const base = projectD078Route(methodSelection);
    let scenario: { selection: typeof methodSelection; areaId: string; otherLabel: string } | undefined;
    for (const itemId of [...base.domainItemIds, ...base.toolIds]) {
      const withItem = { ...methodSelection, addedItemIds: [itemId] };
      for (const area of projectD078Route(withItem).visibleAreas) {
        if (!area.selectedDomainContextFamilyIds.length) continue;
        const inherited = new Set([...area.selectedDomainContextFamilyIds, ...area.selectedAreaContextFamilyIds]);
        const [chosen, other] = area.taskFamilyIds.filter((id) => !inherited.has(id));
        if (!chosen || !other || !d078Node(other)?.label) continue;
        scenario = { selection: toggleD078TaskFamily(withItem, area.areaId, chosen), areaId: area.areaId, otherLabel: d078Node(other)!.label };
        break;
      }
      if (scenario) break;
    }
    expect(scenario).toBeTruthy();
    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={scenario!.areaId}
      initialSelection={scenario!.selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: scenario!.areaId }}
    /></ThemeProvider>);
    expect(screen.queryByRole("button", { name: `Select work focus: ${scenario!.otherLabel}` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Add another work focus" }));
    expect(screen.getByRole("button", { name: `Select work focus: ${scenario!.otherLabel}` })).toBeTruthy();
  });

  it("focuses role-owned learning choices on the selected role item and restores them when removed", () => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const areaId = "D078:sociology-social-anthropology";
    const areaSelection = selectD078Area(selection, areaId);
    const taskFamilyIds = projectD078Route(areaSelection).taskFamilyIdsByArea[areaId] ?? [];
    let routedRole: ReturnType<typeof projectD078Route>["visibleRoles"][number] | undefined;
    let roleItemIds: string[] = [];
    for (const taskFamilyId of taskFamilyIds) {
      const candidateSelection = toggleD078TaskFamily(areaSelection, areaId, taskFamilyId);
      const candidateRole = projectD078Route(candidateSelection).visibleRoles.find((entry) =>
        entry.areaId === areaId && entry.taskContexts.some((task) => task.roleItemIds.length > 1),
      );
      if (candidateRole) {
        selection = candidateSelection;
        routedRole = candidateRole;
        roleItemIds = [...new Set(candidateRole.taskContexts.flatMap((task) => task.roleItemIds))];
        break;
      }
    }
    expect(routedRole).toBeTruthy();
    expect(roleItemIds.length).toBeGreaterThan(1);
    const role = routedRole!;
    selection = selectD078Role(selection, role.roleId);
    const selectedId = roleItemIds[0];
    const selectedLabel = d078Node(selectedId)!.label;
    const routeTaskItemIds = new Set(role.taskContexts.flatMap((task) => task.roleItemIds));
    const unlinkedRoleItemLabels = projectD078Route(selection).roleItemIds
      .filter((id) => !routeTaskItemIds.has(id))
      .map((id) => d078Node(id)?.label)
      .filter((label): label is string => Boolean(label));

    render(<ThemeProvider><D078RoleRoute
      areaId={areaId}
      roleId={role.roleId}
      roleName={role.label}
      roleKey={`D078|${role.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, roleId: role!.roleId }}
    /></ThemeProvider>);
    openDetailLines();

    expect(screen.getByRole("button", { name: `Add ${selectedLabel} to your learning` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Add ${selectedLabel} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${selectedLabel} from your learning` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Remove ${selectedLabel} from your learning` }));
    expect(screen.getByRole("button", { name: `Add ${selectedLabel} to your learning` })).toBeTruthy();
    for (const label of unlinkedRoleItemLabels) {
      expect(screen.queryByRole("button", { name: `Add ${label} to your learning` })).toBeNull();
    }
  });

  it("checks the field into the bottom-right tray and expands that same tray", () => {
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></PersistentLearningPlanDockProvider></ThemeProvider>);
    fireEvent.press(screen.getByRole("checkbox", { name: "Save Social Sciences & Behavioural Research" }));
    expect(screen.getByText("Field: Social Sciences")).toBeTruthy();
    expect(screen.getAllByTestId("guided-learning-tray")).toHaveLength(1);
    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getAllByTestId("guided-learning-tray")).toHaveLength(1);
    expect(StyleSheet.flatten(screen.getByTestId("guided-learning-tray").props.style).height).toBe("78vh");
    expect(screen.queryByLabelText("Close full-size learning plan tray")).toBeNull();
  });

  it("checks an area into the same bottom-right tray", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const area = projectD078Route(selection).visibleAreas[0];
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078AreaRoute
      domainKey="D078"
      areaId={area.areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: area.areaId }}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);
    fireEvent.press(screen.getByRole("checkbox", { name: `Save ${area.label}` }));
    expect(screen.getByText(`Specialisation: ${area.label}`)).toBeTruthy();
    expect(screen.getAllByTestId("guided-learning-tray")).toHaveLength(1);
    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getAllByTestId("guided-learning-tray")).toHaveLength(1);
  });

  it("renders the Sociology area bundle and carries selected task links into the tray", () => {
    const areaId = "D078:sociology-social-anthropology";
    const selection = focusAreaFamily(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), areaId);
    const familyId = selection.taskFamilyIdsByArea?.[areaId]?.[0];
    expect(familyId).toBeTruthy();
    const familyResource = (d078Node(familyId!)?.resources as CareerLearningResource[] | undefined)?.find((resource) => resource.region === "nigeria");
    expect(familyResource).toBeTruthy();

    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId }}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);
    openDetailLines();

    expect(screen.getByText("Learning resources for Sociology and Social Anthropology")).toBeTruthy();
    expect(screen.getByText("Learning resources for this work focus")).toBeTruthy();
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Save/ }).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getAllByText(resourceTitle(familyResource!)).length).toBeGreaterThan(0);
  });

  it("keeps course-to-area explanation inline and grounded in the exact course", () => {
    const areaId = "D078:human-geography-population";
    const programmeConnection = {
      programmeId: "programme:social-sciences:sociology",
      programmeCurriculumThemes: [{
        themeKey: "an_unrelated_theme_key",
        title: "Presentation grouping only",
        summary: "Theme membership must not determine the area connection.",
        narration: "",
        courseAnchors: [],
        matchedCourseAnchors: [],
        programmeOutcomes: [{
          outcomeId: "programme-outcome:sociology:SOC 403:2",
          courseCode: "SOC 403",
          courseTitle: "Regional Ethnography",
          studentText: "Identify the data types used in sociological explanations and assess an empirical approach.",
          courseSummary: "Regional ethnography includes cultural regions of Africa and historical population migration.",
        }],
      }],
    } as any;
    const selection = selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL_ANALYSIS), areaId);

    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, programmeId: "programme:social-sciences:sociology" }}
      programmeConnection={programmeConnection}
      domainOverviewAlreadyPresented
    /></ThemeProvider>);
    openDetailLines();

    expect(screen.getByText("Where Sociology curriculum connects to Human Geography and Population Studies")).toBeTruthy();
    expect(screen.getByText(/SOC 403 — Regional Ethnography/)).toBeTruthy();
    expect(screen.queryByText(/SOC 102 — Social Structure/)).toBeNull();
    expect(screen.queryByRole("button", { name: /SOC 403|recorded course outcome|curriculum link/i })).toBeNull();
  });

  it("renders course content and its exact outcome in the Human Geography area map", () => {
    const areaId = "D078:human-geography-population";
    const programmeConnection = {
      programmeId: "programme:social-sciences:sociology",
      programmeCurriculumThemes: [{
        themeKey: "an_unrelated_theme_key",
        title: "Presentation grouping only",
        summary: "Theme membership must not determine the area connection.",
        narration: "",
        courseAnchors: [],
        matchedCourseAnchors: [],
        programmeOutcomes: [{
          outcomeId: "programme-outcome:sociology:SOC 403:2",
          courseCode: "SOC 403",
          courseTitle: "Regional Ethnography",
          studentText: "Identify the data types used in sociological explanations and assess an empirical approach.",
          courseSummary: "Regional ethnography includes cultural regions of Africa and historical population migration.",
        }],
      }],
    } as any;
    const selection = selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL_ANALYSIS), areaId);

    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, programmeId: "programme:social-sciences:sociology" }}
      programmeConnection={programmeConnection}
      domainOverviewAlreadyPresented
    /></ThemeProvider>);
    openDetailLines();

    expect(screen.getByText(/population measurement, projection and geospatial tools are additional learning/)).toBeTruthy();
    expect(screen.getAllByText(/SOC 403.*Regional Ethnography/).length).toBeGreaterThan(0);
    expect(screen.getByText("Identify the data types used in sociological explanations and assess an empirical approach.")).toBeTruthy();
    expect(screen.getAllByText(/not demographic analysis/).length).toBeGreaterThan(0);
  });

  it("renders Human Geography resources with media badges and save controls", () => {
    const areaId = "D078:human-geography-population";
    const selection = focusAreaFamily(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL_ANALYSIS), areaId);
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId }}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);
    openDetailLines();

    expect(screen.getByText("Learning resources for Human Geography and Population Studies")).toBeTruthy();
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Datasets").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tutorials").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Save/ }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Examine people, place, migration, settlement, population change and spatial patterns in social and economic life.")).toBeNull();
  });

  it("carries added course-mapped learning resources into the D078 tray", () => {
    const areaId = "D078:human-geography-population";
    const itemId = "area_enrichment_item:d078-human-geography-population-demographic-estimation-projection";
    const item = d078Node(itemId) as { label?: string; resources?: CareerLearningResource[] } | undefined;
    const resource = item?.resources?.[0];
    expect(item?.label).toBeTruthy();
    expect(resource?.targetName).toBeTruthy();
    const programmeConnection = {
      programmeId: "programme:social-sciences:sociology",
      programmeCurriculumThemes: [{
        themeKey: "presentation_only",
        title: "Presentation grouping only",
        summary: "Theme membership must not determine the area connection.",
        narration: "",
        courseAnchors: [],
        matchedCourseAnchors: [],
        programmeOutcomes: [{
          outcomeId: "programme-outcome:sociology:SOC 403:2",
          courseCode: "SOC 403",
          courseTitle: "Regional Ethnography",
          studentText: "Identify the data types used in sociological explanations and assess an empirical approach.",
          courseSummary: "Regional ethnography includes cultural regions of Africa and historical population migration.",
        }],
      }],
    } as any;
    const selection = focusAreaFamily(
      selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL_ANALYSIS), areaId),
      areaId,
      "area-task:d078-human-geography-population-population-change",
    );
    expect(projectD078Route(selection).areaItemIdsByArea[areaId]).toContain(itemId);
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078AreaRoute
      domainKey="D078"
      areaId={areaId}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, programmeId: "programme:social-sciences:sociology" }}
      programmeConnection={programmeConnection}
      domainOverviewAlreadyPresented
    /></PersistentLearningPlanDockProvider></ThemeProvider>);
    openDetailLines();

    fireEvent.press(screen.getByRole("button", { name: `Add ${item!.label} to the learning tray with its resources` }));
    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));

    expect(screen.getByText("Learning resources carried on this route")).toBeTruthy();
    expect(screen.getAllByText(resourceTitle(resource!)).length).toBeGreaterThan(0);
  });

  it("keeps Build out of the domain learning flow", () => {
    const rendered = render(<ThemeProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></ThemeProvider>);
    openDetailLines();
    expect(rendered.queryByTestId("d078-build-domain-entry")).toBeNull();
    expect(screen.getByText("Knowledge of society and the social world")).toBeTruthy();
    expect(screen.getByText("What the social sciences study")).toBeTruthy();
    expect(screen.getAllByText(/What are the social sciences/).length).toBeGreaterThan(0);
    expect(screen.getByText("Learning resources for this field")).toBeTruthy();
    // The domain node carries no `description`; the definition is the node's
    // `overview`, shown under "What the social sciences study".
    expect(screen.getAllByText(/^The social sciences are fields that study how people live together/).length).toBeGreaterThan(0);
    // Resources come from the node's `learningResourceBundles`.
    fireEvent.press(itemSeeAllResources());
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /Save/ }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Sources for this field overview")).toBeNull();
    expect(screen.queryByText("What this path does not establish")).toBeNull();
  });

  it("carries the reviewed domain resource bundle into the learning tray", () => {
    const domainBundles = d078Node("domain:D078")?.learningResourceBundles as Array<{
      targetId: string;
      resources: CareerLearningResource[];
    }> | undefined;
    const domainResource = domainBundles?.find((bundle) => bundle.targetId === "D078:domain-overview:001")?.resources[0];
    expect(domainResource).toBeTruthy();
    const initialSelection = { ...toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), domainInPlan: true };
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));

    expect(screen.getByText("Learning resources carried on this route")).toBeTruthy();
    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    expect(screen.getAllByText(domainResource!.targetName).length).toBeGreaterThan(0);
  });

  it("carries Sociology programme resources into the saveable learning tray", async () => {
    const programmeResource = (d078Node("programme:social-sciences:sociology")?.resources as CareerLearningResource[] | undefined)?.[0];
    expect(programmeResource).toBeTruthy();
    const getSavedItems = jest.spyOn(careerData, "getSavedItems").mockResolvedValue(real([]));
    const saveItem = jest.spyOn(careerData, "saveItem").mockResolvedValue(real({
      id: "saved-sociology-programme-resource",
      entityType: "resource",
      entityId: programmeResource!.url,
      label: programmeResource!.targetName,
      createdAt: "2026-12-25T00:00:00.000Z",
    }));
    const initialSelection = { ...toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), domainInPlan: true };
    const rendered = render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078", programmeId: "programme:social-sciences:sociology" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));

    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    const trayResources = within(screen.getByTestId("d078-tray-learning-resources"));
    const resourceExpansionButtons = trayResources.getAllByRole("button", { name: /^See all \d+ resources$/ });
    fireEvent.press(resourceExpansionButtons[0]);
    expect(screen.getAllByText(/OpenStax: Introduction to Sociology 3e/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/NOUN CSS 111: Introduction to Sociology course manual/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Books").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    const saveButtons = screen.getAllByRole("button", { name: "Save resource" });
    expect(saveButtons.length).toBeGreaterThan(0);
    fireEvent.press(saveButtons[0]);
    await waitFor(() => expect(saveItem).toHaveBeenCalledWith(
      "resource",
      expect.any(String),
      expect.any(String),
    ));
    expect(screen.getByText("Saved to My World")).toBeTruthy();

    rendered.unmount();
    getSavedItems.mockRestore();
    saveItem.mockRestore();
  });

  it("carries selected domain-item resources into the learning tray", () => {
    const initialSelection = toggleD078Method(INITIAL_D078_SELECTION, SPATIAL_ANALYSIS);
    expect(initialSelection.methodIds).toContain(SPATIAL_ANALYSIS);
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));

    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    expect(screen.getAllByText(/CESSDA QGIS workshop for social scientists/).length).toBeGreaterThan(0);
  });

  it("carries explicitly selected area and role resources into the learning tray", () => {
    const area = d078Node("area:d078-sociology-social-anthropology")!;
    const role = d078Node("role:D078:3:sociologist")!;
    const areaResources = area.resources as CareerLearningResource[];
    const roleResources = role.resources as CareerLearningResource[];
    const areaResource = areaResources.find((resource) => resource.ownershipScope === "subgroup")!;
    const roleResource = roleResources.find((resource) => resource.ownershipScope === "role")!;
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const methodProjection = projectD078Route(methodSelection);
    const roleRouteSelection = [...methodProjection.domainItemIds, ...methodProjection.toolIds]
      .map((itemId) => ({ ...methodSelection, addedItemIds: [itemId] }))
      .find((candidate) => projectD078Route(candidate).visibleRoles.some((visibleRole) =>
        visibleRole.roleId === role.id && visibleRole.areaId === area.area_id,
      ));
    expect(roleRouteSelection).toBeTruthy();
    const initialSelection = {
      ...roleRouteSelection!,
      areaId: area.area_id,
      roleId: role.id,
      planAreaId: area.area_id,
      planRoleId: role.id,
    };
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078", programmeId: "programme:social-sciences:sociology" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));

    const trayResources = within(screen.getByTestId("d078-tray-learning-resources"));
    trayResources.queryAllByRole("button", { name: /^See all \d+ resources$/ }).forEach((button) => fireEvent.press(button));
    expect(trayResources.getByText(resourceTitle(areaResource))).toBeTruthy();
    expect(trayResources.getByText(resourceTitle(roleResource))).toBeTruthy();
  });

  it("shows the spatial item's ordered resource bundle with media labels and My World save controls", () => {
    const item = d078Node(SPATIAL_ANALYSIS)!;
    render(<ThemeProvider><ItemCard id={SPATIAL_ANALYSIS} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));

    // The reviewed programme-method context lists eight methods and spatial
    // analysis is not one of them, so no Sociology curriculum link is invented.
    expect(screen.queryByText(/^How this relates to (?:the|your) Sociology curriculum$/)).toBeNull();
    expect(screen.getAllByText(/CESSDA QGIS workshop for social scientists/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("button", { name: "See all 9 resources" }));
    expect(screen.getAllByText("Books").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);
  });

  it("shows batch-49 Moran and LISA resources with exact media labels and save controls", () => {
    const itemId = "domain-item:d078-spatial-autocorrelation-moran-lisa";
    const item = d078Node(itemId)!;
    render(<ThemeProvider><ItemCard id={itemId} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));
    fireEvent.press(screen.getByRole("button", { name: "See all 9 resources" }));
    expect(screen.getAllByText(/Stata Spatial Autoregressive Models manual: Moran's residual-correlation test/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/PySAL esda user guide: Global Spatial Autocorrelation with Moran's I/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tutorials").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Web pages").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);
  });

  it.each([
    [
      "area_tool_option:d078-a04-tool-psytoolkit",
      ["Software", "Tutorials", "Videos"],
      [/PsyToolkit experiment library: run and adapt cognitive task examples/, /PsyToolkit: short introduction to online surveys/],
    ],
    [
      "area_tool_option:d078-a04-tool-opensesame",
      ["Software", "Tutorials", "Videos"],
      [/OpenSesame 4\.1: official free software download/, /OpenSesame beginner tutorial video/, /OpenSesame intermediate Python visual-search tutorial/],
    ],
    [
      "area_tool_option:d078-a04-tool-psychopy",
      ["Software", "Tutorials", "Videos", "Courses", "Docs", "Web pages"],
      [/PsychoPy 2026\.2\.5: official stable installation page/, /Build your first PsychoPy experiment/, /University of Amsterdam open Python and PsychoPy course/],
    ],
  ])("shows the progressive, tool-specific learning bundle for %s", (itemId, mediaLabels, resourceTitles) => {
    const item = d078Node(itemId as string)!;
    render(<ThemeProvider><ItemCard id={itemId as string} selection={INITIAL_D078_SELECTION} contextLevel="subgroup" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));
    const expandResources = screen.queryByRole("button", { name: /^See all \d+ resources$/ });
    if (expandResources) fireEvent.press(expandResources);

    for (const label of mediaLabels as string[]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    for (const title of resourceTitles as RegExp[]) {
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);
  });

  it("shows method-specific resources with type labels and carries them into the saveable plan tray", () => {
    const initialSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const item = d078Node(INTERVIEWS)!;
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));
    expect(screen.getAllByText(/^OpenLearn/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Courses").length).toBeGreaterThan(0);
    // The compact list shows the first four resources; documents follow "See all".
    fireEvent.press(itemSeeAllResources());
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    expect(screen.getAllByText(/^OpenLearn/).length).toBeGreaterThan(0);
  });

  it("shows the second-batch archival learning bundle and carries it into the plan tray", () => {
    const initialSelection = toggleD078Method(INITIAL_D078_SELECTION, ARCHIVAL_RESEARCH);
    const item = d078Node(ARCHIVAL_RESEARCH)!;
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getAllByRole("button", { name: `See more about ${item.label}` })[0]);
    // The compact list shows the first four resources; the Nigerian archive follows "See all".
    fireEvent.press(itemSeeAllResources());
    expect(screen.getAllByText(/^National Archives of Nigeria/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    expect(screen.getAllByText(/^National Archives of Nigeria/).length).toBeGreaterThan(0);
  });

  it("shows third-batch causal-inference resources and carries them into the plan tray", () => {
    const initialSelection = toggleD078Method(INITIAL_D078_SELECTION, CAUSAL_INFERENCE);
    const item = d078Node(CAUSAL_INFERENCE)!;
    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
      initialSelection={initialSelection}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getAllByRole("button", { name: `See more about ${item.label}` })[0]);
    expect(screen.getAllByText(/^J-PAL 101x/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Courses").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    expect(screen.getAllByText(/^J-PAL 101x/).length).toBeGreaterThan(0);
  });

  it("shows fourth-batch data-care resources with source types and My World save controls", () => {
    const itemId = "domain-item:d078-care-for-research-data";
    const item = d078Node(itemId)!;
    render(<ThemeProvider><ItemCard id={itemId} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));
    fireEvent.press(itemSeeAllResources());
    expect(screen.getAllByText(/Introduction to Research Data Management/).length).toBeGreaterThan(0);
    // The compact list shows the first four resources; the Nigerian references follow them.
    expect(screen.getAllByText(/Nigeria Data Protection Act 2023/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);
  });

  it("shows fifth-batch research-ethics resources with Nigerian references and save controls", () => {
    const itemId = "domain-item:d078-responsible-research";
    const item = d078Node(itemId)!;
    const resources = (item.resources ?? []) as CareerLearningResource[];
    render(<ThemeProvider><ItemCard id={itemId} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `See more about ${item.label}` }));
    // The compact list shows the first four resources; the rest follow "See all".
    fireEvent.press(screen.getByText(/^See all \d+ resources$/));
    expect(screen.getAllByText(/Becoming an Ethical Researcher/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Nigeria Data Protection Act 2023/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/National Code for Health Research Ethics/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Courses").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save / }).length).toBeGreaterThan(0);
  });

  it("lets the learner select and remove the pre-method society knowledge item", () => {
    const item = d078Node(D078_SOCIETY_KNOWLEDGE_ITEM_ID)!;
    expect(item.student_visible).toBe(true);
    const selected = toggleD078AddedItem(INITIAL_D078_SELECTION, D078_SOCIETY_KNOWLEDGE_ITEM_ID);
    expect(selected.addedItemIds).toContain(D078_SOCIETY_KNOWLEDGE_ITEM_ID);
    const removed = toggleD078AddedItem(selected, D078_SOCIETY_KNOWLEDGE_ITEM_ID);
    expect(removed.addedItemIds).not.toContain(D078_SOCIETY_KNOWLEDGE_ITEM_ID);
  });

  it("disposes every Layer 2/3-to-method candidate for all 23 methods, including the later Scenario Analysis route", () => {
    const audit = d078GraphDataForTests().method_item_fit_audit;
    expect(audit).toBeDefined();
    expect(audit?.candidate_item_count).toBe(10);
    expect(audit?.method_count).toBe(23);
    expect(audit?.pair_count).toBe(230);
    expect(audit?.dispositions).toHaveLength(230);
    expect(audit?.dispositions.every((entry) => entry.disposition !== "unresolved_search_required")).toBe(true);
    expect(audit?.dispositions.every((entry) => entry.no_fit_allowed === false)).toBe(true);
    const conditional = audit?.dispositions.filter((entry) => entry.disposition === "externally_supported_conditional_fit") ?? [];
    expect(conditional).toHaveLength(80);
    expect(conditional.every((entry) => Boolean(entry.condition) && entry.external_search_status === "recorded" && entry.external_sources?.length)).toBe(true);
    expect(conditional.flatMap((entry) => entry.external_sources ?? []).every((sourceId) => Boolean(d078GraphDataForTests().external_source_registry?.[sourceId]?.url))).toBe(true);
    expect(audit?.dispositions.filter((entry) => entry.disposition === "domain_orientation_context_not_method_item")).toHaveLength(23);
    expect(audit?.dispositions.filter((entry) => entry.method_id === "domain-item:d078-scenario-analysis")).toHaveLength(10);
  });

  it("reveals only the conditionally supported Layer 2/3 preparation for Scenario Analysis", () => {
    const graph = d078GraphDataForTests();
    const scenarioMethodId = "domain-item:d078-scenario-analysis";
    const selectedLayerItems = graph.domain_learning_layers
      .filter((layer) => layer.layer === 2 || layer.layer === 3)
      .flatMap((layer) => (layer.item_ids ?? []).filter((id) => layer.route_applicability_by_item?.[id]?.includes(scenarioMethodId)));

    expect(selectedLayerItems).toHaveLength(9);
    expect(new Set(selectedLayerItems).size).toBe(9);
    for (const id of selectedLayerItems) {
      const entry = graph.method_item_fit_audit?.dispositions.find((row) => row.item_id === id && row.method_id === scenarioMethodId);
      expect(entry?.disposition).toBe("externally_supported_conditional_fit");
      expect(entry?.condition).toBeTruthy();
    }
  });

  it("waits for a named design before revealing Layer 2/3 for a multi-method selection", () => {
    const interviewOnly = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const twoMethods = toggleD078Method(interviewOnly, "domain-item:d078-observation-ethnography");
    expect(d078ApplicableLayerItems(2, twoMethods)).toEqual([]);
    expect(d078ApplicableLayerItems(3, twoMethods)).toEqual([]);

    const namedDesign = toggleD078Combination(twoMethods, INTERVIEW_OBSERVATION);
    expect(namedDesign.combinationIds).toEqual([INTERVIEW_OBSERVATION]);
    expect(d078ApplicableLayerItems(2, namedDesign).length + d078ApplicableLayerItems(3, namedDesign).length).toBeGreaterThan(0);
  });

  it("carries the selected named design explanation and its own route into downstream", () => {
    render(<ThemeProvider><D078MethodAwareJourney domainKey="D078" programmeName="Sociology" guidanceContext={{ domainId: "D078" }} /></ThemeProvider>);
    fireEvent.press(screen.getByRole("button", { name: `Select ${d078Node(QUALITATIVE)?.label}` }));
    expect(screen.getByRole("button", { name: `Add another method to ${d078Node(QUALITATIVE)?.label}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Select ${d078Node(SURVEY)?.label}` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: `Add another method to ${d078Node(QUALITATIVE)?.label}` }));
    expect(screen.getByRole("button", { name: `Select ${d078Node(SURVEY)?.label}` })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: `Select ${d078Node(SURVEY)?.label}` }));
    fireEvent.press(screen.getByRole("button", { name: "Select Explore first, measure next" }));

    expect(screen.getByTestId("d078-selected-combined-design")).toBeTruthy();
    for (const heading of ["Why these methods fit together", "How the work proceeds", "What each method contributes", "When to use this design", "Keep in mind"]) {
      expect(screen.getByText(heading)).toBeTruthy();
    }
    expect(screen.getByText("Specialisations for what you selected")).toBeTruthy();
  });

  it("counts and reveals a selected method in the wired mobile learning-plan tray", () => {
    const priorWindow = Dimensions.get("window");
    const priorScreen = Dimensions.get("screen");
    Dimensions.set({
      window: { ...priorWindow, width: 390 },
      screen: { ...priorScreen, width: 390 },
    });
    const rendered = render(<ThemeProvider><D078MethodAwareJourney
      domainKey="D078"
      programmeName="Sociology"
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);
    try {
      fireEvent.press(screen.getByRole("button", { name: "Select Interviews" }));
      expect(screen.getByText("Your selected method")).toBeTruthy();
      expect(screen.queryByText("1 selected method/design · 0 added items")).toBeNull();
      fireEvent.press(screen.getByRole("button", { name: /pen learning plan tray/ }));
      expect(screen.getAllByText("Interviews").length).toBeGreaterThan(1);
      expect(screen.getByText("1 selected method/design · 0 added items")).toBeTruthy();
    } finally {
      rendered.unmount();
      Dimensions.set({ window: priorWindow, screen: priorScreen });
    }
  });

  it("keeps only graph-compatible methods after the first choice and waits for a named design", () => {
    const design = d078GraphDataForTests().combination_designs.find((entry) => entry.id === INTERVIEW_OBSERVATION)!;
    const firstMethodId = design.required_method_ids[0];
    const secondMethodId = design.required_method_ids[1];
    const firstMethodLabel = d078Node(firstMethodId)!.label;
    const secondMethodLabel = d078Node(secondMethodId)!.label;
    const { rerender } = render(<ThemeProvider><JourneyHarness /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: `Select ${firstMethodLabel}` }));
    expect(screen.getByRole("button", { name: `Add another method to ${firstMethodLabel}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Select ${secondMethodLabel}` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: `Add another method to ${firstMethodLabel}` }));
    expect(screen.getByRole("button", { name: `Select ${secondMethodLabel}` })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Select Spatial analysis and mapping with suitable social data" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: `Select ${secondMethodLabel}` }));
    expect(screen.queryByText("Specialisations for what you selected")).toBeNull();
    expect(screen.getByText("Combined designs that fit these choices")).toBeTruthy();

    const exactMethods = design.required_method_ids.reduce((state, methodId) => toggleD078Method(state, methodId), INITIAL_D078_SELECTION);
    rerender(<ThemeProvider><JourneyHarness key="combination" initial={exactMethods} /></ThemeProvider>);
    const designLabel = projectD078Route(exactMethods).combinations.find((combo) => combo.id === INTERVIEW_OBSERVATION)!.label;
    fireEvent.press(screen.getByRole("button", { name: `Select ${designLabel}` }));
    expect(screen.getByText("Specialisations for what you selected")).toBeTruthy();
    expect(screen.queryByRole("button", { name: `Deselect ${firstMethodLabel}` })).toBeNull();
    expect(screen.queryByRole("button", { name: `Deselect ${secondMethodLabel}` })).toBeNull();
  });

  it("groups area task-family text and preserves its meaning while defining unfamiliar terms", () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const firstProjection = projectD078Route(methodSelection);
    const graphForContext = d078GraphDataForTests();
    const domainContextChoice = [...firstProjection.domainItemIds, ...firstProjection.toolIds].flatMap((itemId) => {
      const candidateSelection = { ...methodSelection, addedItemIds: [itemId] };
      const selectedProjection = projectD078Route(candidateSelection);
      return selectedProjection.visibleAreas.flatMap((entry) => entry.selectedDomainContextFamilyIds.length > 0
        && [...new Set(entry.taskFamilyIds.flatMap((familyId) => entry.areaItemIdsByTaskFamily[familyId] ?? []))]
          .some((areaItemId) => !new Set(entry.selectedDomainContextFamilyIds.flatMap((familyId) => entry.areaItemIdsByTaskFamily[familyId] ?? [])).has(areaItemId))
        && entry.methodContributions.some((contribution) => contribution.toolIds.some((id) =>
          contribution.toolIds.some((otherId) => otherId !== id && hasExplicitAlternativeEdge(id, otherId)),
        ))
        && selectedProjection.visibleRoles.some((role) => role.areaId === entry.areaId
          && role.taskContexts.some((task) => task.selectionBasis === "selected_domain_learning")
          && role.contextualRoleItemIds.length > 0)
        ? [{ itemId, area: entry, selection: candidateSelection, projection: selectedProjection }]
        : []);
    })[0];
    expect(domainContextChoice).toBeTruthy();
    const selection = domainContextChoice!.selection;
    const area = domainContextChoice!.area;
    expect(area!.methodContributions.map((contribution) => contribution.methodId)).toEqual([INTERVIEWS]);
    const carriedDomainItemId = domainContextChoice!.itemId;
    const selectedProjection = domainContextChoice!.projection;
    const baselineArea = firstProjection.visibleAreas.find((entry) => entry.areaId === area!.areaId);
    expect(baselineArea?.selectedDomainContextFamilyIds).toEqual([]);
    expect(area!.selectedDomainContextFamilyIds.length).toBeLessThan(area!.taskFamilyIds.length);
    const graphContextAreaItems = new Set(area!.selectedDomainContextFamilyIds.flatMap((familyId) => area!.areaItemIdsByTaskFamily[familyId] ?? []));
    const allTaskFamilyAreaItems = new Set(area!.taskFamilyIds.flatMap((familyId) => area!.areaItemIdsByTaskFamily[familyId] ?? []));
    expect(graphContextAreaItems.size).toBeGreaterThan(0);
    expect([...allTaskFamilyAreaItems].some((id) => !graphContextAreaItems.has(id))).toBe(true);
    expect(selectedProjection.visibleRoles.some((role) => role.areaId === area!.areaId
      && role.taskContexts.some((task) => task.selectionBasis === "selected_domain_learning")
      && role.contextualRoleItemIds.length > 0)).toBe(true);
    const areaRoles = projectD078Route(selection).visibleRoles.filter((role) => role.areaId === area!.areaId);
    expect(areaRoles.length).toBeGreaterThan(0);

    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={area!.areaId}
      initialSelection={selection}
      roles={areaRoles.map((role) => ({ key: `D078|${role.label}`, name: role.label, areaIds: [area!.areaId] }))}
      guidanceContext={{ domainId: "D078", areaId: area!.areaId }}
    /></ThemeProvider>);
    openDetailLines();

    const areaTitle = screen.getByRole("header", { name: area!.label });
    expect(StyleSheet.flatten(areaTitle.props.style)).toMatchObject({ fontSize: 26, lineHeight: 32 });
    const backButton = screen.getByRole("button", { name: "Back to Social Sciences field" });
    expect(StyleSheet.flatten(backButton.props.style)).toMatchObject({ alignSelf: "flex-start" });
    const routeContextButton = screen.getByRole("button", { name: `Show what carries into ${area!.label}` });
    expect(StyleSheet.flatten(routeContextButton.props.style)).toMatchObject({ alignSelf: "flex-start" });
    expect(screen.getByRole("header", { name: "Carried forward from Social Sciences" })).toBeTruthy();
    expect(screen.getByText("Field items you selected that connect to this specialisation")).toBeTruthy();
    expect(screen.getAllByText(new RegExp(d078Node(carriedDomainItemId!)!.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).length).toBeGreaterThan(0);
    const sectionHeading = screen.getByRole("header", { name: "Choose a kind of work to explore" });
    expect(StyleSheet.flatten(sectionHeading.props.style)).toMatchObject({ fontSize: 16, lineHeight: 22 });
    const sequenceHeading = screen.getByText("Jobs in this specialisation for your selected methods");
    expect(StyleSheet.flatten(sequenceHeading.props.style)).toMatchObject({ fontSize: 20, lineHeight: 26 });
    expect(area!.selectedDomainContextFamilyIds.length).toBeGreaterThan(0);
    for (const id of graphContextAreaItems) {
      const label = d078Node(id)?.label;
      if (label) expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
    }
    for (const id of allTaskFamilyAreaItems) {
      if (graphContextAreaItems.has(id)) continue;
      const label = d078Node(id)?.label;
      if (label) {
        const unexpectedSelectableButton = screen.queryByRole("button", { name: `Add ${label} to your learning` });
        if (unexpectedSelectableButton) throw new Error(`Unexpectedly selectable outside the selected work context: ${id} (${label})`);
        expect(screen.queryByText(`• ${label}`)).toBeNull();
      }
    }
    for (const taskFamilyId of area!.selectedDomainContextFamilyIds) {
      const label = d078Node(taskFamilyId)?.label;
      if (label) {
        const taskFamily = screen.getByText(label);
        expect(StyleSheet.flatten(taskFamily.props.style).fontSize).toBeGreaterThanOrEqual(16);
        expect(StyleSheet.flatten(taskFamily.props.style).lineHeight).toBeGreaterThanOrEqual(24);
      }
    }
    const areaGraph = d078GraphDataForTests();
    // A family already inherited from selected domain/area learning is shown as
    // "Already in your route" and cannot be selected again, so the explicit work
    // focus must be a different family whose linked area learning appears once chosen.
    const inheritedFamilyIds = new Set([...area!.selectedDomainContextFamilyIds, ...area!.selectedAreaContextFamilyIds]);
    const linkedItemsAfterFocus = (familyId: string) => {
      const focused = projectD078Route(toggleD078TaskFamily(selection, area!.areaId, familyId));
      return areaGraph.typed_relationship_edges
        .filter((edge) => edge.sourceId === familyId && edge.relationship === "task_has_area_learning_item" && edge.status === "resolved_ready_for_use")
        .map((edge) => edge.targetId)
        .filter((id) => focused.areaItemIdsByArea[area!.areaId]?.includes(id) && !isToolItemNode(d078Node(id)));
    };
    const focusedFamilyId = area!.taskFamilyIds.find((familyId) =>
      !inheritedFamilyIds.has(familyId) && linkedItemsAfterFocus(familyId).length > 0);
    expect(focusedFamilyId).toBeTruthy();
    const focusedFamilyLabel = d078Node(focusedFamilyId!)!.label;
    const selectedFamilyPreparation = d078Node(focusedFamilyId!)?.task_preparation_context as { learning_to_review?: string[] } | undefined;
    if (selectedFamilyPreparation?.learning_to_review?.length) {
      expect(screen.queryByText("Learning to review for this work")).toBeNull();
    }
    // With inherited work context, other contexts stay collapsed until requested.
    expect(screen.queryByRole("button", { name: `Select work focus: ${focusedFamilyLabel}` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Show other work contexts" }));
    fireEvent.press(screen.getByRole("button", { name: `Select work focus: ${focusedFamilyLabel}` }));
    expect(announce).toHaveBeenCalledWith(`Work focus updated to ${focusedFamilyLabel}. Showing linked learning and task context.`);
    expect(screen.getByRole("button", { name: `Remove work focus: ${focusedFamilyLabel}` })).toBeTruthy();
    expect(screen.getByText("Selected work focus")).toBeTruthy();
    if (selectedFamilyPreparation?.learning_to_review?.length) {
      expect(screen.getByText("Learning to review for this work")).toBeTruthy();
    }
    // Once the learner has revealed the other contexts they stay available;
    // contexts already inherited from selected learning are shown as already in the route.
    area!.taskFamilyIds.filter((id) => id !== focusedFamilyId).forEach((id) => {
      const label = d078Node(id)?.label;
      if (!label) return;
      if (inheritedFamilyIds.has(id)) {
        expect(screen.queryByRole("button", { name: `Select work focus: ${label}` })).toBeNull();
      } else {
        expect(screen.getByRole("button", { name: `Select work focus: ${label}` })).toBeTruthy();
      }
    });
    const focusedContributionToolIds = new Set(area!.methodContributions
      .filter((contribution) => contribution.taskFamilyIds.length === 0 || contribution.taskFamilyIds.includes(focusedFamilyId!))
      .flatMap((contribution) => contribution.toolIds));
    const toolsOutsideSelectedWorkFocus = [...new Set(area!.methodContributions
      .filter((contribution) => contribution.taskFamilyIds.length > 0 && !contribution.taskFamilyIds.includes(focusedFamilyId!))
      .flatMap((contribution) => contribution.toolIds))]
      .filter((id) => !focusedContributionToolIds.has(id));
    toolsOutsideSelectedWorkFocus.forEach((id) => {
      const label = d078Node(id)?.label;
      if (label) expect(screen.queryByRole("button", { name: `Add ${label} to your learning` })).toBeNull();
    });
    const familyLinkedIds = linkedItemsAfterFocus(focusedFamilyId!);
    expect(familyLinkedIds.length).toBeGreaterThan(0);
    familyLinkedIds.forEach((id) => {
      const label = d078Node(id)?.label;
      if (label) expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
    });
    fireEvent.press(screen.getByRole("button", { name: `Remove work focus: ${focusedFamilyLabel}` }));
    expect(screen.queryByText("Selected work focus")).toBeNull();
    // Removing the focus returns to the inherited context with the others collapsed.
    fireEvent.press(screen.getByRole("button", { name: "Show other work contexts" }));
    expect(screen.getByRole("button", { name: `Select work focus: ${focusedFamilyLabel}` })).toBeTruthy();
    const domainContextToolIds = new Set(area!.selectedDomainContextFamilyIds.flatMap((familyId) =>
      area!.areaItemIdsByTaskFamily[familyId] ?? [],
    ));
    const methodToolIds = [...new Set(area!.methodContributions.flatMap((contribution) => contribution.toolIds))];
    methodToolIds.forEach((id) => {
      const label = d078Node(id)?.label;
      if (!label) return;
      if (domainContextToolIds.has(id)) {
        expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
      } else {
        expect(screen.queryByRole("button", { name: `Add ${label} to your learning` })).toBeNull();
      }
    });
    const openRoleButtons = screen.getAllByRole("button", { name: /^Select job/ });
    expect(openRoleButtons.length).toBe(areaRoles.length);
    openRoleButtons.forEach((button) => expect(StyleSheet.flatten(button.props.style)).toMatchObject({ width: "100%" }));
  });

  it("uses the handoff type scale for item titles, summaries and expanded explanations", () => {
    const node = d078Node(INTERVIEWS)!;
    const meaning = String(node.meaning ?? node.plain_language_meaning ?? node.meaning_in_domain).replace(/D078/g, "this field");
    render(<ThemeProvider><ItemCard id={INTERVIEWS} selection={INITIAL_D078_SELECTION} contextLevel="domain" stepIndex={1} /></ThemeProvider>);

    const title = screen.getByRole("header", { name: node.label });
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ fontSize: 16, lineHeight: 22 });
    const summary = screen.getByText(meaning);
    expect(StyleSheet.flatten(summary.props.style)).toMatchObject({ fontSize: 14, lineHeight: 20 });
    expect(summary.props.numberOfLines).toBe(2);
    expect(StyleSheet.flatten(screen.getByText("Step 1 of 3").props.style)).toMatchObject({ fontSize: 13, lineHeight: 18 });
    let card = title.parent;
    while (card && !(card.type === View && StyleSheet.flatten(card.props.style).padding === 12)) card = card.parent;
    expect(card).toBeTruthy();
    expect(StyleSheet.flatten(card!.props.style)).toMatchObject({ padding: 12, gap: 6 });

    fireEvent.press(screen.getByRole("button", { name: new RegExp(`^See more about ${node.label}`) }));
    const explanations = screen.getAllByText(meaning);
    expect(explanations).toHaveLength(1);
    expect(StyleSheet.flatten(explanations[0].props.style)).toMatchObject({ fontSize: 16, lineHeight: 24 });
    expect(StyleSheet.flatten(screen.getByText("What it is").props.style)).toMatchObject({ fontSize: 16, lineHeight: 22 });
    let expandedSections = screen.getByText("What it is").parent;
    while (expandedSections && !(expandedSections.type === View
      && StyleSheet.flatten(expandedSections.props.style).paddingTop === 6
      && StyleSheet.flatten(expandedSections.props.style).gap === 8)) {
      expandedSections = expandedSections.parent;
    }
    expect(expandedSections).toBeTruthy();
    expect(StyleSheet.flatten(expandedSections!.props.style).gap).toBe(8);
  });

  it("explains how an optional statistics technique builds on programme preparation without claiming the exact test was taught", () => {
    const node = d078Node(CHI_SQUARE)!;
    render(<ThemeProvider><ItemCard id={CHI_SQUARE} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);
    fireEvent.press(screen.getByRole("button", { name: /^See more about Chi-square tests/ }));

    expect(screen.getByText("How this relates to the Sociology curriculum")).toBeTruthy();
    expect(screen.getByText(/introduces research .* statistics and expects you to apply appropriate analysis/i)).toBeTruthy();
    expect(screen.getByText(/published curriculum record available here confirms the broader statistics foundation, not coverage or mastery of this exact procedure/i)).toBeTruthy();
    expect(screen.getByText("SSC 401 · Research Method II")).toBeTruthy();
    expect(screen.getByText("SOC 301 · Methods of Social Research and Statistics")).toBeTruthy();
    expect(node.programme_learning_context).toBeDefined();
  });

  it("shows non-tool area alternatives and boundaries in the item detail", () => {
    const itemId = "area_enrichment_item:d078-a04-competency-audit-ai-qualitative-coding";
    const note = d078Node(itemId)!.valid_alternatives as string[];
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, "D078:sociology-social-anthropology");
    render(<ThemeProvider><ItemCard id={itemId} selection={selection} contextLevel="subgroup" /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about Audit AI suggestions against qualitative source material/ }));
    expect(screen.getByText("Other approaches and boundaries")).toBeTruthy();
    expect(screen.getByText(/These notes may describe another skill, method, tool or way to handle the task/)).toBeTruthy();
    for (const line of note) {
      const firstPhrase = line.split(" (")[0];
      const escapedPhrase = firstPhrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      expect(screen.getByText(new RegExp(`^${escapedPhrase}`, "i"))).toBeTruthy();
    }
  });

  it("shows non-tool role alternatives without turning them into tool comparisons", () => {
    const itemId = "role-item:110:conduct-qualitative-research-essential";
    const node = d078Node(itemId)!;
    const note = (node.valid_alternatives as string[])[0];
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, "D078:sociology-social-anthropology");
    render(<ThemeProvider><ItemCard id={itemId} selection={selection} contextLevel="role" roleItem /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about conduct qualitative research/ }));
    expect(screen.getByText("Other approaches and boundaries")).toBeTruthy();
    expect(screen.getByText(/Documentary analysis.*question-dependent alternatives\/complements\./i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Compare .* with/ })).toBeNull();
  });

  it("omits the learning-resource section when no approved item resource exists", () => {
    const itemId = "domain-item:d078-nvivo-tool";
    const { unmount } = render(<ThemeProvider><ItemCard id={itemId} selection={INITIAL_D078_SELECTION} contextLevel="domain" /></ThemeProvider>);
    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    expect(screen.queryByText("Learning resources for this item")).toBeNull();
    expect(screen.queryByText("A learning link has not been verified yet.")).toBeNull();
    unmount();

    const itemLabel = d078Node(itemId)!.label;
    const resource: CareerLearningResource = {
      id: "nvivo-learning-resource",
      ownershipScope: "domain",
      reviewStatus: "approved_guidance_v1",
      resourceType: "tool_learning",
      targetName: itemLabel,
      provider: "NVivo",
      region: "global",
      accessType: "free",
      url: "https://example.org/nvivo-guide",
    };
    const secondResource: CareerLearningResource = {
      ...resource,
      id: "nvivo-methods-reference",
      provider: "Open Social Science",
      url: "https://example.org/nvivo-methods",
    };
    render(<ThemeProvider><ItemCard id={itemId} selection={INITIAL_D078_SELECTION} contextLevel="domain" resources={[resource, secondResource]} /></ThemeProvider>);
    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    expect(screen.getByText("Learning resources for this item")).toBeTruthy();
    expect(screen.getAllByText(itemLabel).length).toBeGreaterThan(1);
    expect(screen.getByRole("button", { name: new RegExp(`${itemLabel}\\. NVivo\\. Free to access\\. Open\\.`) })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(`${itemLabel}\\. Open Social Science\\. Free to access\\. Open\\.`) })).toBeTruthy();
  });

  it("renders the graph-backed complementary relation without mislabelling it as an alternative", () => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, "D078:sociology-social-anthropology");
    render(<ThemeProvider><ItemCard
      id="domain-item:d078-nvivo-tool"
      selection={selection}
      contextLevel="subgroup"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    expect(screen.getByText("How this connects")).toBeTruthy();
    expect(screen.getAllByText("Tool for this method").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Compare NVivo.*Thematic\/framework analysis/ })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "See Interviews" }));
    expect(screen.getByText("Connected option")).toBeTruthy();
    expect(screen.getByText("An interview is a planned conversation for learning how someone understands or experiences an issue. It can add depth, but does not automatically measure how common an experience is.")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Back to NVivo for organizing and coding substantial qualitative material" }));
    expect(screen.queryByText("Connected option")).toBeNull();
  });

  it("compares the Psychology-area NVivo and Taguette choices from their area cards", () => {
    const psychologyAreaId = "D078:psychology-social-behaviour";
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, psychologyAreaId);
    // The area's tool options are offered through a work focus; choose the one
    // that brings both NVivo and Taguette into the route.
    const toolFocusFamilyId = (projectD078Route(selection).taskFamilyIdsByArea[psychologyAreaId] ?? []).find((familyId) => {
      const tools = projectD078Route(toggleD078TaskFamily(selection, psychologyAreaId, familyId)).toolIdsByArea[psychologyAreaId] ?? [];
      return tools.includes("area_tool_option:d078-a04-tool-nvivo") && tools.includes("area_tool_option:d078-a04-tool-taguette");
    });
    expect(toolFocusFamilyId).toBeTruthy();
    selection = toggleD078TaskFamily(selection, psychologyAreaId, toolFocusFamilyId!);
    const onToggle = jest.fn();
    render(<ThemeProvider><ItemCard
      id="area_tool_option:d078-a04-tool-nvivo"
      selection={selection}
      onToggle={onToggle}
      contextLevel="subgroup"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    fireEvent.press(screen.getByRole("button", { name: "Compare NVivo with Taguette" }));
    expect(screen.getAllByText(/Taguette is a focused document-coding tool: it lets a learner highlight passages in text documents/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/NVivo is commercial qualitative-analysis software for organizing sources, coding selected passages/).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("button", { name: "Use Taguette" }));
    expect(onToggle).toHaveBeenCalledWith("area_tool_option:d078-a04-tool-taguette");
  });

  it.each([
    ["D078:sociology-social-anthropology", "Sociology and Social Anthropology"],
    ["D078:social-research-evaluation", "Social Research and Evaluation"],
  ])("compares canonical NVivo and Taguette choices only through the %s area route", (areaId) => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, areaId);
    const onToggle = jest.fn();
    render(<ThemeProvider><ItemCard
      id="domain-item:d078-nvivo-tool"
      selection={selection}
      onToggle={onToggle}
      contextLevel="subgroup"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    fireEvent.press(screen.getByRole("button", { name: /^Compare NVivo .* with Taguette/ }));
    expect(screen.getAllByText(/Taguette lets a learner highlight passages in documents, attach codes and retrieve coded excerpts/).length).toBeGreaterThan(0);
    fireEvent.press(screen.getByRole("button", { name: /^Use Taguette/ }));
    expect(onToggle).toHaveBeenCalledWith("domain-item:d078-qualitative-coding-tool");
  });

  it("opens the actual projected relationship target card and returns to the source card", () => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    selection = selectD078Area(selection, "D078:sociology-social-anthropology");
    render(<ThemeProvider><D078RelationshipNavigationProvider>
      <ItemCard id="domain-item:d078-nvivo-tool" selection={selection} contextLevel="subgroup" />
      <ItemCard id={INTERVIEWS} selection={selection} contextLevel="subgroup" />
    </D078RelationshipNavigationProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    fireEvent.press(screen.getByRole("button", { name: "See Interviews" }));

    expect(screen.getByRole("button", { name: /^Hide details for Interviews/ })).toBeTruthy();
    expect(screen.queryByText("Connected option")).toBeNull();
    expect(screen.getByRole("button", { name: "Back to NVivo for organizing and coding substantial qualitative material" })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Back to NVivo for organizing and coding substantial qualitative material" }));
    expect(screen.queryByRole("button", { name: "Back to NVivo for organizing and coding substantial qualitative material" })).toBeNull();
    expect(screen.getByText("How this connects")).toBeTruthy();
  });

  it("positions a relationship target twenty pixels below the detail viewport top", () => {
    expect(d078RelationshipScrollOffset(300, 540, 100)).toBe(720);
    expect(d078RelationshipScrollOffset(10, 15, 100)).toBe(0);
  });

  it("does not expose a connected area item as available while still at the field stop", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-document-analysis");
    render(<ThemeProvider><ItemCard
      id="domain-item:d078-nvivo-tool"
      selection={selection}
      onToggle={jest.fn()}
      contextLevel="domain"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /^See more about NVivo/ }));
    expect(screen.getByText("That item is hidden until you select a method that uses it.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Compare NVivo with/ })).toBeNull();
  });

  it("returns to the picker when the open role loses its last supporting method and Undo restores that role", () => {
    let selection = focusAreaFamily(
      toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS),
      "D078:sociology-social-anthropology",
    );
    const role = projectD078Route(selection).visibleRoles.find((entry) => entry.areaId === selection.areaId);
    expect(role).toBeTruthy();
    const roleSelection = selectD078Role(selection, role!.roleId);
    const afterRemoval = toggleD078Method(roleSelection, INTERVIEWS);
    expect(d078RoleStillVisible(afterRemoval, role!.roleId, role!.areaId)).toBe(false);
    expect(d078PickerSelection(afterRemoval)).toMatchObject({ areaId: undefined, roleId: undefined });
    expect(projectD078Route(roleSelection).visibleRoles.some((entry) => entry.roleId === role!.roleId && entry.areaId === role!.areaId)).toBe(true);
  });

  it("does not resolve or open a D078 role until its selected area is explicit", () => {
    const route = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    let selection = route.selection;
    const role = route.role;
    expect(role).toBeTruthy();
    expect(resolveD078RoleRouteId(selection, undefined, role!.roleId, role!.label)).toBeUndefined();
    expect(resolveD078RoleRouteId(selection, role!.areaId, role!.roleId, role!.label)).toBe(role!.roleId);

    selection = selectD078Area(selection, role!.areaId);
    selection = selectD078Role(selection, role!.roleId);
    expect(resolveD078RoleRouteId(selection, "D078:unselected-area", role!.roleId, role!.label)).toBeUndefined();
  });

  it("finds a role in the catalogue by its key, and by its name only when it has none", () => {
    const reworded = { key: "D078|media scientist", name: "Media Researcher" };
    expect(d078CatalogueRole([{ key: "D078|economist", name: "media scientist" }, reworded], "media scientist")).toBe(reworded);
    expect(d078CatalogueRole([reworded], "media researcher")).toBeUndefined();
    const unkeyed = { key: "", name: "Media Scientist" };
    expect(d078CatalogueRole([unkeyed], "media scientist")).toBe(unkeyed);
  });

  it("opens a role from its area page when the catalogue words its name differently", () => {
    const { selection, role } = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    render(<ThemeProvider><D078AreaRoute
      domainKey="D078"
      areaId={role!.areaId}
      initialSelection={selection}
      roles={[{ key: `D078|${role!.label}`, name: "A reworded role name", areaIds: [role!.areaId] }]}
      guidanceContext={{ domainId: "D078", areaId: role!.areaId }}
    /></ThemeProvider>);
    expect(screen.getByRole("button", { name: new RegExp(`^Select job ${role!.label}$`, "i") })).toBeTruthy();
  });

  it("says when to use an item once, whatever the recorded condition starts with", () => {
    const conditions = Object.values(d078GraphDataForTests().nodes_by_id)
      .map((node) => (node.requirement_scope as { condition?: unknown } | undefined)?.condition)
      .filter((value): value is string => typeof value === "string" && Boolean(value));
    expect(conditions.length).toBeGreaterThan(100);
    for (const condition of conditions) {
      for (const label of [laneLabel("conditional", condition), laneLabel("needed", condition, false)]) {
        expect(label).not.toMatch(/when: (?:use|choose|optional|useful|required|when|only)\b/i);
      }
    }
    expect(laneLabel("conditional", "Show only when the task needs a map.")).toBe("Use this only when the task needs a map.");
    expect(laneLabel("conditional", "The task needs a map.")).toBe("Use when: The task needs a map.");
  });

  it("renders the safe fallback instead of a role page when a role URL has no selected area", () => {
    const route = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    const role = route.role;
    expect(role).toBeTruthy();
    const selection = { ...route.selection, areaId: undefined, roleId: undefined };

    render(<ThemeProvider><D078RoleRoute
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);

    expect(screen.getByText("This job is not in your selected route")).toBeTruthy();
    expect(screen.getByText("Jobs appear after you choose a method, open one of its specialisations, and choose a type of work with a reviewed connection to the job.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to Social Sciences field" })).toBeTruthy();
    expect(screen.queryByText(new RegExp(`^${role!.label}$`, "i"))).toBeNull();
  });

  it("renders a role only when the explicit selected area contains that role", () => {
    let selection = focusAreaFamily(
      toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS),
      "D078:sociology-social-anthropology",
    );
    const role = projectD078Route(selection).visibleRoles.find((entry) => entry.areaId === selection.areaId);
    expect(role).toBeTruthy();
    const roleRouteProjection = projectD078Route(selection);
    const carriedDomainItemId = roleRouteProjection.domainItemIdsByArea[role!.areaId]?.find((id) => d078Node(id));
    const carriedAreaItemId = roleRouteProjection.areaItemIdsByArea[role!.areaId]?.find((id) => d078Node(id));
    expect(carriedDomainItemId).toBeTruthy();
    expect(carriedAreaItemId).toBeTruthy();
    selection = { ...selection, addedItemIds: [...new Set([...selection.addedItemIds, carriedDomainItemId!, carriedAreaItemId!])] };

    render(<ThemeProvider><D078RoleRoute
      areaId="D078:economics-applied-analysis"
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);

    expect(screen.getByText("This job is not in your selected route")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to specialisation" })).toBeTruthy();
    expect(screen.queryByText(new RegExp(`^${role!.label}$`, "i"))).toBeNull();

    const focusedProjection = projectD078Route(selection);
    expect(focusedProjection.visibleRoles.some((entry) => entry.roleId === role!.roleId && entry.areaId === role!.areaId)).toBe(true);
    const graph = d078GraphDataForTests();
    const taskFamilyId = focusedProjection.visibleRoles
      .find((entry) => entry.roleId === role!.roleId && entry.areaId === role!.areaId)?.taskContexts[0]?.familyId;
    expect(taskFamilyId).toBeTruthy();
    const focusedAreaItemId = focusedProjection.areaItemIdsByArea[role!.areaId]?.find((id) => d078Node(id));
    expect(focusedAreaItemId).toBeTruthy();
    selection = { ...selection, addedItemIds: [...new Set([...selection.addedItemIds, carriedDomainItemId!, focusedAreaItemId!])] };
    selection = selectD078Role(selection, role!.roleId);
    const { unmount } = render(<ThemeProvider><D078RoleRoute
      areaId={role!.areaId}
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: role!.areaId }}
    /></ThemeProvider>);
    const roleTitle = screen.getByRole("header", { name: new RegExp(`^${role!.label}$`, "i") });
    expect(StyleSheet.flatten(roleTitle.props.style)).toMatchObject({ fontSize: 26, lineHeight: 32 });
    expect(screen.getAllByText(/all aspects of life pertaining to humans/i).length).toBeGreaterThan(0);
    const roleAreaLabel = projectD078Route(selection).visibleAreas.find((area) => area.areaId === role!.areaId)?.label ?? "area";
    const roleBackButton = screen.getByRole("button", { name: `Back to ${roleAreaLabel}` });
    expect(StyleSheet.flatten(roleBackButton.props.style)).toMatchObject({ alignSelf: "flex-start" });
    expect(screen.getByRole("button", { name: "Back to Social Sciences field" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Show what carries into/ })).toBeNull();
    openDetailLines();
    expect(screen.getByText("Work examples for this job")).toBeTruthy();
    expect(screen.getByText("Selected field learning linked to this specialisation")).toBeTruthy();
    expect(screen.getByText("Selected learning from this specialisation")).toBeTruthy();
    expect(screen.getAllByText(d078Node(carriedDomainItemId!)!.label).length).toBeGreaterThan(0);
    expect(screen.getAllByText(d078Node(focusedAreaItemId!)!.label).length).toBeGreaterThan(0);
    const selectedFamily = d078Node(taskFamilyId!);
    expect(selectedFamily).toBeTruthy();
    expect(screen.getAllByText(selectedFamily!.label).length).toBeGreaterThan(0);
    expect(screen.getByText(/Each example below shows the job learning and tools linked to that work\./)).toBeTruthy();
    const linkedRoleTask = graph.typed_relationship_edges
      .filter((edge) => edge.sourceId === taskFamilyId && edge.relationship === "area_task_family_supports_role_task" && edge.status === "resolved_ready_for_use")
      .map((edge) => graph.nodes_by_id[edge.targetId])
      .find((task) => task?.kind === "role_task_family" && task.role_id === role!.roleId
        && Array.isArray(task.area_ids) && task.area_ids.includes(role!.areaId));
    expect(linkedRoleTask).toBeTruthy();
    expect(screen.getAllByText(linkedRoleTask!.label).length).toBeGreaterThan(0);
    const roleContext = screen.getByText(/this job is connected to the work examples below through your selected method or design\./);
    expect(StyleSheet.flatten(roleContext.props.style)).toMatchObject({ fontSize: 16, lineHeight: 24 });
    const roleTaskIds = new Set(projectD078Route(selection).visibleRoles
      .find((entry) => entry.roleId === role!.roleId && entry.areaId === role!.areaId)?.taskContexts.map((context) => context.taskId) ?? []);
    const roleTools = d078GraphDataForTests().role_tool_routes.filter((route) =>
      route.role_id === role!.roleId && route.area_ids.includes(role!.areaId as string) && roleTaskIds.has(route.task_node_id as string),
    );
    expect(roleTools.length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Optional tools for this task/).length).toBeGreaterThan(0);
    const visibleRoleTool = roleTools.find((route) => route.name === "Zotero") ?? roleTools[0];
    expect(screen.getByText(d078Node(visibleRoleTool.tool_node_id)!.label)).toBeTruthy();
    expect(screen.getByText(visibleRoleTool.contextual_use)).toBeTruthy();
    const roleToolLabel = d078Node(visibleRoleTool.tool_node_id)!.label;
    fireEvent.press(screen.getByRole("button", { name: `Add ${roleToolLabel} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${roleToolLabel} from your learning` })).toBeTruthy();
    const otherRoleTools = roleTools.filter((route) => route.tool_node_id !== visibleRoleTool.tool_node_id);
    otherRoleTools.forEach((route) => {
      const label = d078Node(route.tool_node_id)?.label;
      if (!label) return;
      if (hasProgressiveEdge(visibleRoleTool.tool_node_id, route.tool_node_id) && !hasExplicitAlternativeEdge(visibleRoleTool.tool_node_id, route.tool_node_id)) expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
      else expect(screen.queryByRole("button", { name: `Add ${label} to your learning` })).toBeNull();
    });
    fireEvent.press(screen.getByRole("button", { name: `Remove ${roleToolLabel} from your learning` }));
    otherRoleTools.forEach((route) => {
      const label = d078Node(route.tool_node_id)?.label;
      if (label) expect(screen.getByRole("button", { name: `Add ${label} to your learning` })).toBeTruthy();
    });
    const roleTaskLabel = d078Node(visibleRoleTool.task_node_id as string)?.label;
    if (roleTaskLabel) expect(screen.getAllByText(roleTaskLabel).length).toBeGreaterThan(0);
    expect(screen.queryByText("This job is not in your selected route")).toBeNull();
    unmount();
  });

  it("renders role and role-task resources from their role-owned bundles", () => {
    const route = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    let selection = route.selection;
    const role = route.role;
    expect(role).toBeTruthy();
    selection = selectD078Area(selection, role!.areaId);
    selection = selectD078Role(selection, role!.roleId);
    const roleResources = (d078Node(role!.roleId)?.resources ?? []) as CareerLearningResource[];
    const taskResources = (d078Node(role!.taskContexts[0]?.taskId ?? "")?.resources ?? []) as CareerLearningResource[];
    expect(roleResources.some((resource) => resource.resourceType === "role_reference")).toBe(true);
    expect(taskResources.some((resource) => resource.ownershipScope === "role")).toBe(true);

    render(<ThemeProvider><D078RoleRoute
      areaId={role!.areaId}
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      roleResources={roleResources}
      guidanceContext={{ domainId: "D078", areaId: role!.areaId }}
    /></ThemeProvider>);
    openDetailLines();

    expect(screen.getByText("Learning resources for this job")).toBeTruthy();
    expect(screen.getByText("Learning resources for this job task")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /Save/ }).length).toBeGreaterThan(0);
  });

  it("shows typed resources and save controls on an expanded role-item card", () => {
    const itemId = "role-item:104:genealogy-essential";
    const item = d078Node(itemId);
    const resources = (item?.resources ?? []) as CareerLearningResource[];
    expect(resources.length).toBeGreaterThanOrEqual(3);

    render(<ThemeProvider><ItemCard
      id={itemId}
      selection={{
        ...INITIAL_D078_SELECTION,
        areaId: "D078:sociology-social-anthropology",
        roleId: "role:D078:12:genealogist",
      }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "See more about genealogy" }));
    expect(screen.getByText("Learning resources for this item")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See all 5 resources" }));
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Web pages").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save National Archives of Nigeria/ }).length).toBeGreaterThan(0);
  });

  it("shows the complete environmental-economics resource bundle with type labels and save controls", () => {
    const itemId = "role-item:24:environmental-economics-optional";
    const item = d078Node(itemId);
    const resources = (item?.resources ?? []) as CareerLearningResource[];
    expect(resources).toHaveLength(8);
    expect(resources.map((resource) => resource.sequenceOrder)).toEqual([10, 20, 30, 40, 50, 60, 70, 80]);

    render(<ThemeProvider><ItemCard
      id={itemId}
      selection={{
        ...INITIAL_D078_SELECTION,
        areaId: "D078:sociology-social-anthropology",
        roleId: "role:D078:24:economic-adviser",
      }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "See more about environmental economics" }));
    fireEvent.press(screen.getByRole("button", { name: "See all 8 resources" }));
    expect(screen.getAllByText("Books").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Courses").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Software").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save OpenStax Principles of Microeconomics/ }).length).toBeGreaterThan(0);
  });

  it("shows the complete cartography resource bundle with type labels and save controls", () => {
    const itemId = "role-item:78:cartography-optional";
    const item = d078Node(itemId);
    const resources = (item?.resources ?? []) as CareerLearningResource[];
    expect(resources).toHaveLength(10);
    expect(resources.map((resource) => resource.sequenceOrder)).toEqual([10, 30, 40, 50, 55, 60, 70, 80, 90, 100]);

    render(<ThemeProvider><ItemCard
      id={itemId}
      selection={{
        ...INITIAL_D078_SELECTION,
        areaId: "D078:human-geography-population",
        roleId: "role:D078:22:geographer",
      }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "See more about cartography" }));
    fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
    expect(screen.getAllByText("Books").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Courses").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Software").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Datasets").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Tutorials").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save QGIS Desktop/ }).length).toBeGreaterThan(0);
  });

  it("shows the legal-research bundles with ordered media labels and My World save controls", () => {
    const criminologistId = "role-item:155:legal-research-optional";
    const sociologistId = "role-item:156:legal-studies-optional";
    const criminologistResources = (d078Node(criminologistId)?.resources ?? []) as CareerLearningResource[];
    const sociologistResources = (d078Node(sociologistId)?.resources ?? []) as CareerLearningResource[];
    const expectedOrders = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

    expect(criminologistResources).toHaveLength(10);
    expect(sociologistResources).toHaveLength(10);
    expect(criminologistResources.map((resource) => resource.sequenceOrder)).toEqual(expectedOrders);
    expect(sociologistResources.map((resource) => resource.sequenceOrder)).toEqual(expectedOrders);
    expect(new Set(sociologistResources.map((resource) => resource.mediaType))).toEqual(
      new Set(["book", "document", "video", "webpage"]),
    );

    render(<ThemeProvider><ItemCard
      id={sociologistId}
      selection={{
        ...INITIAL_D078_SELECTION,
        areaId: "D078:sociology-social-anthropology",
        roleId: "role:D078:3:sociologist",
      }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /See more about legal studies/i }));
    expect(screen.getByText("Learning resources for this item")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
    expect(screen.getAllByText("Books").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Videos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Web pages").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save JIL111 Legal Methods I/ }).length).toBeGreaterThan(0);
  });

  it("renders all political and international role-item bundles with direct links and My World saves", async () => {
    const targetIds = [
      "role-item:118:european-political-studies-optional",
      "role-item:89:european-political-studies-optional",
      "role-item:25:european-integration-optional",
      "role-item:126:foreign-affairs-optional",
      "role-item:148:international-security-studies-optional",
      "role-item:87:political-campaigning-optional",
    ];
    const getSavedItems = jest.spyOn(careerData, "getSavedItems").mockResolvedValue(real([]));

    for (const itemId of targetIds) {
      const item = d078Node(itemId)!;
      const resources = (item.resources ?? []) as CareerLearningResource[];
      expect(resources).toHaveLength(10);
      expect(resources.map((resource) => resource.sequenceOrder)).toEqual(
        [...resources].map((resource) => resource.sequenceOrder).sort((left, right) => left! - right!),
      );

      const rendered = render(<ThemeProvider><ItemCard
        id={itemId}
        selection={{
          ...INITIAL_D078_SELECTION,
          areaId: "D078:politics-governance-public-policy",
          roleId: "role:D078:10:political-scientist",
        }}
        roleItem
        resources={[]}
        contextLevel="role"
      /></ThemeProvider>);

      fireEvent.press(screen.getByRole("button", { name: /See more about/i }));
      fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
      expect(screen.getAllByRole("button", { name: /^Open$/i }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole("button", { name: /^Save/i }).length).toBeGreaterThan(0);
      for (const mediaType of new Set(resources.map((resource) => learningResourceMediaLabel(resource)))) {
        expect(screen.getAllByText(mediaType).length).toBeGreaterThan(0);
      }
      rendered.unmount();
    }

    const selectedItem = d078Node("role-item:87:political-campaigning-optional")!;
    const selectedResource = (selectedItem.resources as CareerLearningResource[])[0];
    const saveItem = jest.spyOn(careerData, "saveItem").mockResolvedValue(real({
      id: "saved-political-campaign-resource",
      entityType: "resource",
      entityId: selectedResource.url,
      label: selectedResource.targetName,
      createdAt: "2026-12-14T00:00:00.000Z",
    }));
    const rendered = render(<ThemeProvider><ItemCard
      id="role-item:87:political-campaigning-optional"
      selection={{
        ...INITIAL_D078_SELECTION,
        areaId: "D078:politics-governance-public-policy",
        roleId: "role:D078:10:political-scientist",
      }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /See more about/i }));
    fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
    fireEvent.press(screen.getAllByRole("button", { name: /^Save/i })[0]);
    await waitFor(() => expect(saveItem).toHaveBeenCalledWith(
      "resource",
      expect.any(String),
      expect.any(String),
    ));
    expect(screen.getByText("Saved to My World")).toBeTruthy();

    rendered.unmount();
    getSavedItems.mockRestore();
    saveItem.mockRestore();
  });

  it("renders science and human-sciences bundles with ordered types and saves to My World", async () => {
    const targetRoles = [
      ["role-item:102:genomics-essential", "role:D078:12:genealogist"],
      ["role-item:132:genomics-essential", "role:D078:12:genealogist"],
      ["role-item:111:interpret-pedigree-charts-essential", "role:D078:12:genealogist"],
      ["role-item:152:interpret-pedigree-charts-essential", "role:D078:12:genealogist"],
      ["role-item:117:ethics-optional", "role:D078:15:thanatology-researcher"],
      ["role-item:121:experimental-psychology-optional", "role:D078:9:behavioural-scientist"],
      ["role-item:128:forensic-psychiatry-essential", "role:D078:1:criminologist"],
      ["role-item:83:conduct-psychological-research-optional", "role:D078:15:thanatology-researcher"],
      ["role-item:34:osteology-optional", "role:D078:6:archaeologist"],
      ["role-item:135:geological-time-scale-optional", "role:D078:6:archaeologist"],
      ["role-item:86:conservation-techniques-optional", "role:D078:6:archaeologist"],
      ["role-item:136:geology-optional", "role:D078:22:geographer"],
      ["role-item:62:applied-zoology-optional", "role:D078:9:behavioural-scientist"],
      ["role-item:70:biology-essential", "role:D078:9:behavioural-scientist"],
      ["role-item:71:biology-optional", "role:D078:15:thanatology-researcher"],
    ] as const;
    const getSavedItems = jest.spyOn(careerData, "getSavedItems").mockResolvedValue(real([]));

    for (const [itemId, roleId] of targetRoles) {
      const item = d078Node(itemId)!;
      const resources = (item.resources ?? []) as CareerLearningResource[];
      expect(resources).toHaveLength(10);
      expect(resources.map((resource) => resource.sequenceOrder)).toEqual(
        [...resources].map((resource) => resource.sequenceOrder).sort((left, right) => left! - right!),
      );
      expect(new Set(resources.map((resource) => resource.mediaType)).size).toBeGreaterThanOrEqual(4);
      expect(new Set(resources.map((resource) => resource.learningLevel))).toEqual(
        new Set(["beginner", "intermediate", "advanced", "expert"]),
      );

      const rendered = render(<ThemeProvider><ItemCard
        id={itemId}
        selection={{ ...INITIAL_D078_SELECTION, roleId }}
        roleItem
        resources={[]}
        contextLevel="role"
      /></ThemeProvider>);

      fireEvent.press(screen.getByRole("button", { name: /See more about/i }));
      fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
      expect(screen.getAllByRole("button", { name: /^Open$/i }).length).toBeGreaterThan(0);
      expect(screen.getAllByRole("button", { name: /^Save/i }).length).toBeGreaterThan(0);
      for (const mediaType of new Set(resources.map((resource) => learningResourceMediaLabel(resource)))) {
        expect(screen.getAllByText(mediaType).length).toBeGreaterThan(0);
      }
      rendered.unmount();
    }

    const selectedItem = d078Node("role-item:102:genomics-essential")!;
    const selectedResource = (selectedItem.resources as CareerLearningResource[])[0];
    const saveItem = jest.spyOn(careerData, "saveItem").mockResolvedValue(real({
      id: "saved-genomics-resource",
      entityType: "resource",
      entityId: selectedResource.url,
      label: selectedResource.targetName,
      createdAt: "2026-12-14T00:00:00.000Z",
    }));
    const rendered = render(<ThemeProvider><ItemCard
      id="role-item:102:genomics-essential"
      selection={{ ...INITIAL_D078_SELECTION, roleId: "role:D078:12:genealogist" }}
      roleItem
      resources={[]}
      contextLevel="role"
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: /See more about/i }));
    fireEvent.press(screen.getByRole("button", { name: "See all 10 resources" }));
    fireEvent.press(screen.getAllByRole("button", { name: /^Save/i })[0]);
    await waitFor(() => expect(saveItem).toHaveBeenCalledWith(
      "resource",
      expect.any(String),
      expect.any(String),
    ));
    expect(screen.getByText("Saved to My World")).toBeTruthy();

    rendered.unmount();
    getSavedItems.mockRestore();
    saveItem.mockRestore();
  });

  it("carries a selected political role-item bundle into the D078 learning tray", () => {
    const areaId = "D078:politics-governance-public-policy";
    const roleId = "role:D078:10:political-scientist";
    const itemId = "role-item:87:political-campaigning-optional";
    let selection = focusFamilyForRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), areaId, roleId);
    selection = selectD078Role(selectD078Area(selection, areaId), roleId);
    expect(projectD078Route(selection).roleItemIds).toContain(itemId);
    selection = toggleD078AddedItem(selection, itemId);
    expect(selection.addedItemIds).toContain(itemId);

    render(<ThemeProvider><PersistentLearningPlanDockProvider><D078RoleRoute
      areaId={areaId}
      roleId={roleId}
      roleName="Political Scientist"
      roleKey="D078|Political Scientist"
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, roleId }}
    /></PersistentLearningPlanDockProvider></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    expect(screen.getByText("Open or save these learning resources")).toBeTruthy();
    const politicalCampaignResource = (d078Node(itemId)?.resources as CareerLearningResource[] | undefined)
      ?.find((resource) => resource.targetName.includes("Regulations and Guidelines"));
    expect(politicalCampaignResource).toBeTruthy();
    fireEvent.press(screen.getAllByRole("button", { name: /^See all \d+ resources$/ }).at(-1)!);
    expect(screen.getAllByText(resourceTitle(politicalCampaignResource!)).length).toBeGreaterThan(0);
      expect(screen.getAllByText("Docs").length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Save/i }).length).toBeGreaterThan(0);
  });

  it("returns from a role to the method picker with the complete prior role route available for Undo", () => {
    const route = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    let selection = route.selection;
    const role = route.role;
    expect(role).toBeTruthy();
    selection = selectD078Area(selection, role!.areaId);
    selection = selectD078Role(selection, role!.roleId);

    const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
    const routerModule = jest.requireMock("expo-router");
    const useRouterSpy = jest.spyOn(routerModule, "useRouter").mockReturnValue(router);
    const { unmount } = render(<ThemeProvider><D078RoleRoute
      areaId={role!.areaId}
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId: role!.areaId }}
    /></ThemeProvider>);

    fireEvent.press(screen.getByRole("button", { name: "Expand learning plan tray" }));
    fireEvent.press(screen.getByRole("button", { name: "Delete Interviews from your selected approaches" }));
    fireEvent.press(screen.getByRole("button", { name: "Delete selection" }));

    expect(router.replace).toHaveBeenCalledTimes(1);
    const destination = new URL(String(router.replace.mock.calls[0][0]), "http://localhost");
    expect(destination.pathname).toContain("/domain/D078");
    expect(destination.searchParams.has("d078_undo_selection")).toBe(true);
    const priorRoleSelection = JSON.parse(destination.searchParams.get("d078_undo_selection") ?? "{}");
    expect(priorRoleSelection).toMatchObject({
      methodIds: [INTERVIEWS],
      areaId: role!.areaId,
      roleId: role!.roleId,
    });

    unmount();
    router.replace.mockClear();
    const { unmount: unmountField } = render(<ThemeProvider><D078MethodAwareJourney
      domainKey="D078"
      initialSelection={d078PickerSelection(priorRoleSelection)}
      initialUndoSelection={priorRoleSelection}
      domainRoles={[{ name: "A reworded role name", key: `D078|${role!.label}` } as never]}
      guidanceContext={{ domainId: "D078" }}
    /></ThemeProvider>);
    fireEvent.press(screen.getByRole("button", { name: "Undo route change" }));
    expect(router.replace).toHaveBeenCalledTimes(1);
    const restoredRoleRoute = new URL(String(router.replace.mock.calls[0][0]), "http://localhost");
    expect(restoredRoleRoute.pathname).toContain("/role/");
    expect(restoredRoleRoute.searchParams.get("d078_role_id")).toBe(role!.roleId);
    expect(JSON.parse(restoredRoleRoute.searchParams.get("d078_selection") ?? "{}")).toMatchObject({
      methodIds: [INTERVIEWS],
      areaId: role!.areaId,
      roleId: role!.roleId,
    });
    unmountField();
    useRouterSpy.mockRestore();
  });

  it("shows and clears Undo when a reused field journey receives changed route query state", () => {
    const route = focusFirstRole(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), "D078:sociology-social-anthropology");
    const selected = route.selection;
    const role = route.role;
    expect(role).toBeTruthy();
    const prior = selectD078Role(selectD078Area(selected, role!.areaId), role!.roleId);
    const props = {
      domainKey: "D078",
      initialSelection: INITIAL_D078_SELECTION,
      domainRoles: [{ name: role!.label, key: `D078|${role!.label}` } as never],
      guidanceContext: { domainId: "D078" },
    };
    const view = render(<ThemeProvider><D078MethodAwareJourney {...props} /></ThemeProvider>);
    expect(screen.queryByRole("button", { name: "Undo route change" })).toBeNull();

    view.rerender(<ThemeProvider><D078MethodAwareJourney {...props} initialUndoSelection={prior} /></ThemeProvider>);
    expect(screen.getByRole("button", { name: "Undo route change" })).toBeTruthy();

    view.rerender(<ThemeProvider><D078MethodAwareJourney {...props} /></ThemeProvider>);
    expect(screen.queryByRole("button", { name: "Undo route change" })).toBeNull();
  });

  it("reveals and keeps both role tools from an explicitly linked alternative pair", () => {
    const graph = d078GraphDataForTests();
    const areaId = "D078:psychology-social-behaviour";
    let selection = focusFamilyForRole(
      toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS),
      areaId,
      "role:D078:9:behavioural-scientist",
    );
    const role = projectD078Route(selection).visibleRoles.find((entry) =>
      entry.roleId === "role:D078:9:behavioural-scientist" && entry.areaId === areaId,
    );
    expect(role).toBeTruthy();
    selection = selectD078Area(selection, areaId);
    selection = selectD078Role(selection, role!.roleId);
    const routeTools = graph.role_tool_routes.filter((route) => route.role_id === role!.roleId && route.area_ids.includes(areaId));
    const routeToolIds = new Set(routeTools.map((route) => route.tool_node_id));
    const pair = graph.typed_relationship_edges.find((edge) =>
      hasReviewedAlternativeEvidence(edge)
      && routeToolIds.has(edge.sourceId)
      && routeToolIds.has(edge.targetId),
    );
    expect(pair).toBeTruthy();
    const sourceLabel = d078Node(pair!.sourceId)!.label;
    const targetLabel = d078Node(pair!.targetId)!.label;

    render(<ThemeProvider><D078RoleRoute
      areaId={areaId}
      roleId={role!.roleId}
      roleName={role!.label}
      roleKey={`D078|${role!.label}`}
      initialSelection={selection}
      roles={[]}
      guidanceContext={{ domainId: "D078", areaId, roleId: role!.roleId }}
    /></ThemeProvider>);
    openDetailLines();
    fireEvent.press(screen.getByRole("button", { name: `Add ${sourceLabel} to your learning` }));
    expect(screen.queryByRole("button", { name: `Add ${targetLabel} to your learning` })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Show other tools and compare alternatives" }));
    fireEvent.press(screen.getByRole("button", { name: `Add ${targetLabel} to your learning` }));
    expect(screen.getByRole("button", { name: `Remove ${sourceLabel} from your learning` })).toBeTruthy();
    expect(screen.getByRole("button", { name: `Remove ${targetLabel} from your learning` })).toBeTruthy();
  });

  it("rehydrates a saved route and removes translation when reduced motion is enabled", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const restored = savedD078Selection({ learningPlanSnapshot: {
      dataVersion: "guided-experience-d078-v1",
      d078SelectionsByRoute: { [PROGRAMME_KEY]: selection },
    } }, "programme-1");
    const visibleAreas = projectD078Route(restored ?? INITIAL_D078_SELECTION).visibleAreas;
    expect(visibleAreas).toHaveLength(4);
    render(<ThemeProvider><JourneyHarness initial={restored ?? INITIAL_D078_SELECTION} /></ThemeProvider>);
    expect(screen.getByText("Specialisations for what you selected")).toBeTruthy();
    visibleAreas.forEach((area) => expect(screen.getByText(area.label)).toBeTruthy());
    const reducedMotionSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    expect(projectD078Route(reducedMotionSelection).visibleAreas).toHaveLength(4);
    expect(d078MotionOffset(true, 8)).toBe(0);
    expect(d078MotionOffset(false, 8)).toBe(8);
  });

  it("normalizes the distinct provisioned-student and self-service guidance response shapes", () => {
    const studentPath = { learningPlanSnapshot: { marker: "student" } };
    const selfServicePath = { learningPlanSnapshot: { marker: "self-service" } };
    expect(guidancePathPayload({ path: studentPath })).toEqual(studentPath);
    expect(guidancePathPayload(real<GuidanceReportPath | null>({ path: selfServicePath }))).toEqual(selfServicePath);
    expect(guidancePathPayload(pending<GuidanceReportPath | null>())).toEqual({});
  });

  it("saves field-only and area/role D078 routes independently as a fresh archive version", () => {
    const originalSnapshot = {
      snapshotId: "d078-version-1",
      createdAt: "2026-10-19T10:00:00.000Z",
      d078SelectionsByRoute: {
        [PROGRAMME_KEY]: { methodIds: ["domain-item:d078-document-analysis"], combinationIds: [], componentMethodIds: {}, addedItemIds: [] },
        "other-programme::D078": { methodIds: ["domain-item:d078-document-analysis"], combinationIds: [], componentMethodIds: {}, addedItemIds: [] },
      },
    };
    const path = { learningPlanSnapshot: originalSnapshot, programme: { id: "programme-1", name: "Sociology" } };
    const stacks = {
      activeStackId: "d078-route-3",
      stacks: [
        { id: "d078-route-1", selection: { methodIds: [INTERVIEWS], combinationIds: [], componentMethodIds: {}, addedItemIds: [] } },
        { id: "d078-route-2", selection: { methodIds: [INTERVIEWS], combinationIds: [], componentMethodIds: {}, areaId: "D078:sociology-social-anthropology", roleId: "role:D078:3:sociologist", addedItemIds: ["area_enrichment_item:d078-soc-thematic-analysis"] } },
        { id: "d078-route-3", selection: { methodIds: ["domain-item:d078-spatial-social-analysis"], combinationIds: [], componentMethodIds: {}, areaId: "D078:computational-digital-social-science", addedItemIds: ["domain-item:d078-python"] } },
      ],
    };

    const next = buildD078SnapshotForSave(
      path,
      stacks.stacks[2].selection,
      "programme-1",
      "Sociology",
      stacks,
      "d078-version-2",
      "2026-10-20T10:00:00.000Z",
    );

    const savedSelections = next.d078SelectionsByRoute as Record<string, unknown>;
    expect(next.snapshotId).toBe("d078-version-2");
    expect(next.createdAt).toBe("2026-10-20T10:00:00.000Z");
    expect(next.d078RouteStackIds).toEqual(["d078-route-1", "d078-route-2", "d078-route-3"]);
    expect(next.d078ActiveStackId).toBe("d078-route-3");
    expect(savedSelections[PROGRAMME_KEY]).toMatchObject({ methodIds: [INTERVIEWS], addedItemIds: [] });
    expect((savedSelections[PROGRAMME_KEY] as Record<string, unknown>).areaId).toBeUndefined();
    expect(savedSelections[`${PROGRAMME_KEY}::d078-route-2`]).toMatchObject({ areaId: "D078:sociology-social-anthropology", roleId: "role:D078:3:sociologist", addedItemIds: ["area_enrichment_item:d078-soc-thematic-analysis"] });
    expect(savedSelections[`${PROGRAMME_KEY}::d078-route-3`]).toMatchObject({ areaId: "D078:computational-digital-social-science", addedItemIds: ["domain-item:d078-python"] });
    expect(savedSelections["other-programme::D078"]).toEqual(originalSnapshot.d078SelectionsByRoute["other-programme::D078"]);
    expect(originalSnapshot.createdAt).toBe("2026-10-19T10:00:00.000Z");
  });

  it("reopens only the currently supported D078 route and keeps field-only saves valid", () => {
    const requiredMethods = d078GraphDataForTests().combination_designs.find((design) => design.id === "combo:exploratory-sequential")!.required_method_ids;
    const selected = toggleD078Combination({ ...INITIAL_D078_SELECTION, methodIds: requiredMethods }, "combo:exploratory-sequential");
    const projection = projectD078Route(selected);
    const area = projection.visibleAreas[0];
    const role = projection.visibleRoles.find((entry) => entry.areaId === area.areaId);
    const supportedItem = [...projection.domainItemIds, ...projection.toolIds, ...(projection.areaItemIdsByArea[area?.areaId ?? ""] ?? [])][0];
    expect(area).toBeTruthy();
    expect(supportedItem).toBeTruthy();
    const selection = {
      ...selected,
      methodIds: [...selected.methodIds, "method:hidden-or-removed"],
      componentMethodIds: { "combo:exploratory-sequential": ["domain-item:d078-survey-method"] },
      areaId: area.areaId,
      roleId: role?.roleId,
      addedItemIds: [supportedItem, "item:removed-from-current-graph"],
    };
    const snapshot = { dataVersion: "guided-experience-d078-v1", d078SelectionsByRoute: { [PROGRAMME_KEY]: selection } };
    const restored = savedD078Selection({ learningPlanSnapshot: snapshot }, "programme-1");
    expect(restored?.methodIds).toHaveLength(0);
    expect(restored?.methodIds).not.toContain("method:hidden-or-removed");
    expect(restored?.combinationIds).toContain("combo:exploratory-sequential");
    expect(restored?.componentMethodIds["combo:exploratory-sequential"]).toBeUndefined();
    expect(restored?.areaId).toBe(area.areaId);
    expect(restored?.roleId).toBe(role?.roleId);
    expect(restored?.addedItemIds).toContain(supportedItem);
    expect(restored?.addedItemIds).not.toContain("item:removed-from-current-graph");

    const share = d078ShareInputFromSnapshot(snapshot, "programme-1");
    expect(share?.routeDetails).toContain(`Specialisation: ${area.label}`);
    expect(share?.routeDetails.join(" ")).not.toContain("removed-from-current-graph");

    const fieldOnly = savedD078Selection({ learningPlanSnapshot: {
      dataVersion: "guided-experience-d078-v1",
      d078SelectionsByRoute: { [PROGRAMME_KEY]: { methodIds: [], combinationIds: [], componentMethodIds: {}, addedItemIds: [] } },
    } }, "programme-1");
    expect(fieldOnly).toMatchObject({ methodIds: [], combinationIds: [], areaId: undefined, roleId: undefined, addedItemIds: [] });
  });

  it("projects the curated Sociology area links with learner-visible media types and preserves hidden tasks", () => {
    const nodes = d078GraphDataForTests().nodes_by_id;
    const areaId = "D078:sociology-social-anthropology";
    const area = nodes["area:d078-sociology-social-anthropology"];
    const tool = nodes["area_enrichment_item:d078-soc-caqdas-taguette-nvivo"];
    const areaResources = area.resources as CareerLearningResource[];
    const toolResources = resourcesForItem(tool.resources as CareerLearningResource[], "tool", tool.label);

    expect(areaResources.length).toBeGreaterThanOrEqual(3);
    expect(new Set(areaResources.map((resource) => resource.mediaType)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(areaResources.map((resource) => resource.learningLevel)).size).toBeGreaterThanOrEqual(2);
    expect(areaResources.every((resource) => resource.ownershipScope === "subgroup")).toBe(true);
    expect(toolResources.length).toBeGreaterThanOrEqual(3);
    expect(toolResources.every((resource) => resource.resourceType === "tool_learning")).toBe(true);
    expect(new Set(toolResources.map((resource) => learningResourceMediaLabel(resource))).size).toBeGreaterThanOrEqual(3);
    expect(nodes["area-task:d078-social-anthro-design-bounded-inquiry"]).toBeUndefined();
    expect(nodes["area-task:soc-04"]).toBeUndefined();
  });
});
