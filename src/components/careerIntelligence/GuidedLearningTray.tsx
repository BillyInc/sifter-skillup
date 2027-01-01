import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  FontSize,
  FontWeight,
  Radius,
  Shadow,
  Spacing,
  useReducedMotion,
  useTheme,
} from "../../theme";
import type {
  LearningPlanCandidate,
  LearningPlanLayer,
  LearningPlanLayerChoices,
  LearningPlanRoute,
  LearningPlanStack,
  LearningPlanStackSet,
} from "../../lib/guidedLearningPlan";
import type { CareerLearningResource } from "../../types/career";
import { learningPlanRelationshipScopeMatches, learningPlanRouteKey } from "../../lib/guidedLearningPlan";
import { studentContextSections, studentFacingCopy, studentItemLimitations, studentOutputCopy, studentReasonCopy } from "../../lib/studentExplanation";
import { studentSafeUrl } from "../../lib/studentCareerBoundary";
import { AlternativeComparisonSheet } from "./AlternativeComparisonSheet";
import { sequenceGuidanceText, type StudentRelationship } from "./ContextRelationshipSheet";
import { RouteButton } from "./RouteButton";
import { ExternalLinkGuard } from "./ExternalLinkGuard";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { placeInResource } from "@/lib/resourceTitle";
import { SaveButton } from "./SaveButton";
import { DockRoomContext } from "./floatingClearance";
import { LearningResourceBadge } from "./LearningResourceBadge";
import { LearningResourcesBlock } from "./LearningResourcesBlock";
import { sortLearningResources } from "./learningResourcePresentation";

export type GuidedLearningTrayMode = "icon" | "compact" | "mid" | "full";

export interface GuidedLearningTrayRouteLabels {
  programme?: string;
  domain?: string;
  area?: string;
  role?: string;
}

export interface D078TrayChoice {
  id: string;
  label: string;
  kind: "method" | "combination" | "component_method" | "task_family";
  combinationId?: string;
  areaId?: string;
}

export interface D078TrayItem {
  id: string;
  label: string;
  lane: string;
  contextLevel: "domain" | "area" | "role";
}

/** Graph-projected content kept separate from generic approved-plan candidates. */
export interface D078TrayContext {
  stackId?: string;
  active?: boolean;
  routeLabel: string;
  programmeLabel?: string;
  programmeSelected?: boolean;
  programmeId?: string;
  institutionContextLabel?: string;
  institutionId?: string;
  /** Universities being compared. They are not in the plan, so they have no tick and are not counted. */
  comparisonLabel?: string;
  /** The other choices of a stored plan, one line each. */
  planRows?: { label: string; value: string }[];
  domainLabel?: string;
  domainId?: string;
  choices: D078TrayChoice[];
  foundations: string[];
  selectedItems: D078TrayItem[];
  learningResources?: CareerLearningResource[];
  areaLabel?: string;
  areaId?: string;
  roleLabel?: string;
  roleId?: string;
  onRemoveChoice: (choice: D078TrayChoice) => void;
  onRemoveItem: (itemId: string) => void;
  onRemoveProgramme?: () => void;
  onActivate?: () => void;
  onRemoveStack?: () => void;
}

/** A Social Sciences route carries methods and foundations. Other routes have neither. */
const hasMethodRoute = (route: D078TrayContext) => route.domainId === "D078" || Boolean(route.choices.length || route.foundations.length);
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
function chosenCounts(route: D078TrayContext): string {
  const items = plural(route.selectedItems.length, "added item");
  if (hasMethodRoute(route)) return `${plural(route.choices.length, "selected method/design")} · ${items}`;
  return route.selectedItems.length ? items : "";
}

export interface GuidedLearningTrayProps {
  stackSet: LearningPlanStackSet;
  d078Route?: D078TrayContext;
  d078Routes?: D078TrayContext[];
  onCreateD078Route?: () => void;
  initialMode?: GuidedLearningTrayMode;
  /** Keep a docked trigger collapsed while its parent opens the sheet. */
  forceIcon?: boolean;
  /** A stable item id or selection count. Change it whenever an item is added. */
  dropKey?: string | number;
  /** Replaces "Learning plan" on the closed plan, for a state the learner must see without opening it. */
  closedLabel?: string;
  /** Said in place of "Your learning plan is empty" when the plan has something else. */
  emptyLabel?: string;
  pendingDropLabel?: string | null;
  routeLabels?: Record<string, GuidedLearningTrayRouteLabels>;
  /** Area names may be shown as advisory options before an area is selected. */
  advisoryAreaLabels?: Record<string, string[]>;
  onModeChange?: (mode: GuidedLearningTrayMode) => void;
  onRemove?: (routeKey: string, itemId: string) => void;
  onReorder?: (routeKey: string, itemId: string, beforeId?: string) => void;
  onSelectCandidate?: (routeKey: string, candidate: LearningPlanCandidate) => void;
  onSelectAlternative?: (routeKey: string, group: string, candidate: LearningPlanCandidate) => void;
  onSave?: () => void;
  onPrint?: () => void;
  onShare?: () => void;
  onDismiss?: () => void;
  statusMessage?: string | null;
  style?: StyleProp<ViewStyle>;
}

const LAYER_LABELS: Record<LearningPlanLayer, string> = {
  programme: "Programme",
  domain: "Field learning",
  area: "Specialisation",
  role: "Job route",
};

const ITEM_TYPE_LABELS: Record<NonNullable<LearningPlanCandidate["itemType"]>, string> = {
  skill: "Skill",
  tool: "Tool",
  competency: "Competency",
  certification: "Certification or qualification",
  method: "Method",
  knowledge: "Knowledge",
  resource: "Learning resource",
};

function routeLabel(route: LearningPlanRoute, labels?: GuidedLearningTrayRouteLabels): string {
  return [labels?.programme || route.programmeId, labels?.domain || route.domainId, labels?.area || route.areaId, labels?.role || route.roleId]
    .filter(Boolean)
    .join("  ·  ") || "Selected route";
}

function sentenceLowercase(value: string): string {
  return value ? value.charAt(0).toLocaleLowerCase() + value.slice(1) : value;
}

