import {
  INITIAL_D078_SELECTION,
  d078AreaLabel,
  d078ApplicableLayerItems,
  d078CombinationLabel,
  d078GraphDataForTests,
  isD078SelectableAlternativeEdge,
  orderD078ItemsByReviewedSequence,
  orderD078RequirementLanesBySequence,
  projectD078Route,
  selectableD078ItemIds,
  selectedD078ItemsForTray,
  selectD078Area,
  selectD078Role,
  toggleD078Combination,
  toggleD078ComponentMethod,
  toggleD078AddedItem,
  toggleD078AddedItemWithinRoute,
  toggleD078Method,
  toggleD078TaskFamily,
} from "./d078RouteProjection";

const INTERVIEWS = "domain-item:d078-interviews";
const SPATIAL = "domain-item:d078-spatial-social-analysis";
const PARTICIPATORY = "combo:participatory-method-choice";
const SURVEY = "domain-item:d078-survey-method";
const INTERVIEW_OBSERVATION = "combo:interview-and-observation";
const QUANTITATIVE = "domain-item:d078-quantitative-approach";
const THEMATIC_CODEBOOK = "area_enrichment_item:d078-soc-thematic-analysis";
const CHI_SQUARE = "domain-item:d078-chi-square-tests";
const T_TESTS = "domain-item:d078-t-tests";
const ANOVA = "domain-item:d078-anova-and-repeated-measures";
const LOGISTIC = "domain-item:d078-logistic-regression";
const CDA = "domain-item:d078-critical-discourse-analysis";
const IPA = "domain-item:d078-interpretative-phenomenological-analysis";
const NLP = "domain-item:d078-nlp-and-text-mining";
const SUPERVISED_ML = "domain-item:d078-supervised-machine-learning";
const EXPLORATORY = "combo:exploratory-sequential";
const AREA_ITEM_EVIDENCE_ROLES: Record<string, string[]> = {
  reviewed_area_task_item_synthesis: ["area_task_evidence", "area_item_evidence"],
  reviewed_internal_task_learning_concept_to_existing_canonical_item: ["area_item_evidence"],
  official_casevo_project_and_paper_plus_existing_abm_area_route: ["tool_capability_evidence", "area_task_route_context"],
  reviewed_peer_method_paper_and_project_learning_material: ["area_item_evidence", "task_specific_learning_resource"],
  reviewed_canonical_domain_tool_area_context: ["domain_item_evidence", "area_task_evidence"],
};

function hasReviewedTaskAreaItemEvidence(edge: ReturnType<typeof d078GraphDataForTests>["typed_relationship_edges"][number]) {
  const roles = AREA_ITEM_EVIDENCE_ROLES[edge.evidenceBasis ?? ""];
  return edge.relationship === "task_has_area_learning_item"
    && edge.status === "resolved_ready_for_use"
    && Boolean(roles?.length)
    && Boolean(edge.sourceReferences?.some((ref) => roles.includes(String(ref.source_role ?? ""))
      && Boolean(String(ref.url ?? "").trim() || String(ref.locator ?? "").trim())));
}

const sortedAreas = (ids: string[]) => [...ids].sort();
const isToolNode = (node?: { item_type?: string; kind?: string }) =>
  ["tool", "programming_language", "python_library", "computational_environment"].includes(node?.item_type ?? "")
  || node?.kind === "area_tool_option" || node?.kind === "area_tool_application_reference";

const isAreaStageNode = (id: string, node?: { display_stage?: string; kind?: string }) =>
  node?.display_stage === "area"
  || id.startsWith("area-item:")
  || id.startsWith("area_enrichment_item:")
  || id.startsWith("area_learning_item:")
  || node?.kind === "area_tool_option"
  || node?.kind === "area_tool_application_reference";

function selectFamilyInArea(selection: typeof INITIAL_D078_SELECTION, areaId: string, familyId?: string) {
  const area = projectD078Route(selection).visibleAreas.find((entry) => entry.areaId === areaId);
  const targetFamilyId = familyId ?? area?.taskFamilyIds[0];
  if (!targetFamilyId || !area?.taskFamilyIds.includes(targetFamilyId)) return selection;
  return toggleD078TaskFamily(selectD078Area(selection, areaId), areaId, targetFamilyId);
}

function selectFamilyWithPrerequisites(
  selection: typeof INITIAL_D078_SELECTION,
  areaId: string,
  familyId: string,
  graph = d078GraphDataForTests(),
) {
  const requiredIds = graph.nodes_by_id[familyId]?.required_selected_domain_item_ids ?? [];
  const prepared = {
    ...selectD078Area(selection, areaId),
    addedItemIds: [...new Set([...selection.addedItemIds, ...requiredIds])],
  };
  return toggleD078TaskFamily(prepared, areaId, familyId);
}

function reviewedFamilyAreaItemIds(graph: ReturnType<typeof d078GraphDataForTests>, areaId: string, familyIds: string[]) {
  const families = new Set(familyIds);
  return [...new Set(graph.typed_relationship_edges
    .filter((edge) => hasReviewedTaskAreaItemEvidence(edge)
      && families.has(edge.sourceId)
      && graph.nodes_by_id[edge.targetId]?.area_id === areaId
      && graph.nodes_by_id[edge.targetId]?.student_visible === true
      && graph.nodes_by_id[edge.targetId]?.student_selectable !== false
      && graph.nodes_by_id[edge.targetId]?.approval !== "unapproved")
    .map((edge) => edge.targetId))];
}

function reviewedFamilyRoleIds(
  graph: ReturnType<typeof d078GraphDataForTests>,
  areaId: string,
  familyIds: string[],
  allowedRoleIds?: string[],
) {
  const families = new Set(familyIds);
  const allowed = allowedRoleIds ? new Set(allowedRoleIds) : undefined;
  return [...new Set(graph.typed_relationship_edges
    .filter((edge) => edge.relationship === "area_task_family_supports_role_task"
      && edge.status === "resolved_ready_for_use"
      && families.has(edge.sourceId)
      && graph.nodes_by_id[edge.sourceId]?.area_id === areaId)
    .map((edge) => graph.nodes_by_id[edge.targetId]?.role_id)
    .filter((roleId): roleId is string => typeof roleId === "string"
      && (!allowed || allowed.has(roleId))) )].sort();
}

function familiesOwningAreaItem(
  graph: ReturnType<typeof d078GraphDataForTests>,
  areaId: string,
  itemId: string,
) {
  return [...new Set(graph.typed_relationship_edges
    .filter((edge) => hasReviewedTaskAreaItemEvidence(edge)
      && edge.targetId === itemId
      && graph.nodes_by_id[edge.sourceId]?.area_id === areaId)
    .map((edge) => edge.sourceId))];
}

function familyForRole(
  graph: ReturnType<typeof d078GraphDataForTests>,
  areaId: string,
  roleId: string,
  methodId?: string,
  roleTaskId?: string,
) {
  return graph.typed_relationship_edges
    .filter((edge) => edge.relationship === "area_task_family_supports_role_task"
      && edge.status === "resolved_ready_for_use"
      && graph.nodes_by_id[edge.sourceId]?.area_id === areaId
      && graph.nodes_by_id[edge.targetId]?.role_id === roleId
      && (!roleTaskId || edge.targetId === roleTaskId))
    .map((edge) => edge.sourceId)
    .find((familyId) => !methodId || (
      graph.method_area_routes.some((route) => route.method_id === methodId && route.area_id === areaId
        && route.task_family_ids?.includes(familyId))
      && graph.method_area_role_routes.some((route) => route.method_id === methodId && route.area_id === areaId && route.role_id === roleId)
    ));
}

function selectAllAvailableFamilies(selection: typeof INITIAL_D078_SELECTION) {
  let next = selection;
  const areaIds = projectD078Route(next).visibleAreas.map((area) => area.areaId);
  for (const areaId of areaIds) {
    const familyIds = projectD078Route(next).visibleAreas.find((area) => area.areaId === areaId)?.taskFamilyIds ?? [];
    for (const familyId of familyIds) next = toggleD078TaskFamily(next, areaId, familyId);
  }
  return next;
}

function expectRouteItemProjected(
  graph: ReturnType<typeof d078GraphDataForTests>,
  projection: ReturnType<typeof projectD078Route>,
  selection: typeof INITIAL_D078_SELECTION,
  areaId: string,
  itemId: string,
): boolean {
  const item = graph.nodes_by_id[itemId];
  expect(item).toBeTruthy();
  if (!item || item.student_visible !== true || item.student_selectable === false || item.approval === "unapproved") return false;
  if (isAreaStageNode(itemId, item) && item.area_id && item.area_id !== areaId) {
    expect(selectableD078ItemIds(projection, areaId, selection)).not.toContain(itemId);
    return false;
  }
  const required = item.required_selected_domain_item_ids;
  if (Array.isArray(required) && !required.every((id) => selection.addedItemIds.includes(String(id)))) return false;

  const selectable = selectableD078ItemIds(projection, areaId, selection);
  expect(selectable).toContain(itemId);
  if (isToolNode(item)) {
    if (isAreaStageNode(itemId, item)) expect(projection.toolIdsByArea[areaId] ?? []).toContain(itemId);
    else expect(projection.toolIds).toContain(itemId);
  } else if (itemId.startsWith("area-item:") || itemId.startsWith("area_enrichment_item:") || itemId.startsWith("area_learning_item:")) {
    expect(projection.areaItemIdsByArea[areaId] ?? []).toContain(itemId);
  } else {
    expect(projection.domainItemIds).toContain(itemId);
  }
  return true;
}

function expectAreaContributionsStayWithTheirOwningArea(
  graph: ReturnType<typeof d078GraphDataForTests>,
  area: ReturnType<typeof projectD078Route>["visibleAreas"][number],
) {
  for (const contribution of area.methodContributions) {
    for (const itemId of [...contribution.itemIds, ...contribution.toolIds]) {
      const item = graph.nodes_by_id[itemId];
      if (item && isAreaStageNode(itemId, item) && item.area_id) {
        expect(item.area_id).toBe(area.areaId);
      }
    }
  }
}
const selectDesign = (comboId: string) => {
  const combo = d078GraphDataForTests().combination_designs.find((row) => row.id === comboId)!;
  const methods = combo.combination_mode === "design_frame_with_selectable_methods"
    ? [...combo.required_method_ids, combo.selectable_component_method_ids[0]]
    : combo.required_method_ids;
  return toggleD078Combination(methods.reduce((state, id) => toggleD078Method(state, id), INITIAL_D078_SELECTION), comboId);
};
const selectDesignVariant = (comboId: string, componentMethodIds: string[]) => {
  const combo = d078GraphDataForTests().combination_designs.find((row) => row.id === comboId)!;
  const methods = [...combo.required_method_ids, ...componentMethodIds]
    .reduce((state, id) => toggleD078Method(state, id), INITIAL_D078_SELECTION);
  return toggleD078Combination(methods, comboId);
};