function stackItems(stack: LearningPlanStack): LearningPlanCandidate[] {
  const groups = [
    stack.fixedProgramme,
    stack.sharedFoundation,
    stack.usefulEdges,
    stack.areaAdditions,
    stack.roleAdditions,
    stack.complements,
  ];
  const byId = new Map(groups.flat().map((item) => [item.id, item]));
  const fixed = stack.fixedProgramme.filter((item) => byId.has(item.id));
  const selected = stack.selectedIds
    .map((id) => byId.get(id))
    .filter((item): item is LearningPlanCandidate => Boolean(item));
  const seen = new Set<string>();
  return [...fixed, ...selected].filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

function isRemovable(stack: LearningPlanStack, item: LearningPlanCandidate): boolean {
  return !stack.fixedProgramme.some((fixed) => fixed.id === item.id);
}

function studentRelationships(item: LearningPlanCandidate, route: LearningPlanRoute): StudentRelationship[] {
  return (item.relationships ?? [])
    .filter((relationship) => relationship.status === "source_backed"
      && Boolean(relationship.explanation?.trim())
      && (relationship.type !== "works_with" || item.layer === "domain")
      && learningPlanRelationshipScopeMatches(relationship.sequenceScope, route))
    .map((relationship) => ({
      type: relationship.type,
      label: relationship.type === "alternative" || relationship.type === "alternative_to" ? "Alternative" : relationship.type === "works_with" || relationship.type === "complements" ? "Useful alongside" : relationship.type === "builds_on" ? "Builds on" : "Related learning",
      target: relationship.targetName || relationship.targetId,
      explanation: relationship.explanation,
      status: relationship.status,
      sequenceApproved: relationship.sequenceApproved,
      sequencePolicy: relationship.sequencePolicy,
      sequenceCondition: relationship.sequenceCondition,
      sequenceScope: relationship.sequenceScope,
      sourceReferences: relationship.sourceReferences?.filter((reference) => /^https:\/\//i.test(reference.url)),
    }));
}

function layerChoiceTitle(choice: LearningPlanLayerChoices): string {
  return LAYER_LABELS[choice.layer];
}

function candidatePlacementLabel(candidate: LearningPlanCandidate): string {
  if (candidate.category === "useful_edge") return "Optional useful edge";
  if (candidate.category === "alternative") return "Alternative choice";
  if (candidate.category === "conditional") return "Use when it fits the task";
  if (candidate.category === "shared_foundation") return "Compulsory field foundation";
  if (candidate.category === "area_addition") return "Compulsory specialisation addition";
  if (candidate.category === "role_addition") return "Compulsory job addition";
  return "Route option";
}

function sourceLocatorLabel(locator: Record<string, unknown>): string | undefined {
  const label = [locator.locator, locator.section, locator.page, locator.pages, locator.chapter, locator.table, locator.row]
    .filter((value) => typeof value === "string" || typeof value === "number")
    .map(String)
    .filter(Boolean)
    .join(" · ");
  return label || undefined;
}

function LearningItemDetails({ item, route }: { item: LearningPlanCandidate; route: LearningPlanRoute }) {
  const { colors } = useTheme();
  const type = item.itemType ? ITEM_TYPE_LABELS[item.itemType] : undefined;
  const sameCopy = (left?: string | null, right?: string | null) =>
    Boolean(left?.trim() && right?.trim() && left.trim().replace(/\s+/g, " ").toLocaleLowerCase() === right.trim().replace(/\s+/g, " ").toLocaleLowerCase());
  const baseRequirementCopy = studentReasonCopy(item.requirementReason) || (item.requirementLevel === "needed"
    ? "This item is part of the recommended learning for the selected route. The explanation below shows the work it supports; it does not mean every learner in the wider field needs the same preparation."
    : "This item can help with particular work or interests on this route, but it is not a compulsory step. You can continue along the main learning path without choosing it.");
  const requirementCopy = item.requirementLevel === "needed"
    ? baseRequirementCopy
    : `${baseRequirementCopy} If it fits the direction you want to pursue, you can add it alongside the compulsory learning for an additional advantage. It does not replace or block the main path.`;
  const useSections = studentContextSections(item.contextualUse);
  const meaning = studentFacingCopy(item.plainMeaning || item.explanation)
    || "A plain-language explanation has not been provided for this item yet.";
  const explanationCopy = studentFacingCopy(item.explanation);
  const baseMeaning = studentFacingCopy(item.plainMeaning);
  const routeUseMeaning = studentFacingCopy(useSections.meaning);
  const explanationRepeatsSeparatedCopy = Boolean(baseMeaning && routeUseMeaning
    && sameCopy(explanationCopy, `${baseMeaning} ${routeUseMeaning}`));
  const distinctExtraExplanation = explanationCopy
    && !sameCopy(explanationCopy, item.plainMeaning)
    && !sameCopy(explanationCopy, useSections.meaning)
    && !explanationRepeatsSeparatedCopy
    ? explanationCopy
    : "";
  const candidateResourceLinks = item.learningLinks?.length
    ? item.learningLinks
    : item.linkUrl ? [{ title: item.linkTitle || `Learning resource for ${item.name}`, url: item.linkUrl, rationale: item.linkRationale, access: item.linkAccess, kind: item.linkKind }] : [];
  const resourceLinks = sortLearningResources(candidateResourceLinks.filter((link) => studentSafeUrl(link.url)));
  const evidenceReferences = item.sourceReferences?.filter((reference) => studentSafeUrl(reference.url)) ?? [];
  const useMeaning = studentFacingCopy(useSections.meaning);
  const exampleTask = studentFacingCopy(useSections.task);
  const possibleOutput = studentOutputCopy(item.expectedOutput, item.contextualUse);
  const keepInMind = [
    studentFacingCopy(useSections.guardrail),
    ...studentItemLimitations(item.limitations).map((value) => studentFacingCopy(value)),
  ].filter(Boolean).join("\n\n");
  const section = (title: string, body?: string | null) => {
    const learnerCopy = studentFacingCopy(body);
    return learnerCopy ? <View key={title} style={[styles.explanationSection, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
    <Text accessibilityRole="header" style={[styles.explanationHeading, { color: colors.textRole.primary }]}>{title}</Text>
    <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>{learnerCopy}</Text>
  </View> : null;
  };
  return <View style={styles.detailPanel}>
    {type ? <Text style={[styles.detailMeta, { color: colors.textRole.muted }]}>{type}{item.themeLabel ? ` · ${item.themeLabel}` : ""}</Text> : null}
    {item.requirementLevel ? section(item.requirementLevel === "needed" ? "Why this is part of the route" : "Why this optional item may help", requirementCopy) : null}
    {item.category === "alternative" ? section("How this choice works", "This is an alternative in a choose-one group. Select it instead of another option in the group; the alternatives are not a set of items you must all learn.") : null}
    {section("What it is", meaning)}
    {item.plainMeaning ? section("A little more context", distinctExtraExplanation) : null}
    {section("How it connects to your programme", item.programmeContext)}
    {section("What it means in this field", item.domainContext)}
    {section("What it adds in this specialisation", item.areaContext)}
    {!sameCopy(item.roleContext, item.contextualUse) ? section("How it applies to this job", item.roleContext) : null}
    <View style={[styles.explanationSection, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text accessibilityRole="header" style={[styles.explanationHeading, { color: colors.textRole.primary }]}>How you might use it</Text>
      <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>{useMeaning || "Use it when it fits the work described for this route."}</Text>
      {exampleTask ? <View style={styles.taskExample}>
        <Text accessibilityRole="header" style={[styles.detailLabel, { color: colors.textRole.secondary }]}>Example task</Text>
        <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>{exampleTask}</Text>
      </View> : null}
      {possibleOutput ? <View style={styles.taskExample}>
        <Text accessibilityRole="header" style={[styles.detailLabel, { color: colors.textRole.secondary }]}>Possible result</Text>
        <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>{possibleOutput}</Text>
      </View> : null}
    </View>
    {section("What to keep in mind", keepInMind)}
    {item.prerequisiteNames?.length ? section("Learn or review first", item.prerequisiteNames.join(", ")) : null}
    {evidenceReferences.length ? <View style={styles.sourceEvidence}>
      <Text style={[styles.detailText, styles.detailLabel, { color: colors.textRole.secondary }]}>Evidence for this item</Text>
      {evidenceReferences.map((reference, index) => {
        const locator = item.sourceLocators?.find((candidate) => candidate.sourceId === reference.id);
        const locatorLabel = locator ? placeInResource(sourceLocatorLabel(locator)) : undefined;
        const title = reference.title || "Supporting source";
        return <View key={`${reference.url}-${index}`}>
          <ExternalLinkGuard url={reference.url} label={title} accessibilityLabel={`Open evidence source ${title}`} description={`This is a source used to explain or verify ${item.name}.`} hideUnavailable icon={<Feather name="external-link" size={14} color={colors.accentRole.action} />} style={styles.resourceLink} textStyle={styles.resourceLinkText} />
          {locatorLabel ? <Text style={[styles.detailText, { color: colors.textRole.muted }]}>Where to look: {locatorLabel}</Text> : null}
        </View>;
      })}
    </View> : null}
    {resourceLinks.length ? <View style={styles.resourceEvidence}>
      <Text accessibilityRole="header" style={[styles.resourceSectionHeading, { color: colors.textRole.primary }]}>Learning resources</Text>
      {resourceLinks.map((link, index) => {
        const media = `${link.mediaType ?? ""} ${link.kind ?? ""} ${link.title}`.toLowerCase();
        const isVideo = /video|youtube|watch/.test(media);
        const isGuide = /pdf|download|guide|manual|document/.test(media);
        const action = isVideo ? "Watch" : isGuide ? "Open guide" : "Open";
        const label = `${action}: ${link.title} for ${item.name}`;
        return <View key={`${link.url}:${index}`} style={[styles.resourceEntry, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <LearningResourceBadge resource={link} />
          {link.access ? <Text style={[styles.resourceAccess, { color: colors.textRole.muted }]}>{link.access}</Text> : null}
          {placeInResource(link.locator) ? <Text style={[styles.resourceLocator, { color: colors.textRole.secondary }]}>Where to start: {placeInResource(link.locator)}</Text> : null}
          {link.rationale ? <Text style={[styles.resourceLocator, { color: colors.textRole.secondary }]}>{link.rationale}</Text> : null}
          <View style={styles.resourceActions}>
            <ExternalLinkGuard url={link.url} label={label} accessibilityLabel={label} description={link.rationale || `This resource helps you learn ${item.name} in the context of the selected route.`} hideUnavailable icon={<Feather name={isVideo ? "play-circle" : isGuide ? "download" : "external-link"} size={14} color={colors.accentRole.action} />} style={[styles.resourceLink, styles.resourceButton]} textStyle={[styles.resourceLinkText, { color: colors.accentRole.action }]} />
            <SaveButton entityType="resource" entityId={link.url} label={link.title} compact />
          </View>
        </View>;
      })}
    </View> : null}
    {studentRelationships(item, route).length ? <View style={styles.resourceEvidence}>
      <Text accessibilityRole="header" style={[styles.explanationHeading, { color: colors.textRole.primary }]}>How it connects to other learning</Text>
      {studentRelationships(item, route).map((relationship, index) => <View key={`${relationship.type}:${relationship.target}:${index}`} style={[styles.explanationSection, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        <Text style={[styles.detailMeta, { color: colors.accentRole.action }]}>{relationship.label}</Text>
        <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>{relationship.target}: {relationship.explanation} {sequenceGuidanceText(item.name, relationship)}</Text>
      </View>)}
    </View> : null}
  </View>;
}

function RouteLayers({
  stack,
  routeKey,
  onRemove,
  onReorder,
  onSelectCandidate,
  advisoryAreaLabels,
  onSelectAlternative,
}: {
  stack: LearningPlanStack;
  routeKey: string;
  onRemove?: (routeKey: string, itemId: string) => void;
  onReorder?: (routeKey: string, itemId: string, beforeId?: string) => void;
  onSelectCandidate?: (routeKey: string, candidate: LearningPlanCandidate) => void;
  advisoryAreaLabels?: string[];
  onSelectAlternative?: (routeKey: string, group: string, candidate: LearningPlanCandidate) => void;
}) {
  const { colors } = useTheme();
  const [comparison, setComparison] = useState<{ group: string; options: LearningPlanCandidate[]; selectedId?: string } | null>(null);
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(null);
  const items = stackItems(stack);
  const choices = stack.layerChoices;
  const selectedIds = new Set(stack.selectedIds);
  const fixedProgrammeIds = new Set(stack.fixedProgramme.map((item) => item.id));
  const programmeContextItems = items.filter((item) => fixedProgrammeIds.has(item.id));
  const selectedItems = items.filter((item) => !fixedProgrammeIds.has(item.id));
  const compulsoryItems = selectedItems.filter((item) => item.requirementLevel === "needed");
  const optionalItems = selectedItems.filter((item) => item.requirementLevel !== "needed");
  const availableItems = stack.selectableItems.filter((candidate) => !selectedIds.has(candidate.id) && !candidate.alternativeGroup);
  const renderSelectedItem = (item: LearningPlanCandidate, laneItems: LearningPlanCandidate[], index: number, lane: "context" | "compulsory" | "optional") => {
    const laneIndex = laneItems.findIndex((candidate) => candidate.id === item.id);
    const previousId = laneIndex > 0 ? laneItems[laneIndex - 1].id : undefined;
    const nextId = laneIndex >= 0 && laneIndex < laneItems.length - 1 ? laneItems[laneIndex + 1].id : undefined;
    const afterNextId = laneIndex >= 0 && laneIndex < laneItems.length - 2 ? laneItems[laneIndex + 2].id : undefined;
    return <View key={item.id} style={styles.selectedItem}>
      <View style={[styles.itemRow, { borderBottomColor: colors.borderRole.subtle }]}>
        <RouteButton
          expanded={expandedCandidateId === item.id}
          accessibilityLabel={`${expandedCandidateId === item.id ? "Hide" : "Show"} explanation for ${item.name}`}
          onPress={() => setExpandedCandidateId(expandedCandidateId === item.id ? null : item.id)}
          variant="quiet"
          style={[styles.itemCopy, styles.expanderButton]}
        >
          <Text style={[styles.itemLayer, { color: colors.textRole.muted }]}>{lane === "context"
            ? `${LAYER_LABELS[item.layer]} · programme context`
            : lane === "compulsory"
              ? `Required step ${index + 1} · ${LAYER_LABELS[item.layer]} · ${candidatePlacementLabel(item)}`
              : `Optional choice · ${LAYER_LABELS[item.layer]} · ${candidatePlacementLabel(item)}`}</Text>
          <Text style={[styles.itemName, { color: colors.textRole.primary }]}>{item.name}</Text>
        </RouteButton>
        {(onRemove || onReorder) && isRemovable(stack, item) ? (
          <View style={styles.itemActions}>
            {onReorder ? <>
              <RouteButton
                accessibilityLabel={`Move ${item.name} earlier in this plan`}
                disabled={!previousId}
                onPress={() => onReorder(routeKey, item.id, previousId)}
                variant="quiet"
                icon={<Feather name="arrow-up" size={14} color={previousId ? colors.accentRole.action : colors.textRole.muted} />}
                style={styles.reorderButton}
              >
              </RouteButton>
              <RouteButton
                accessibilityLabel={`Move ${item.name} later in this plan`}
                disabled={!nextId}
                onPress={() => onReorder(routeKey, item.id, afterNextId)}
                variant="quiet"
                icon={<Feather name="arrow-down" size={14} color={nextId ? colors.accentRole.action : colors.textRole.muted} />}
                style={styles.reorderButton}
              >
              </RouteButton>
            </> : null}
            {onRemove ? <RouteButton
              accessibilityLabel={`Remove ${item.name} from this plan`}
              onPress={() => onRemove(routeKey, item.id)}
              variant="quiet"
              icon={<Feather name="x" size={16} color={colors.textRole.muted} />}
              style={styles.removeButton}
            >
            </RouteButton> : null}
          </View>
        ) : null}
      </View>
      {expandedCandidateId === item.id ? <View style={styles.selectedDetails}>
        <LearningItemDetails item={item} route={stack.route} />
      </View> : null}
    </View>;
  };
  return (
    <View style={styles.routeBody}>
      {programmeContextItems.length ? <View style={styles.selectedLane}>
        <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>Programme learning already covered</Text>
        <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>This is the programme context carried into your plan; it is not an extra field, specialisation or job requirement.</Text>
        {programmeContextItems.map((item, index) => renderSelectedItem(item, programmeContextItems, index, "context"))}
      </View> : null}
      {compulsoryItems.length ? <View style={styles.selectedLane}>
        <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>Compulsory learning path</Text>
        <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>These selected items are marked as needed for this route. Their order follows supported learning dependencies; items at the same level are not automatically prerequisites for one another.</Text>
        {compulsoryItems.map((item, index) => renderSelectedItem(item, compulsoryItems, index, "compulsory"))}
      </View> : null}
      {optionalItems.length ? <View style={[styles.selectedLane, styles.optionalLane, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>Optional useful edges you chose</Text>
        <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>These can give you additional preparation for particular tasks or directions. They sit alongside—not inside—the compulsory path. You may skip or remove them and still continue; any order shown here is only for supported links among these optional choices.</Text>
        {optionalItems.map((item, index) => renderSelectedItem(item, optionalItems, index, "optional"))}
      </View> : null}
      {choices.map((choice) => (
        <View key={choice.layer} style={[styles.choiceBox, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>{layerChoiceTitle(choice)}</Text>
          {choice.alternatives.map((alternative) => (
            <View key={alternative.group} style={styles.choiceGroup}>
              <Text style={[styles.choiceLabel, { color: colors.textRole.muted }]}>Choose one when you are ready · {alternative.group}</Text>
              <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>
                {alternative.options.map((option) => `${option.name}${option.id === alternative.selectedId ? " (selected)" : ""}`).join("  /  ")}
              </Text>
              <RouteButton
                label="Compare options"
                accessibilityLabel={`Compare ${alternative.group} options`}
                onPress={() => setComparison({ group: alternative.group, options: alternative.options, selectedId: alternative.selectedId })}
                variant="secondary"
                style={styles.compareLink}
              >
              </RouteButton>
            </View>
          ))}
          {choice.complements.length ? (
            <View style={styles.choiceGroup}>
              <Text style={[styles.choiceLabel, { color: colors.textRole.muted }]}>Complements selected at this layer</Text>
              <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>{choice.complements.map((item) => item.name).join("  ·  ")}</Text>
            </View>
          ) : null}
        </View>
      ))}
      {availableItems.length ? (
        <View style={[styles.availableBox, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>Choose learning focus</Text>
          <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>Select only the items you want included in this route. Open an item to see what it helps you do and how it connects.</Text>
          {availableItems.map((candidate) => {
            const expanded = expandedCandidateId === candidate.id;
            return <View key={candidate.id} style={[styles.availableItem, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
              <RouteButton
                expanded={expanded}
                accessibilityLabel={`${expanded ? "Hide" : "Show"} explanation for ${candidate.name}`}
                onPress={() => setExpandedCandidateId(expanded ? null : candidate.id)}
                variant="quiet"
                icon={<Feather name={expanded ? "chevron-up" : "chevron-down"} size={17} color={colors.textRole.muted} />}
                style={[styles.availableHeader, styles.expanderButton]}
              >
                <View style={styles.itemCopy}>
                  <Text style={[styles.itemLayer, { color: colors.textRole.muted }]}>{LAYER_LABELS[candidate.layer]} · {candidatePlacementLabel(candidate)}</Text>
                  <Text style={[styles.itemName, { color: colors.textRole.primary }]}>{candidate.name}</Text>
                </View>
              </RouteButton>
              {expanded ? <View style={styles.availableDetails}>
                <LearningItemDetails item={candidate} route={stack.route} />
                <RouteButton
                  label="Add to this route"
                  accessibilityLabel={`Add ${candidate.name} to this learning plan`}
                  onPress={() => onSelectCandidate?.(routeKey, candidate)}
                  variant="quiet"
                  icon={<Feather name="plus" size={15} color={colors.accentRole.action} />}
                  style={[styles.addButton, { borderColor: colors.accentRole.action }]}
                >
                </RouteButton>
              </View> : null}
            </View>;
          })}
        </View>
      ) : null}
      {(stack.advisoryAreas.length || advisoryAreaLabels?.length) ? <View style={[styles.advisoryBox, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <Text style={[styles.choiceTitle, { color: colors.textRole.primary }]}>Specialisations to explore next</Text>
        <Text style={[styles.choiceText, { color: colors.textRole.secondary }]}>These are advisory options, not selected requirements. Choose a specialisation before its learning items are added to your plan.</Text>
        <Text style={[styles.choiceText, { color: colors.textRole.muted }]}>{[...stack.advisoryAreas.map((item) => item.name), ...(advisoryAreaLabels ?? [])].filter((value, index, values) => values.indexOf(value) === index).join("  ·  ")}</Text>
      </View> : null}
      {!items.length && !choices.length && !availableItems.length && !stack.advisoryAreas.length && !advisoryAreaLabels?.length ? (
        <Text style={[styles.emptyText, { color: colors.textRole.muted }]}>Nothing selected on this route yet.</Text>
      ) : null}
      {comparison ? <AlternativeComparisonSheet
        group={comparison.group}
        options={comparison.options}
        selectedId={comparison.selectedId}
        visible
        onClose={() => setComparison(null)}
        onSelect={(candidate) => {
          onSelectAlternative?.(routeKey, comparison.group, candidate);
          setComparison(null);
        }}
      /> : null}
    </View>
  );
}

/** Everything below the tray's header: one scroll area on a short screen, fixed rows around the plan otherwise. */
function TrayBody({ scroll, children }: { scroll: boolean; children: React.ReactNode }) {
  return scroll ? <ScrollView testID="guided-learning-tray-body" style={styles.shortBody} nestedScrollEnabled>{children}</ScrollView> : <>{children}</>;
}

/** Under this height the tray scrolls as one below its header, or its fixed rows would leave no room for the plan. */
const SHORT_TRAY_HEIGHT = 600;

function toPx(value: unknown, windowHeight: number): number {
  if (typeof value === "number") return value;
  return typeof value === "string" && value.endsWith("vh") ? (parseFloat(value) * windowHeight) / 100 : Infinity;
}

export function GuidedLearningTray({
  stackSet,
  d078Route,
  d078Routes,
  onCreateD078Route,
  initialMode = "compact",
  forceIcon = false,
  dropKey,
  pendingDropLabel,
  closedLabel,
  emptyLabel = "Your learning plan is empty",
  routeLabels,
  advisoryAreaLabels,
  onModeChange,
  onRemove,
  onReorder,
  onSelectCandidate,
  onSelectAlternative,
  onSave,
  onPrint,
  onShare,
  onDismiss,
  statusMessage,
  style,
}: GuidedLearningTrayProps) {
  const { colors } = useTheme();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const dockRoom = useContext(DockRoomContext);
  const reducedMotion = useReducedMotion();
  const [mode, setMode] = useState<GuidedLearningTrayMode>(initialMode);
  const [programmeRemovalRoute, setProgrammeRemovalRoute] = useState<D078TrayContext | null>(null);
  const [pendingRemoval, setPendingRemoval] = useState<{ label: string; remove: () => void } | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const previousInitialMode = useRef(initialMode);
  const previousStatusMessage = useRef(statusMessage);
  const initialModeChanged = previousInitialMode.current !== initialMode;
  // A selection can arrive while this dock is already mounted. Derive its
  // newly requested compact state during render so the checked row is visible
  // on the same frame as the selection, without waiting for an effect.
  const displayMode = initialModeChanged && initialMode !== "icon" ? initialMode : mode;
  const previousDropKey = useRef(dropKey);
  const dropProgress = useRef(new Animated.Value(1)).current;
  const dropOpacity = useRef(new Animated.Value(0)).current;
  const allD078Routes = d078Routes?.length ? d078Routes : d078Route ? [d078Route] : [];
  const hasSelectedRouteContent = (route: D078TrayContext) => Boolean(
    (route.programmeSelected ?? Boolean(route.programmeLabel))
    || route.institutionContextLabel || route.domainLabel || route.areaLabel || route.roleLabel
    || route.planRows?.length || route.choices.length || route.foundations.length || route.selectedItems.length,
  );
  const d078RouteList = allD078Routes.filter(hasSelectedRouteContent);
  const totalSelected = useMemo(() => stackSet.stacks.reduce((sum, stack) => sum + stack.selectedIds.length
    + Number(Boolean(stack.route.programmeId)) + Number(Boolean(stack.route.domainId))
    + Number(Boolean(stack.route.areaId)) + Number(Boolean(stack.route.roleId)), 0)
    + d078RouteList.reduce((sum, route) => sum + route.choices.length + route.selectedItems.length + (route.planRows?.length ?? 0)
      + Number(route.programmeSelected ?? Boolean(route.programmeLabel)) + Number(Boolean(route.institutionContextLabel))
      + Number(Boolean(route.domainLabel)) + Number(Boolean(route.areaLabel)) + Number(Boolean(route.roleLabel)), 0), [d078RouteList, stackSet.stacks]);
  const routeCount = stackSet.stacks.length + d078RouteList.length;
  const previousTotalSelected = useRef(totalSelected);

  // `initialMode` is also an open command from item cards. The guided route
  // can remain mounted while navigation updates its query, so applying it
  // only through useState's initializer leaves a collapsed tray invisible.
  // Treat compact/mid/full as explicit open requests; an icon value never
  // overrides a learner's later manual collapse.
  useEffect(() => {
    const changed = previousInitialMode.current !== initialMode;
    previousInitialMode.current = initialMode;
    if (changed && initialMode !== "icon") setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (dropKey === undefined || dropKey === previousDropKey.current) return;
    previousDropKey.current = dropKey;
    if (totalSelected > previousTotalSelected.current) {
      const label = pendingDropLabel?.trim();
      setActionNotice(label ? `${label.replace(/[.!?]+$/, "")}.` : "Added to your learning plan.");
    } else if (totalSelected < previousTotalSelected.current) {
      setActionNotice("Removed from your learning plan.");
    }
    previousTotalSelected.current = totalSelected;
    dropProgress.setValue(0);
    dropOpacity.setValue(1);
    const drop = reducedMotion
      ? Animated.timing(dropProgress, { toValue: 1, duration: 120, useNativeDriver: true })
      : Animated.spring(dropProgress, { toValue: 1, friction: 7, tension: 180, useNativeDriver: true });
    Animated.sequence([
      drop,
      Animated.timing(dropOpacity, { toValue: 0, duration: reducedMotion ? 120 : 240, useNativeDriver: true }),
    ]).start();
  }, [dropKey, dropOpacity, dropProgress, pendingDropLabel, reducedMotion, totalSelected]);

  // After the one above: what the page says about this very change is more exact.
  useEffect(() => {
    if (previousStatusMessage.current === statusMessage) return;
    previousStatusMessage.current = statusMessage;
    if (statusMessage) setActionNotice(null);
  }, [statusMessage]);

  const open = displayMode !== "icon" && routeCount > 0;
  const setDockOpen = dockRoom?.setOpen;
  // Before paint, so the dock does not visibly jump after the tray opens.
  useLayoutEffect(() => {
    if (!open || !setDockOpen) return undefined;
    setDockOpen(true);
    return () => setDockOpen(false);
  }, [open, setDockOpen]);

  const changeMode = (next: GuidedLearningTrayMode) => {
    if (!forceIcon) setMode(next);
    onModeChange?.(next);
  };

  // On a phone an open tray would cover the part of the app the learner went to.
  const section = dockRoom?.section;
  const previousSection = useRef(section);
  useLayoutEffect(() => {
    if (previousSection.current === section) return;
    previousSection.current = section;
    if (viewportWidth < 768 && displayMode !== "icon") changeMode("icon");
  });

  if (!routeCount && displayMode !== "icon") {
    return (
      <View pointerEvents="box-none" style={[styles.emptyTrayWrap, style]}>
        <View style={[styles.emptyTrayShell, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
          <RouteButton
            accessibilityLabel={`${closedLabel ? `${closedLabel}. ` : ""}Open learning plan tray`}
            onPress={() => changeMode("mid")}
            variant="quiet"
            icon={<Feather name="folder" size={18} color={colors.accentRole.action} />}
            style={styles.emptyTray}
          >
            <Text style={[styles.emptyTrayText, { color: colors.textRole.primary }]}>{closedLabel ? `${closedLabel}. ` : ""}{emptyLabel}</Text>
          </RouteButton>
          {onDismiss ? <RouteButton accessibilityLabel="Close learning plan tray" onPress={onDismiss} variant="quiet" icon={<Feather name="x" size={17} color={colors.textRole.muted} />} style={styles.headerIconButton} /> : null}
        </View>
      </View>
    );
  }

  const firstStack = stackSet.stacks[0];
  const routeKey = firstStack ? learningPlanRouteKey(firstStack.route) : "empty";
  const labels = routeLabels?.[routeKey];
  const activeD078Route = d078RouteList.find((route) => route.active) ?? d078RouteList[0];
  const firstRouteLabel = firstStack ? routeLabel(firstStack.route, labels) : activeD078Route?.routeLabel ?? "Your learning plan";
  const activeD078SelectionLabel = activeD078Route
    ? [activeD078Route.programmeLabel, activeD078Route.domainLabel, activeD078Route.areaLabel, activeD078Route.roleLabel]
      .filter(Boolean)
      .join(" · ")
    : "";
  const dockRouteLabel = activeD078SelectionLabel || firstRouteLabel;
  const dockLabel = d078RouteList.length > 1 ? `${d078RouteList.length} learning routes` : dockRouteLabel;

  // Nothing chosen and nothing to say: a closed, empty plan would only cover the page.
  if (displayMode === "icon" && !totalSelected && !closedLabel && d078RouteList.length === 1) return null;
  if (displayMode === "icon") {
    return (
      <View pointerEvents="box-none" style={[styles.iconWrap, style]}>
        <View style={[styles.iconTray, { width: Math.max(160, Math.min(292, viewportWidth * 0.58)), backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
          <RouteButton
            accessibilityLabel={`${closedLabel ? `${closedLabel}. ` : ""}Open learning plan tray for ${dockLabel}${totalSelected > 0 ? `, with ${totalSelected} selected route detail${totalSelected === 1 ? "" : "s"} or learning choice${totalSelected === 1 ? "" : "s"}` : ""}`}
            onPress={() => changeMode("mid")}
            variant="quiet"
            style={styles.iconTrayOpenButton}
          >
            <Feather name="folder" size={21} color={colors.accentRole.action} />
            <Text style={[styles.iconTrayLabel, { color: colors.textRole.primary }]} numberOfLines={1} accessibilityLiveRegion="polite">{closedLabel ?? "Learning plan"}</Text>
            {totalSelected > 0 ? <View style={[styles.countBadge, { backgroundColor: colors.accentRole.fill }]}><Text style={[styles.countBadgeText, { color: colors.accentRole.onFill }]}>{totalSelected}</Text></View> : null}
          </RouteButton>
          {onDismiss ? <RouteButton accessibilityLabel="Close learning plan tray" onPress={onDismiss} variant="quiet" icon={<Feather name="x" size={17} color={colors.textRole.muted} />} style={styles.headerIconButton} /> : null}
        </View>
        <Animated.View pointerEvents="none" style={[styles.dropPill, { opacity: dropOpacity, transform: [{ translateY: dropProgress.interpolate({ inputRange: [0, 1], outputRange: [-22, 0] }) }, { scale: dropProgress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }], backgroundColor: colors.accentRole.fill }]}>
          <Text style={[styles.dropPillText, { color: colors.accentRole.onFill }]}>{pendingDropLabel || "Added"}</Text>
        </Animated.View>
      </View>
    );
  }

  const compact = displayMode === "compact";
  const trayStyle = [styles.tray, styles.trayOpen, displayMode === "full" && styles.trayFull, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }, style];
  // In the dock the tray grows up from the bottom, so any height the screen does
  // not have would push its header off the top. maxHeight also limits a height.
  const wantedMaxHeight = toPx(StyleSheet.flatten<ViewStyle>(trayStyle).maxHeight, viewportHeight);
  const fit = dockRoom ? { minHeight: 0, maxHeight: Math.min(dockRoom.maxHeight, wantedMaxHeight) } : null;
  const short = !!dockRoom && dockRoom.maxHeight < SHORT_TRAY_HEIGHT;
  return (
    <View testID="guided-learning-tray" style={[trayStyle, fit]}>
      <Animated.View pointerEvents="none" style={[styles.dropPill, styles.dropPillInside, { opacity: dropOpacity, transform: [{ translateY: dropProgress.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] }) }, { scale: dropProgress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }], backgroundColor: colors.accentRole.fill }]}>
        <Text style={[styles.dropPillText, { color: colors.accentRole.onFill }]}>{pendingDropLabel || "Added to your plan"}</Text>
      </Animated.View>
      <View style={styles.trayHeader}>
        <View style={styles.trayTitleBlock}>
          <Text style={[styles.trayEyebrow, { color: colors.textRole.muted }]}>Learning plan</Text>
          <Text style={[styles.trayTitle, { color: colors.textRole.primary }]} numberOfLines={compact ? 1 : 2}>{firstRouteLabel}</Text>
          <Text style={[styles.trayMeta, { color: colors.textRole.secondary }]}>{totalSelected} selected route detail{totalSelected === 1 ? "" : "s"} or learning choice{totalSelected === 1 ? "" : "s"} · {routeCount} route{routeCount === 1 ? "" : "s"}</Text>
        </View>
        <View style={styles.headerActions}>
          <RouteButton accessibilityLabel="Minimize learning plan tray" onPress={() => changeMode("icon")} variant="quiet" icon={<Feather name="minus" size={19} color={colors.textRole.muted} />} style={styles.headerIconButton} />
          <RouteButton accessibilityLabel={displayMode === "full" ? "Restore learning plan tray" : "Expand learning plan tray"} onPress={() => changeMode(displayMode === "full" ? "mid" : "full")} variant="quiet" icon={<Feather name={displayMode === "full" ? "minimize-2" : "maximize-2"} size={17} color={colors.textRole.muted} />} style={styles.headerIconButton} />
          {onDismiss ? <RouteButton accessibilityLabel="Close learning plan tray" onPress={onDismiss} variant="quiet" icon={<Feather name="x" size={18} color={colors.textRole.muted} />} style={styles.headerIconButton} /> : null}
        </View>
      </View>
      <TrayBody scroll={short}>
      {stackSet.warnings.length || d078RouteList.length > 1 ? <View style={[styles.warningBox, { backgroundColor: colors.warningSoft, borderColor: colors.accentRole.warning }]}>
        <Feather name="info" size={16} color={colors.accentRole.warning} />
        <Text style={[styles.warningText, { color: colors.textRole.secondary }]}>You are adding multiple routes. They will stay separate in your report; items are not treated as one combined qualification path.</Text>
      </View> : null}
      {stackSet.stacks.some((stack) => stack.guardIssues.length) ? <View style={[styles.warningBox, { backgroundColor: colors.warningSoft, borderColor: colors.accentRole.warning }]}>
        <Feather name="alert-circle" size={16} color={colors.accentRole.warning} />
        <View style={styles.warningCopy}>
          <Text style={[styles.warningText, { color: colors.textRole.secondary }]}>Some of your choices need attention before they can remain in this route.</Text>
          {stackSet.stacks.flatMap((stack) => stack.guardIssues).slice(0, 3).map((issue) => (
            <Text key={`${issue.candidateId}:${issue.code}`} style={[styles.warningText, { color: colors.textRole.muted }]}>{issue.message}</Text>
          ))}
        </View>
      </View> : null}
      {compact ? <ScrollView style={short ? styles.routeScrollShort : styles.routeScrollCompact} contentContainerStyle={styles.routeScrollContent} nestedScrollEnabled>{d078RouteList.map((route, routeIndex) => <View key={`compact-d078-${route.stackId ?? routeIndex}`} style={styles.compactD078Summary}>
        {(route.programmeSelected ?? Boolean(route.programmeLabel)) ? <View style={styles.d078Row}>
          <Feather name="check" size={20} color={colors.accentRole.action} />
          <Feather name="book-open" size={18} color={colors.accentRole.action} />
          <Text style={[styles.d078Copy, styles.d078ProgrammeCopy, { color: colors.textRole.primary }]}>Programme: {route.programmeLabel}</Text>
          {route.active !== false && route.onRemoveProgramme ? <RouteButton accessibilityLabel={`Remove ${route.programmeLabel} from your learning plan`} onPress={() => setProgrammeRemovalRoute(route)} variant="quiet" icon={<Feather name="trash-2" size={17} color={colors.textRole.muted} />} style={styles.d078Remove} /> : null}
        </View> : null}
        {route.institutionContextLabel ? <View key={route.institutionId ?? route.institutionContextLabel} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{route.institutionContextLabel}</Text></View> : null}
        {route.comparisonLabel ? <View style={styles.d078Row}><Feather name="columns" size={18} color={colors.textRole.muted} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{route.comparisonLabel}</Text></View> : null}
        {route.domainLabel ? <View key={route.domainId ?? route.domainLabel} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Field: {route.domainLabel}</Text></View> : null}
        {route.areaLabel ? <View key={route.areaId ?? route.areaLabel} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Specialisation: {route.areaLabel}</Text></View> : null}
        {route.roleLabel ? <View key={route.roleId ?? route.roleLabel} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Job: {route.roleLabel}</Text></View> : null}
        {(route.planRows ?? []).map((row, index) => <View key={`${index}:${row.label}`} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{row.label}: {row.value}</Text></View>)}
        {route.choices.length ? <View style={styles.d078Section}>
          <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>Your selected approaches and work focuses</Text>
          {route.choices.map((choice) => <View key={`${choice.kind}:${choice.id}`} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{choice.label}</Text></View>)}
        </View> : null}
        {(["domain", "area", "role"] as const).map((level) => {
          const items = route.selectedItems.filter((item) => item.contextLevel === level);
          if (!items.length) return null;
          const title = level === "domain" ? "Field learning" : level === "area" ? "Specialisation learning" : "Job learning";
          return <View key={level} style={styles.d078Section}>
            <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>{title}</Text>
            {items.map((item) => <View key={item.id} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{item.label} · {item.lane}</Text></View>)}
          </View>;
        })}
        {chosenCounts(route) ? <Text style={[styles.d078Meta, { color: colors.textRole.muted }]}>{chosenCounts(route)}</Text> : null}
      </View>)}</ScrollView> : null}
      {!compact ? <ScrollView style={short ? styles.routeScrollShort : [styles.routeScroll, displayMode === "full" && styles.routeScrollFull]} contentContainerStyle={styles.routeScrollContent} nestedScrollEnabled>
        {d078RouteList.map((route, routeIndex) => {
          // A legacy/single-route caller has no active flag. Keep its route
          // editable; in a multi-route tray only the explicitly active route
          // may be changed until the learner switches to it.
          const routeIsActive = route.active ?? d078RouteList.length === 1;
          const d078ItemGroups = [
            { key: "domain", title: "Field learning you added" },
            { key: "area", title: "Specialisation learning you added" },
            { key: "role", title: "Job learning you added" },
          ].map((group) => ({ ...group, items: route.selectedItems.filter((item) => item.contextLevel === group.key) }))
            .filter((group) => group.items.length > 0);
          return <View key={route.stackId ?? `d078-${routeIndex}`} style={[styles.routeCard, { borderColor: routeIsActive ? colors.accentRole.action : colors.borderRole.subtle }]}>
          <View style={styles.d078RouteHeader}>
            <View style={styles.d078RouteHeading}>
              <Text style={[styles.routeTitle, { color: colors.textRole.primary }]}>{route.routeLabel}{route.stackId ? ` · Route ${routeIndex + 1}` : ""}</Text>
              {chosenCounts(route) ? <Text style={[styles.d078Meta, { color: colors.textRole.secondary }]}>{chosenCounts(route)}</Text> : null}
            </View>
            {route.onActivate && !routeIsActive ? <RouteButton label="Use this route" onPress={route.onActivate} variant="secondary" style={styles.d078RouteButton} /> : null}
            {route.onRemoveStack ? <RouteButton accessibilityLabel={`Delete route ${routeIndex + 1}`} onPress={() => setPendingRemoval({ label: `Route ${routeIndex + 1}`, remove: route.onRemoveStack! })} variant="quiet" icon={<Feather name="trash-2" size={16} color={colors.textRole.muted} />} style={styles.d078RouteButton} /> : null}
          </View>
          {(route.programmeSelected ?? Boolean(route.programmeLabel)) ? <View style={styles.d078Row}>
            <Feather name="check" size={20} color={colors.accentRole.action} />
            <Feather name="book-open" size={18} color={colors.accentRole.action} />
            <Text style={[styles.d078Copy, styles.d078ProgrammeCopy, { color: colors.textRole.primary }]}>Programme: {route.programmeLabel}</Text>
            {routeIsActive && route.onRemoveProgramme ? <RouteButton accessibilityLabel={`Remove ${route.programmeLabel} from your learning plan`} onPress={() => setProgrammeRemovalRoute(route)} variant="quiet" icon={<Feather name="trash-2" size={17} color={colors.textRole.muted} />} style={styles.d078Remove} /> : null}
          </View> : null}
          {route.institutionContextLabel ? <View style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{route.institutionContextLabel}</Text></View> : null}
          {route.comparisonLabel ? <View style={styles.d078Row}><Feather name="columns" size={18} color={colors.textRole.muted} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{route.comparisonLabel}</Text></View> : null}
          {route.domainLabel ? <View style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Field: {route.domainLabel}</Text></View> : null}
          {route.areaLabel ? <View style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Specialisation: {route.areaLabel}</Text></View> : null}
          {route.roleLabel ? <View style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>Job: {route.roleLabel}</Text></View> : null}
          {(route.planRows ?? []).map((row, index) => <View key={`${index}:${row.label}`} style={styles.d078Row}><Feather name="check-square" size={18} color={colors.accentRole.action} /><Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{row.label}: {row.value}</Text></View>)}
          {route.choices.length ? <View style={styles.d078Section}>
            <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>Your selected approaches and work focuses</Text>
            {route.choices.map((choice) => <View key={`${choice.kind}:${choice.id}`} style={styles.d078Row}>
              <Feather name="check-square" size={18} color={colors.accentRole.action} />
              <Text style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{choice.label}</Text>
              {routeIsActive ? <RouteButton accessibilityLabel={`Delete ${choice.label} from your selected approaches`} onPress={() => setPendingRemoval({ label: choice.label, remove: () => route.onRemoveChoice(choice) })} variant="quiet" icon={<Feather name="trash-2" size={16} color={colors.textRole.muted} />} style={styles.d078Remove} /> : null}
            </View>)}
          </View> : null}
          {route.foundations.length ? <View style={styles.d078Section}>
            <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>Foundations carried on this route</Text>
            {route.foundations.map((label, index) => <Text key={`${index}:${label}`} style={[styles.d078Copy, { color: colors.textRole.secondary }]}>{index + 1}. {label}</Text>)}
          </View> : null}
          <View style={styles.d078Section}>
            <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>Your selected learning, by route level</Text>
            {d078ItemGroups.length ? d078ItemGroups.map((group) => <View key={group.key} style={styles.d078Section}>
              <Text style={[styles.d078Meta, { color: colors.textRole.secondary }]}>{group.title}</Text>
              {group.items.map((item) => <View key={item.id} style={styles.d078Row}>
                <Feather name="check-square" size={18} color={colors.accentRole.action} />
                <View style={styles.d078ItemCopy}><Text style={[styles.d078Copy, { color: colors.textRole.primary }]}>{item.label}</Text><Text style={[styles.d078Meta, { color: colors.textRole.muted }]}>{item.lane}</Text></View>
                {routeIsActive ? <RouteButton accessibilityLabel={`Delete ${item.label} from your learning`} onPress={() => setPendingRemoval({ label: item.label, remove: () => route.onRemoveItem(item.id) })} variant="quiet" icon={<Feather name="trash-2" size={16} color={colors.textRole.muted} />} style={styles.d078Remove} /> : null}
              </View>)}
            </View>) : <Text style={[styles.d078Meta, { color: colors.textRole.muted }]}>{hasMethodRoute(route) ? "No additional items selected. The foundations and selected methods remain part of this route." : "No learning items added yet."}</Text>}
          </View>
          {route.learningResources?.length ? <View style={styles.d078Section}>
            <Text style={[styles.d078Heading, { color: colors.textRole.primary }]}>Learning resources carried on this route</Text>
            <LearningResourcesBlock resources={route.learningResources} title="Open or save these learning resources" testID="d078-tray-learning-resources" />
          </View> : null}
        </View>;
        })}
        {stackSet.stacks.map((stack) => {
          const key = learningPlanRouteKey(stack.route);
          return <View key={key} style={[styles.routeCard, { borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.routeTitle, { color: colors.textRole.primary }]}>{routeLabel(stack.route, routeLabels?.[key])}</Text>
            <RouteLayers stack={stack} routeKey={key} onRemove={onRemove ? (routeKey, itemId) => { const label = stackItems(stack).find((item) => item.id === itemId)?.name ?? "item"; onRemove(routeKey, itemId); setActionNotice(`Removed ${label} from your learning plan.`); } : undefined} onReorder={onReorder} onSelectCandidate={onSelectCandidate} onSelectAlternative={onSelectAlternative} advisoryAreaLabels={advisoryAreaLabels?.[key]} />
          </View>;
        })}
      </ScrollView> : null}
      {(displayMode as string) !== "icon" ? <View style={styles.actionRow}>
        {actionNotice || statusMessage ? <Text accessibilityRole={(actionNotice ?? statusMessage) === FINISH_ERROR_SESSION_CHANGED ? "alert" : undefined} accessibilityLiveRegion={(actionNotice ?? statusMessage) === FINISH_ERROR_SESSION_CHANGED ? "assertive" : "polite"} style={[styles.actionStatus, { color: colors.textRole.secondary }]}>{actionNotice ?? statusMessage}</Text> : null}
        {onCreateD078Route ? <RouteButton label="Build a separate route" onPress={onCreateD078Route} variant="secondary" style={styles.actionButton} /> : null}
        {onSave ? <RouteButton label="Save" onPress={() => { setActionNotice(null); onSave(); }} variant="quiet" style={styles.actionButton} /> : null}
        {onPrint ? <RouteButton label="Print / download" onPress={() => { setActionNotice(null); onPrint(); }} variant="quiet" style={styles.actionButton} /> : null}
        {onShare ? <RouteButton label="Share summary" onPress={() => { setActionNotice(null); onShare(); }} variant="quiet" style={styles.actionButton} /> : null}
      </View> : null}
      </TrayBody>
      <Modal transparent visible={Boolean(programmeRemovalRoute)} animationType="fade" onRequestClose={() => setProgrammeRemovalRoute(null)}>
        <View style={styles.confirmationBackdrop}>
          <View accessibilityRole="alert" style={[styles.confirmationCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
            <Text accessibilityRole="header" style={[styles.confirmationTitle, { color: colors.textRole.primary }]}>Remove programme?</Text>
            <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>Remove {programmeRemovalRoute?.programmeLabel} from your learning plan? Its programme selection will be cleared.</Text>
            <View style={styles.confirmationActions}>
              <RouteButton label="Keep programme" onPress={() => setProgrammeRemovalRoute(null)} variant="secondary" />
              <RouteButton label="Remove programme" onPress={() => { const label = programmeRemovalRoute?.programmeLabel ?? "Programme"; programmeRemovalRoute?.onRemoveProgramme?.(); setActionNotice(`Removed ${label} from your learning plan.`); setProgrammeRemovalRoute(null); }} variant="quiet" />
            </View>
          </View>
        </View>
      </Modal>
      <Modal transparent visible={Boolean(pendingRemoval)} animationType="fade" onRequestClose={() => setPendingRemoval(null)}>
        <View style={styles.confirmationBackdrop}>
          <View accessibilityRole="alert" style={[styles.confirmationCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.strong }]}>
            <Text accessibilityRole="header" style={[styles.confirmationTitle, { color: colors.textRole.primary }]}>Delete this selection?</Text>
            <Text style={[styles.detailText, { color: colors.textRole.secondary }]}>Do you want to delete {pendingRemoval?.label} from this learning route? This does not delete your account or other routes.</Text>
            <View style={styles.confirmationActions}>
              <RouteButton label="Keep it" onPress={() => setPendingRemoval(null)} variant="secondary" />
              <RouteButton label="Delete selection" onPress={() => { const label = pendingRemoval?.label ?? "Selection"; pendingRemoval?.remove(); setActionNotice(`Removed ${label} from your learning plan.`); setPendingRemoval(null); }} variant="quiet" />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  iconWrap: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", minHeight: 56, gap: Spacing.xs },
  iconTray: { height: 56, borderWidth: 1, borderRadius: Radius.md, paddingLeft: Spacing.md, paddingRight: 4, flexDirection: "row", alignItems: "center", gap: Spacing.xs, ...Shadow.md },
  iconTrayOpenButton: { flex: 1, height: 52, minHeight: 52, paddingHorizontal: 0, borderWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-start", gap: Spacing.sm },
  iconTrayLabel: { fontSize: 16, lineHeight: 21, fontWeight: FontWeight.semibold, flex: 1 },
  countBadge: { position: "absolute", right: -3, top: -3, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: Radius.full, alignItems: "center", justifyContent: "center" },
  countBadgeText: { fontSize: FontSize.md, lineHeight: 18, fontWeight: FontWeight.heavy },
  // Docks align the tray to the right, so without a limit its text can push it off a phone's left edge.
  tray: { maxWidth: "100%", borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.lg, ...Shadow.md, overflow: "visible" },
  trayOpen: { flexDirection: "column", overflow: "hidden", maxHeight: "70vh" as any },
  trayFull: { alignSelf: "flex-end", width: "100%" as any, maxWidth: 560, height: "78vh" as any, maxHeight: "78vh" as any, minHeight: 320, flexGrow: 0 },
  trayHeader: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.md },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  trayTitleBlock: { flex: 1 },
  trayEyebrow: { fontSize: FontSize.md, lineHeight: 22, fontWeight: FontWeight.bold },
  trayTitle: { marginTop: 3, fontSize: FontSize.lg, fontWeight: FontWeight.bold },
  trayMeta: { marginTop: 4, fontSize: FontSize.md, lineHeight: 22 },
  headerIconButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  warningBox: { flexDirection: "row", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginTop: Spacing.md },
  warningCopy: { flex: 1, gap: Spacing.xs },
  warningText: { flex: 1, fontSize: 15, lineHeight: 22 },
  routeScroll: { maxHeight: 360, marginTop: Spacing.md, flexShrink: 1, minHeight: 0 },
  routeScrollCompact: { maxHeight: 220, marginTop: Spacing.sm, flexShrink: 1, minHeight: 0 },
  routeScrollFull: { flex: 1, minHeight: 0, maxHeight: undefined as any },
  // The tray scrolls as one: the plan takes its full height inside it.
  routeScrollShort: { marginTop: Spacing.sm, flexGrow: 0, flexShrink: 0 },
  shortBody: { flexShrink: 1, minHeight: 0 },
  routeScrollContent: { gap: Spacing.md, paddingBottom: Spacing.xs },
  d078Section: { gap: Spacing.xs, marginTop: Spacing.md },
  compactD078Summary: { paddingHorizontal: Spacing.sm, paddingBottom: Spacing.xs },
  d078RouteHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.sm },
  d078RouteHeading: { flex: 1, gap: 2 },
  d078RouteButton: { minHeight: 44 },
  d078Heading: { fontSize: 16, lineHeight: 22, fontWeight: FontWeight.bold },
  d078Row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: 44, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(127,127,127,0.25)" },
  d078Copy: { flex: 1, fontSize: 16, lineHeight: 22 },
  d078Context: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  d078ItemCopy: { flex: 1, gap: 2 },
  d078Meta: { fontSize: 15, lineHeight: 22 },
  d078Remove: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  routeCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  routeTitle: { fontSize: 18, lineHeight: 25, fontWeight: FontWeight.bold, marginBottom: Spacing.sm },
  routeBody: { gap: Spacing.sm },
  selectedLane: { gap: Spacing.sm },
  optionalLane: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  selectedItem: { borderBottomWidth: 1 },
  itemRow: { minHeight: 44, borderBottomWidth: 1, flexDirection: "row", alignItems: "center", paddingVertical: Spacing.sm },
  itemCopy: { flex: 1, minHeight: 44, justifyContent: "center" },
  expanderButton: { alignItems: "stretch", justifyContent: "center", borderWidth: 0, borderRadius: 0, paddingHorizontal: 0, paddingVertical: 0 },
  itemActions: { flexDirection: "row", alignItems: "center", gap: 2 },
  itemLayer: { fontSize: FontSize.md, lineHeight: 22, fontWeight: FontWeight.semibold },
  itemName: { fontSize: 16, lineHeight: 23, marginTop: 2 },
  removeButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  reorderButton: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  choiceBox: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginTop: Spacing.xs },
  choiceTitle: { fontSize: 18, lineHeight: 25, fontWeight: FontWeight.bold },
  choiceGroup: { marginTop: Spacing.sm },
  choiceLabel: { fontSize: 16, lineHeight: 23, fontWeight: FontWeight.semibold },
  choiceText: { fontSize: 16, lineHeight: 24, marginTop: 2 },
  availableBox: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginTop: Spacing.sm },
  availableItem: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm, marginTop: Spacing.sm },
  availableHeader: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  availableDetails: { paddingTop: Spacing.xs, gap: Spacing.sm },
  selectedDetails: { paddingBottom: Spacing.sm, gap: Spacing.xs },
  detailPanel: { gap: Spacing.sm, paddingTop: Spacing.sm },
  explanationSection: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  taskExample: { gap: Spacing.xs, paddingTop: Spacing.xs },
  explanationHeading: { fontSize: 18, lineHeight: 25, fontWeight: FontWeight.bold },
  detailText: { fontSize: 16, lineHeight: 25 },
  detailMeta: { fontSize: 16, lineHeight: 24 },
  detailLabel: { fontWeight: FontWeight.bold },
  resourceEntry: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.sm, gap: Spacing.xs },
  resourceAccess: { fontSize: FontSize.xs, lineHeight: 19 },
  resourceLocator: { fontSize: 15, lineHeight: 21 },
  resourceActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm },
  resourceLink: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Spacing.xs, paddingVertical: Spacing.xs },
  resourceButton: { minHeight: 44, borderWidth: 0, borderRadius: 0, paddingHorizontal: 2, paddingVertical: 0, alignSelf: "flex-start" },
  resourceLinkText: { fontSize: 16, lineHeight: 23, fontWeight: FontWeight.semibold },
  resourceSectionHeading: { fontSize: 16, lineHeight: 21, fontWeight: FontWeight.bold },
  sourceEvidence: { gap: Spacing.xs, paddingTop: Spacing.xs },
  resourceEvidence: { gap: Spacing.sm, paddingTop: Spacing.xs },
  resourceWhy: { gap: Spacing.xs },
  addButton: { minHeight: 44, borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.md, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.xs, alignSelf: "flex-start" },
  compareLink: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", marginTop: Spacing.xs },
  advisoryBox: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginTop: Spacing.xs },
  emptyText: { fontSize: 16, lineHeight: 24, paddingVertical: Spacing.md },
  d078ProgrammeCopy: { flex: 1 },
  confirmationBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.48)", alignItems: "center", justifyContent: "center", padding: Spacing.lg },
  confirmationCard: { width: "100%", maxWidth: 440, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md },
  confirmationTitle: { fontSize: 20, lineHeight: 28, fontWeight: FontWeight.bold },
  confirmationActions: { flexDirection: "row", justifyContent: "flex-end", flexWrap: "wrap", gap: Spacing.sm },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, marginTop: Spacing.md, flexShrink: 0 },
  actionStatus: { width: "100%", fontSize: 15, lineHeight: 22 },
  actionButton: { minHeight: 44, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  dropPill: { position: "absolute", right: Spacing.lg, top: -18, zIndex: 5, borderRadius: Radius.full, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, ...Shadow.sm },
  // An open tray clips what is outside it, so its message sits over the header.
  dropPillInside: { top: Spacing.sm, right: undefined, left: Spacing.lg },
  dropPillText: { fontSize: 15, lineHeight: 22, fontWeight: FontWeight.bold },
  emptyTray: { flexShrink: 1, minHeight: 56, borderWidth: 1, borderRadius: Radius.xl, paddingHorizontal: Spacing.lg, flexDirection: "row", alignItems: "center", gap: Spacing.sm, ...Shadow.sm },
  emptyTrayShell: { flexShrink: 1, minHeight: 56, flexDirection: "row", alignItems: "center", borderWidth: 1, borderRadius: Radius.md, paddingLeft: Spacing.md, paddingRight: 4, ...Shadow.md },
  emptyTrayWrap: { maxWidth: "100%", flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: Spacing.xs },
  emptyTrayText: { flexShrink: 1, fontSize: 16, lineHeight: 24, fontWeight: FontWeight.semibold },
});