describe("D078 method-aware route projection", () => {
  it("honours every reviewed prerequisite or workflow edge in the runtime item sorter", () => {
    const graph = d078GraphDataForTests();
    const sequenceEdges = graph.typed_relationship_edges.filter((edge) =>
      edge.sequenceApproved === true
      && ["conditional_prerequisite", "workflow"].includes(edge.sequencePolicy ?? ""),
    );
    expect(sequenceEdges.length).toBeGreaterThan(0);

    for (const edge of sequenceEdges) {
      expect(orderD078ItemsByReviewedSequence([edge.targetId, edge.sourceId])).toEqual([
        edge.sourceId,
        edge.targetId,
      ]);
    }
  });

  it("orders requirement sections to preserve reviewed cross-lane area workflows", () => {
    const graph = d078GraphDataForTests();
    const examples = [
      [
        "area_enrichment_item:d078-social-research-evaluation-study-question-design",
        "area_enrichment_item:d078-social-research-evaluation-sampling-and-measurement",
      ],
      [
        "area_enrichment_item:d078-computational-digital-social-science-reproducible-data-cleaning",
        "area_enrichment_item:d078-computational-digital-social-science-interpretable-statistical-modeling",
      ],
    ];
    const laneFor = (id: string) => graph.nodes_by_id[id]?.requirement_lane === "conditional" ? "conditional" : "useful";

    for (const [sourceId, targetId] of examples) {
      const edge = graph.typed_relationship_edges.find((candidate) =>
        candidate.sourceId === sourceId && candidate.targetId === targetId
        && candidate.sequenceApproved === true && candidate.sequencePolicy === "workflow",
      );
      expect(edge).toBeTruthy();
      expect(laneFor(sourceId)).toBe("useful");
      expect(laneFor(targetId)).toBe("conditional");
      expect(orderD078RequirementLanesBySequence(
        [sourceId, targetId], laneFor, ["needed", "conditional", "useful"],
      )).toEqual(["useful", "conditional"]);
    }
  });

  it("resolves saved area and combination labels from the route contract", () => {
    expect(d078AreaLabel("D078:social-research-evaluation")).toBe("Social Research and Evaluation");
    expect(d078CombinationLabel("combo:exploratory-sequential")).toBe("Explore first, measure next");
  });

  it("returns foundations and picker catalogues but no downstream rows before a choice", () => {
    const projection = projectD078Route(INITIAL_D078_SELECTION);
    expect(projection.foundations).toHaveLength(3);
    expect(projection.methods).toHaveLength(23);
    expect(projection.combinations).toHaveLength(9);
    expect(projection.visibleAreas).toEqual([]);
    expect(projection.visibleRoles).toEqual([]);
    expect(projection.hiddenBecause).toBe("no_method_selected");
  });

  it("requires relationship evidence before an alternative can suppress another selectable item", () => {
    const unresolvedEvidence = {
      sourceId: "skill:critical-reading",
      targetId: "competency:evidence-appraisal",
      relationship: "alternative_to",
      status: "resolved_ready_for_use",
      sourceResolved: true,
      targetResolved: true,
    };
    expect(isD078SelectableAlternativeEdge(unresolvedEvidence)).toBe(false);
    expect(isD078SelectableAlternativeEdge({
      ...unresolvedEvidence,
      evidenceBasis: "source_backed_alternative_relationship",
      sourceReferences: [{ source_role: "alternative_relationship_evidence", url: "https://example.org/method-evidence" }],
    })).toBe(true);
    expect(isD078SelectableAlternativeEdge({
      ...unresolvedEvidence,
      relationship: "tool_alternative_for_role_task",
      evidenceBasis: "source_backed_role_task_tool_alternative",
      sourceReferences: [{ source_role: "role_task_tool_alternative_evidence", url: "https://example.org/role-tool-evidence" }],
    })).toBe(true);
    expect(isD078SelectableAlternativeEdge({
      ...unresolvedEvidence,
      evidenceBasis: "source_backed_alternative_relationship",
      sourceReferences: [{ source_role: "relationship_evidence", url: "https://example.org/unclassified" }],
    })).toBe(false);
    expect(isD078SelectableAlternativeEdge({
      ...unresolvedEvidence,
      targetResolved: true,
      evidenceBasis: "source_backed_alternative_relationship",
      sourceReferences: [{ source_role: "alternative_relationship_evidence", url: "https://example.org/reviewed" }],
      alternativeReviewDisposition: "unapproved",
      selectable: false,
    })).toBe(false);
    expect(isD078SelectableAlternativeEdge({
      ...unresolvedEvidence,
      targetResolved: true,
      evidenceBasis: "source_backed_alternative_relationship",
      sourceReferences: [{ source_role: "alternative_relationship_evidence", url: "https://example.org/reviewed" }],
      alternativeReviewDisposition: "approved",
      selectable: true,
      routeAvailability: "unavailable_destination",
    })).toBe(false);
  });

  it("retains evidence-backed alternatives across item kinds, not only tool nodes", () => {
    const graph = d078GraphDataForTests();
    const alternatives = graph.typed_relationship_edges.filter((edge) =>
      ["alternative_to", "alternative_tool_option", "tool_alternative_for_role_task"].includes(edge.relationship),
    );
    const evidenceBacked = alternatives.filter(isD078SelectableAlternativeEdge);
    const nonToolAlternative = evidenceBacked.find((edge) =>
      edge.relationship !== "tool_alternative_for_role_task"
      && !isToolNode(graph.nodes_by_id[edge.sourceId])
      && !isToolNode(graph.nodes_by_id[edge.targetId]),
    );
    expect(alternatives).toHaveLength(graph.alternative_relationship_reconciliation?.typed_alternative_edge_count!);
    expect(evidenceBacked).toHaveLength(graph.alternative_relationship_reconciliation?.approved_selectable_typed_edge_count!);
    expect(graph.alternative_relationship_reconciliation?.unapproved_typed_edge_count).toBe(0);
    expect(nonToolAlternative).toBeTruthy();
    const nvivoTaguette = evidenceBacked.find((edge) =>
      edge.sourceId === "area_tool_option:d078-a04-tool-nvivo"
      && edge.targetId === "area_tool_option:d078-a04-tool-taguette",
    );
    expect(nvivoTaguette?.explanation).toContain("Taguette is a focused document-coding tool: it lets a learner highlight passages in text documents");
    expect(nvivoTaguette?.explanation).toContain("NVivo is commercial qualitative-analysis software for organizing sources, coding selected passages");
    const areaScopedCanonicalTools = evidenceBacked.filter((edge) =>
      edge.relationship === "alternative_tool_option"
      && new Set([edge.sourceId, edge.targetId]).has("domain-item:d078-nvivo-tool")
      && new Set([edge.sourceId, edge.targetId]).has("domain-item:d078-qualitative-coding-tool")
      && typeof edge.areaId === "string",
    ).map((edge) => edge.areaId).sort();
    expect(areaScopedCanonicalTools).toEqual([
      "D078:social-research-evaluation",
      "D078:sociology-social-anthropology",
    ]);
  });

  it("ranks areas and roles by the selected route evidence, not by assumed occupational importance", () => {
    const projection = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    const areaScores = projection.visibleAreas.map((area) => area.taskFamilyIds.length);
    expect(areaScores).toEqual([...areaScores].sort((left, right) => right - left));
    const roleScores = projection.visibleRoles.map((role) => role.supportingMethodIds.length + role.supportingCombinationIds.length);
    expect(roleScores).toEqual([...roleScores].sort((left, right) => right - left));
  });

  it("offers Social Network Analysis as an optional extension to Network Analysis, not the reverse", () => {
    const networkAnalysis = "domain-method:network-analysis";
    const socialNetworkAnalysis = "domain-method:social-network-analysis";
    const networkSelection = toggleD078Method(INITIAL_D078_SELECTION, networkAnalysis);
    const networkProjection = projectD078Route(networkSelection);

    expect(networkProjection.domainItemIds).toContain(socialNetworkAnalysis);
    expect(selectableD078ItemIds(networkProjection).has(socialNetworkAnalysis)).toBe(true);
    expect(toggleD078AddedItem(networkSelection, socialNetworkAnalysis).methodIds).toEqual([networkAnalysis]);

    const socialNetworkSelection = toggleD078Method(INITIAL_D078_SELECTION, socialNetworkAnalysis);
    const socialNetworkProjection = projectD078Route(socialNetworkSelection);
    expect(socialNetworkProjection.domainItemIds).not.toContain(networkAnalysis);
    expect(selectableD078ItemIds(socialNetworkProjection).has(networkAnalysis)).toBe(false);
    expect(socialNetworkSelection.methodIds).toEqual([socialNetworkAnalysis]);
  });

  it("reveals economic inference learning only inside its reconciled area task family", () => {
    const methodId = "domain-item:experiments-quasi-experiments-and-causal-inference";
    const economicsAreaId = "D078:economics-applied-analysis";
    const familyId = "area-task:d078-econ-construct-and-analyze-data";
    const itemId = "area_enrichment_item:econ-c1";
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, methodId);
    const methodProjection = projectD078Route(methodSelection);

    expect(methodProjection.visibleAreas.find((area) => area.areaId === economicsAreaId)?.taskFamilyIds)
      .toContain(familyId);
    expect(selectableD078ItemIds(methodProjection, economicsAreaId, methodSelection).has(itemId)).toBe(false);

    const familySelection = selectFamilyInArea(methodSelection, economicsAreaId, familyId);
    const familyProjection = projectD078Route(familySelection);
    expect(familyProjection.areaItemIdsByArea[economicsAreaId]).toContain(itemId);
    expect(selectableD078ItemIds(familyProjection, economicsAreaId, familySelection).has(itemId)).toBe(true);
    expect(familyProjection.visibleRoles.some((role) => role.areaId === economicsAreaId
      && role.taskContexts.some((context) => context.familyId === familyId))).toBe(true);

    const selectedItem = toggleD078AddedItem(familySelection, itemId);
    expect(selectedItem.addedItemIds).toContain(itemId);
    expect(projectD078Route(selectedItem).orphanedItemIds).not.toContain(itemId);
  });

  it("offers Mesa and Casevo as area-stage choices without a duplicate domain-stage selection", () => {
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-agent-based-modeling");
    const familyId = "area-task:d078-computational-digital-social-science-core-task-family";
    const areaSelection = selectFamilyInArea(methodSelection, "D078:computational-digital-social-science", familyId);
    const projection = projectD078Route(areaSelection);
    const area = projection.visibleAreas.find((entry) => entry.areaId === "D078:computational-digital-social-science");
    const areaToolIds = new Set(projection.toolIdsByArea["D078:computational-digital-social-science"] ?? []);

    expect(area?.taskFamilyIds).toContain(familyId);
    expect(areaToolIds.has("domain-item:d078-mesa-tool")).toBe(true);
    expect(areaToolIds.has("domain-item:d078-casevo-tool")).toBe(true);
    expect(d078ApplicableLayerItems(2, methodSelection)).not.toContain("domain-item:d078-mesa-tool");
    expect(d078ApplicableLayerItems(2, methodSelection)).not.toContain("domain-item:d078-casevo-tool");
    expect(d078ApplicableLayerItems(3, methodSelection)).not.toContain("domain-item:d078-mesa-tool");
    expect(d078ApplicableLayerItems(3, methodSelection)).not.toContain("domain-item:d078-casevo-tool");
    expect(projection.toolIds).not.toContain("domain-item:d078-mesa-tool");
    expect(projection.toolIds).not.toContain("domain-item:d078-casevo-tool");
    expect(selectableD078ItemIds(projection).has("domain-item:d078-mesa-tool")).toBe(false);
    expect(selectableD078ItemIds(projection).has("domain-item:d078-casevo-tool")).toBe(false);

    const selectable = selectableD078ItemIds(projectD078Route(areaSelection), areaSelection.areaId, areaSelection);
    expect(selectable.has("domain-item:d078-mesa-tool")).toBe(true);
    expect(selectable.has("domain-item:d078-casevo-tool")).toBe(true);
    expect(selectable.has("area_enrichment_item:d078-computational-digital-social-science-mesa-or-casevo")).toBe(false);
    const selectedMesa = toggleD078AddedItem(areaSelection, "domain-item:d078-mesa-tool");
    const selectedArea = projectD078Route(selectedMesa).visibleAreas.find((entry) => entry.areaId === areaSelection.areaId);
    expect(selectedArea?.selectedAreaContextFamilyIds).toContain(familyId);
    expect(selectedD078ItemsForTray(projectD078Route(selectedMesa), selectedMesa)).toContainEqual({
      id: "domain-item:d078-mesa-tool", contextLevel: "area",
    });
  });

  it("always permits deselecting a choice after route narrowing removes it from current eligibility", () => {
    const itemId = "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting";
    const selected = { ...INITIAL_D078_SELECTION, addedItemIds: [itemId] };
    const deselected = toggleD078AddedItemWithinRoute(selected, itemId, new Set());
    expect(deselected.addedItemIds).toEqual([]);

    const unselected = toggleD078AddedItemWithinRoute(INITIAL_D078_SELECTION, itemId, new Set());
    expect(unselected.addedItemIds).toEqual([]);
  });

  it("gates the Economics AI/ML task family on its required domain learning choice", () => {
    const economics = "D078:economics-applied-analysis";
    const emergingAiValidation = "domain-emerging:d078-emerging-ai-use-validation-and-provenance";
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const baseline = projectD078Route(methodSelection);
    expect(baseline.visibleAreas.find((area) => area.areaId === economics)?.taskFamilyIds).not.toContain("area-task:econ-04");

    const selectedDomainContext = toggleD078AddedItem(methodSelection, emergingAiValidation);
    const contextualProjection = projectD078Route(selectedDomainContext);
    expect(contextualProjection.visibleAreas.find((area) => area.areaId === economics)?.taskFamilyIds).toContain("area-task:econ-04");
  });

  it("makes the graph-backed chi-square technique selectable after quantitative methods", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const projection = projectD078Route(selection);
    expect(projection.domainItemIds).toContain(CHI_SQUARE);
    expect(projectD078Route(toggleD078AddedItem(selection, CHI_SQUARE)).orphanedItemIds).toEqual([]);
  });

  it("exposes the eight emerging candidates only on their reviewed method/area routes", () => {
    const graph = d078GraphDataForTests();
    const candidates = graph.nodes_by_id;
    const quantitative = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE));
    const interviews = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    const abm = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-agent-based-modeling"));
    const itemIds = [
      "domain-emerging:d078-emerging-ai-assisted-cross-source-data-harmonisation",
      "domain-emerging:d078-emerging-ai-assisted-research-data-metadata-curation",
      "domain-emerging:d078-emerging-ai-assisted-social-text-annotation",
      "domain-emerging:d078-emerging-ai-social-impact-assessment",
      "domain-emerging:d078-emerging-ai-use-validation-and-provenance",
      "domain-emerging:d078-experimental-synthetic-respondent-and-llm-agent-testing",
      "domain-emerging:d078-power-bi-research-reporting-tool",
      "domain-emerging:d078-tableau-research-visualisation-tool",
    ];
    for (const id of itemIds) {
      expect(candidates[id]?.student_visible).toBe(true);
      expect(candidates[id]?.selectable).toBe(true);
      expect(candidates[id]?.skippable).toBe(true);
      expect(candidates[id]?.blocking_policy).toBe("never");
      expect(candidates[id]?.route_display_condition).toBeTruthy();
    }
    expect(quantitative.domainItemIds).toEqual(expect.arrayContaining([
      itemIds[0], itemIds[1], itemIds[4],
    ]));
    expect(quantitative.toolIds).toEqual(expect.arrayContaining([itemIds[6], itemIds[7]]));
    expect(interviews.domainItemIds).toContain(itemIds[2]);
    expect(interviews.domainItemIds).not.toContain(itemIds[5]);
    expect(abm.domainItemIds).toEqual(expect.arrayContaining([itemIds[4], itemIds[5]]));
    expect(candidates[itemIds[5]]?.requirement_scope?.area_ids).not.toContain("D078:sociology-social-anthropology");

    const selected = toggleD078AddedItem(toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE), itemIds[0]);
    expect(selected.addedItemIds).toContain(itemIds[0]);
    expect(projectD078Route(selected).orphanedItemIds).not.toContain(itemIds[0]);
    expect(toggleD078AddedItem(selected, itemIds[0]).addedItemIds).not.toContain(itemIds[0]);
  });

  it("never projects or accepts a route item whose final graph decision is unapproved or hidden", () => {
    const graph = d078GraphDataForTests();
    const routes = [
      ...graph.method_area_routes,
      ...graph.method_area_role_routes,
      ...graph.combination_area_routes,
      ...graph.combination_area_role_routes,
    ] as Array<Record<string, unknown>>;
    const routeItemIds = new Set<string>();
    for (const route of routes) {
      for (const field of [
        "area_item_ids", "task_linked_domain_item_ids", "available_item_ids", "domain_downstream_item_ids",
        "tool_ids", "domain_tool_ids", "role_item_ids", "method_specific_role_item_ids",
      ]) {
        for (const id of (route[field] as string[] | undefined) ?? []) routeItemIds.add(id);
      }
    }

    for (const id of routeItemIds) {
      const node = graph.nodes_by_id[id];
      expect(node).toBeTruthy();
      expect(node?.student_visible).toBe(true);
      expect(node?.student_selectable).not.toBe(false);
      expect(node?.approval).not.toBe("unapproved");
    }

    const retiredPlaceholder = "area-item:d078-human-geography-population:d078-human-geography-population-core-task-family:4:gis-spatial-analysis-only-when-a-spatial-question-supports-it";
    expect(graph.nodes_by_id[retiredPlaceholder]).toBeUndefined();
    expect(graph.nodes_by_id && Object.values(graph.nodes_by_id).some((node) => node.kind === "area_learning_item")).toBe(false);
    const selection = toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-spatial-social-analysis");
    const projection = projectD078Route(selection);
    const selectable = selectableD078ItemIds(projection, "D078:human-geography-population", selection);
    expect(selectable.has(retiredPlaceholder)).toBe(false);
    expect(toggleD078AddedItem(selection, retiredPlaceholder).addedItemIds).not.toContain(retiredPlaceholder);
  });

  it("projects quantitative techniques and software as optional choices, without selecting them", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const projection = projectD078Route(selection);
    for (const id of [CHI_SQUARE, T_TESTS, ANOVA, LOGISTIC]) expect(projection.domainItemIds).toContain(id);
    expect(projection.toolIds).toEqual(expect.arrayContaining([
      "domain-item:d078-jasp-tool",
      "domain-item:d078-sas-stat-tool",
      "domain-item:d078-spss-tool",
    ]));
    expect(projection.toolIds).toContain("domain-item:d078-statsmodels");
    expect(projection.methods.filter((method) => method.selected).map((method) => method.id)).toEqual([QUANTITATIVE]);
    expect(projectD078Route(toggleD078AddedItem(selection, ANOVA)).orphanedItemIds).toEqual([]);
  });

  it("keeps CDA, IPA, NLP and supervised ML distinct and route-linked", () => {
    const discourse = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, "domain-item:discourse-and-conversation-analysis"));
    expect(discourse.domainItemIds).toContain(CDA);
    expect(discourse.domainItemIds).toContain(NLP);
    expect(discourse.domainItemIds).not.toContain(IPA);
    expect(discourse.domainItemIds).not.toContain(SUPERVISED_ML);

    const interviews = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    expect(interviews.domainItemIds).toContain(IPA);
    expect(interviews.domainItemIds).not.toContain(CDA);

    const computational = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, "domain-item:d078-computational-social-research"));
    expect(computational.domainItemIds).toEqual(expect.arrayContaining([NLP, SUPERVISED_ML]));
    expect(computational.methods.filter((method) => method.selected).map((method) => method.id))
      .toEqual(["domain-item:d078-computational-social-research"]);
  });

  it("shows economics time-series as an area-owned optional extension on economic routes", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const economics = "D078:economics-applied-analysis";
    const baselineArea = projectD078Route(selection).visibleAreas.find((area) => area.areaId === economics);
    const familyId = baselineArea?.taskFamilyIds.find((id) => baselineArea.areaItemIdsByTaskFamily[id]?.includes(
      "area_enrichment_item:d078-econ-time-series-analysis-and-forecasting",
    ));
    expect(familyId).toBeTruthy();
    const focusedSelection = selectFamilyInArea(selection, economics, familyId);
    const projection = projectD078Route(focusedSelection);
    expect(projection.domainItemIds).not.toContain("area_enrichment_item:d078-econ-time-series-analysis-and-forecasting");
    expect(projection.areaItemIdsByArea[economics]).toContain("area_enrichment_item:d078-econ-time-series-analysis-and-forecasting");
    expect(projection.toolIds).toContain("domain-item:d078-eviews-tool");
    expect(projectD078Route(focusedSelection).areaItemIdsByArea[economics])
      .toContain("area_enrichment_item:d078-econ-time-series-analysis-and-forecasting");
  });

  it("carries area foundations before task choices and gates specialist Economics work on explicit domain selection", () => {
    const graph = d078GraphDataForTests();
    const economics = "D078:economics-applied-analysis";
    const quantitative = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const withoutContext = projectD078Route(quantitative);
    const gatedFamily = "area-task:econ-04";
    const generatedMeasure = "area_enrichment_item:econ-a1";
    const validationItem = "area_enrichment_item:econ-c2";
    const aiValidation = "domain-emerging:d078-emerging-ai-use-validation-and-provenance";

    expect(withoutContext.visibleAreas.find((area) => area.areaId === economics)?.areaFoundationIds)
      .toContain("area-foundation:d078-economics-economic-concepts-and-indicators");
    expect(withoutContext.taskFamilyIdsByArea[economics]).not.toContain(gatedFamily);
    expect(withoutContext.areaItemIdsByArea[economics]).not.toEqual(expect.arrayContaining([generatedMeasure, validationItem]));

    const withContext = projectD078Route(toggleD078AddedItem(quantitative, aiValidation));
    expect(withContext.taskFamilyIdsByArea[economics]).toContain(gatedFamily);
    expect(withContext.areaItemIdsByArea[economics]).toEqual(expect.arrayContaining([generatedMeasure, validationItem]));
    expect(withContext.visibleRoles
      .filter((role) => role.areaId === economics)
      .some((role) => role.taskContexts.some((context) => context.familyId === gatedFamily
        && context.selectionBasis === "selected_domain_learning"))).toBe(true);
    expect(graph.nodes_by_id[gatedFamily]?.required_selected_domain_item_ids).toEqual([aiValidation]);
    expect(graph.area_foundation_contract?.foundations_are_progression_blockers).toBe(false);
    expect(Object.keys(graph.area_foundation_contract?.foundation_ids_by_area ?? {})).toHaveLength(6);
    expect(projectD078Route(quantitative).visibleAreas
      .find((area) => area.areaId === "D078:social-research-evaluation")?.areaFoundationIds).toEqual([]);
  });

  it("offers policy foresight only through Scenario Analysis and its same-area roles", () => {
    const scenarioAnalysis = "domain-item:d078-scenario-analysis";
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, scenarioAnalysis);
    const familyId = "area-task:d078-politics-governance-public-policy-strategic-foresight-and-policy-scenarios";
    const projection = projectD078Route(selectFamilyInArea(methodSelection, "D078:politics-governance-public-policy", familyId));
    const politics = projection.visibleAreas.find((area) => area.areaId === "D078:politics-governance-public-policy");
    expect(politics?.taskFamilyIds).toContain("area-task:d078-politics-governance-public-policy-strategic-foresight-and-policy-scenarios");
    expect(projection.visibleRoles.map((role) => role.roleId)).toEqual(expect.arrayContaining([
      "role:D078:10:political-scientist",
      "role:D078:7:economic-policy-officer",
    ]));
  });

  it("projects the named combination's declared items and tools without auto-selecting methods", () => {
    const selection = selectDesign(EXPLORATORY);
    const projection = projectD078Route(selection);
    expect(projection.foundations.map((item) => item.id)).toContain("domain-item:d078-evaluate-evidence-and-limits");
    expect(projection.toolIds).toEqual(expect.arrayContaining([
      "domain-item:d078-nvivo-tool",
    ]));
    // The selected design includes Survey as an active component, so its
    // reviewed survey-analysis choices remain available in the method stage.
    // This does not require the learner to select or master the technique.
    expect(projection.domainItemIds).toContain(CHI_SQUARE);
    expect(projection.visibleAreas.some((area) => area.methodContributions.some((contribution) =>
      contribution.methodId === SURVEY && contribution.itemIds.includes(CHI_SQUARE),
    ))).toBe(true);
    expect(projection.methods.every((method) => !method.selected)).toBe(true);
    expect(projection.combinations.find((combo) => combo.id === EXPLORATORY)?.selected).toBe(true);

    const explicitlySelectedMethod = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    expect(projectD078Route(explicitlySelectedMethod).domainItemIds).toContain(CHI_SQUARE);
  });

  it("projects each named design only through its declared downstream routes", () => {
    const graph = d078GraphDataForTests();
    expect(graph.combination_designs).toHaveLength(9);
    for (const combo of graph.combination_designs) {
      const selection = selectDesign(combo.id);
      const projection = projectD078Route(selection);
      const activeMethodIds = new Set([
        ...combo.required_method_ids,
        ...(selection.componentMethodIds[combo.id] ?? []),
      ]);
      expect(projection.combinations.find((item) => item.id === combo.id)?.selected).toBe(true);
      expect(projection.methods.every((method) => !method.selected)).toBe(true);
      const routeRows = graph.combination_area_routes.filter((row) => row.combination_id === combo.id);
      for (const route of routeRows) {
        const projectedArea = projection.visibleAreas.find((area) => area.areaId === route.area_id);
        expect(projectedArea).toBeTruthy();
        const areaEntrySelection = selectD078Area(selection, route.area_id);
        const areaEntryProjection = projectD078Route(areaEntrySelection);
        const areaEntryItems = [...new Set([
          ...(route.area_item_ids ?? []),
          ...(route.method_contributions ?? []).flatMap((contribution) => contribution.area_item_ids ?? []),
        ])];
        for (const itemId of areaEntryItems) {
          const item = graph.nodes_by_id[itemId];
          if (!item || item.student_visible !== true || item.student_selectable === false || item.approval === "unapproved") continue;
          // An area foundation is part of the area overview (area_foundation_contract),
          // so it is available on entering the area even when a work-focus family
          // also links to it; family ownership gates only the other area items.
          if ((graph.area_foundation_contract?.foundation_ids_by_area?.[route.area_id] ?? []).includes(itemId)) {
            expect(areaEntryProjection.visibleAreas.find((area) => area.areaId === route.area_id)?.areaFoundationIds)
              .toContain(itemId);
            expect(selectableD078ItemIds(areaEntryProjection, route.area_id, areaEntrySelection)).toContain(itemId);
            continue;
          }
          const owners = familiesOwningAreaItem(graph, route.area_id, itemId)
            .filter((familyId) => (route.task_family_ids ?? []).includes(familyId)
              || (route.method_contributions ?? []).some((contribution) => contribution.task_family_ids?.includes(familyId)));
          const inheritedFamilies = new Set([
            ...(projectedArea?.selectedDomainContextFamilyIds ?? []),
            ...(projectedArea?.selectedAreaContextFamilyIds ?? []),
          ]);
          const inheritedFromUpstream = owners.some((familyId) => inheritedFamilies.has(familyId));
          if (owners.length && !inheritedFromUpstream) {
            expect(selectableD078ItemIds(areaEntryProjection, route.area_id, areaEntrySelection)).not.toContain(itemId);
            continue;
          }
          if (isToolNode(item)) expect(areaEntryProjection.toolIdsByArea[route.area_id] ?? []).toContain(itemId);
          else expect(areaEntryProjection.areaItemIdsByArea[route.area_id] ?? []).toContain(itemId);
        }
        const declaredItemIds = [
          ...(route.task_linked_domain_item_ids ?? []),
          ...(route.available_item_ids ?? []),
        ];
        // The combination-level domain_downstream_item_ids field is a legacy
        // aggregate of component routes, not an approved combined-design
        // choice list. Only explicit combination items and method-attributed
        // task-linked choices are projected; this prevents (for example) a
        // survey technique such as chi-square from silently becoming part of
        // every survey-containing combined design.
        for (const itemId of declaredItemIds) {
          const itemNode = graph.nodes_by_id[itemId];
          // Area-owned records belong after the learner opens the area and
          // selects a supported work context, not in the domain method lane.
          if (isAreaStageNode(itemId, itemNode)) continue;
          if (isToolNode(itemNode)) {
            expect(projection.toolIds).toContain(itemId);
          } else {
            expect(projection.domainItemIds).toContain(itemId);
          }
        }
        for (const itemId of [...(route.tool_ids ?? []), ...(route.domain_tool_ids ?? [])]) {
          if (!isAreaStageNode(itemId, graph.nodes_by_id[itemId])) expect(projection.toolIds).toContain(itemId);
        }
        const routedFamilyIds = new Set([
          ...(route.task_family_ids ?? []),
          ...(route.method_contributions ?? []).flatMap((contribution) => contribution.task_family_ids ?? []),
        ]);
        const acceptedAreaEvidence: Record<string, string[]> = {
          reviewed_area_task_item_synthesis: ["area_task_evidence", "area_item_evidence"],
          official_casevo_project_and_paper_plus_existing_abm_area_route: ["tool_capability_evidence", "area_task_route_context"],
          reviewed_peer_method_paper_and_project_learning_material: ["area_item_evidence", "task_specific_learning_resource"],
          reviewed_canonical_domain_tool_area_context: ["domain_item_evidence", "area_task_evidence"],
          reviewed_internal_task_learning_concept_to_existing_canonical_item: ["internal_task_learning_concept", "canonical_area_item_evidence"],
        };
        for (const edge of graph.typed_relationship_edges.filter((candidate) => {
          const target = graph.nodes_by_id[candidate.targetId];
          const sourceRoles = acceptedAreaEvidence[candidate.evidenceBasis ?? ""] ?? [];
          return candidate.relationship === "task_has_area_learning_item"
            && candidate.status === "resolved_ready_for_use"
            && routedFamilyIds.has(candidate.sourceId)
            && sourceRoles.length > 0
            && target?.area_id === route.area_id
            && target.student_visible === true
            && target.student_selectable !== false
            && target.approval !== "unapproved"
            && candidate.sourceReferences?.some((reference) => sourceRoles.includes(String(reference.source_role ?? ""))
              && Boolean(String(reference.url ?? "").trim() || String(reference.locator ?? "").trim()));
        })) {
          const target = graph.nodes_by_id[edge.targetId];
          const required = target.required_selected_domain_item_ids ?? [];
          const familySelection = selectFamilyWithPrerequisites(
            selectD078Area(selection, route.area_id), route.area_id, edge.sourceId, graph,
          );
          if (!required.every((id: string) => familySelection.addedItemIds.includes(id))) continue;
          const familyProjection = projectD078Route(familySelection);
          expect(familyProjection.taskFamilyIdsByArea[route.area_id] ?? []).toContain(edge.sourceId);
          if (isToolNode(target)) {
            expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(edge.targetId);
          } else {
            expect(familyProjection.areaItemIdsByArea[route.area_id] ?? []).toContain(edge.targetId);
          }
        }
        for (const contribution of route.method_contributions ?? []) {
          const projected = projectedArea?.methodContributions.find((item) => item.methodId === contribution.method_id);
          expect(projected).toBeTruthy();
          expect(projected?.taskFamilyIds).toEqual((contribution.task_family_ids ?? []).filter((familyId) => {
            const family = graph.nodes_by_id[familyId];
            return family?.student_visible === true
              && family?.student_selectable !== false
              && family?.approval !== "unapproved"
              && (family.required_selected_domain_item_ids ?? []).every((id: string) => selection.addedItemIds.includes(id));
          }));
          expect(projected?.itemIds).toEqual(expect.arrayContaining([
            ...(contribution.area_item_ids ?? []),
            ...(contribution.task_linked_domain_item_ids ?? []),
            ...(activeMethodIds.has(contribution.method_id)
              ? [...(contribution.available_item_ids ?? []), ...(contribution.domain_downstream_item_ids ?? [])]
              : []),
          ].filter((itemId) => !isAreaStageNode(itemId, graph.nodes_by_id[itemId]))));
        }
        const explicitlyRoutedDomainIds = new Set([
          ...(route.task_linked_domain_item_ids ?? []),
          ...(route.available_item_ids ?? []),
          ...(route.tool_ids ?? []),
          ...(route.domain_tool_ids ?? []),
          ...(route.method_contributions ?? []).filter((contribution) => activeMethodIds.has(contribution.method_id))
            .flatMap((contribution) => [
              ...(contribution.task_linked_domain_item_ids ?? []),
              ...(contribution.available_item_ids ?? []),
              ...(contribution.domain_downstream_item_ids ?? []),
              ...(contribution.tool_ids ?? []),
              ...(contribution.domain_tool_ids ?? []),
            ]),
        ]);
        const aggregateOnlyIds = (route.domain_downstream_item_ids ?? [])
          .filter((itemId) => !explicitlyRoutedDomainIds.has(itemId));
        for (const itemId of aggregateOnlyIds) {
          expect(projection.domainItemIdsByArea[route.area_id] ?? []).not.toContain(itemId);
        }
      }
    }
  });

  it("matches every single-method area, role, item, tool, and task route declared by the graph", () => {
    const graph = d078GraphDataForTests();
    expect(graph.method_node_ids).toHaveLength(23);
    for (const methodId of graph.method_node_ids) {
      const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, methodId);
      const projection = projectD078Route(methodSelection);
      for (const area of projection.visibleAreas) expectAreaContributionsStayWithTheirOwningArea(graph, area);
      const areaRows = graph.method_area_routes.filter((row) => row.method_id === methodId);
      const roleRows = graph.method_area_role_routes.filter((row) => row.method_id === methodId);
      const expectedAreas = new Set(areaRows.map((row) => row.area_id));
      const actualAreas = new Set(projection.visibleAreas.map((area) => area.areaId));
      expect(actualAreas).toEqual(expectedAreas);

      const actualRoles = new Set(projection.visibleRoles.map((role) => `${role.areaId}::${role.roleId}`));
      // Method fit alone opens area choice, not every role card. Role cards
      // appear only after an exact work-family context is selected or
      // inherited from a selected domain item.
      expect(actualRoles).toEqual(new Set());
      expect(projection.visibleAreas.every((area) => area.supportingMethodIds.includes(methodId))).toBe(true);

      for (const route of areaRows) {
        const isAvailableForSelection = (id: string) =>
          graph.nodes_by_id[id]?.student_visible === true
          && graph.nodes_by_id[id]?.student_selectable !== false
          && graph.nodes_by_id[id]?.approval !== "unapproved"
          && ((graph.nodes_by_id[id]?.required_selected_domain_item_ids ?? []) as string[])
            .every((requiredId: string) => methodSelection.addedItemIds.includes(requiredId));
        const expectedTaskFamilies = (route.task_family_ids ?? []).filter((familyId) =>
          isAvailableForSelection(familyId),
        );
        expect(projection.taskFamilyIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(expectedTaskFamilies));
        for (const familyId of route.task_family_ids ?? []) {
          if (!expectedTaskFamilies.includes(familyId)) {
            expect(projection.taskFamilyIdsByArea[route.area_id] ?? []).not.toContain(familyId);
          }
        }
        const expectedUnownedAreaItems = (route.area_item_ids ?? []).filter(isAvailableForSelection)
          .filter((id) => familiesOwningAreaItem(graph, route.area_id, id).length === 0);
        expect(projection.areaItemIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(expectedUnownedAreaItems));
        expect(projection.explanatoryItemIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(
          (route.explanatory_item_ids ?? []).filter(isAvailableForSelection),
        ));
        const declared = [
          ...(route.task_linked_domain_item_ids ?? []),
          ...(route.available_item_ids ?? []),
          ...(route.domain_downstream_item_ids ?? []),
        ];
        for (const id of declared) {
          if (!isAvailableForSelection(id)) continue;
          if (familiesOwningAreaItem(graph, route.area_id, id).length) continue;
          const node = graph.nodes_by_id[id];
          if (isToolNode(node)) {
            expect(projection.toolIds).toContain(id);
          } else if (id.startsWith("area-item:") || id.startsWith("area_enrichment_item:") || id.startsWith("area_learning_item:")) {
            expect(projection.areaItemIdsByArea[route.area_id] ?? []).toContain(id);
          } else {
            expect(projection.domainItemIds).toContain(id);
          }
        }
        for (const id of [...(route.tool_ids ?? []), ...(route.domain_tool_ids ?? [])]) {
          if (!isAvailableForSelection(id)) continue;
          if (familiesOwningAreaItem(graph, route.area_id, id).length) {
            expect(projection.toolIdsByArea[route.area_id] ?? []).not.toContain(id);
            expect(projection.toolIds).not.toContain(id);
          } else {
            expectRouteItemProjected(graph, projection, methodSelection, route.area_id, id);
          }
        }
      }

      for (const route of areaRows) {
        const matchingRoleRoutes = roleRows.filter((row) => row.area_id === route.area_id);
        for (const familyId of route.task_family_ids ?? []) {
          const familySelection = selectFamilyWithPrerequisites(methodSelection, route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const focusedArea = familyProjection.visibleAreas.find((area) => area.areaId === route.area_id);
          const selectedFamilies = [
            ...(focusedArea?.selectedDomainContextFamilyIds ?? []),
            ...(familySelection.taskFamilyIdsByArea?.[route.area_id] ?? []),
          ];
          const expectedFamilyRoles = reviewedFamilyRoleIds(
            graph,
            route.area_id,
            selectedFamilies,
            matchingRoleRoutes.map((row) => row.role_id),
          );
          const actualFamilyRoles = familyProjection.visibleRoles
            .filter((role) => role.areaId === route.area_id)
            .map((role) => role.roleId)
            .sort();
          expect(actualFamilyRoles).toEqual(expectedFamilyRoles);
          if (selectedFamilies.includes(familyId)) {
            const familyItemIds = reviewedFamilyAreaItemIds(graph, route.area_id, selectedFamilies);
            const familyLearningIds = familyItemIds.filter((itemId) => !isToolNode(graph.nodes_by_id[itemId]));
            const familyToolIds = familyItemIds.filter((itemId) => isToolNode(graph.nodes_by_id[itemId]));
            expect(familyProjection.areaItemIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(familyLearningIds));
            for (const id of familyToolIds) {
              expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
            }
            for (const id of familyItemIds) expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
          }
          for (const role of familyProjection.visibleRoles.filter((entry) => entry.areaId === route.area_id)) {
            expect(role.fitClaim).toBe("not_inferred_from_area_membership");
          }
        }
      }
    }
  });

  it("allows graph-declared area-specific downstream items to be added and removed on their route", () => {
    const graph = d078GraphDataForTests();
    let exercised = 0;
    for (const methodId of graph.method_node_ids) {
      for (const route of graph.method_area_routes.filter((row) => row.method_id === methodId)) {
        const selectedMethod = selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, methodId), route.area_id);
        for (const familyId of route.task_family_ids ?? []) {
          const familySelection = selectFamilyWithPrerequisites(selectedMethod, route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const candidates = reviewedFamilyAreaItemIds(graph, route.area_id, [familyId])
            .filter((id) => id.startsWith("area_enrichment_item:") || id.startsWith("area_learning_item:"));
          const selectableIds = new Set(selectableD078ItemIds(familyProjection, route.area_id, familySelection));
          for (const candidate of candidates) {
            expect(familyProjection.taskFamilyIdsByArea[route.area_id] ?? []).toContain(familyId);
            expect(selectableIds).toContain(candidate);
            const added = toggleD078AddedItem(familySelection, candidate);
            expect(added.addedItemIds).toContain(candidate);
            expect(toggleD078AddedItem(added, candidate).addedItemIds).not.toContain(candidate);
            exercised += 1;
          }
          if (candidates.length) {
            const sampleAdded = toggleD078AddedItem(familySelection, candidates[0]);
            expect(projectD078Route(sampleAdded).orphanedItemIds).not.toContain(candidates[0]);
          }
        }
      }
    }
    expect(exercised).toBeGreaterThan(0);
  });

  it("projects every combination's declared area and role routes without crossing unrelated method routes", () => {
    const graph = d078GraphDataForTests();
    expect(graph.combination_designs).toHaveLength(9);
    for (const combo of graph.combination_designs) {
      const projection = projectD078Route(selectDesign(combo.id));
      for (const area of projection.visibleAreas) expectAreaContributionsStayWithTheirOwningArea(graph, area);
      const explicitAreaRows = graph.combination_area_routes.filter((row) => row.combination_id === combo.id);
      const expectedAreaIds = new Set(explicitAreaRows.length
        ? explicitAreaRows.map((row) => row.area_id)
        : graph.method_area_routes
          .filter((row) => [combo.required_method_ids[0], combo.selectable_component_method_ids[0]].includes(row.method_id))
          .map((row) => row.area_id)
          .filter((areaId) => [combo.required_method_ids[0], combo.selectable_component_method_ids[0]].every((methodId) =>
            graph.method_area_routes.some((row) => row.method_id === methodId && row.area_id === areaId))));
      expect(new Set(projection.visibleAreas.map((area) => area.areaId))).toEqual(expectedAreaIds);

      const actualRoleKeys = new Set(projection.visibleRoles.map((role) => `${role.areaId}::${role.roleId}`));
      expect(actualRoleKeys).toEqual(new Set());

      for (const route of explicitAreaRows) {
        expect(projection.taskFamilyIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(route.task_family_ids ?? []));
        expect(projection.visibleAreas.find((area) => area.areaId === route.area_id)?.taskFamilyIds)
          .toEqual(expect.arrayContaining(route.task_family_ids ?? []));
        expect(projection.visibleRoles.filter((role) => role.areaId === route.area_id)).toEqual([]);
        const allowedRoleIds = graph.combination_area_role_routes
          .filter((roleRoute) => roleRoute.combination_id === combo.id && roleRoute.area_id === route.area_id)
          .map((roleRoute) => roleRoute.role_id);
        for (const familyId of route.task_family_ids ?? []) {
          const familySelection = selectFamilyWithPrerequisites(selectDesign(combo.id), route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const actualFamilyRoles = familyProjection.visibleRoles
            .filter((role) => role.areaId === route.area_id)
            .map((role) => role.roleId)
            .sort();
          const focusedArea = familyProjection.visibleAreas.find((area) => area.areaId === route.area_id);
          const selectedFamilies = [
            ...(focusedArea?.selectedDomainContextFamilyIds ?? []),
            ...(familySelection.taskFamilyIdsByArea?.[route.area_id] ?? []),
          ];
          expect(actualFamilyRoles).toEqual(reviewedFamilyRoleIds(graph, route.area_id, selectedFamilies, allowedRoleIds));
          const expectedAreaItems = reviewedFamilyAreaItemIds(graph, route.area_id, selectedFamilies);
          expect(familyProjection.areaItemIdsByArea[route.area_id] ?? []).toEqual(expect.arrayContaining(
            expectedAreaItems.filter((id) => !isToolNode(graph.nodes_by_id[id])),
          ));
          for (const id of expectedAreaItems) {
            expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
            if (isToolNode(graph.nodes_by_id[id])) {
              expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
              expect(focusedArea?.areaToolIdsByTaskFamily[familyId] ?? []).toContain(id);
            }
          }
        }
        for (const contribution of route.method_contributions ?? []) {
          for (const field of ["area_item_ids", "task_linked_domain_item_ids", "available_item_ids", "domain_downstream_item_ids"] as const) {
            for (const id of contribution[field] ?? []) {
              if (!familiesOwningAreaItem(graph, route.area_id, id).length) {
                expectRouteItemProjected(graph, projection, selectDesign(combo.id), route.area_id, id);
              }
            }
          }
          for (const id of contribution.tool_ids ?? []) {
            if (!isAreaStageNode(id, graph.nodes_by_id[id]) || !(contribution.task_family_ids ?? []).length) {
              expectRouteItemProjected(graph, projection, selectDesign(combo.id), route.area_id, id);
              continue;
            }
            // A tool carried by a method contribution with task-family owners
            // is an area-stage choice: it appears after one of those work
            // families is selected, not before the family choice.
            expect(selectableD078ItemIds(projection, route.area_id, selectDesign(combo.id))).not.toContain(id);
            for (const familyId of contribution.task_family_ids ?? []) {
              const familySelection = selectFamilyWithPrerequisites(selectDesign(combo.id), route.area_id, familyId, graph);
              const familyProjection = projectD078Route(familySelection);
              if (graph.nodes_by_id[id]?.area_id && graph.nodes_by_id[id].area_id !== route.area_id) {
                expectRouteItemProjected(graph, familyProjection, familySelection, route.area_id, id);
                continue;
              }
              expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
              expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
            }
          }
          for (const id of contribution.domain_tool_ids ?? []) {
            expectRouteItemProjected(graph, projection, selectDesign(combo.id), route.area_id, id);
          }
          const contributionCard = projection.visibleAreas.find((area) => area.areaId === route.area_id)
            ?.methodContributions.find((entry) => entry.methodId === contribution.method_id);
          expect(contributionCard).toBeTruthy();
          expect(contributionCard?.itemIds).toEqual(expect.arrayContaining([
            ...(contribution.area_item_ids ?? []),
            ...(contribution.task_linked_domain_item_ids ?? []),
            ...(contribution.available_item_ids ?? []),
            ...(contribution.domain_downstream_item_ids ?? []),
          ].filter((id) => {
            const item = graph.nodes_by_id[id];
            return !isAreaStageNode(id, item)
              && item?.student_visible === true && item.student_selectable !== false && item.approval !== "unapproved"
              && (!Array.isArray(item.required_selected_domain_item_ids)
                || item.required_selected_domain_item_ids.every((requiredId) => selectDesign(combo.id).addedItemIds.includes(String(requiredId))));
          })));
        }
      }
    }
  });

  it("projects every eligible item and tool declared by every single-method area route", () => {
    const graph = d078GraphDataForTests();
    for (const methodId of graph.method_node_ids) {
      const selection = toggleD078Method(INITIAL_D078_SELECTION, methodId);
      const projection = projectD078Route(selection);
      for (const area of projection.visibleAreas) expectAreaContributionsStayWithTheirOwningArea(graph, area);
      const methodRoutes = graph.method_area_routes.filter((route) => route.method_id === methodId);
      expect(projection.visibleAreas.map((area) => area.areaId)).toEqual(expect.arrayContaining(methodRoutes.map((route) => route.area_id)));
      for (const route of methodRoutes) {
        const routeItems = [
          ...(route.area_item_ids ?? []),
          ...(route.task_linked_domain_item_ids ?? []),
          ...(route.available_item_ids ?? []),
          ...(route.domain_downstream_item_ids ?? []),
        ];
        for (const id of routeItems) {
          const owners = familiesOwningAreaItem(graph, route.area_id, id);
          if (!owners.length) expectRouteItemProjected(graph, projection, selection, route.area_id, id);
        }
        for (const id of route.tool_ids ?? []) {
          if (!isAreaStageNode(id, graph.nodes_by_id[id]) || !(route.task_family_ids ?? []).length) {
            expectRouteItemProjected(graph, projection, selection, route.area_id, id);
            continue;
          }
          expect(selectableD078ItemIds(projection, route.area_id, selection)).not.toContain(id);
        }
        for (const id of route.domain_tool_ids ?? []) {
          expectRouteItemProjected(graph, projection, selection, route.area_id, id);
        }
        for (const familyId of route.task_family_ids ?? []) {
          const familySelection = selectFamilyWithPrerequisites(selection, route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const expectedItems = reviewedFamilyAreaItemIds(graph, route.area_id, [familyId]);
          expect(familyProjection.areaItemIdsByArea[route.area_id] ?? [])
            .toEqual(expect.arrayContaining(expectedItems.filter((id) => !isToolNode(graph.nodes_by_id[id]))));
          for (const id of expectedItems) {
            expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
            if (isToolNode(graph.nodes_by_id[id])) expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
          }
          if (route.task_family_ids?.length) {
            for (const id of route.tool_ids ?? []) {
              if (isAreaStageNode(id, graph.nodes_by_id[id]) && graph.nodes_by_id[id]?.area_id && graph.nodes_by_id[id].area_id !== route.area_id) {
                expectRouteItemProjected(graph, familyProjection, familySelection, route.area_id, id);
                continue;
              }
              expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
              if (isAreaStageNode(id, graph.nodes_by_id[id])) expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
            }
          }
        }
      }
    }
  });

  it("projects all 15 exact Participatory component variants without dropping contribution items or borrowing sibling variants", () => {
    const graph = d078GraphDataForTests();
    const design = graph.combination_designs.find((row) => row.id === PARTICIPATORY)!;
    expect(design.component_route_variants).toHaveLength(15);
    for (const variant of design.component_route_variants ?? []) {
      const selection = selectDesignVariant(design.id, variant.selected_component_method_ids);
      expect(selection.methodIds).toEqual([]);
      expect(new Set(selection.componentMethodIds[design.id])).toEqual(new Set(variant.selected_component_method_ids));
      const projection = projectD078Route(selection);
      expect(new Set(projection.visibleAreas.map((area) => area.areaId)))
        .toEqual(new Set(variant.area_routes.map((route) => route.area_id)));
      expect(projection.visibleRoles).toEqual([]);
      for (const route of variant.area_routes) {
        const familyIds = [...new Set([
          ...(route.task_family_ids ?? []),
          ...route.method_contributions.flatMap((contribution) => contribution.task_family_ids ?? []),
        ])];
        for (const contribution of route.method_contributions) {
          for (const field of ["area_item_ids", "task_linked_domain_item_ids", "available_item_ids", "domain_downstream_item_ids"] as const) {
            for (const id of contribution[field] ?? []) {
              if (!familiesOwningAreaItem(graph, route.area_id, id).length) {
                expectRouteItemProjected(graph, projection, selection, route.area_id, id);
              }
            }
          }
          for (const id of contribution.tool_ids ?? []) {
            if (!isAreaStageNode(id, graph.nodes_by_id[id]) || !(contribution.task_family_ids ?? []).length) {
              expectRouteItemProjected(graph, projection, selection, route.area_id, id);
              continue;
            }
            expect(selectableD078ItemIds(projection, route.area_id, selection)).not.toContain(id);
          }
          for (const id of contribution.domain_tool_ids ?? []) {
            expectRouteItemProjected(graph, projection, selection, route.area_id, id);
          }
        }
        for (const familyId of familyIds) {
          const familySelection = selectFamilyWithPrerequisites(selection, route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const familyItems = reviewedFamilyAreaItemIds(graph, route.area_id, [familyId]);
          expect(familyProjection.areaItemIdsByArea[route.area_id] ?? [])
            .toEqual(expect.arrayContaining(familyItems.filter((id) => !isToolNode(graph.nodes_by_id[id]))));
          for (const id of familyItems) {
            expectRouteItemProjected(graph, familyProjection, familySelection, route.area_id, id);
          }
          const contribution = route.method_contributions.find((entry) => entry.task_family_ids?.includes(familyId));
          for (const id of contribution?.tool_ids ?? []) {
            if (isAreaStageNode(id, graph.nodes_by_id[id]) && graph.nodes_by_id[id]?.area_id && graph.nodes_by_id[id].area_id !== route.area_id) {
              expectRouteItemProjected(graph, familyProjection, familySelection, route.area_id, id);
              continue;
            }
            expect(selectableD078ItemIds(familyProjection, route.area_id, familySelection)).toContain(id);
            if (isAreaStageNode(id, graph.nodes_by_id[id])) expect(familyProjection.toolIdsByArea[route.area_id] ?? []).toContain(id);
          }
          const roleIds = reviewedFamilyRoleIds(graph, route.area_id, [familyId]);
          for (const roleId of roleIds) {
            expect(familyProjection.visibleRoles.find((role) => role.areaId === route.area_id && role.roleId === roleId)?.taskContexts)
              .toEqual(expect.arrayContaining([expect.objectContaining({ familyId })]));
          }
        }
      }
      for (const sibling of design.component_route_variants ?? []) {
        if (sibling.id === variant.id) continue;
        const siblingAreaIds = new Set(sibling.area_routes.map((route) => route.area_id));
        expect(projection.visibleAreas.some((area) => siblingAreaIds.has(area.areaId))).toBe(
          variant.area_routes.some((route) => siblingAreaIds.has(route.area_id)),
        );
      }
    }
  });

  it("exposes the approved thematic/codebook area item on relevant Sociology method routes", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const areaId = "D078:sociology-social-anthropology";
    const graph = d078GraphDataForTests();
    const familyId = familiesOwningAreaItem(graph, areaId, THEMATIC_CODEBOOK)[0];
    expect(familyId).toBeTruthy();
    const focused = selectFamilyWithPrerequisites(selection, areaId, familyId!, graph);
    const projection = projectD078Route(focused);
    expect(projection.areaItemIdsByArea[areaId]).toContain(THEMATIC_CODEBOOK);
    expect(projectD078Route(toggleD078AddedItem(focused, THEMATIC_CODEBOOK)).orphanedItemIds).toEqual([]);
  });

  it("keeps method learning before area-owned items on an explicit combination route", () => {
    const combination = selectDesign("combo:document-and-interview-elicitation");
    const selection = selectD078Area(combination, "D078:sociology-social-anthropology");
    const combinationOnly = projectD078Route(selection);
    expect(combinationOnly.methods.every((method) => !method.selected)).toBe(true);
    expect(combinationOnly.foundations.map((item) => item.id)).toContain("domain-item:d078-evaluate-evidence-and-limits");
    expect(combinationOnly.toolIds).toContain("domain-item:d078-nvivo-tool");
    const interviewContribution = combinationOnly.visibleAreas
      .find((area) => area.areaId === selection.areaId)?.methodContributions
      .find((item) => item.methodId === INTERVIEWS);
    expect(interviewContribution?.itemIds).not.toContain(THEMATIC_CODEBOOK);
    const graph = d078GraphDataForTests();
    const sociologyRoute = graph.combination_designs
      .find((design) => design.id === "combo:document-and-interview-elicitation")?.area_routes
      .find((route) => route.area_id === selection.areaId);
    expect(sociologyRoute?.task_family_ids.some((familyId) =>
      graph.typed_relationship_edges.some((edge) =>
        edge.relationship === "task_has_area_learning_item"
        && edge.sourceId === familyId
        && edge.targetId === THEMATIC_CODEBOOK,
      ),
    )).toBe(true);
    const sociologyFamilyId = familiesOwningAreaItem(graph, selection.areaId!, THEMATIC_CODEBOOK)
      .find((familyId) => sociologyRoute?.task_family_ids.includes(familyId));
    expect(sociologyFamilyId).toBeTruthy();
    const familyFocusedCombination = selectFamilyWithPrerequisites(combination, selection.areaId!, sociologyFamilyId!, graph);
    expect(projectD078Route(familyFocusedCombination).areaItemIdsByArea[selection.areaId!]).toContain(THEMATIC_CODEBOOK);

    const explicitlySelectedMethod = toggleD078Method(combination, INTERVIEWS);
    const withMethodRouteSelection = selectFamilyWithPrerequisites(explicitlySelectedMethod, "D078:sociology-social-anthropology", sociologyFamilyId!, graph);
    const withMethodRoute = projectD078Route(withMethodRouteSelection);
    expect(withMethodRoute.methods.find((method) => method.id === INTERVIEWS)?.selected).toBe(true);
    expect(withMethodRoute.areaItemIdsByArea[selection.areaId!]).toContain(THEMATIC_CODEBOOK);
  });

  it("shows only the four areas evidenced for Interviews", () => {
    const projection = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    expect(sortedAreas(projection.visibleAreas.map((area) => area.areaId))).toEqual(sortedAreas([
      "D078:politics-governance-public-policy",
      "D078:psychology-social-behaviour",
      "D078:social-research-evaluation",
      "D078:sociology-social-anthropology",
    ]));
  });

  it("filters area learning and reveals only graph-linked role context for a selected task family", () => {
    const areaId = "D078:sociology-social-anthropology";
    const familyId = "area-task:d078-social-anthro-qualitative-and-mixed-analysis";
    const generalSelection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const generalProjection = projectD078Route(generalSelection);
    const generalAreaItems = generalProjection.areaItemIdsByArea[areaId];
    expect(generalAreaItems).toEqual([]);
    expect(generalProjection.visibleRoles).toEqual([]);

    const focusedSelection = toggleD078TaskFamily(generalSelection, areaId, familyId);
    expect(focusedSelection.taskFamilyIdsByArea?.[areaId]).toEqual([familyId]);
    const focusedProjection = projectD078Route(focusedSelection);
    const graph = d078GraphDataForTests();
    const linkedAreaItems = reviewedFamilyAreaItemIds(graph, areaId, [familyId])
      .filter((id) => !isToolNode(graph.nodes_by_id[id]));
    expect(focusedProjection.areaItemIdsByArea[areaId]).toEqual([...new Set(linkedAreaItems)]);
    expect(focusedProjection.areaItemIdsByArea[areaId].length).toBeGreaterThan(0);

    const anthropologistId = "role:D078:19:anthropologist";
    const anthropologist = focusedProjection.visibleRoles.find((role) => role.roleId === anthropologistId && role.areaId === areaId);
    expect(anthropologist?.taskContexts.map((context) => context.familyId)).toContain(familyId);
    expect(anthropologist?.taskContexts.every((context) => context.familyId === familyId)).toBe(true);
    expect(anthropologist?.taskContexts.every((context) => Boolean(context.explanation))).toBe(true);

    const restoredSelection = toggleD078TaskFamily(focusedSelection, areaId, familyId);
    const restoredProjection = projectD078Route(restoredSelection);
    expect(restoredProjection.areaItemIdsByArea[areaId]).toEqual([]);
    expect(restoredProjection.visibleRoles).toEqual([]);
  });

  it("combines multiple selected task families into one deduplicated area path while preserving each role context", () => {
    const areaId = "D078:sociology-social-anthropology";
    const familyIds = [
      "area-task:d078-social-anthro-qualitative-and-mixed-analysis",
      "area-task:d078-social-anthro-fieldwork-and-community-evidence",
    ];
    const graph = d078GraphDataForTests();
    const base = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const areaSelection = selectD078Area(base, areaId);
    const selected = familyIds.reduce((state, id) => toggleD078TaskFamily(state, areaId, id), areaSelection);
    expect(selected.taskFamilyIdsByArea?.[areaId]).toEqual(familyIds);

    const projection = projectD078Route(selected);
    const generalItems = projectD078Route(areaSelection).areaItemIdsByArea[areaId];
    const acceptedEvidence: Record<string, string[]> = {
      reviewed_area_task_item_synthesis: ["area_task_evidence", "area_item_evidence"],
      reviewed_internal_task_learning_concept_to_existing_canonical_item: ["area_item_evidence"],
      official_casevo_project_and_paper_plus_existing_abm_area_route: ["tool_capability_evidence", "area_task_route_context"],
      reviewed_peer_method_paper_and_project_learning_material: ["area_item_evidence", "task_specific_learning_resource"],
      reviewed_canonical_domain_tool_area_context: ["domain_item_evidence", "area_task_evidence"],
    };
    const reviewedAreaEdges = graph.typed_relationship_edges.filter((edge) => {
      const target = graph.nodes_by_id[edge.targetId];
      const sourceRoles = acceptedEvidence[edge.evidenceBasis ?? ""] ?? [];
      return edge.relationship === "task_has_area_learning_item"
        && edge.status === "resolved_ready_for_use"
        && sourceRoles.length > 0
        && target?.area_id === areaId
        && target.student_visible === true
        && target.student_selectable !== false
        && target.approval !== "unapproved"
        && edge.sourceReferences?.some((ref) => sourceRoles.includes(String(ref.source_role ?? ""))
          && Boolean(String(ref.url ?? "").trim() || String(ref.locator ?? "").trim()));
    });
    const linkedItemIds = reviewedAreaEdges
      .filter((edge) => familyIds.includes(edge.sourceId))
      .map((edge) => edge.targetId)
      .filter((id) => generalItems.includes(id));
    const allRouteLinkedIds = new Set(reviewedAreaEdges.map((edge) => edge.targetId));
    const generalUnlinkedIds = generalItems.filter((id) => !allRouteLinkedIds.has(id));
    const selectedFamilyItems = reviewedFamilyAreaItemIds(graph, areaId, familyIds)
      .filter((id) => !isToolNode(graph.nodes_by_id[id]));
    expect(sortedAreas(projection.areaItemIdsByArea[areaId]))
      .toEqual(sortedAreas([...new Set([...selectedFamilyItems, ...generalUnlinkedIds])]));

    const anthropologist = projection.visibleRoles.find((role) => role.roleId === "role:D078:19:anthropologist" && role.areaId === areaId);
    expect(anthropologist?.taskContexts.map((context) => context.familyId)).toEqual(expect.arrayContaining(familyIds));
    expect(anthropologist?.taskContexts.every((context) => context.selectionBasis === "selected_work_focus")).toBe(true);
    expect(anthropologist?.contextualRoleItemIds).toEqual([...new Set(anthropologist?.taskContexts.flatMap((context) => context.roleItemIds) ?? [])]);
  });

  it("preserves baseline context and applies only the reconciled domain and area task links", () => {
    const graph = d078GraphDataForTests();
    const relation = graph.typed_relationship_edges;
    const linkedRoleIds = (familyId: string) => relation
      .filter((edge) => edge.relationship === "area_task_family_supports_role_task" && edge.sourceId === familyId)
      .map((edge) => graph.nodes_by_id[edge.targetId]?.role_id)
      .filter((id): id is string => typeof id === "string");
    const route = graph.method_area_routes.find((candidate) =>
      (candidate.task_family_ids ?? []).some((familyId) =>
        linkedRoleIds(familyId).some((roleId) => graph.method_area_role_routes.some((roleRoute) =>
          roleRoute.method_id === candidate.method_id && roleRoute.area_id === candidate.area_id && roleRoute.role_id === roleId,
        ))
        && relation.some((edge) => edge.relationship === "domain_item_supports_area_task"
          && edge.targetId === familyId
          && [...(candidate.domain_downstream_item_ids ?? []), ...(candidate.available_item_ids ?? []), ...(candidate.task_linked_domain_item_ids ?? [])].includes(edge.sourceId)),
      ),
    );
    expect(route).toBeTruthy();
    const familyId = route!.task_family_ids.find((id) =>
      linkedRoleIds(id).some((roleId) => graph.method_area_role_routes.some((roleRoute) =>
        roleRoute.method_id === route!.method_id && roleRoute.area_id === route!.area_id && roleRoute.role_id === roleId,
      ))
      && relation.some((edge) => edge.relationship === "domain_item_supports_area_task" && edge.targetId === id),
    )!;
    const domainEdge = relation.find((edge) => edge.relationship === "domain_item_supports_area_task" && edge.targetId === familyId)!;
    const areaId = route!.area_id;
    const roleId = linkedRoleIds(familyId).find((id) => graph.method_area_role_routes.some((roleRoute) =>
      roleRoute.method_id === route!.method_id && roleRoute.area_id === areaId && roleRoute.role_id === id,
    ))!;

    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, route!.method_id);
    const baseline = projectD078Route(selectD078Area(methodSelection, areaId));
    expect(baseline.visibleRoles).toEqual([]);

    const domainSelected = projectD078Route(selectD078Area({
      ...methodSelection,
      addedItemIds: [domainEdge.sourceId],
    }, areaId));
    expect(domainSelected.visibleAreas.map((area) => area.areaId).sort()).toEqual(baseline.visibleAreas.map((area) => area.areaId).sort());
    expect(domainSelected.visibleRoles.map((role) => role.roleId)).toContain(roleId);
    expect(domainSelected.visibleAreas.find((area) => area.areaId === areaId)?.selectedDomainContextFamilyIds).toContain(familyId);
    const selectedArea = domainSelected.visibleAreas.find((area) => area.areaId === areaId)!;
    const areaItemsForSelectedContext = (selectedArea.areaItemIdsByTaskFamily[familyId] ?? [])
      .filter((id) => !isToolNode(graph.nodes_by_id[id]));
    expect(areaItemsForSelectedContext.length).toBeGreaterThan(0);
    expect(areaItemsForSelectedContext.every((id) => domainSelected.areaItemIdsByArea[areaId].includes(id))).toBe(true);
    const areaToolsForSelectedContext = selectedArea.areaToolIdsByTaskFamily[familyId] ?? [];
    expect(areaToolsForSelectedContext.every((id) => domainSelected.toolIdsByArea[areaId].includes(id))).toBe(true);
    expect(domainSelected.visibleRoles.find((role) => role.roleId === roleId && role.areaId === areaId)?.taskContexts)
      .toEqual(expect.arrayContaining([expect.objectContaining({ familyId, selectionBasis: "selected_domain_learning" })]));

    const areaItemEdge = relation.find((edge) => edge.relationship === "task_has_area_learning_item"
      && edge.sourceId === familyId
      && (route!.area_item_ids ?? []).includes(edge.targetId));
    expect(areaItemEdge).toBeTruthy();
    const areaFocusedSelection = toggleD078TaskFamily(selectD078Area(methodSelection, areaId), areaId, familyId);
    const areaSelected = projectD078Route(toggleD078AddedItem(areaFocusedSelection, areaItemEdge!.targetId));
    expect(areaSelected.visibleRoles.map((role) => role.roleId)).toContain(roleId);
    expect(areaSelected.visibleRoles.find((role) => role.roleId === roleId && role.areaId === areaId)?.taskContexts)
      .toEqual(expect.arrayContaining([expect.objectContaining({ familyId, selectionBasis: "selected_work_focus" })]));
  });

  it("reveals Geographical Random Forest and matching role contexts only after selecting its area work family", () => {
    const areaId = "D078:human-geography-population";
    const familyId = "area-task:d078-human-geography-population-spatial-patterns";
    const itemId = "area_enrichment_item:d078-human-geography-geographical-random-forest";
    const areaSelection = selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL), areaId);
    const baseline = projectD078Route(areaSelection);
    expect(baseline.areaItemIdsByArea[areaId]).not.toContain(itemId);
    expect(baseline.visibleRoles).toEqual([]);

    const withFamily = toggleD078TaskFamily(areaSelection, areaId, familyId);
    const familyProjection = projectD078Route(withFamily);
    expect(familyProjection.areaItemIdsByArea[areaId]).toContain(itemId);
    const selected = projectD078Route(toggleD078AddedItem(withFamily, itemId));
    for (const roleId of ["role:D078:22:geographer", "role:D078:24:demographer"]) {
      const role = selected.visibleRoles.find((candidate) => candidate.roleId === roleId && candidate.areaId === areaId);
      expect(role?.taskContexts).toEqual(expect.arrayContaining([
        expect.objectContaining({ familyId, selectionBasis: "selected_work_focus" }),
      ]));
    }
  });

  it("keeps role work hidden until the learner selects a reviewed area work context", () => {
    const graph = d078GraphDataForTests();
    const relation = graph.typed_relationship_edges;
    const route = graph.method_area_routes.find((candidate) =>
      (candidate.task_family_ids ?? []).some((familyId) =>
        relation.filter((edge) => edge.relationship === "area_task_family_supports_role_task" && edge.sourceId === familyId)
          .some((edge) => graph.nodes_by_id[edge.targetId]?.role_id && graph.method_area_role_routes.some((roleRoute) =>
            roleRoute.method_id === candidate.method_id && roleRoute.area_id === candidate.area_id
              && roleRoute.role_id === graph.nodes_by_id[edge.targetId]?.role_id,
          )),
      ),
    );
    expect(route).toBeTruthy();
    const familyId = route!.task_family_ids.find((id) =>
      relation.filter((edge) => edge.relationship === "area_task_family_supports_role_task" && edge.sourceId === id)
        .some((edge) => graph.method_area_role_routes.some((roleRoute) =>
          roleRoute.method_id === route!.method_id && roleRoute.area_id === route!.area_id
            && roleRoute.role_id === graph.nodes_by_id[edge.targetId]?.role_id,
        )),
    )!;
    const roleTaskEdge = relation.find((edge) => edge.relationship === "area_task_family_supports_role_task"
      && edge.sourceId === familyId
      && graph.method_area_role_routes.some((roleRoute) => roleRoute.method_id === route!.method_id
        && roleRoute.area_id === route!.area_id
        && roleRoute.role_id === graph.nodes_by_id[edge.targetId]?.role_id));
    const roleId = graph.nodes_by_id[roleTaskEdge!.targetId].role_id;
    const selection = selectD078Area(toggleD078Method(INITIAL_D078_SELECTION, route!.method_id), route!.area_id);
    const projection = projectD078Route(selection);
    expect(projection.visibleRoles).toEqual([]);
    const focusedSelection = toggleD078TaskFamily(selection, route!.area_id, familyId);
    const focusedProjection = projectD078Route(focusedSelection);
    const role = focusedProjection.visibleRoles.find((entry) => entry.roleId === roleId && entry.areaId === route!.area_id);
    expect(role?.taskContexts).toEqual(expect.arrayContaining([
      expect.objectContaining({ familyId, selectionBasis: "selected_work_focus" }),
    ]));
  });

  it("carries source-backed role work contexts through every declared single and named-combination route", () => {
    const graph = d078GraphDataForTests();
    const relation = graph.typed_relationship_edges;
    const isRoleTaskEvidenceBacked = (edge: typeof relation[number]) =>
      edge.relationship === "area_task_family_supports_role_task"
      && edge.status === "resolved_ready_for_use"
      && edge.evidenceBasis === "reviewed_cross_source_task_scope_synthesis"
      && (edge.sourceReferences ?? []).some((reference) => reference.source_role === "authoritative_work_sources" && Boolean(reference.url))
      && (edge.sourceReferences ?? []).some((reference) => ["evidence", "explanatory_sources", "authoritative_work_source_ids", "explanatory_source_ids"].includes(String(reference.source_role ?? "")));
    const verifyRouteContext = (selection: typeof INITIAL_D078_SELECTION, areaId: string, familyIds: string[], roleIds: string[]) => {
      const eligibleFamilyIds = familyIds.filter((familyId) =>
        ((graph.nodes_by_id[familyId]?.required_selected_domain_item_ids ?? []) as string[])
          .every((requiredId: string) => selection.addedItemIds.includes(requiredId)),
      );
      for (const familyId of eligibleFamilyIds) {
        const familySelection = toggleD078TaskFamily(selectD078Area(selection, areaId), areaId, familyId);
        const projection = projectD078Route(familySelection);
        for (const edge of relation.filter((candidate) => isRoleTaskEvidenceBacked(candidate) && candidate.sourceId === familyId)) {
          const roleTask = graph.nodes_by_id[edge.targetId];
          if (!roleTask?.role_id || !roleIds.includes(roleTask.role_id)) continue;
          expect(projection.visibleRoles.find((role) => role.roleId === roleTask.role_id && role.areaId === areaId)?.taskContexts)
            .toEqual(expect.arrayContaining([expect.objectContaining({ familyId, selectionBasis: "selected_work_focus" })]));
        }
      }
    };

    for (const methodId of graph.method_node_ids) {
      for (const route of graph.method_area_routes.filter((candidate) => candidate.method_id === methodId)) {
        const familyDomainItems = (route.task_family_ids ?? []).flatMap((familyId) =>
          graph.nodes_by_id[familyId]?.required_selected_domain_item_ids ?? [],
        );
        const selection = { ...toggleD078Method(INITIAL_D078_SELECTION, methodId), addedItemIds: [...new Set(familyDomainItems)] };
        const roleIds = graph.method_area_role_routes.filter((candidate) => candidate.method_id === methodId && candidate.area_id === route.area_id).map((candidate) => candidate.role_id);
        verifyRouteContext(selection, route.area_id, route.task_family_ids, roleIds);
      }
    }
    for (const design of graph.combination_designs) {
      const selection = selectDesign(design.id);
      for (const route of graph.combination_area_routes.filter((candidate) => candidate.combination_id === design.id)) {
        const familyIds = (route.method_contributions ?? []).flatMap((contribution) => contribution.task_family_ids ?? []);
        const familyDomainItems = familyIds.flatMap((familyId) =>
          graph.nodes_by_id[familyId]?.required_selected_domain_item_ids ?? [],
        );
        verifyRouteContext({ ...selection, addedItemIds: [...new Set(familyDomainItems)] }, route.area_id, familyIds, route.role_ids ?? []);
      }
    }
  });

  it("shows only Computational and Human Geography for Spatial analysis", () => {
    const projection = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, SPATIAL));
    expect(sortedAreas(projection.visibleAreas.map((area) => area.areaId))).toEqual(sortedAreas([
      "D078:computational-digital-social-science",
      "D078:human-geography-population",
    ]));
  });

  it("holds downstream until a multi-method selection resolves to a named design", () => {
    const selection = toggleD078Method(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), SPATIAL);
    const projection = projectD078Route(selection);
    expect(projection.visibleAreas).toEqual([]);
    expect(projection.hiddenBecause).toBe("unsupported_method_combination");
    expect(projection.combinations.find((combo) => combo.id === INTERVIEW_OBSERVATION)?.selected).toBe(false);
  });

  it("reveals graph-supported combined designs from a single selected method and restores components when backing out", () => {
    const singleInterview = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    expect(singleInterview.combinations.filter((combo) => combo.matchStatus === "partial").map((combo) => combo.id)).toEqual(expect.arrayContaining([
      "combo:explanatory-sequential",
      "combo:convergent-survey-interview",
      "combo:interview-and-observation",
      "combo:document-and-interview-elicitation",
    ]));

    const pair = toggleD078Method(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS), SURVEY);
    const chosen = toggleD078Combination(pair, "combo:convergent-survey-interview");
    expect(chosen.methodIds).toEqual([]);
    expect(projectD078Route(chosen).visibleAreas.length).toBeGreaterThan(0);
    const changed = toggleD078Combination(chosen, "combo:convergent-survey-interview");
    expect(new Set(changed.methodIds)).toEqual(new Set([INTERVIEWS, SURVEY]));
    expect(changed.combinationIds).toEqual([]);
    expect(projectD078Route(changed).visibleAreas).toEqual([]);
  });

  it("uses the named interview-and-observation design's own five area routes", () => {
    const selection = selectDesign(INTERVIEW_OBSERVATION);
    const projection = projectD078Route(selection);
    expect(projection.visibleAreas).toHaveLength(3);
    expect(projection.visibleAreas.map((area) => area.areaId)).not.toContain("D078:computational-digital-social-science");
    expect(projection.visibleAreas.map((area) => area.areaId)).not.toContain("D078:economics-applied-analysis");
    expect(projection.methods.every((method) => !method.selected)).toBe(true);
  });

  it("expands only the required participatory method until optional components are selected", () => {
    const design = selectDesign(PARTICIPATORY);
    const required = projectD078Route(design);
    expect(required.visibleAreas.length).toBeLessThanOrEqual(
      projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, "domain-item:participatory-and-action-research"))
        .visibleAreas.length,
    );
    expect(required.methods.every((method) => !method.selected)).toBe(true);

    const withSurvey = toggleD078ComponentMethod(design, PARTICIPATORY, SURVEY);
    const expanded = projectD078Route(withSurvey);
    expect(expanded.visibleAreas.map((area) => area.areaId)).not.toContain("D078:computational-digital-social-science");
    expect(expanded.combinations.find((combo) => combo.id === PARTICIPATORY)?.selectedComponentMethodIds).toContain(SURVEY);
    const withoutSurvey = projectD078Route(toggleD078ComponentMethod(withSurvey, PARTICIPATORY, SURVEY));
    expect(withoutSurvey.visibleAreas.map((area) => area.areaId)).not.toContain("D078:computational-digital-social-science");
  });

  it("projects only shared areas/roles for methods explicitly selected in the participatory design", () => {
    const graph = d078GraphDataForTests();
    const design = graph.combination_designs.find((combo) => combo.id === PARTICIPATORY)!;
    const components = design.selectable_component_method_ids;
    expect(components).toHaveLength(4);
    expect(design.component_route_variants).toHaveLength(15);
    for (let mask = 0; mask < 2 ** components.length; mask += 1) {
      const selectedComponents = components.filter((_, index) => (mask & (1 << index)) !== 0);
      if (!selectedComponents.length) continue;
      const selectedMethods = [design.required_method_ids[0], ...selectedComponents]
        .reduce((state, id) => toggleD078Method(state, id), INITIAL_D078_SELECTION);
      let selection = toggleD078Combination(selectedMethods, PARTICIPATORY);
      const projection = projectD078Route(selection);
      const activeMethods = new Set([...design.required_method_ids, ...selectedComponents]);
      const variant = design.component_route_variants!.find((entry) =>
        [...entry.selected_component_method_ids].sort().join("|") === [...selectedComponents].sort().join("|"));
      expect(variant).toBeTruthy();
      const expectedAreaIds = new Set(variant!.area_routes.map((route) => route.area_id));
      expect(new Set(projection.visibleAreas.map((area) => area.areaId))).toEqual(expectedAreaIds);
      expect(projection.visibleRoles).toEqual([]);
      for (const route of variant!.area_routes) {
        const projected = projection.visibleAreas.find((area) => area.areaId === route.area_id)!;
        expect(new Set(projected.supportingMethodIds)).toEqual(activeMethods);
        const familyIds = [...new Set([
          ...(route.task_family_ids ?? []),
          ...route.method_contributions.flatMap((contribution) => contribution.task_family_ids ?? []),
        ])];
        for (const familyId of familyIds) {
          const familySelection = selectFamilyWithPrerequisites(selection, route.area_id, familyId, graph);
          const familyProjection = projectD078Route(familySelection);
          const focusedArea = familyProjection.visibleAreas.find((area) => area.areaId === route.area_id);
          const selectedFamilies = [
            ...(focusedArea?.selectedDomainContextFamilyIds ?? []),
            ...(familySelection.taskFamilyIdsByArea?.[route.area_id] ?? []),
          ];
          const expectedRoles = reviewedFamilyRoleIds(graph, route.area_id, selectedFamilies, route.role_ids);
          expect(familyProjection.visibleRoles.filter((role) => role.areaId === route.area_id).map((role) => role.roleId).sort())
            .toEqual(expectedRoles);
        }
        for (const contribution of route.method_contributions) {
          const shown = projected.methodContributions.find((entry) => entry.methodId === contribution.method_id);
          expect(shown).toBeTruthy();
          // Area-stage items (area enrichment/learning items, area tools and area
          // foundations) are owned by the area and appear in the area's own
          // sections, not in a method contribution's domain item list.
          const isAreaStageItem = (id: string) => graph.nodes_by_id[id]?.display_stage === "area"
            || /^(area-item|area_enrichment_item|area_learning_item|area_foundation|area_tool_option|area_tool_application_reference):/.test(id);
          const contributedIds = [
            ...(contribution.area_item_ids ?? []),
            ...(contribution.task_linked_domain_item_ids ?? []),
            ...(contribution.available_item_ids ?? []),
          ];
          expect(shown?.itemIds).toEqual(expect.arrayContaining(contributedIds.filter((id) => !isAreaStageItem(id))));
          expect(shown?.itemIds.filter(isAreaStageItem)).toEqual([]);
          expect(shown?.toolIds).toEqual(expect.arrayContaining([
            ...(contribution.tool_ids ?? []), ...(contribution.domain_tool_ids ?? []),
          ]));
        }
      }
      expect(projection.methods.every((method) => !method.selected)).toBe(true);
      expect(projection.combinations.find((combo) => combo.id === PARTICIPATORY)?.selectedComponentMethodIds)
        .toEqual(selectedComponents);
    }
  });

  it("clears an area or role when its last supporting selection is removed", () => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const areaId = "D078:sociology-social-anthropology";
    selection = selectFamilyWithPrerequisites(selection, areaId, "area-task:d078-social-anthro-qualitative-and-mixed-analysis");
    const role = projectD078Route(selection).visibleRoles.find((item) => item.areaId === selection.areaId);
    expect(role).toBeTruthy();
    selection = selectD078Role(selection, role!.roleId);
    expect(projectD078Route(selection).roleItemIds.length).toBeGreaterThan(0);
    const deselected = toggleD078Method(selection, INTERVIEWS);
    const projection = projectD078Route(deselected);
    expect(projection.requestedAreaHidden).toBe(false);
    expect(projection.requestedRoleHidden).toBe(false);
    expect(deselected.areaId).toBeUndefined();
    expect(deselected.roleId).toBeUndefined();
  });

  it("keeps roles outside a hidden area out of the projected path", () => {
    let selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const areaId = "D078:sociology-social-anthropology";
    selection = selectFamilyWithPrerequisites(selection, areaId, "area-task:d078-social-anthro-qualitative-and-mixed-analysis");
    const role = projectD078Route(selection).visibleRoles.find((item) => item.areaId === selection.areaId);
    expect(role).toBeTruthy();
    selection = selectD078Role(selection, role!.roleId);
    const hidden = projectD078Route(toggleD078Method(selection, INTERVIEWS));
    expect(hidden.visibleAreas).toEqual([]);
    expect(hidden.visibleRoles.some((entry) => entry.roleId === role!.roleId)).toBe(false);
    expect(hidden.roleItemIds).toEqual([]);
  });

  it("does not expose role items until the learner opens that role", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS);
    const projection = projectD078Route(selection);
    expect(projection.roleItemIds).toEqual([]);
    expect(projection.methodSpecificRoleItemIds).toEqual([]);
    expect(projection.roleToolIds).toEqual([]);
  });

  it("integrates individually eligible role-owned items into method and combined role routes", () => {
    const graph = d078GraphDataForTests();
    const allRoleRoutes = [
      ...graph.method_area_role_routes,
      ...graph.combination_area_role_routes,
    ];
    const roleIds = new Set(allRoleRoutes.map((route) => route.role_id));

    expect(roleIds.size).toBe(19);
    expect(allRoleRoutes.length).toBeGreaterThan(500);
    for (const route of allRoleRoutes) {
      expect(route.role_item_ids.length).toBeGreaterThan(0);
      expect(route.method_specific_role_item_ids).toEqual([]);
      for (const id of route.role_item_ids) {
        const item = graph.nodes_by_id[id];
        expect(item).toBeTruthy();
        expect(item?.kind).toBe("role_item_candidate");
        expect(item?.student_visible).toBe(true);
        expect(item?.student_display_approved).toBe(true);
      }
    }

  });

  it("shows the selected role’s optional, area-matched tool options and makes them selectable", () => {
    const graph = d078GraphDataForTests();
    const tested = new Set<string>();
    for (const toolRoute of graph.role_tool_routes) {
      const roleRoute = graph.method_area_role_routes.find((route) =>
        route.role_id === toolRoute.role_id
        && toolRoute.area_ids.includes(route.area_id)
        && Boolean(familyForRole(graph, route.area_id, toolRoute.role_id, route.method_id, toolRoute.task_node_id)),
      );
      expect(roleRoute).toBeTruthy();
      let selection = toggleD078Method(INITIAL_D078_SELECTION, roleRoute!.method_id);
      selection = selectD078Area(selection, roleRoute!.area_id);
      const familyId = familyForRole(graph, roleRoute!.area_id, toolRoute.role_id, roleRoute!.method_id, toolRoute.task_node_id);
      expect(familyId).toBeTruthy();
      selection = selectFamilyWithPrerequisites(selection, roleRoute!.area_id, familyId!, graph);
      const visibleRole = projectD078Route(selection).visibleRoles.find((role) => role.roleId === toolRoute.role_id);
      expect(visibleRole).toBeTruthy();
      selection = selectD078Role(selection, toolRoute.role_id);
      const projection = projectD078Route(selection);
      expect(projection.roleToolIds).toContain(toolRoute.tool_node_id);
      expect(projection.roleToolRoutes.every((route) => route.requirement_lane === "useful_optional_edge" && route.requirement_level === "optional")).toBe(true);
      expect(toolRoute.area_ids).toContain(selection.areaId);
      expect(projection.roleToolRoutes.every((route) => route.area_ids.includes(selection.areaId!))).toBe(true);
      const selectable = selectableD078ItemIds(projection, selection.areaId, selection);
      expect(selectable).toContain(toolRoute.tool_node_id);
      const selected = toggleD078AddedItem(selection, toolRoute.tool_node_id);
      expect(selectedD078ItemsForTray(projectD078Route(selected), selected)).toContainEqual({ id: toolRoute.tool_node_id, contextLevel: "role" });
      tested.add(`${toolRoute.role_id}:${toolRoute.tool_node_id}`);
    }
    expect(tested.size).toBe(95);
  });

  it("rejects method-specific role-item identifiers that do not resolve to an approved graph node", () => {
    const projection = projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, INTERVIEWS));
    const methodSpecificItem = "role-method-item:test-method-specific-item";
    const withMethodItem = { ...projection, methodSpecificRoleItemIds: [methodSpecificItem] };

    expect(selectableD078ItemIds(withMethodItem, "D078:sociology-social-anthropology")).not.toContain(methodSpecificItem);
  });

  it("proves every route item is independently selectable/removable and route choices remain visible together", () => {
    const graph = d078GraphDataForTests();
    const startingSelections = graph.method_node_ids.map((methodId) => toggleD078Method(INITIAL_D078_SELECTION, methodId));
    for (const design of graph.combination_designs) {
      if (design.combination_mode === "fixed_evidence_combination") {
        const methods = design.required_method_ids.reduce((state, id) => toggleD078Method(state, id), INITIAL_D078_SELECTION);
        startingSelections.push(toggleD078Combination(methods, design.id));
        continue;
      }
      for (const variant of design.component_route_variants ?? []) {
        const methods = [...design.required_method_ids, ...variant.selected_component_method_ids]
          .reduce((state, id) => toggleD078Method(state, id), INITIAL_D078_SELECTION);
        startingSelections.push(toggleD078Combination(methods, design.id));
      }
    }

    const visited = new Set<string>();
    let routeContextsChecked = 0;
    let candidateOccurrencesChecked = 0;
    const verifyChoiceSet = (routeSelection: typeof INITIAL_D078_SELECTION, areaId: string) => {
      const signature = JSON.stringify({
        methods: routeSelection.methodIds,
        combos: routeSelection.combinationIds,
        components: routeSelection.componentMethodIds,
        addedItemIds: [...routeSelection.addedItemIds].sort(),
        taskFamilies: Object.fromEntries(Object.entries(routeSelection.taskFamilyIdsByArea ?? {})
          .map(([key, values]) => [key, [...values].sort()])),
        areaId,
        roleId: routeSelection.roleId,
      });
      if (visited.has(signature)) return;
      visited.add(signature);
      routeContextsChecked += 1;
      const routeProjection = projectD078Route(routeSelection);
      const eligible = selectableD078ItemIds(routeProjection, areaId, routeSelection);
      const originalEligible = [...eligible].sort();
      const initialItemIds = [...routeSelection.addedItemIds];
      const initialItemSet = new Set(initialItemIds);
      for (const id of originalEligible) {
        const withItem = {
          ...routeSelection,
          addedItemIds: initialItemSet.has(id) ? initialItemIds : [...initialItemIds, id],
        };
        const withoutItem = {
          ...routeSelection,
          addedItemIds: initialItemIds.filter((selectedId) => selectedId !== id),
        };
        const removed = toggleD078AddedItemWithinRoute(withItem, id, eligible);
        expect(removed.addedItemIds).not.toContain(id);
        const added = toggleD078AddedItemWithinRoute(withoutItem, id, eligible);
        expect(added.addedItemIds).toContain(id);
        expect(toggleD078AddedItemWithinRoute(added, id, eligible).addedItemIds)
          .toEqual(withoutItem.addedItemIds);
        candidateOccurrencesChecked += 1;
      }
      const allSelected = {
        ...routeSelection,
        addedItemIds: [...new Set([...initialItemIds, ...originalEligible])],
      };
      const allSelectedTrayIds = selectedD078ItemsForTray(routeProjection, allSelected).map((item) => item.id);
      expect(allSelectedTrayIds).toEqual(expect.arrayContaining(originalEligible));
      expect([...selectableD078ItemIds(routeProjection, areaId, allSelected)].sort()).toEqual(originalEligible);

      const allSkipped = {
        ...routeSelection,
        addedItemIds: initialItemIds.filter((id) => !eligible.has(id)),
      };
      expect(selectedD078ItemsForTray(routeProjection, allSkipped).map((item) => item.id)
        .filter((id) => eligible.has(id))).toEqual([]);
      expect([...selectableD078ItemIds(routeProjection, areaId, allSkipped)].sort()).toEqual(originalEligible);
    };

    for (const start of startingSelections) {
      const firstProjection = projectD078Route(start);
      for (const area of firstProjection.visibleAreas) {
        const areaSelection = selectD078Area(start, area.areaId);
        verifyChoiceSet(areaSelection, area.areaId);
        const areaProjection = projectD078Route(areaSelection);
        const familyIds = areaProjection.taskFamilyIdsByArea[area.areaId] ?? [];
        for (const familyId of familyIds) {
          const familySelection = selectFamilyWithPrerequisites(start, area.areaId, familyId, graph);
          verifyChoiceSet(familySelection, area.areaId);
          const familyProjection = projectD078Route(familySelection);
          for (const role of familyProjection.visibleRoles.filter((candidate) => candidate.areaId === area.areaId)) {
            verifyChoiceSet(selectD078Role(familySelection, role.roleId), area.areaId);
          }
        }
        if (familyIds.length > 1) {
          const combinedFamilySelection = familyIds.reduce(
            (state, familyId) => selectFamilyWithPrerequisites(state, area.areaId, familyId, graph),
            start,
          );
          verifyChoiceSet(combinedFamilySelection, area.areaId);
          const combinedProjection = projectD078Route(combinedFamilySelection);
          for (const role of combinedProjection.visibleRoles.filter((candidate) => candidate.areaId === area.areaId)) {
            verifyChoiceSet(selectD078Role(combinedFamilySelection, role.roleId), area.areaId);
          }
        }
        for (const role of areaProjection.visibleRoles) {
          verifyChoiceSet(selectD078Role(areaSelection, role.roleId), area.areaId);
        }
      }
    }

    expect(routeContextsChecked).toBeGreaterThan(500);
    expect(candidateOccurrencesChecked).toBeGreaterThan(10000);
  });

  it("lets learners add only the route-matched Layer 2/3 items and keeps them selected", () => {
    const selection = toggleD078Method(INITIAL_D078_SELECTION, QUANTITATIVE);
    const projection = projectD078Route(selection);
    const applicable = [...d078ApplicableLayerItems(2, selection), ...d078ApplicableLayerItems(3, selection)];
    expect(applicable.length).toBeGreaterThan(0);
    const firstApplicable = applicable[0];
    expect(selectableD078ItemIds(projection, undefined, selection)).toContain(firstApplicable);
    expect(toggleD078AddedItem(selection, firstApplicable).addedItemIds).toContain(firstApplicable);
  });

  it("normalizes the area join, ignores unknown methods, and omits aggregate counts", () => {
    const graph = d078GraphDataForTests();
    const selection = toggleD078Method({ ...INITIAL_D078_SELECTION, methodIds: ["not-a-method"] }, SPATIAL);
    const projection = projectD078Route(selection);
    expect(projection.visibleAreas.find((area) => area.areaId === "D078:computational-digital-social-science")?.label)
      .toBe("Computational and Digital Social Science");
    expect(projection.methods.some((method) => method.id === "not-a-method")).toBe(false);
    expect(JSON.stringify(projection)).not.toMatch(/\b(19|46)\b/);
    expect(graph.method_area_routes).toHaveLength(117);
    expect(graph.method_area_role_routes).toHaveLength(423);
  });
});
