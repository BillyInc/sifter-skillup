import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, findNodeHandle, LayoutAnimation, Platform, StyleSheet, Text, View, useWindowDimensions, type ViewStyle } from "react-native";
import { a11yState, SpacePressable } from "@/components/onboarding/a11y";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { CompassFonts, Radius, Spacing, useTheme } from "@/theme";
import { useReducedMotion } from "@/theme/motion";
import { DETAIL_QUESTIONS, DetailAnswer, DetailLine, DetailLines, shortList } from "@/components/careerIntelligence/DetailLines";
import { firstSentences, inOneSentence } from "@/lib/careerLabels";
import { MethodChoicePanel } from "@/components/careerIntelligence/MethodChoicePanel";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { SaveButton } from "@/components/careerIntelligence/SaveButton";
import { ExternalLinkGuard } from "@/components/careerIntelligence/ExternalLinkGuard";
import { GuidedLearningTray, type D078TrayChoice, type D078TrayContext, type GuidedLearningTrayMode } from "@/components/careerIntelligence/GuidedLearningTray";
import { careerData, type GuidanceReportPath } from "@/lib/careerData";
import { HELD_ON_DEVICE } from "@/lib/heldOnDevice";
import { useAuth } from "@/hooks/useAuth";
import { trayStatusMessage } from "@/lib/sessionChangedNotice";
import { SessionChangedAlert } from "@/components/careerIntelligence/SessionChangedAlert";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import { comparable, waitingGuidancePath, whileChoosing } from "@/lib/careerCache";
import { useWaitingSave } from "./useWaitingSave";
import { handOver, useRouteChanges, useSavedAddress, type RouteChanges } from "./d078RouteChanges";
import { changeGuidancePath, forProgramme, lookUpProgrammeName, markKept, newSnapshotId, sameProgramme, savedRoute, SEAT_REFUSED, isSeatRefused, versionToReplace, type GuidancePath } from "@/lib/guidanceSave";
import { ReplaceVersionPrompt } from "@/components/careerIntelligence/ReplaceVersionPrompt";
import { recordLearningInterest, type LearningInterestType } from "@/lib/learningInterest";
import { provisioningData, openStudentDocument, shareTextSummary } from "@/lib/provisioningData";
import { buildLearningPlanStackSet } from "@/lib/guidedLearningPlan";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { guidanceContextQuery } from "@/lib/guidanceRouteContext";
import { d078ContentGutter } from "@/components/careerIntelligence/DetailScaffold";
import { PageTitleHero, useHeroInk } from "@/components/shell/PageHero";
import { useExploreNav } from "@/lib/exploreNav";
import type { DomainRoleSummary, SavedEntityType } from "@/types/career";
import type { ProgrammeDomainConnection } from "@/types/career";
import type { CareerLearningResource, DataState } from "@/types/career";
import { LearningResourcesBlock } from "@/components/careerIntelligence/LearningResourcesBlock";
import { sociologyCurriculumConnectionForArea } from "@/components/careerIntelligence/d078SociologyAreaCurriculumMap";
import { D078RelationshipPanel } from "@/components/careerIntelligence/D078RelationshipPanel";
import { isStudentResource, resourcesForItem } from "@/components/careerIntelligence/resourceLinks";
import { completeSentences, studentFacingCopy, withoutReviewerNotes } from "@/lib/studentExplanation";
import { d078RouteStacksFromSnapshot, d078SelectionFromSnapshot, supportedD078Selection } from "@/lib/d078Snapshot";
import { D078_CHOICE_KEYS, d078ProgrammeIdFromSnapshot, type D078Part } from "@/lib/d078SnapshotShape";
import { d078RouteTitle, forReader, SociologyReaderProvider, titleOfSaved, useIsSociologyReader, type D078RouteTitle } from "@/lib/sociologyReader";
import { useSociologyReader } from "@/hooks/useSociologyReader";
import {
  createD078SeparateRoute,
  nextD078RouteId,
  normalizeD078RouteStacks,
  parseD078RouteStacks,
  removeD078RouteStack,
  selectD078RouteStack,
  serializeD078RouteStacks,
  updateD078RouteStackSelection,
  type D078RouteStackState,
} from "@/lib/d078RouteStacks";
export { parseD078Selection } from "@/lib/d078RouteStacks";
import { useDetailScroll, useDetailViewportOverlay } from "@/components/careerIntelligence/DetailScrollContext";
import { usePersistentLearningPlanDock } from "@/components/careerIntelligence/PersistentLearningPlanDock";
import {
  D078_SOCIETY_KNOWLEDGE_ITEM_ID,
  INITIAL_D078_SELECTION,
  cascadeD078Selection,
  d078ApplicableLayerItems,
  d078GraphDataForTests,
  d078Node,
  d078TypedRelationshipEdges,
  isD078SelectableAlternativeEdge,
  orderD078ItemsByReviewedSequence,
  projectD078Route,
  selectedD078ItemsForTray,
  selectD078Area,
  toggleD078TaskFamily,
  toggleD078AddedItem,
  toggleD078Combination,
  toggleD078ComponentMethod,
  toggleD078Method,
  type D078Selection,
  type D078Projection,
} from "@/lib/d078RouteProjection";

const graph = d078GraphDataForTests();
const FIELD_TITLE = "Social Sciences & Behavioural Research";
const D078_WIDE_LAYOUT_MIN_WIDTH = 1280;

type D078RelationshipNavigation = {
  targetId: string | null;
  sourceId: string | null;
  register: (id: string, card?: View | null, title?: Text | null) => void;
  openTarget: (sourceId: string, targetId: string) => void;
  returnToSource: () => void;
};

const D078RelationshipNavigationContext = createContext<D078RelationshipNavigation | null>(null);

function useD078RelationshipNavigation() {
  return useContext(D078RelationshipNavigationContext);
}

function focusItemTitle(title: Text | null) {
  if (!title) return;
  const webTitle = title as unknown as { focus?: () => void };
  if (typeof webTitle.focus === "function") {
    webTitle.focus();
    return;
  }
  const tag = findNodeHandle(title);
  if (tag != null) void AccessibilityInfo.setAccessibilityFocus(tag);
}

function configureD078SelectionTransition(reducedMotion: boolean) {
  if (reducedMotion) return;
  LayoutAnimation.configureNext({
    duration: 180,
    create: { type: "easeInEaseOut", property: "opacity" },
    update: { type: "easeInEaseOut" },
    delete: { type: "easeInEaseOut", property: "opacity" },
  });
}

function announceD078FocusChange(
  current: D078Selection,
  next: D078Selection,
  stage: "domain" | "area" | "role",
  areaId?: string,
) {
  const beforeFamilies = current.taskFamilyIdsByArea?.[areaId ?? ""] ?? [];
  const nextFamilies = next.taskFamilyIdsByArea?.[areaId ?? ""] ?? [];
  if (beforeFamilies.join("|") !== nextFamilies.join("|")) {
    const labels = nextFamilies.map((id) => d078Node(id)?.label).filter((label): label is string => Boolean(label));
    AccessibilityInfo.announceForAccessibility(labels.length
      ? `Work focus updated to ${labels.join(", ")}. Showing linked learning and task context.`
      : "Work focus cleared. Showing the full specialisation route again.");
    return;
  }
  if ([...current.addedItemIds].sort().join("|") !== [...next.addedItemIds].sort().join("|")) {
    const stageLabel = stage === "domain" ? "field" : stage === "area" ? "area" : "role";
    AccessibilityInfo.announceForAccessibility(`${titleCase(stageLabel)} learning choices updated. Selected items remain available; related choices are shown.`);
  }
}

function useD078StageEntry(direction: "vertical" | "horizontal", focusHeading = true) {
  const reducedMotion = useReducedMotion();
  const titleRef = useRef<Text | null>(null);
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const offset = useRef(new Animated.Value(reducedMotion ? 0 : direction === "vertical" ? 12 : 16)).current;

  useEffect(() => {
    const duration = reducedMotion ? 0 : 240;
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(offset, { toValue: 0, duration, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished && focusHeading) focusItemTitle(titleRef.current);
    });
  }, [focusHeading, offset, opacity, reducedMotion]);

  return {
    titleRef,
    entryStyle: {
      opacity,
      transform: direction === "vertical" ? [{ translateY: offset }] : [{ translateX: offset }],
    },
  };
}

export function D078RelationshipNavigationProvider({ children }: { children: ReactNode }) {
  const detailScroll = useDetailScroll();
  const cardRefs = useRef(new Map<string, View>());
  const titleRefs = useRef(new Map<string, Text>());
  const returnState = useRef<{ sourceId: string; offset: number } | null>(null);
  const pendingFocus = useRef<{ id: string; offset?: number } | null>(null);
  const [targetId, setTargetId] = useState<string | null>(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();

  const focusAtCard = (id: string, offset?: number) => {
    const card = cardRefs.current.get(id);
    const title = titleRefs.current.get(id) ?? null;
    const scroll = detailScroll?.scrollRef.current as unknown as {
      measureInWindow?: (callback: (x: number, y: number) => void) => void;
      scrollTo?: (options: { y: number; animated?: boolean }) => void;
    } | null;
    if (!card || !scroll?.scrollTo) {
      focusItemTitle(title);
      return;
    }

    const animate = !reducedMotion;
    const focusAfterScroll = () => setTimeout(() => focusItemTitle(title), animate ? 240 : 0);
    if (offset !== undefined) {
      scroll.scrollTo({ y: Math.max(0, offset), animated: animate });
      focusAfterScroll();
      return;
    }

    const cardMeasurable = card as unknown as { measureInWindow?: (callback: (x: number, y: number) => void) => void };
    if (!cardMeasurable.measureInWindow || !scroll.measureInWindow) {
      focusItemTitle(title);
      return;
    }
    cardMeasurable.measureInWindow((_cardX, cardY) => {
      scroll.measureInWindow?.((_scrollX, scrollY) => {
        const currentOffset = detailScroll?.scrollOffsetRef.current ?? 0;
        const nextOffset = d078RelationshipScrollOffset(currentOffset, cardY, scrollY);
        scroll.scrollTo?.({ y: Math.max(0, nextOffset), animated: animate });
        focusAfterScroll();
      });
    });
  };

  useEffect(() => {
    if (!targetId) return;
    const request = pendingFocus.current ?? { id: targetId };
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => focusAtCard(request.id, request.offset));
    return () => cancelAnimationFrame(frame);
  }, [targetId]);

  const value = useMemo<D078RelationshipNavigation>(() => ({
    targetId,
    sourceId,
    register: (id, card, title) => {
      if (card !== undefined) {
        if (card) cardRefs.current.set(id, card);
        else cardRefs.current.delete(id);
      }
      if (title !== undefined) {
        if (title) titleRefs.current.set(id, title);
        else titleRefs.current.delete(id);
      }
    },
    openTarget: (fromId, toId) => {
      returnState.current = { sourceId: fromId, offset: detailScroll?.scrollOffsetRef.current ?? 0 };
      pendingFocus.current = { id: toId };
      setSourceId(fromId);
      setTargetId(toId);
    },
    returnToSource: () => {
      const prior = returnState.current;
      if (!prior) return;
      pendingFocus.current = { id: prior.sourceId, offset: prior.offset };
      setTargetId(prior.sourceId);
      setSourceId(null);
      returnState.current = null;
    },
  }), [detailScroll, sourceId, targetId]);

  return <D078RelationshipNavigationContext.Provider value={value}>{children}</D078RelationshipNavigationContext.Provider>;
}

export function d078RelationshipScrollOffset(currentOffset: number, cardWindowY: number, scrollWindowY: number): number {
  return Math.max(0, currentOffset + cardWindowY - scrollWindowY - 20);
}

export function D078JourneyPage({ stage, tray, trayRevision, children }: { stage: "field" | "area" | "role"; tray: React.ReactNode; trayRevision?: string | number; children: React.ReactNode }) {
  const viewportOverlay = useDetailViewportOverlay();
  const persistentDock = usePersistentLearningPlanDock();
  const trayRef = useRef(tray);
  trayRef.current = tray;
  // The overlay is rendered by DetailScaffold, outside this subtree. A ref
  // keeps the latest tray content; the semantic revision asks the owner to
  // rerender only when the actual route selection changes (not every render).
  const renderViewportDock = React.useCallback(() => trayRef.current, [trayRevision]);
  useLayoutEffect(() => {
    if (persistentDock) {
      // Keep the same activation identity as the learner moves from field to
      // area to role. Dismissing the tray must remain effective across those
      // screens; a changed route selection (trayRevision) can reopen it.
      // The page overlay must stay empty so a second, larger tray cannot sit
      // behind the bottom-right dock.
      persistentDock.register(renderViewportDock, `${trayRevision ?? "initial"}`);
      viewportOverlay?.setOverlay(null);
      return;
    }
    if (viewportOverlay) {
      viewportOverlay.setOverlay(() => <View pointerEvents="box-none" style={Platform.OS === "web" ? styles.learningPlanDockWeb : styles.learningPlanDockNative}>{renderViewportDock()}</View>);
      return () => viewportOverlay.setOverlay(null);
    }
  }, [persistentDock?.register, viewportOverlay?.setOverlay, renderViewportDock, stage, trayRevision]);
  return <View style={styles.journeyLayout} testID={`d078-full-screen-${stage}-stage`}>
    <View style={styles.readingColumn}>
      {children}
      {!viewportOverlay && !persistentDock ? <View style={styles.learningPlanFallbackDock}>{tray}</View> : null}
    </View>
  </View>;
}

export function isWideD078Layout(width: number, platform: string): boolean {
  return platform === "web" && width >= D078_WIDE_LAYOUT_MIN_WIDTH;
}

export function d078DefaultTrayMode(width: number, platform: string): GuidedLearningTrayMode {
  // Keep the plan dock compact on every viewport; the learner opens it when
  // they need to inspect or manage the selected route.
  void width;
  void platform;
  return "icon";
}

export function d078PrimaryActionStyle(width: number, platform: string): ViewStyle {
  return isWideD078Layout(width, platform)
    ? { minWidth: 160, alignSelf: "flex-start" }
    : { width: "100%" };
}

export function d078TraySheetStyle(width: number, mode: GuidedLearningTrayMode = "mid"): ViewStyle | undefined {
  if (mode === "full") return {
    width: "100%",
    height: "100%" as any,
    maxWidth: "100%" as any,
    maxHeight: "100%" as any,
    flex: 1,
    alignSelf: "stretch",
    margin: 0,
    borderWidth: 0,
    borderRadius: 0,
  };
  return width >= 768 ? {
    width: "100%",
    maxWidth: 560,
    alignSelf: "flex-end",
    marginRight: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderBottomLeftRadius: Radius.xl,
    borderBottomRightRadius: Radius.xl,
  } : undefined;
}

export function shouldUseD078ViewportTrayDock(width: number, platform: string, hasViewportOverlay: boolean): boolean {
  return hasViewportOverlay;
}

function displayText(value: unknown, previouslyExplained?: Set<string>): string {
  return typeof value === "string"
    ? studentFacingCopy(withoutReviewerNotes(value).replace(/D078/g, "this field").replace(/\bESCO\b/g, "occupation classification").trim(), previouslyExplained)
    : "";
}

function D078DomainOverviewStep({
  sociology,
  destinationLabel,
  continueLabel,
  onContinue,
  onBack,
}: {
  /** The reader studies or completed Sociology. */
  sociology: boolean;
  destinationLabel: string;
  continueLabel: string;
  onContinue: () => void;
  onBack: () => void;
}) {
  const { colors } = useTheme();
  const overviewNode = d078Node("domain:D078") as (NonNullable<ReturnType<typeof d078Node>> & {
    description?: string;
  }) | undefined;
  const orientation = overviewNode?.student_orientation as {
    whatItStudies?: string;
    whatPeopleDo?: string;
    questions?: string[];
    howWorkHappens?: string[];
    outputs?: string[];
    whereProgrammeFits?: string;
  } | undefined;
  const terms = new Set<string>();
  const transition = graph.programme_transition as Record<string, unknown>;
  const definition = displayText(overviewNode?.description, terms);
  const overview = displayText(transition.domain_overview ?? overviewNode?.overview, terms);
  const definitionResources = d078DomainIntroductionResources(D078_DOMAIN_DEFINITION_TARGET_ID);
  const learningResources = d078DomainIntroductionResources(D078_DOMAIN_OVERVIEW_TARGET_ID);

  return <Animated.View style={styles.page}>
    <RouteButton label="Back to Social Sciences field" onPress={onBack} variant="secondary" style={styles.hugSecondaryAction} />
    <View style={[styles.hero, styles.fieldOverviewCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Start with the Social Sciences field</Text>
      <Text style={[styles.summary, { color: colors.textRole.secondary }]}>Before opening {destinationLabel}, read this overview of the questions and work that connect the field.</Text>
      {definition ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What this field means</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{definition}</Text>
      </View> : null}
      {overview ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How the field fits together</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{overview}</Text>
      </View> : null}
      {orientation?.whatItStudies ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What the field studies</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(orientation.whatItStudies, terms)}</Text>
      </View> : null}
      {orientation?.whatPeopleDo ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How researchers investigate social questions</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(orientation.whatPeopleDo, terms)}</Text>
      </View> : null}
      {orientation?.howWorkHappens?.length ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How a study usually proceeds</Text>
        {orientation.howWorkHappens.map((step, index) => <View key={`overview-step-${index}`}>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{index + 1}. {displayText(step, terms)}</Text>
        </View>)}
      </View> : null}
      {orientation?.outputs?.length ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What a study may produce</Text>
        {orientation.outputs.map((output, index) => <View key={`overview-output-${index}`}>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(output, terms)}</Text>
        </View>)}
      </View> : null}
      {orientation?.questions?.length ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Questions people investigate</Text>
        {orientation.questions.map((question, index) => <View key={`overview-question-${index}`}>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(question, terms)}</Text>
        </View>)}
      </View> : null}
      {orientation?.whereProgrammeFits ? <View style={styles.detailSection}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Where Sociology fits</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{forReader(displayText(orientation.whereProgrammeFits, terms), sociology)}</Text>
      </View> : null}
      {definitionResources.length ? <LearningResourcesBlock resources={definitionResources} title="Learning resources for the field definition" presentation="compact" contextLevel="domain" /> : null}
      {learningResources.length ? <LearningResourcesBlock resources={learningResources} title="Learning resources for this field" presentation="compact" contextLevel="domain" /> : null}
      <RouteButton label={continueLabel} onPress={onContinue} variant="primary" style={styles.hugSecondaryAction} />
    </View>
  </Animated.View>;
}

/** What to learn on this page. A card elsewhere on the page can point to one of these, which opens it. */
function LearnLine({ ids, names, lead, children }: { ids: string[]; names: string[]; lead: string; children: ReactNode }) {
  const { targetId } = useD078RelationshipNavigation() ?? {};
  const shown = names.length > 6 ? names.slice(0, 5) : names;
  return <DetailLine question={DETAIL_QUESTIONS.add} moreLabel="See what to learn" openFor={targetId && ids.includes(targetId) ? targetId : null} more={() => children}>
    <DetailAnswer>{lead}</DetailAnswer>
    {shown.map((name) => <DetailAnswer key={name}>• {name}</DetailAnswer>)}
    {shown.length < names.length ? <DetailAnswer>{`And ${names.length - shown.length} more.`}</DetailAnswer> : null}
  </DetailLine>;
}

/** Keep card headings short. The visible explanation below them owns first use. */
function displayLabel(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/D078/g, "this field").replace(/\bESCO\b/g, "occupation classification").trim()
    : "";
}

function alternativeAndBoundaryNotes(node: ReturnType<typeof d078Node>, previouslyExplained?: Set<string>): string[] {
  const raw = node?.valid_alternatives;
  const entries = Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : [];
  return entries.map((entry) => {
    if (typeof entry === "string") return displayText(entry, previouslyExplained);
    if (!entry || typeof entry !== "object") return "";
    const record = entry as Record<string, unknown>;
    return displayText(record.explanation ?? record.description ?? record.alternative ?? record.text ?? record.label, previouslyExplained);
  }).filter(Boolean);
}

function itemKind(node: ReturnType<typeof d078Node>): string {
  if (!node) return "Learning item";
  const raw = String(node.item_type ?? node.kind ?? "").toLowerCase();
  if (raw.includes("tool") || ["programming_language", "python_library", "computational_environment"].includes(raw)) return "Tool";
  if (raw.includes("method")) return "Method";
  if (raw.includes("knowledge")) return "Knowledge";
  if (raw.includes("competenc")) return "Competency";
  if (raw.includes("skill")) return "Skill";
  if (raw.includes("cert")) return "Certification";
  return "Learning item";
}

function requirementLane(node: ReturnType<typeof d078Node>): "needed" | "useful" | "optional" | "conditional" {
  const lane = String(node?.requirement_lane ?? node?.requirement_level ?? "").toLowerCase();
  if (lane === "needed" || lane === "required") return "needed";
  if (lane === "optional") return "optional";
  if (lane === "conditional") return "conditional";
  return "useful";
}

/**
 * Use reviewed graph sequence edges where both endpoints are present; leave
 * unconstrained choices in their stable route order.
 */
function stableD078ItemOrder(ids: string[]): string[] {
  return orderD078ItemsByReviewedSequence(ids);
}

export function laneLabel(lane: "needed" | "useful" | "optional" | "conditional", condition?: string, methodSelected = true): string {
  // A condition can be reviewer notes only; it then says nothing to a learner.
  const when = displayText(condition);
  // Many conditions already read as a full instruction ("Use this only when…").
  // Others start with the task or the item and say when to use it in the same
  // sentence; the meaning of a term, in brackets, is not part of that.
  const complete = /^(?:Use|Choose|Optional|(?:An|Advanced) optional|Useful|Required|Needed|When|Only|If)\b/i.test(when)
    || /^[^.;]*\b(?:when|only if)\b/i.test(when.replace(/\([^()]*\)/g, ""));
  if (lane === "needed") return !methodSelected && when ? (complete ? when : `Needed only when: ${when}`) : "Needed for what you selected";
  if (lane === "optional") return "Optional. Open it if this question fits";
  if (lane === "conditional") return when ? (complete ? when : `Use when: ${when}`) : "Use only when your task calls for it";
  return "Useful. You can skip it";
}

export function ItemCard({ id, selection, onToggle, foundation = false, stepIndex, roleItem = false, resources, contextLevel, roleRouteTaskId }: {
  id: string;
  selection: D078Selection;
  onToggle?: (id: string) => void;
  foundation?: boolean;
  stepIndex?: number;
  roleItem?: boolean;
  resources?: CareerLearningResource[];
  contextLevel: "domain" | "subgroup" | "role";
  roleRouteTaskId?: string;
}) {
  const { colors } = useTheme();
  const relationshipNavigation = useD078RelationshipNavigation();
  const sociology = useIsSociologyReader();
  const [expanded, setExpanded] = useState(false);
  const [relatedTargetId, setRelatedTargetId] = useState<string | null>(null);
  const isExpanded = expanded || relationshipNavigation?.targetId === id;
  const node = d078Node(id);
  if (!node) return null;
  const routeProjection = projectD078Route(selection);
  const projectedIds = new Set([
    ...routeProjection.foundations.map((item) => item.id),
    ...selection.methodIds,
    ...Object.values(selection.componentMethodIds).flat(),
    ...selection.combinationIds.flatMap((combinationId) => {
      const design = graph.combination_designs.find((candidate) => candidate.id === combinationId);
      return design ? [...design.required_method_ids, ...(selection.componentMethodIds[combinationId] ?? [])] : [];
    }),
    ...routeProjection.domainItemIds,
    ...(contextLevel === "domain"
      ? routeProjection.toolIds
      : routeProjection.toolIds.filter((itemId) => itemId.startsWith("domain-item:") || itemId.startsWith("domain-method:"))),
    ...(contextLevel !== "domain" && selection.areaId ? routeProjection.areaItemIdsByArea[selection.areaId] ?? [] : []),
    ...(contextLevel !== "domain" && selection.areaId ? routeProjection.toolIdsByArea[selection.areaId] ?? [] : []),
    ...(contextLevel !== "domain" && selection.areaId
      ? routeProjection.visibleAreas.find((area) => area.areaId === selection.areaId)?.areaFoundationIds ?? []
      : []),
    ...(contextLevel === "role" ? routeProjection.roleItemIds : []),
    ...(contextLevel === "role" ? routeProjection.methodSpecificRoleItemIds : []),
    ...(contextLevel === "role" ? routeProjection.roleToolIds : []),
  ]);
  const projectedRelationshipItems = [...projectedIds].flatMap((itemId) => {
    const item = d078Node(itemId);
    return item ? [{ id: itemId, label: item.label }] : [];
  });
  const routeContextLabel = [
    sociology ? "Sociology" : "Social Sciences",
    selection.areaId ? routeProjection.visibleAreas.find((area) => area.areaId === selection.areaId)?.label : undefined,
    contextLevel === "role" && selection.roleId
      ? routeProjection.visibleRoles.find((role) => role.roleId === selection.roleId)?.label
      : undefined,
  ].filter((part): part is string => Boolean(part)).join(" · ");
  const relatedTarget = relatedTargetId ? d078Node(relatedTargetId) : undefined;
  const lane = requirementLane(node);
  const scope = node.requirement_scope && typeof node.requirement_scope === "object"
    ? node.requirement_scope as { condition?: string }
    : undefined;
  const hasMethodChoice = selection.methodIds.length + selection.combinationIds.length
    + Object.values(selection.componentMethodIds).reduce((count, values) => count + values.length, 0) > 0;
  const itemLabel = displayLabel(node.label);
  const roleTaskCopyMap = node.role_task_context_copy as Record<string, {
    why_it_matters?: string;
    contextual_use?: string;
    practice_output?: string;
  }> | undefined;
  const selectedRoleTaskCopy = roleItem && roleRouteTaskId
    ? roleTaskCopyMap?.[roleRouteTaskId]
    : undefined;
  // The label is a heading, not an explanation. Start glossary handling in the
  // visible meaning so a clipped title cannot consume or hide the definition.
  const explainedTerms = new Set<string>();
  const meaning = displayText(node.meaning ?? node.plain_language_meaning ?? node.meaning_in_domain ?? node.description, explainedTerms);
  const approaches = displayText(node.what_it_is, explainedTerms);
  const distinctApproaches = approaches.replace(/\s+/g, " ").trim().toLocaleLowerCase()
    !== meaning.replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const details = ([
    ["What it is", meaning, "meaning"],
    ["Examples and approaches", distinctApproaches ? approaches : "", "what_it_is"],
    ["Why it matters in this field", displayText(selectedRoleTaskCopy?.why_it_matters ?? node.why_it_matters ?? node.field_context ?? node.meaning_in_domain, explainedTerms), selectedRoleTaskCopy?.why_it_matters ? "role_task_context_copy.why_it_matters" : node.why_it_matters ? "why_it_matters" : node.field_context ? "field_context" : "meaning_in_domain"],
    ["How you might use it", displayText(selectedRoleTaskCopy?.contextual_use ?? node.contextual_use ?? node.how_used ?? node.use_case, explainedTerms), selectedRoleTaskCopy?.contextual_use ? "role_task_context_copy.contextual_use" : node.contextual_use ? "contextual_use" : node.how_used ? "how_used" : "use_case"],
    ["What you might produce", displayText(selectedRoleTaskCopy?.practice_output ?? node.learner_output ?? node.task_output, explainedTerms), selectedRoleTaskCopy?.practice_output ? "role_task_context_copy.practice_output" : node.learner_output ? "learner_output" : "task_output"],
  ] as Array<[string, string, string]>).filter((entry) => Boolean(entry[1]));
  const limitations = Array.isArray(node.limitations) ? node.limitations.map((line: string, index: number) => ({
    text: displayText(line, explainedTerms),
    ordinal: index + 1,
  })).filter((line: { text: string }) => Boolean(line.text)) : [];
  const alternativeNotes = alternativeAndBoundaryNotes(node, explainedTerms);
  const rawItemType = String(node.item_type ?? "resource");
  const itemTypes: import("@/types/career").CareerContextItem["itemType"][] = ["skill", "competency", "tool", "certification", "method", "knowledge", "resource"];
  const normalizedItemType = ["programming_language", "python_library", "computational_environment"].includes(rawItemType)
    ? "tool"
    : rawItemType;
  const itemType = itemTypes.includes(normalizedItemType as typeof itemTypes[number]) ? normalizedItemType as typeof itemTypes[number] : "resource";
  const allowedOwners: CareerLearningResource["ownershipScope"][] = contextLevel === "domain"
    ? ["domain"]
    : contextLevel === "subgroup" ? ["domain", "subgroup"] : ["domain", "subgroup", "role"];
  const nodeResources = Array.isArray(node.resources)
    ? (node.resources as CareerLearningResource[]).filter((entry) => isStudentResource(entry, contextLevel))
    : [];
  const itemResources = resourcesForItem([
    ...(resources?.filter((entry) => allowedOwners.includes(entry.ownershipScope)) ?? []),
    ...nodeResources,
  ], itemType, node.label);
  const programmeLearningContext = node.programme_learning_context as {
    student_note?: string;
    course_refs?: Array<{ course_code: string; course_title: string; evidence: string }>;
  } | undefined;
  const added = selection.addedItemIds.includes(id);
  return (
    <View
      ref={(card) => relationshipNavigation?.register(id, card, undefined)}
      style={[styles.itemCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}
    >
      <Text style={[styles.type, { color: colors.textRole.muted }]}>{itemKind(node)}</Text>
      <Text
        ref={(title) => relationshipNavigation?.register(id, undefined, title)}
        accessible
        accessibilityRole="header"
        numberOfLines={2}
        style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}
      >{roleItem ? titleCase(itemLabel) : itemLabel}</Text>
      {stepIndex ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>{`Step ${stepIndex} of 3`}</Text> : null}
      <Text style={[styles.lane, { color: lane === "needed" ? colors.accentRole.action : colors.textRole.muted }]}>{foundation ? "Compulsory foundation" : laneLabel(lane, scope?.condition, hasMethodChoice)}</Text>
      {!foundation && hasMethodChoice && projectedIds.has(id) ? <Text style={[styles.meta, { color: colors.accentRole.action }]}>Connected to the method or design you selected</Text> : null}
      {meaning && !isExpanded ? <Text numberOfLines={2} style={[styles.summary, { color: colors.textRole.secondary }]}>{meaning}</Text> : null}
      <View style={styles.actions}>
        <RouteButton label={isExpanded ? "Hide" : "See more"} accessibilityLabel={`${isExpanded ? "Hide details for" : "See more about"} ${itemLabel}`} variant="secondary" onPress={() => setExpanded((value) => !value)} />
        {!foundation && onToggle ? <RouteButton label={added ? "Added" : "Add this"} accessibilityLabel={`${added ? "Remove" : "Add"} ${itemLabel} ${added ? "from" : "to"} your learning`} variant={added ? "selected" : "quiet"} onPress={() => onToggle(id)} /> : null}
      </View>
      {isExpanded ? <View style={styles.detailSections}>
        {relationshipNavigation?.targetId === id && relationshipNavigation.sourceId ? <RouteButton
          label={`Back to ${d078Node(relationshipNavigation.sourceId)?.label ?? "the previous item"}`}
          onPress={relationshipNavigation.returnToSource}
          variant="secondary"
          style={styles.hugSecondaryAction}
        /> : null}
        {details.map(([heading, body]) => <View key={heading} style={[styles.detailSection, { borderTopColor: colors.borderRole.subtle }]}>
          <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{heading}</Text>
          <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{body}</Text>
        </View>)}
        {programmeLearningContext?.student_note ? <View style={[styles.detailSection, { borderTopColor: colors.borderRole.subtle }]} testID={`d078-curriculum-context-${id}`}>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{sociology ? "How this relates to your Sociology curriculum" : "How this relates to the Sociology curriculum"}</Text>
            <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{forReader(displayText(programmeLearningContext.student_note, explainedTerms), sociology)}</Text>
            {programmeLearningContext.course_refs?.map((course, index) => <View key={`${course.course_code}-${index}`} style={styles.contributionRow}>
              <Text style={[styles.meta, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{course.course_code} · {course.course_title}</Text>
              <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{displayText(course.evidence, explainedTerms)}</Text>
            </View>)}
          </View> : null}
        {limitations.length ? <View style={[styles.detailSection, { borderTopColor: colors.borderRole.subtle }]}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Keep in mind</Text>{limitations.map((line: { text: string; ordinal: number }) => <View key={`${id}-limit-${line.ordinal}`}>
          <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{line.text}</Text>
        </View>)}</View> : null}
        {alternativeNotes.length ? <View testID={`d078-alternatives-${id}`} style={[styles.detailSection, { borderTopColor: colors.borderRole.subtle }]}>
          <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Other approaches and boundaries</Text>
          <Text style={[styles.meta, { color: colors.textRole.secondary }]}>These notes may describe another skill, method, tool or way to handle the task—or explain why an option is not a substitute. They are context-specific, not extra requirements.</Text>
          {alternativeNotes.map((line, index) => <Text key={`${id}-alternative-${index}`} style={[styles.detailBody, { color: colors.textRole.secondary }]}>{line}</Text>)}
        </View> : null}
        <D078RelationshipPanel
          currentItem={{ id, label: node.label }}
          projectedItems={projectedRelationshipItems}
          typedEdges={d078TypedRelationshipEdges()}
          routeContextLabel={routeContextLabel}
          activeRoleId={roleItem ? selection.roleId : undefined}
          activeRoleTaskId={roleItem ? roleRouteTaskId : undefined}
          activeAreaId={contextLevel === "domain" ? undefined : selection.areaId}
          onUseTarget={(target) => {
            if (!foundation && onToggle && projectedIds.has(target.id)) onToggle(target.id);
          }}
          onOpenTarget={(target) => relationshipNavigation
            ? relationshipNavigation.openTarget(id, target.id)
            : setRelatedTargetId(target.id)}
        />
        {!relationshipNavigation && relatedTarget ? <View style={styles.relatedPreview}>
          <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Connected option</Text>
          <Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayLabel(relatedTarget.label)}</Text>
          {typeof relatedTarget.meaning === "string" ? <View style={styles.detailSection}>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What it is</Text>
            <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{displayText(relatedTarget.meaning, new Set<string>())}</Text>
          </View> : null}
          {typeof relatedTarget.contextual_use === "string" ? <View style={styles.detailSection}>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How it may be used</Text>
            <Text style={[styles.detailBody, { color: colors.textRole.secondary }]}>{displayText(relatedTarget.contextual_use, new Set<string>())}</Text>
          </View> : null}
          <RouteButton label={`Back to ${roleItem ? titleCase(node.label) : node.label}`} onPress={() => setRelatedTargetId(null)} variant="secondary" style={styles.hugSecondaryAction} />
        </View> : null}
        {itemResources.length ? <LearningResourcesBlock resources={itemResources} title="Learning resources for this item" presentation="compact" contextLevel={contextLevel} /> : null}
        {!meaning ? <Text style={[styles.detailBody, { color: colors.textRole.muted }]}>A plain-language explanation has not been provided for this item yet.</Text> : null}
      </View> : null}
    </View>
  );
}

function ItemLane({ title, ids, selection, onToggle, foundations = false, roleItems = false, resources, contextLevel = "domain", stageChoiceIds, roleRouteTaskId }: {
  title: string;
  ids: string[];
  selection: D078Selection;
  onToggle?: (id: string) => void;
  foundations?: boolean;
  roleItems?: boolean;
  resources?: CareerLearningResource[];
  contextLevel?: "domain" | "subgroup" | "role";
  /** All selectable items/tools at this same journey stop, across requirement lanes. */
  stageChoiceIds?: string[];
  /** Selects the role-task-specific copy for a shared role learning item. */
  roleRouteTaskId?: string;
}) {
  const { colors } = useTheme();
  const candidates = stageChoiceIds ?? ids;
  const [showOtherOptions, setShowOtherOptions] = useState(false);
  const selectionKey = selection.addedItemIds.join("|");
  useEffect(() => {
    setShowOtherOptions(false);
  }, [selectionKey, candidates.join("|")]);
  if (!ids.length) return null;
  const selectedIds = candidates.filter((id) => selection.addedItemIds.includes(id));
  const focusedIds = progressiveChoiceIds(candidates, selection.addedItemIds);
  const hiddenAlternatives = graphAlternativeIds(selectedIds, candidates);
  const visibleIds = ids.filter((id) => showOtherOptions || focusedIds.includes(id) && !hiddenAlternatives.has(id));
  const hiddenByFocus = visibleIds.length < ids.length;
  const hasHiddenAlternatives = hiddenAlternatives.size > 0;
  return <View style={styles.itemLane}>
    <Text style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{title}</Text>
    {!foundations && contextLevel !== "domain" ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Items are grouped by what your selected route needs or may find useful. Where the graph gives this route a reviewed order, the item details explain what to review first; other choices remain parallel or skippable.</Text> : null}
    {hiddenByFocus && !showOtherOptions ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Your selection is in focus across this stage. This section shows items directly connected to it in the learning map. Those links explain context; they do not make another item a prerequisite.</Text> : null}
    {hasHiddenAlternatives && !showOtherOptions ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>A related alternative is available to compare; alternatives are not automatically requirements or mutually exclusive.</Text> : null}
    {showOtherOptions && selectedIds.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Other choices are shown so you can compare or add another item. Select only what fits your route; links do not make an item compulsory.</Text> : null}
    {visibleIds.map((id, index) => <ProgressiveReveal key={id}>
      <ItemCard id={id} selection={selection} onToggle={onToggle} foundation={foundations} stepIndex={foundations ? index + 1 : undefined} roleItem={roleItems} resources={resources} contextLevel={contextLevel} roleRouteTaskId={roleRouteTaskId} />
    </ProgressiveReveal>)}
    {hiddenByFocus && !showOtherOptions ? <RouteButton
      label={hasHiddenAlternatives ? `Show other items in ${title} and compare alternatives` : `Add another item in ${title}`}
      accessibilityLabel={hasHiddenAlternatives ? `Show other items in ${title} and compare alternatives` : `Show more choices in ${title}`}
      onPress={() => setShowOtherOptions(true)}
      variant="secondary"
      style={styles.hugSecondaryAction}
    /> : null}
  </View>;
}

function ProgressiveReveal({ children }: { children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();
  const opacity = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const offset = useRef(new Animated.Value(reducedMotion ? 0 : 8)).current;
  useEffect(() => {
    if (reducedMotion) {
      opacity.setValue(1);
      offset.setValue(0);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 160, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      Animated.timing(offset, { toValue: 0, duration: 160, easing: Easing.out(Easing.ease), useNativeDriver: true }),
    ]).start();
  }, [offset, opacity, reducedMotion]);
  return <Animated.View style={{ opacity, transform: [{ translateY: offset }] }}>{children}</Animated.View>;
}

const progressiveRelationshipTypes = new Set([
  "builds_on",
  "requires",
  "precedes",
  "prerequisite_for",
  "complements",
  "supports",
  "useful_for",
  "tool_for",
  "specialist_extension_of",
  "method_contribution_reveals_domain_item",
  "method_contribution_reveals_tool",
  "domain_item_supports_area_task",
  "task_has_area_learning_item",
  "area_item_has_contextual_tool_option",
  "method_applies_to_area_task",
  "method_contribution_applies_to_area_task",
  "area_task_family_supports_role_task",
  "tool_supports_role_task",
]);

/**
 * Focus item choices on the selected node and explicitly connected options.
 * This is a reveal rule only: graph relationships do not become prerequisites,
 * and removing the selection restores the full candidate set.
 */
export function progressiveChoiceIds(ids: string[], addedItemIds: string[]): string[] {
  const candidates = new Set(ids);
  const selected = new Set(ids.filter((id) => addedItemIds.includes(id)));
  if (!selected.size) return ids;
  const visible = new Set(selected);
  for (const edge of graph.typed_relationship_edges) {
    if (edge.status !== "resolved_ready_for_use" || !progressiveRelationshipTypes.has(edge.relationship)) continue;
    if (selected.has(edge.sourceId) && candidates.has(edge.targetId)) visible.add(edge.targetId);
    if (selected.has(edge.targetId) && candidates.has(edge.sourceId)) visible.add(edge.sourceId);
  }
  return ids.filter((id) => visible.has(id));
}

/** Hide only explicit graph alternatives; complementary or unrelated choices remain selectable. */
function graphAlternativeIds(selectedIds: string[], candidates: string[]): Set<string> {
  const selected = new Set(selectedIds);
  const candidateSet = new Set(candidates);
  const hidden = new Set<string>();
  for (const edge of graph.typed_relationship_edges) {
    if (!isD078SelectableAlternativeEdge(edge)) continue;
    if (selected.has(edge.sourceId) && candidateSet.has(edge.targetId)) hidden.add(edge.targetId);
    if (selected.has(edge.targetId) && candidateSet.has(edge.sourceId)) hidden.add(edge.sourceId);
  }
  for (const id of selected) hidden.delete(id);
  return hidden;
}

export function d078MotionOffset(reducedMotion: boolean, distance: number): number {
  return reducedMotion ? 0 : distance;
}

export function D078AreaResults({ projection, onOpenArea, headingRef }: {
  projection: D078Projection;
  onOpenArea: (areaId: string) => void;
  headingRef?: React.RefObject<Text | null>;
}) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const primaryActionStyle = d078PrimaryActionStyle(width, Platform.OS);
  const reducedMotion = useReducedMotion();
  const [renderedAreas, setRenderedAreas] = useState<D078Projection["visibleAreas"]>([]);
  const renderedAreasRef = useRef(renderedAreas);
  renderedAreasRef.current = renderedAreas;
  const latestVisibleIds = useRef(new Set<string>());
  const areaAnimations = useRef(new Map<string, { opacity: Animated.Value; offset: Animated.Value; exiting: boolean; animation?: Animated.CompositeAnimation }>());

  useEffect(() => {
    const nextAreas = projection.visibleAreas;
    const nextIds = new Set(nextAreas.map((area) => area.areaId));
    latestVisibleIds.current = nextIds;
    const existing = new Map(renderedAreasRef.current.map((area) => [area.areaId, area]));
    const entering: Array<{ id: string; state: NonNullable<ReturnType<typeof areaAnimations.current.get>> }> = [];
    const returning: Array<{ id: string; state: NonNullable<ReturnType<typeof areaAnimations.current.get>> }> = [];
    const nextRendered = nextAreas.map((area) => {
      const prior = existing.get(area.areaId);
      const state = areaAnimations.current.get(area.areaId);
      if (prior && state?.exiting) {
        state.animation?.stop();
        state.exiting = false;
        returning.push({ id: area.areaId, state });
      }
      if (prior) return area;
      const entry = state ?? {
        opacity: new Animated.Value(0),
        offset: new Animated.Value(d078MotionOffset(reducedMotion, 8)),
        exiting: false,
      };
      entry.exiting = false;
      areaAnimations.current.set(area.areaId, entry);
      entering.push({ id: area.areaId, state: entry });
      return area;
    });
    const exitingAreas = renderedAreasRef.current.filter((area) => !nextIds.has(area.areaId));
    const leaving: Array<{ area: typeof exitingAreas[number]; state: NonNullable<ReturnType<typeof areaAnimations.current.get>> }> = [];
    for (const area of exitingAreas) {
      const state = areaAnimations.current.get(area.areaId);
      if (!state || state.exiting) continue;
      state.exiting = true;
      state.animation?.stop();
      state.animation = Animated.parallel([
        Animated.timing(state.opacity, { toValue: 0, duration: reducedMotion ? 0 : 160, easing: Easing.in(Easing.ease), useNativeDriver: true }),
        Animated.timing(state.offset, { toValue: d078MotionOffset(reducedMotion, 8), duration: reducedMotion ? 0 : 160, easing: Easing.in(Easing.ease), useNativeDriver: true }),
      ]);
      leaving.push({ area, state });
    }
    setRenderedAreas([...nextRendered, ...exitingAreas]);
    leaving.forEach(({ area, state }) => state.animation?.start(({ finished }) => {
      if (!finished || latestVisibleIds.current.has(area.areaId)) return;
      areaAnimations.current.delete(area.areaId);
      setRenderedAreas((current) => current.filter((entry) => entry.areaId !== area.areaId));
    }));

    const animateIn = (state: NonNullable<ReturnType<typeof areaAnimations.current.get>>, delay: number) => {
      state.animation?.stop();
      state.animation = Animated.sequence([
        Animated.delay(reducedMotion ? 0 : delay),
        Animated.parallel([
          Animated.timing(state.opacity, { toValue: 1, duration: reducedMotion ? 0 : 220, easing: Easing.out(Easing.ease), useNativeDriver: true }),
          Animated.timing(state.offset, { toValue: 0, duration: reducedMotion ? 0 : 220, easing: Easing.out(Easing.ease), useNativeDriver: true }),
        ]),
      ]);
      state.animation.start();
    };
    entering.forEach(({ state }, index) => animateIn(state, index * (reducedMotion ? 0 : 30)));
    returning.forEach(({ state }) => animateIn(state, 0));
  }, [projection.visibleAreas, reducedMotion]);

  useEffect(() => () => {
    areaAnimations.current.forEach((state) => state.animation?.stop());
  }, []);

  return <View style={styles.section}>
    <Text ref={headingRef} accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Specialisations for what you selected</Text>
    <Text style={[styles.body, { color: colors.textRole.secondary }]}>Open one to see its jobs.</Text>
    <View style={styles.areaCardList}>{renderedAreas.map((area) => {
      const transition = areaAnimations.current.get(area.areaId);
      const exiting = Boolean(transition?.exiting);
      return <Animated.View key={area.areaId} style={[styles.areaCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }, transition ? { opacity: transition.opacity, transform: [{ translateY: transition.offset }] } : null]}>
      <Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{area.label}</Text>
      <Text style={[styles.summary, { color: colors.textRole.secondary }]}>{supportReason(area, projection)}</Text>
      {[...area.taskFamilyIds].sort((left, right) =>
        Number(area.selectedDomainContextFamilyIds.includes(right)) - Number(area.selectedDomainContextFamilyIds.includes(left)),
      ).map((id) => {
        const label = d078Node(id)?.label;
        return label ? <View key={id} style={styles.detailSection}>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{label}</Text>
          {area.selectedDomainContextFamilyIds.includes(id) ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>Connects to field learning you selected</Text> : null}
        </View> : null;
      })}
      <RouteButton label="Select specialisation" accessibilityLabel={`Select specialisation ${area.label}`} variant="primary" style={primaryActionStyle} disabled={exiting} onPress={() => onOpenArea(area.areaId)} />
    </Animated.View>;
    })}</View>
  </View>;
}

/** `acted`: opening this address is itself a change by the learner. A Back button is not. */
function routeSelectionQuery(selection: D078Selection, context: GuidanceRouteContext, routeStacks: D078RouteStackState, changes: RouteChanges, acted: boolean): string {
  const base = guidanceContextQuery(context, { includeProgrammeId: true });
  const d078 = `d078_selection=${encodeURIComponent(JSON.stringify(selection))}`;
  const stacks = `d078_route_stacks=${encodeURIComponent(serializeD078RouteStacks(routeStacks))}`;
  const routeId = changes.ids.at(-1);
  return [base, d078, stacks, routeId ? `snapshot_id=${encodeURIComponent(routeId)}` : "", handOver(changes, acted)].filter(Boolean).join("&");
}

function initialD078RouteStackState(selection: D078Selection, initial?: D078RouteStackState): D078RouteStackState {
  const state = normalizeD078RouteStacks(initial?.stacks, selection, initial?.activeStackId);
  // Only what this page and its plan can show, so a later save stores nothing else.
  return updateD078RouteStackSelection(state, state.activeStackId, cascadeD078Selection(selection));
}

function updateActiveD078Selection(
  setState: React.Dispatch<React.SetStateAction<D078RouteStackState>>,
  nextSelection: D078Selection | ((current: D078Selection) => D078Selection),
): void {
  setState((current) => {
    const active = current.stacks.find((stack) => stack.id === current.activeStackId);
    if (!active) return current;
    const next = typeof nextSelection === "function" ? nextSelection(active.selection) : nextSelection;
    return updateD078RouteStackSelection(current, current.activeStackId, next);
  });
}

function trackedD078Choices(selection: D078Selection): Map<string, { type: LearningInterestType; label: string }> {
  const choices = new Map<string, { type: LearningInterestType; label: string }>();
  const add = (type: LearningInterestType, id: string, label?: string) => {
    choices.set(`${type}:${id}`, { type, label: label || d078Node(id)?.label || id });
  };
  selection.methodIds.forEach((id) => add("method", id));
  selection.combinationIds.forEach((id) => add("research_design", id));
  Object.values(selection.componentMethodIds).flat().forEach((id) => add("method", id));
  selection.combinationIds.forEach((id) => {
    const design = graph.combination_designs.find((entry) => entry.id === id);
    design?.required_method_ids.forEach((methodId) => add("method", methodId));
  });
  selection.addedItemIds.forEach((id) => {
    const node = d078Node(id);
    const kind = String(node?.item_type ?? node?.kind ?? "").toLowerCase();
    const type = kind.includes("tool") ? "tool"
      : kind.includes("skill") ? "skill"
        : kind.includes("competenc") ? "competency"
          : kind.includes("knowledge") ? "knowledge"
            : kind.includes("method") ? "method_item"
              : kind.includes("certification") ? "certification" : "other_learning_item";
    add(type, id, node?.label);
  });
  if (selection.areaId) add("area", selection.areaId);
  if (selection.roleId) add("role", selection.roleId);
  return choices;
}

export function d078SelectionAnalyticsDelta(
  previous: D078Selection,
  next: D078Selection,
  context: GuidanceRouteContext,
  stackId: string,
  addedAction: "selection_added" | "selection_copied" = "selection_added",
) {
  const before = trackedD078Choices(previous);
  const after = trackedD078Choices(next);
  const selectedMethods = (selection: D078Selection) => {
    const ids = new Set([
      ...selection.methodIds,
      ...Object.values(selection.componentMethodIds).flat(),
      ...selection.combinationIds.flatMap((id) => graph.combination_designs.find((entry) => entry.id === id)?.required_method_ids ?? []),
    ]);
    return [...ids];
  };
  const contextFor = (selection: D078Selection) => ({
    learner_stage: context.className || context.userType,
    programme_id: context.programmeId,
    institution_id: context.schoolId,
    domain_id: context.domainId || "D078",
    area_id: selection.areaId,
    role_id: selection.roleId,
    selection_scope_id: `d078:${context.programmeId ?? "programme-not-selected"}:${context.schoolId ?? "institution-not-selected"}:${stackId}`,
    route_label: [
      "Social Sciences",
      ...selection.methodIds.map((id) => d078Node(id)?.label ?? id),
      ...selection.combinationIds.map((id) => d078Node(id)?.label ?? id),
      ...(selection.areaId ? [d078Node(selection.areaId)?.label ?? selection.areaId] : []),
      ...(selection.roleId ? [d078Node(selection.roleId)?.label ?? selection.roleId] : []),
    ].join(" → ").slice(0, 420),
    method_ids: selectedMethods(selection),
    design_ids: selection.combinationIds,
  });
  // Both additions and removals carry the resulting route state. The active
  // snapshot uses it to refresh remaining choices after the toggle.
  const resultingContext = contextFor(next);
  const events: Array<{
    action: "selection_added" | "selection_removed" | "selection_copied";
    entity_type: LearningInterestType;
    entity_id: string;
    entity_label: string;
    context: ReturnType<typeof contextFor>;
  }> = [];
  for (const [key, choice] of after) {
    if (!before.has(key)) events.push({ action: addedAction, entity_type: choice.type, entity_id: key.slice(choice.type.length + 1), entity_label: choice.label, context: resultingContext });
  }
  for (const [key, choice] of before) {
    if (!after.has(key)) events.push({ action: "selection_removed", entity_type: choice.type, entity_id: key.slice(choice.type.length + 1), entity_label: choice.label, context: resultingContext });
  }
  return events;
}

function recordD078SelectionDelta(
  userId: string | null | undefined,
  previous: D078Selection,
  next: D078Selection,
  context: GuidanceRouteContext,
  stackId: string,
  addedAction: "selection_added" | "selection_copied" = "selection_added",
): void {
  for (const event of d078SelectionAnalyticsDelta(previous, next, context, stackId, addedAction)) {
    recordLearningInterest(userId, event.action, event.entity_type, event.entity_id, event.entity_label, event.context);
  }
}

/**
 * The field overview's resources are stored on the domain node as
 * `learningResourceBundles` (one bundle per overview target, definition first)
 * and the node deliberately carries no flat `resources`/`description`. A flat
 * `resources` list is still honoured if a node ever has one.
 */
function domainIntroductionResourcesOf(node: unknown): CareerLearningResource[] {
  const record = (node ?? {}) as { resources?: CareerLearningResource[]; learningResourceBundles?: { resources?: CareerLearningResource[] }[] };
  const bundled = (record.learningResourceBundles ?? []).flatMap((bundle) =>
    [...(bundle.resources ?? [])].sort((left, right) => (left.sequenceOrder ?? 0) - (right.sequenceOrder ?? 0)));
  const seen = new Set<string>();
  return [...(record.resources ?? []), ...bundled]
    .filter((resource) => isStudentResource(resource, "domain"))
    .filter((resource) => !seen.has(resource.id) && Boolean(seen.add(resource.id)));
}

function d078SnapshotKey(programmeId?: string): string {
  return `${programmeId || "programme-not-selected"}::D078`;
}

const D078_DOMAIN_DEFINITION_TARGET_ID = "D078:domain-definition:001";
const D078_DOMAIN_OVERVIEW_TARGET_ID = "D078:domain-overview:001";

function d078DomainIntroductionResources(targetId: string): CareerLearningResource[] {
  const domainNode = d078Node("domain:D078") as (NonNullable<ReturnType<typeof d078Node>> & {
    learningResourceBundles?: Array<{
      targetId?: string;
      resources?: CareerLearningResource[];
    }>;
  }) | undefined;
  const bundle = domainNode?.learningResourceBundles?.find((candidate) => candidate.targetId === targetId);
  return (bundle?.resources ?? []).filter((resource) => isStudentResource(resource, "domain"));
}

function d078TrayContext(selection: D078Selection, projection: D078Projection, programmeName?: string, context: GuidanceRouteContext = {}, stackId?: string, active?: boolean): D078TrayContext {
  const domainIntroductionResources = [
    ...d078DomainIntroductionResources(D078_DOMAIN_DEFINITION_TARGET_ID),
    ...d078DomainIntroductionResources(D078_DOMAIN_OVERVIEW_TARGET_ID),
  ];
  const isSociologyProgramme = context.programmeId === "programme:social-sciences:sociology"
    || (!context.programmeId && programmeName?.trim().toLocaleLowerCase() === "sociology");
  const programmeResources = isSociologyProgramme
    ? ((d078Node("programme:social-sciences:sociology")?.resources as CareerLearningResource[] | undefined)
      ?.filter((resource) => isStudentResource(resource, "programme")) ?? [])
    : [];
  const programmeThemeResources = isSociologyProgramme
    ? ((graph.programme_transition.programme_theme_ids as string[] | undefined) ?? [])
      .flatMap((themeId) => {
        const resources = d078Node(themeId)?.resources;
        return Array.isArray(resources)
          ? (resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "programme"))
          : [];
      })
    : [];
  const choices: D078TrayChoice[] = [
    ...projection.methods.filter((method) => selection.methodIds.includes(method.id)).map((method) => ({ id: method.id, label: method.label, kind: "method" as const })),
    ...projection.combinations.filter((combo) => selection.combinationIds.includes(combo.id)).map((combo) => ({ id: combo.id, label: combo.label, kind: "combination" as const })),
    ...Object.entries(selection.componentMethodIds).flatMap(([comboId, methodIds]) => methodIds.map((id) => ({
      id,
      label: projection.methods.find((method) => method.id === id)?.label ?? id,
      kind: "component_method" as const,
      combinationId: comboId,
    }))),
    ...Object.entries(selection.taskFamilyIdsByArea ?? {}).flatMap(([areaId, familyIds]) => familyIds.map((id) => ({
      id,
      label: d078Node(id)?.label ?? id,
      kind: "task_family" as const,
      areaId,
    }))),
  ];
  const selectedItems = selectedD078ItemsForTray(projection, selection).map((item) => ({
    ...item,
    label: d078Node(item.id)?.label ?? item.id,
    lane: laneLabel(requirementLane(d078Node(item.id))),
  }));
  const selectedItemResources = selectedItems.flatMap((item) => {
    const resources = d078Node(item.id)?.resources;
    return Array.isArray(resources)
      ? (resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource))
      : [];
  });
  const selectedMethodResources = choices
    .filter((choice) => choice.kind === "method" || choice.kind === "component_method")
    .flatMap((choice) => {
      const resources = d078Node(choice.id)?.resources;
      return Array.isArray(resources)
        ? (resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "domain"))
        : [];
    });
  const selectedTaskResources = Object.entries(selection.taskFamilyIdsByArea ?? {})
    .flatMap(([areaId, familyIds]) => familyIds.flatMap((id) => {
      const node = d078Node(id);
      if (node?.kind !== "area_task_family" || node.student_visible !== true || node.area_id !== areaId) return [];
      const resources = node.resources;
      return Array.isArray(resources)
        ? (resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "subgroup"))
        : [];
    }));
  const selectedAreaResources = selection.planAreaId
    ? (Object.values(graph.nodes_by_id).find((node) => node.kind === "area_of_specialization" && node.area_id === selection.planAreaId)?.resources as CareerLearningResource[] | undefined)
      ?.filter((resource) => isStudentResource(resource, "subgroup")) ?? []
    : [];
  const selectedRoleResources = selection.planRoleId
    ? (d078Node(selection.planRoleId)?.resources as CareerLearningResource[] | undefined)
      ?.filter((resource) => isStudentResource(resource, "role")) ?? []
    : [];
  const learningResources = Array.from(new Map([
    ...programmeResources,
    ...(selection.domainInPlan ? domainIntroductionResources : []),
    ...(selection.domainInPlan ? programmeThemeResources : []),
    ...selectedItemResources,
    ...selectedMethodResources,
    ...selectedTaskResources,
    ...selectedAreaResources,
    ...selectedRoleResources,
  ].map((resource) => [`${resource.url}|${resource.sourceProvenance?.locator ?? ""}`, resource])).values());
  return {
    stackId,
    active,
    routeLabel: [programmeName, "Social Sciences"].filter(Boolean).join(" · "),
    programmeLabel: programmeName,
    programmeId: context.programmeId,
    institutionContextLabel: context.schoolId ? "Institution context selected" : undefined,
    institutionId: context.schoolId,
    domainLabel: selection.domainInPlan ? "Social Sciences" : undefined,
    domainId: selection.domainInPlan ? context.domainId ?? "D078" : undefined,
    choices,
    foundations: projection.foundations.map((foundation) => foundation.label),
    selectedItems,
    learningResources,
    areaLabel: selection.planAreaId
      ? projection.visibleAreas.find((area) => area.areaId === selection.planAreaId)?.label ?? d078Node(selection.planAreaId)?.label
      : undefined,
    areaId: selection.planAreaId,
    roleLabel: selection.planRoleId
      ? projection.visibleRoles.find((role) => role.roleId === selection.planRoleId)?.label ?? d078Node(selection.planRoleId)?.label
      : undefined,
    roleId: selection.planRoleId,
    onRemoveChoice: () => undefined,
    onRemoveItem: () => undefined,
  };
}

export function d078ShareMessage(route: D078TrayContext, programmeName?: string, title: D078RouteTitle = "social_sciences"): string {
  return [
    `My ${learningRouteName(title)} learning route${programmeName ? ` from ${programmeName}` : ""}`,
    route.institutionContextLabel,
    "Field: Social Sciences",
    `Foundations carried forward: ${route.foundations.length ? route.foundations.join("; ") : "not loaded"}`,
    route.choices.length ? `Methods and designs selected: ${route.choices.map((choice) => choice.label).join(", ")}` : "No investigation method or design selected yet.",
    route.areaLabel ? `Specialisation: ${route.areaLabel}` : "No specialisation selected yet.",
    route.roleLabel ? `Job explored: ${route.roleLabel}` : "No job selected; this route stops at the selected level.",
    route.selectedItems.length ? `Additional learning choices (${route.selectedItems.length}): ${route.selectedItems.map((item) => `${item.label} — ${item.lane}`).join("; ")}` : "No additional learning items selected.",
  ].join("\n");
}

/** One at a time, also from page to page: an older save must never follow a newer one. */
let lastSave: Promise<unknown> = Promise.resolve();
function inTurn<T>(save: () => Promise<T>): Promise<T> {
  const turn = lastSave.then(save, save);
  lastSave = turn;
  return turn;
}

/** What a plan is called in the text that is shared and beside its report: by the plan's own title, whoever reads it. */
const learningRouteName = (title: D078RouteTitle) => title === "sociology" ? "Sociology" : "Social Sciences";

function D078JourneyTray({ sociologyReader, changes, onSaved, made, selection, setSelection, projection, context, programmeName, onRemoveChoice, routeStackState, setRouteStackState, onActivateRoute }: {
  /** Whether the reader's own programme is Sociology, as known when a handler runs. Undefined: not known yet. */
  sociologyReader: React.MutableRefObject<boolean | undefined>;
  changes: React.MutableRefObject<RouteChanges>;
  /** Everything on the page is on the account. */
  onSaved: (routes: D078RouteStackState) => void;
  /** The learner's actions behind exactly the choices in these props. */
  made: number;
  selection: D078Selection;
  setSelection: (next: D078Selection) => void;
  projection: D078Projection;
  context: GuidanceRouteContext;
  programmeName?: string;
  onRemoveChoice?: (next: D078Selection) => void;
  routeStackState: D078RouteStackState;
  setRouteStackState: (next: D078RouteStackState) => void;
  onActivateRoute?: (selection: D078Selection, routeState: D078RouteStackState) => void;
}) {
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const { colors } = useTheme();
  const userId = user?.id;
  const persistentDock = usePersistentLearningPlanDock();
  // On a phone the open plan covers most of the page, so only the learner opens
  // it. A choice updates the count on the closed plan.
  const phone = width < 768;
  const [mode, setMode] = useState<GuidedLearningTrayMode>(() => phone ? "icon" : "compact");
  const [notice, setNotice] = useState<string | null>(null);
  // Shown on the page itself, because the plan's own notice is hidden while it is closed.
  const [cleared, setCleared] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<Record<string, unknown> | null>(null);
  // Shown on the closed plan, where the notice itself is not visible.
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState(false);
  // An admin whose seat may not change this student's guidance. Printing saves first, so it is not offered.
  const [mayNotSave, setMayNotSave] = useState(false);
  const triedRef = useRef<{ changes?: RouteChanges; made?: number }>({});
  // A page opened by its address knows which route it shows, but not what that route is called.
  useEffect(() => {
    const page = changes.current;
    const routeId = page.ids.at(-1);
    if (page.title || !routeId) return;
    void loadGuidancePath(context).then((path) => {
      const route = savedRoute(path, routeId);
      if (route && !page.title) page.title = titleOfSaved(route);
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each route that is opened
  }, [changes.current]);
  /** The title of the plan on the page: the stored one, or the one its next save will have. */
  const planTitle = (): D078RouteTitle => {
    const page = changes.current;
    const reader = sociologyReader.current;
    if (page.title && (page.saved >= page.made || reader === undefined)) return page.title;
    return d078RouteTitle(reader === true, programmeName);
  };
  /** Call after every save, whatever its outcome. What an earlier save stored is still stored when a later one fails. */
  const recordSave = (result: D078SaveResult | undefined) => {
    const saved = isSaved(result);
    const page = changes.current;
    // A newer route from another page is what a report prints, not what is shown here.
    if (saved && !result.newer) page.title = result.title;
    else if (result === "pending") page.title = undefined;
    if (saved) page.saved = Math.max(page.saved, made);
    if (made !== page.made) return;
    if (saved) {
      saveWaits(null);
      onSaved(routeStackState);
    }
    setUnsaved(page.saved < made);
  };
  const waitingRef = useRef<{ changes: RouteChanges; made: number } | null>(null);
  const saveWaits = useWaitingSave(setNotice, (landed) => {
    if (!landed || !waitingRef.current) return;
    const { changes: page, made: arrived } = waitingRef.current;
    page.saved = Math.max(page.saved, arrived);
    setUnsaved(page.saved < page.made);
    if (page === changes.current && page.saved >= page.made) onSaved(routeStackState);
  });
  const waitForConnection = (said: string, then: string | null) => {
    waitingRef.current = { changes: changes.current, made };
    saveWaits({ said, then });
  };
  const routeContexts = routeStackState.stacks.map((stack) => {
    const stackProjection = projectD078Route(stack.selection);
    const route = d078TrayContext(stack.selection, stackProjection, programmeName, context, stack.id, stack.id === routeStackState.activeStackId);
    route.onActivate = () => {
      const next = selectD078RouteStack(routeStackState, stack.id);
      if (onActivateRoute) onActivateRoute(stack.selection, next);
      else setRouteStackState(next);
    };
    route.onRemoveStack = routeStackState.stacks.length > 1
      ? () => {
        recordD078SelectionDelta(userId, stack.selection, INITIAL_D078_SELECTION, context, stack.id);
        const next = removeD078RouteStack(routeStackState, stack.id);
        const nowActive = next.stacks.find((entry) => entry.id === next.activeStackId);
        if (nowActive && next.activeStackId !== routeStackState.activeStackId && onActivateRoute) onActivateRoute(nowActive.selection, next);
        else setRouteStackState(next);
      }
      : undefined;
    route.onRemoveChoice = (choice) => {
      const nextSelection = choice.kind === "method"
        ? toggleD078Method(stack.selection, choice.id)
        : choice.kind === "combination"
          ? toggleD078Combination(stack.selection, choice.id)
          : choice.kind === "task_family" && choice.areaId
            ? toggleD078TaskFamily(stack.selection, choice.areaId, choice.id)
            : choice.combinationId ? toggleD078ComponentMethod(stack.selection, choice.combinationId, choice.id) : stack.selection;
      if (stack.id === routeStackState.activeStackId) (onRemoveChoice ?? setSelection)(nextSelection);
      else setRouteStackState(updateD078RouteStackSelection(routeStackState, stack.id, nextSelection));
    };
    route.onRemoveItem = (id) => {
      const nextSelection = toggleD078AddedItem(stack.selection, id);
      if (stack.id === routeStackState.activeStackId) setSelection(nextSelection);
      else setRouteStackState(updateD078RouteStackSelection(routeStackState, stack.id, nextSelection));
    };
    return route;
  });
  const choiceCount = selection.methodIds.length + selection.combinationIds.length + Object.values(selection.componentMethodIds).reduce((sum, methods) => sum + methods.length, 0);
  const routeChoiceCount = choiceCount + Object.values(selection.taskFamilyIdsByArea ?? {}).reduce((sum, families) => sum + families.length, 0);
  const dropKey = `${routeChoiceCount}:${selection.addedItemIds.length}`;
  useEffect(() => {
    const page = changes.current;
    if (made <= page.saved || (triedRef.current.changes === page && triedRef.current.made === made)) return;
    triedRef.current = { changes: page, made };
    setNotice(null);
    setUnsaved(false);
    // Saving is deliberately detached from the selection render. The tray and
    // check state are already visible before this queued write can begin.
    void whileChoosing(!context.guidanceStudentId, () => inTurn(async () => {
      if (page.saved >= made) return; // Save was pressed meanwhile
      try {
        const result = await saveD078Selection(selection, context, programmeName, routeStackState, userId, { routeIds: page.ids, sociologyReader: sociologyReader.current });
        if (isSaved(result) && result.cleared) setCleared(result.cleared);
        if (made === page.made && !isSaved(result)) {
          setNotice(d078UnsavedNotice(result));
          if (result === "pending") waitForConnection(HELD_ON_DEVICE, null);
        }
        recordSave(result);
      } catch (error) {
        if (seatRefused(error, context)) setMayNotSave(true);
        if (made === page.made) setNotice(d078SaveFailureNotice(error, context, "Not saved yet. Press Save to try again."));
        recordSave(undefined);
      }
    }));
  });
  const previousDropKey = useRef(dropKey);
  const displayMode = previousDropKey.current !== dropKey && !phone ? "mid" : mode;
  useEffect(() => {
    if (previousDropKey.current === dropKey) return;
    previousDropKey.current = dropKey;
    if (!phone) setMode("mid");
  }, [dropKey, phone]);
  const planCount = routeStackState.stacks.reduce((sum, stack) => sum
    + Number(Boolean(stack.selection.domainInPlan))
    + Number(Boolean(stack.selection.planAreaId))
    + Number(Boolean(stack.selection.planRoleId)), 0);
  const previousPlanCount = useRef(planCount);
  const planReady = useRef(false);
  useEffect(() => {
    if (!planReady.current) {
      planReady.current = true;
      previousPlanCount.current = planCount;
      return;
    }
    if (planCount !== previousPlanCount.current && !phone) setMode("compact");
    previousPlanCount.current = planCount;
  }, [phone, planCount]);
  const saveNow = (options: { kept?: boolean; replacing?: unknown } = {}): Promise<D078SaveResult> => inTurn(async () => {
    const page = changes.current;
    if (!options.kept && page.saved >= made) return printed(await routeToPrint(routeStackState, context, programmeName, userId, page.ids, sociologyReader.current));
    let saved: D078SaveResult | undefined;
    try {
      saved = await saveD078Selection(selection, context, programmeName, routeStackState, userId, { ...options, routeIds: page.ids, sociologyReader: sociologyReader.current });
      if (isSaved(saved) && saved.cleared) setCleared(saved.cleared);
      return saved;
    } finally {
      recordSave(saved);
    }
  });
  const printed = (route: D078SaveResult) => {
    if (isSaved(route) && !route.newer) changes.current.title = route.title;
    return route;
  };
  const onSave = async (replacingId?: unknown) => {
    if (saving) return;
    setSaving(true);
    setNotice("Saving this route to My World…");
    try {
      const saved = await saveNow({ kept: true, replacing: replacingId });
      if (typeof saved === "object" && "replaces" in saved) {
        setReplacing(saved.replaces);
        setNotice(null);
      } else setNotice(isSaved(saved) ? SAVED_VERSION : d078UnsavedNotice(saved));
      if (saved === "pending") waitForConnection(HELD_ON_DEVICE, SAVED_VERSION);
    } catch (error) {
      if (seatRefused(error, context)) setMayNotSave(true);
      setNotice(d078SaveFailureNotice(error, context, "Not saved. Try again."));
    } finally {
      setSaving(false);
    }
  };
  const onPrint = async () => {
    if (saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const saved = await saveNow();
      if (!isSaved(saved)) {
        setNotice(saved === "pending" ? PRINT_WAITS : d078UnsavedNotice(saved));
        if (saved === "pending") waitForConnection(PRINT_WAITS, "Your route has synced. You can download its report now.");
        return;
      }
      const student = context.guidanceStudentId;
      const report = student ? `/api/provisioning/students/${encodeURIComponent(student)}/report.docx` : "/api/student/report.docx";
      let refusal = "";
      // The route on screen is now the account's current one, which is what the
      // report prints when no version is named. An older route that was only
      // opened is not, so it is named.
      const opened = await openStudentDocument(saved.notCurrent ? `${report}?snapshot_id=${encodeURIComponent(saved.snapshotId)}` : report, {
        download: `sifter-${learningRouteName(saved.title).toLowerCase().replace(" ", "-")}-learning-route.docx`,
        onRefused: (reason) => { refusal = reason; },
      });
      setNotice(opened
        ? `${student ? "The student's" : "Your"} ${learningRouteName(saved.title)} learning-route report was downloaded.${saved.newer ? " It has the newest saved route, which was changed on another page or device." : ""}`
        : refusal
          ? `The route was saved, but it cannot be printed yet. ${refusal}`
          : `${student ? "The student's" : "Your"} route was saved, but its report is unavailable right now. Try again when online.`);
    } catch (error) {
      if (seatRefused(error, context)) setMayNotSave(true);
      setNotice(d078SaveFailureNotice(error, context, "Could not prepare the report right now. Try again when you are online."));
    } finally {
      setSaving(false);
    }
  };
  const onShare = () => {
    const message = routeContexts.map((route, index) => `${routeContexts.length > 1 ? `Route ${index + 1}\n` : ""}${d078ShareMessage(route, programmeName, planTitle())}`).join("\n\n");
    void shareTextSummary("My LevelUp learning route", message).then((shared) => setNotice(shared ? "Your route summary is ready to share." : "Sharing is unavailable right now. Save the route and try again."));
  };
  const trayWidth = Math.max(200, Math.min(displayMode === "compact" ? 340 : 520, width - 32));
  const trayStyle = displayMode === "full"
    ? [styles.trayExpanded, { width: trayWidth }]
    : displayMode === "mid"
      ? [styles.trayPanelMid, { width: Math.min(420, trayWidth) }]
      : displayMode === "compact"
        ? [styles.trayPanelCompact, { width: trayWidth }]
        : undefined;
  return <View style={[styles.mobileTrayDock, Platform.OS === "web" ? styles.mobileTrayDockWeb : styles.mobileTrayDockNative]}>
    {/* Announced here, not by the tray: the tray's status line is hidden while it is
        collapsed to its icon, and this message must never be silent. */}
    <SessionChangedAlert message={notice} />
    {cleared ? <View style={[styles.clearedNotice, { borderColor: colors.borderRole.strong, backgroundColor: colors.surface.raised }]}>
      <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.textRole.primary }]}>{cleared}</Text>
      <RouteButton label="OK" accessibilityLabel="Close this message" variant="quiet" onPress={() => setCleared(null)} />
    </View> : null}
    <ReplaceVersionPrompt version={replacing} onCancel={() => { setReplacing(null); setNotice("Not saved as a version. No version was removed."); }} onReplace={() => { const id = replacing?.snapshotId; setReplacing(null); void onSave(id); }} />
    <GuidedLearningTray
      stackSet={buildLearningPlanStackSet({ routes: [] })}
      d078Routes={routeContexts}
      onCreateD078Route={() => {
        const nextId = nextD078RouteId(routeStackState);
        const active = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId);
        const next = createD078SeparateRoute(routeStackState, nextId);
        if (active && next.activeStackId === nextId) {
          recordD078SelectionDelta(userId, INITIAL_D078_SELECTION, active.selection, context, nextId, "selection_copied");
        }
        setRouteStackState(next);
      }}
      initialMode={displayMode}
      dropKey={dropKey}
      pendingDropLabel="Added to your route"
      closedLabel={unsaved ? "Not saved yet" : undefined}
      onModeChange={setMode}
      onDismiss={persistentDock ? () => { setMode("icon"); persistentDock.dismiss(); } : undefined}
      style={trayStyle}
      onSave={() => { void onSave(); }}
      onPrint={mayNotSave ? undefined : onPrint}
      onShare={onShare}
      statusMessage={trayStatusMessage(notice)}
    />
  </View>;
}

const PRINT_WAITS = "Your route is only on this device. We'll keep trying to send it to your account. You can download its report after that.";
const PRINT_ONLINE = "The report needs a connection. Try again when you are online.";
const PRINT_UNSAVED = "This route is not saved yet. Press Save first, then download its report.";
const SAVED_VERSION = "Saved this route to My World.";

/** Why a route is not on the account. Only a pending one is sent again by itself. */
function d078UnsavedNotice(result: Exclude<D078SaveResult, D078SavedRoute>): string {
  if (result === "pending") return HELD_ON_DEVICE;
  return "notice" in result ? result.notice : "Not saved. Try again.";
}

/** The server says this admin's seat may not change this student's guidance. Trying again later will not help. */
function seatRefused(error: unknown, context: GuidanceRouteContext): boolean {
  return Boolean(context.guidanceStudentId) && isSeatRefused(error);
}

/** A stale tab (another account's token stored) and a refused seat say so; any other failure keeps its own wording. */
function d078SaveFailureNotice(error: unknown, context: GuidanceRouteContext, fallback: string): string {
  if (seatRefused(error, context)) return SEAT_REFUSED;
  return error instanceof SessionChangedError ? FINISH_ERROR_SESSION_CHANGED : fallback;
}

/**
 * Only for printing a page where nothing was changed. `notCurrent`: the older
 * route that was opened. `newer`: another page or device has gone on from it.
 * `title`: what this route is called where it is stored.
 */
type D078SavedRoute = { snapshotId: string; title: D078RouteTitle; cleared?: string | null; notCurrent?: boolean; newer?: boolean };

/** `replaces`: nothing was saved, because one more version would push this one out. Ask first. */
export type D078SaveResult = D078SavedRoute | "pending" | { notice: string } | { replaces: Record<string, unknown> };

function isSaved(result: D078SaveResult | undefined): result is D078SavedRoute {
  return typeof result === "object" && "snapshotId" in result;
}

export interface D078SaveOptions {
  /** The learner pressed Save: keep this as a version. Otherwise only the current route changes. */
  kept?: boolean;
  /** The version the learner agreed to lose for this one. */
  replacing?: unknown;
  /** The page's route ids (see RouteChanges). This save adds its own. */
  routeIds?: string[];
  /** The reader's own programme is Sociology, so the route may be titled by it. Undefined: not known yet. */
  sociologyReader?: boolean;
}

/**
 * For a change by the learner, or for Save. Always writes, unless the account's
 * current route already is exactly what this would store.
 * Throws SessionChangedError (sending nothing) when the stored token is not
 * `userId`'s. The check runs before the read and again just before the write,
 * and the exact checked token is the one sent.
 */
export async function saveD078Selection(selection: D078Selection, context: GuidanceRouteContext, programmeName?: string, routeStackState?: D078RouteStackState, userId?: string | null, options: D078SaveOptions = {}): Promise<D078SaveResult> {
  const routeIds = options.routeIds ?? [];
  const continues = [...routeIds];
  const snapshotId = newSnapshotId("guided-d078");
  // Before the reply: if it is lost, the next save still knows this one was ours.
  routeIds.push(snapshotId);
  const kept = Boolean(options.kept);
  const routeEntries = routeStackState?.stacks ?? [{ id: "d078-route-1", selection }];
  const activeStackId = routeStackState?.activeStackId ?? "d078-route-1";
  const activeSelection = routeEntries.find((stack) => stack.id === activeStackId)?.selection ?? selection;
  let replaces: Record<string, unknown> | null = null;
  let alreadyStored: string | undefined;
  let title: D078RouteTitle = "social_sciences";
  let toSend = false;
  const result = await changeGuidancePath({
    userId,
    studentId: context.guidanceStudentId,
    edit: async (stored, onDevice) => {
      replaces = kept ? versionToReplace(stored) : null;
      if (replaces && (replaces as Record<string, unknown>).snapshotId !== options.replacing) return null;
      const currentPath = await pathForRouteProgramme(stored, context, programmeName, continues[0]);
      const now = new Date().toISOString();
      const nextSnapshot = markKept(buildD078SnapshotForSave(
        currentPath, selection, context.programmeId, programmeName, routeStackState, snapshotId, now, options.sociologyReader,
      ), kept);
      // Compared as it is stored, not as it reopens: a page can open a route without a choice it no longer offers.
      const current = stored.learningPlanSnapshot;
      // A plan from before titles were kept has none, and is not saved again only for that.
      const sameTitle = !current?.d078RouteTitle || current.d078RouteTitle === nextSnapshot.d078RouteTitle;
      alreadyStored = !kept && !onDevice && currentPath === stored && sameTitle && D078_CHOICE_KEYS.every((key) => comparable(current?.[key]) === comparable(nextSnapshot[key]))
        ? snapshotIdOf(current ?? null) : undefined;
      title = titleOfSaved(alreadyStored ? current : nextSnapshot);
      if (alreadyStored) return null;
      toSend = true;
      return {
        continues,
        path: {
          ...currentPath,
          learningPlanSnapshot: nextSnapshot,
          ...(kept ? { learningPlanSnapshots: [...(currentPath.learningPlanSnapshots ?? []), nextSnapshot] } : {}),
          resume: { ...(currentPath.resume ?? {}), status: "in_progress", stage: activeSelection.roleId ? "roles" : activeSelection.areaId ? "subgroups" : "domains" },
        },
      };
    },
  }).finally(() => {
    // Never sent, so nothing can continue it, and it is not the page's newest save.
    if (!toSend) routeIds.splice(routeIds.indexOf(snapshotId), 1);
  });
  if (result.status === "saved") return { snapshotId, title, cleared: result.cleared };
  if (result.status === "pending") return "pending";
  if (alreadyStored) {
    routeIds.push(alreadyStored); // the next change goes on from it
    return { snapshotId: alreadyStored, title };
  }
  if (result.status === "cancelled") return replaces ? { replaces } : { notice: "Not saved. Try again." };
  return unsavedReason(result);
}

function unsavedReason(result: { notice: string; error?: unknown }): { notice: string } {
  if (isSeatRefused(result.error)) throw result.error;
  return { notice: result.notice };
}

/**
 * What a page where nothing was changed prints: the current route when it is the
 * one on the page, else the route that was opened, else the newest one, which
 * another page or device has saved since. It reads the account and writes no
 * choice. Only the title of the route on the page is set right, when that was
 * saved before the reader was known to study Sociology.
 */
async function routeToPrint(shown: D078RouteStackState, context: GuidanceRouteContext, programmeName: string | undefined, userId: string | null | undefined, routeIds: string[], sociologyReader?: boolean): Promise<D078SaveResult> {
  let found: D078SaveResult = { notice: PRINT_UNSAVED };
  const onPage = comparable({ ...shown, stacks: shown.stacks.map((stack) => ({ ...stack, selection: supportedD078Selection(stack.selection) })) });
  const read = await changeGuidancePath({
    notAChoice: true,
    userId,
    studentId: context.guidanceStudentId,
    edit: async (stored, onDevice) => {
      const current = stored.learningPlanSnapshot ?? null;
      const currentId = snapshotIdOf(current);
      const currentStacks = d078RouteStacksFromSnapshot(current, context.programmeId);
      const isCurrent = comparable(currentStacks) === onPage;
      const own = savedRoute(stored, routeIds.at(-1)) ?? null;
      const ownId = snapshotIdOf(own);
      // Opened without a programme in the address: the route itself says which.
      const isOwn = comparable(d078RouteStacksFromSnapshot(own, context.programmeId ?? d078ProgrammeIdFromSnapshot(own))) === onPage;
      if (onDevice) found = await waitingGuidancePath() ? "pending" : { notice: PRINT_ONLINE };
      else if (ownId && isOwn && !isCurrent) found = { snapshotId: ownId, title: titleOfSaved(own), notCurrent: ownId !== currentId };
      else if (currentId && currentStacks) {
        found = { snapshotId: currentId, title: titleOfSaved(current), newer: !isCurrent && ownId !== currentId };
        if (isCurrent && ownId !== currentId) routeIds.push(currentId); // the next change goes on from it
        const title = d078RouteTitle(sociologyReader === true, stored.programme?.name ?? programmeName);
        // A version in My World keeps the title it was saved with.
        const isVersion = stored.learningPlanSnapshots?.some((version) => version.snapshotId === currentId);
        if (isCurrent && !isVersion && title === "sociology" && found.title !== title) return { path: { ...stored, learningPlanSnapshot: { ...current, d078RouteTitle: title } } };
      }
      return null;
    },
  });
  const retitled = read.status === "saved" ? read.path.learningPlanSnapshot : null;
  const retitledId = snapshotIdOf(retitled ?? null);
  if (retitledId) {
    routeIds.push(retitledId);
    return { snapshotId: retitledId, title: titleOfSaved(retitled) };
  }
  // Without its new title the route is still there to print.
  return read.status === "failed" && !isSaved(found) ? unsavedReason(read) : found;
}

/** The stored path, for the programme this route is in. Choices made for another programme are left out of it. */
async function pathForRouteProgramme(stored: GuidancePath, context: GuidanceRouteContext, programmeName?: string, openedId?: string): Promise<GuidancePath> {
  const programmeId = context.programmeId ?? context.jambProgrammeId;
  if (!programmeId) {
    // Opened from My World without its programme in the address: the route itself says.
    const own = (savedRoute(stored, openedId)?.reportPathContext as GuidancePath | undefined)?.programme;
    return own?.name && stored.programme ? forProgramme(stored, own, openedId) : stored;
  }
  const programme = { id: programmeId, ...(context.jambProgrammeId ? { jambProgrammeId: context.jambProgrammeId } : {}) };
  if (sameProgramme(stored.programme, { ...programme, name: programmeName })) return stored;
  const name = programmeName ?? await lookUpProgrammeName(programmeId, context.jambProgrammeId);
  if (name) return forProgramme(stored, { ...programme, name }, openedId);
  // Without a name it could still be the same programme under its other id.
  if (stored.programme) throw new Error("The programme's name could not be loaded");
  return stored;
}

function isProgramme(value: unknown, programmeId: string): boolean {
  const programme = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return [programme.id, programme.jambProgrammeId, programme.jamb_programme_id].includes(programmeId);
}

/**
 * The programme beside a route saved with none. Reports find a route by the
 * programme's id, so an id here would print that programme's route instead.
 * A null name stops them from filling in the profile's programme, which could
 * also belong to one of the other routes.
 */
function programmeWithoutId(programme: unknown, hasOtherRoutes: boolean): { name: string | null } | undefined {
  const name = programme && typeof programme === "object" ? (programme as Record<string, unknown>).name : undefined;
  if (typeof name === "string" && name) return { name };
  return hasOtherRoutes ? { name: null } : undefined;
}

export function buildD078SnapshotForSave(
  currentPath: Record<string, any>,
  selection: D078Selection,
  programmeId: string | undefined,
  programmeName: string | undefined,
  routeStackState: D078RouteStackState | undefined,
  snapshotId: string,
  now: string,
  sociologyReader?: boolean,
) {
  const oldSnapshot = currentPath.learningPlanSnapshot && typeof currentPath.learningPlanSnapshot === "object"
    ? currentPath.learningPlanSnapshot as Record<string, unknown>
    : {};
  const oldContext = oldSnapshot.reportPathContext && typeof oldSnapshot.reportPathContext === "object"
    ? oldSnapshot.reportPathContext as Record<string, unknown>
    : {};
  const routeKey = d078SnapshotKey(programmeId);
  const previousSelections = oldSnapshot.d078SelectionsByRoute && typeof oldSnapshot.d078SelectionsByRoute === "object"
    ? oldSnapshot.d078SelectionsByRoute as Record<string, unknown>
    : {};
  const routePrefix = `${routeKey}::`;
  const retainedSelections = Object.fromEntries(Object.entries(previousSelections).filter(([key]) => key !== routeKey && !key.startsWith(routePrefix)));
  const routeEntries = routeStackState?.stacks ?? [{ id: "d078-route-1", selection }];
  const activeStackId = routeStackState?.activeStackId ?? "d078-route-1";
  const keyedSelections = Object.fromEntries(routeEntries.map((stack) => [
    stack.id === "d078-route-1" ? routeKey : `${routeKey}::${stack.id}`,
    stack.selection,
  ]));
  const d078Part = {
    d078SelectionsByRoute: { ...retainedSelections, ...keyedSelections },
    d078RouteStackIds: routeEntries.map((stack) => stack.id),
    d078ActiveStackId: activeStackId,
    // Which programme these routes belong to, even when no programme was picked.
    d078RouteKey: routeKey,
    // Said on every save. My World and the report keep the old title of a version without it.
    // While the reader is not known, the plan keeps the title it has.
    d078RouteTitle: d078RouteTitle(sociologyReader ?? oldSnapshot.d078RouteTitle === "sociology", currentPath.programme?.name ?? programmeName),
  } satisfies D078Part;
  const nextSnapshot = {
    ...oldSnapshot,
    ...d078Part,
    snapshotId,
    stacks: Array.isArray(oldSnapshot.stacks) ? oldSnapshot.stacks : [],
    routeWarnings: Array.isArray(oldSnapshot.routeWarnings) ? oldSnapshot.routeWarnings : [],
    dataVersion: "guided-experience-d078-v1",
    // Each Save creates a new immutable archive version, so its timestamp
    // must describe this version rather than inherit the version it copied.
    createdAt: now,
    updatedAt: now,
    share: oldSnapshot.share && typeof oldSnapshot.share === "object" ? oldSnapshot.share : { visibility: "private" },
    reportPathContext: {
      ...oldContext,
      // A page that does not know the programme's name must not erase it, nor
      // give this route the name of another programme.
      programme: programmeId
        ? currentPath.programme ?? (programmeName ? { name: programmeName, id: programmeId }
          : isProgramme(oldContext.programme, programmeId) ? oldContext.programme : { id: programmeId })
        : programmeWithoutId(currentPath.programme ?? (programmeName ? { name: programmeName } : oldContext.programme), Object.keys(retainedSelections).length > 0),
      domains: currentPath.domains ?? [{ id: "D078", name: "Social Sciences" }],
      // Said also when there is none, so that a report of this version never
      // takes the university of a later choice.
      university: currentPath.university ?? null,
      requirements: currentPath.requirements ?? null,
      universityRequirements: currentPath.universityRequirements ?? null,
    },
  };
  return nextSnapshot;
}

async function loadGuidancePath(context: GuidanceRouteContext): Promise<GuidancePath> {
  return guidancePathPayload(context.guidanceStudentId
    ? await provisioningData.getGuidancePath(context.guidanceStudentId)
    : await careerData.getGuidancePath());
}

async function loadSavedD078Route(context: GuidanceRouteContext): Promise<Record<string, unknown> | null> {
  const snapshot = (await loadGuidancePath(context)).learningPlanSnapshot;
  return snapshot && typeof snapshot === "object" ? snapshot : null;
}

const snapshotIdOf = (snapshot: Record<string, unknown> | null) => typeof snapshot?.snapshotId === "string" ? snapshot.snapshotId : undefined;

async function loadSavedD078RouteStacks(context: GuidanceRouteContext): Promise<{ stacks: D078RouteStackState; routeId?: string; title: D078RouteTitle } | null> {
  const snapshot = await loadSavedD078Route(context);
  const stacks = d078RouteStacksFromSnapshot(snapshot, context.programmeId);
  return stacks ? { stacks, routeId: snapshotIdOf(snapshot), title: titleOfSaved(snapshot) } : null;
}

type SavedD078AreaRoute = { programmeId?: string; routeId?: string; selection: D078Selection; stacks: D078RouteStackState };

/** The saved route whose methods lead to this area, set to open at the area. */
async function loadSavedD078AreaRoute(context: GuidanceRouteContext, areaId: string): Promise<SavedD078AreaRoute | null> {
  const snapshot = await loadSavedD078Route(context);
  const savedProgramme = d078ProgrammeIdFromSnapshot(snapshot);
  const programmeId = context.programmeId ?? (savedProgramme === "programme-not-selected" ? undefined : savedProgramme);
  const saved = d078RouteStacksFromSnapshot(snapshot, programmeId);
  if (!saved) return null;
  const leadsHere = (selection: D078Selection) => projectD078Route({ ...selection, areaId: undefined, roleId: undefined }).visibleAreas.some((area) => area.areaId === areaId);
  const stack = [...saved.stacks].sort((a, b) => Number(b.id === saved.activeStackId) - Number(a.id === saved.activeStackId)).find((entry) => leadsHere(entry.selection));
  return stack ? { programmeId, routeId: snapshotIdOf(snapshot), selection: { ...stack.selection, areaId, roleId: undefined }, stacks: selectD078RouteStack(saved, stack.id) } : null;
}

/** Names of the single methods that lead to an area. */
function d078MethodsForArea(areaId: string): string[] {
  return projectD078Route(INITIAL_D078_SELECTION).methods
    .filter((method) => projectD078Route(toggleD078Method(INITIAL_D078_SELECTION, method.id)).visibleAreas.some((area) => area.areaId === areaId))
    .map((method) => method.label);
}

export function savedD078Selection(path: Record<string, any>, programmeId?: string): D078Selection | null {
  const snapshot = path.learningPlanSnapshot;
  if (!snapshot || typeof snapshot !== "object") return null;
  return d078SelectionFromSnapshot(snapshot, programmeId) as D078Selection | null;
}

export function d078RoleStillVisible(selection: D078Selection, roleId?: string, areaId?: string): boolean {
  if (!roleId || !areaId) return false;
  return projectD078Route(selection).visibleRoles.some((role) => role.roleId === roleId && role.areaId === areaId);
}

export function resolveD078RoleRouteId(selection: D078Selection, areaId: string | undefined, roleId?: string, roleName?: string): string | undefined {
  if (!areaId) return undefined;
  const visibleRole = projectD078Route(selection).visibleRoles.find((role) => role.areaId === areaId
    && (roleId ? role.roleId === roleId : roleName ? normalizeLabel(role.label) === normalizeLabel(roleName) : false));
  return visibleRole?.roleId;
}

export function d078PickerSelection(selection: D078Selection): D078Selection {
  return { ...selection, areaId: undefined, roleId: undefined };
}

type ProvisionedGuidancePath = { path: Record<string, any> } | null;
type SelfServiceGuidancePath = DataState<GuidanceReportPath | null>;

/** Keep the provisioned-student and self-service API envelopes distinct. */
export function guidancePathPayload(response: ProvisionedGuidancePath | SelfServiceGuidancePath | undefined): GuidanceReportPath["path"] {
  if (!response) return {};
  if ("status" in response) {
    return response.status === "real" ? response.data?.path ?? {} : {};
  }
  return response.path ?? {};
}

export function D078MethodAwareJourney({ domainKey, programmeName, programmeConnection, guidanceContext, initialSelection, initialUndoSelection, initialRouteStacks, domainRoles = [], domainResources = [] }: {
  domainKey: string;
  programmeName?: string;
  programmeConnection?: ProgrammeDomainConnection | null;
  guidanceContext: GuidanceRouteContext;
  initialSelection?: D078Selection;
  initialUndoSelection?: D078Selection;
  initialRouteStacks?: D078RouteStackState;
  domainRoles?: DomainRoleSummary[];
  domainResources?: CareerLearningResource[];
}) {
  // The account acting now: every selection event below is attributed to it.
  const userId = useAuth().user?.id;
  const { sociology, now: sociologyReader } = useSociologyReader(guidanceContext);
  const changes = useRouteChanges(userId);
  const onSaved = useSavedAddress(changes);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [routeStackState, setRouteStackState] = useState<D078RouteStackState>(() => initialD078RouteStackState(initialSelection ?? INITIAL_D078_SELECTION, initialRouteStacks));
  const changeRoutes = (next: D078RouteStackState) => {
    changes.current.made += 1;
    setRouteStackState(next);
  };
  const selection = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId)?.selection ?? INITIAL_D078_SELECTION;
  const setSelection = (next: D078Selection | ((current: D078Selection) => D078Selection)) => {
    const current = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId)?.selection ?? INITIAL_D078_SELECTION;
    const resolved = typeof next === "function" ? next(current) : next;
    if (JSON.stringify(current) !== JSON.stringify(resolved)) configureD078SelectionTransition(reducedMotion);
    announceD078FocusChange(current, resolved, "domain");
    recordD078SelectionDelta(userId, current, resolved, guidanceContext, routeStackState.activeStackId);
    changes.current.made += 1;
    updateActiveD078Selection(setRouteStackState, resolved);
  };
  const selectionTouched = useRef(false);
  const methodChangePending = useRef(false);
  const clearMethodChangePending = useRef(false);
  const previousChoiceCount = useRef(0);
  const areaResultsHeadingRef = useRef<Text | null>(null);
  const methodPickerHeadingRef = useRef<Text | null>(null);
  const detailScroll = useDetailScroll();
  const d078ScrollRef = detailScroll?.scrollRef;
  const [undoSelection, setUndoSelection] = useState<D078Selection | undefined>(initialUndoSelection);
  // Use the actual route payload as the synchronization key. A boolean key
  // misses replacement of one undo snapshot by another, and leaving state
  // untouched when the query disappears can preserve a stale Undo notice.
  const undoTaken = useRef(false);
  const initialUndoSelectionKey = initialUndoSelection ? JSON.stringify(initialUndoSelection) : "";
  const reducedMotion = useReducedMotion();
  const stageEntry = useD078StageEntry("vertical", !initialUndoSelection);
  const resultOpacity = useRef(new Animated.Value(1)).current;
  const resultOffset = useRef(new Animated.Value(0)).current;
  const [themesExpanded, setThemesExpanded] = useState(false);
  const [outcomesExpanded, setOutcomesExpanded] = useState(false);
  const projection = useMemo(() => projectD078Route(selection), [selection]);
  const hasSelectedMethod = selection.methodIds.length + selection.combinationIds.length
    + Object.values(selection.componentMethodIds).reduce((count, ids) => count + ids.length, 0) > 0;
  useEffect(() => {
    if (!methodChangePending.current) {
      previousChoiceCount.current = selection.methodIds.length + selection.combinationIds.length
        + Object.values(selection.componentMethodIds).reduce((count, ids) => count + ids.length, 0);
      return;
    }
    methodChangePending.current = false;
    const cleared = clearMethodChangePending.current;
    clearMethodChangePending.current = false;
    const count = projection.visibleAreas.length;
    const labels = [
      ...projection.methods.filter((method) => selection.methodIds.includes(method.id)).map((method) => method.label),
      ...projection.combinations.filter((combo) => selection.combinationIds.includes(combo.id)).map((combo) => combo.label),
      ...Object.values(selection.componentMethodIds).flatMap((ids) => ids.map((id) => d078Node(id)?.label).filter((label): label is string => Boolean(label))),
    ];
    const removedChoice = labels.length < previousChoiceCount.current;
    const message = count === 0
      ? "No specialisations are shown. Choose a method first."
      : removedChoice
        ? `Specialisations updated. Showing ${count} specialisations.`
        : `Showing ${count} specialisations for ${labels.join(", ")}.`;
    AccessibilityInfo.announceForAccessibility(message);
    previousChoiceCount.current = labels.length;
    if (count > 0 && !cleared) {
      const timeout = setTimeout(() => focusItemTitle(areaResultsHeadingRef.current), reducedMotion ? 0 : 220);
      return () => clearTimeout(timeout);
    }
    return undefined;
  }, [projection.visibleAreas, projection.methods, projection.combinations, selection.methodIds, selection.combinationIds, selection.componentMethodIds, reducedMotion]);
  useEffect(() => {
    const hasChoices = selection.methodIds.length + selection.combinationIds.length + Object.values(selection.componentMethodIds).reduce((total, values) => total + values.length, 0) > 0;
    const duration = reducedMotion ? 0 : hasChoices ? 220 : 160;
    Animated.parallel([
      Animated.timing(resultOpacity, { toValue: hasChoices ? 1 : 0, duration, useNativeDriver: true }),
      Animated.timing(resultOffset, { toValue: hasChoices ? 0 : d078MotionOffset(reducedMotion, 8), duration, useNativeDriver: true }),
    ]).start();
  }, [selection.methodIds, selection.combinationIds, selection.componentMethodIds, reducedMotion, resultOpacity, resultOffset]);
  useEffect(() => {
    if (!undoSelection) return undefined;
    const timeout = setTimeout(() => setUndoSelection(undefined), 6000);
    return () => clearTimeout(timeout);
  }, [undoSelection]);
  useEffect(() => {
    if (!initialUndoSelectionKey) {
      if (!undoTaken.current) setUndoSelection(undefined);
      undoTaken.current = false;
      return undefined;
    }
    // The web router can reuse this field component while replacing the URL
    // from an open area/role. Keep the live Undo state synchronized with the
    // exact route-provided prior selection; initializing useState alone misses
    // that navigation and can leave the Undo announcement without an action.
    setUndoSelection(JSON.parse(initialUndoSelectionKey) as D078Selection);
    AccessibilityInfo.announceForAccessibility("Updated the route to match the methods you selected. Undo is available.");
    // Offered once. The address must not offer it again after a reload.
    undoTaken.current = Boolean(router.setParams);
    router.setParams?.({ d078_undo_selection: undefined });
    const timeout = setTimeout(() => {
      const scroll = d078ScrollRef?.current as unknown as { scrollTo?: (options: { y: number; animated?: boolean }) => void } | null;
      scroll?.scrollTo?.({ y: 0, animated: !reducedMotion });
      focusItemTitle(methodPickerHeadingRef.current);
    }, reducedMotion ? 0 : 160);
    return () => clearTimeout(timeout);
  }, [initialUndoSelectionKey, d078ScrollRef, reducedMotion]);
  useEffect(() => {
    const initial = initialSelection ?? INITIAL_D078_SELECTION;
    if (initial.methodIds.length || initial.combinationIds.length || initial.areaId || initial.roleId || initial.addedItemIds.length) return;
    let active = true;
    void loadSavedD078RouteStacks({ ...guidanceContext, domainId: domainKey }).then((saved) => {
      // Changed: also when the page before took the last choice away, which the saved route may still have.
      if (!active || changes.current.made || !saved) return;
      if (saved.routeId) changes.current.ids = [saved.routeId];
      changes.current.title = saved.title;
      setRouteStackState(saved.stacks);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [domainKey, guidanceContext.guidanceStudentId, guidanceContext.programmeId, initialSelection]);
  const overviewNode = d078Node("domain:D078") as (NonNullable<ReturnType<typeof d078Node>> & {
    description?: string;
    resources?: CareerLearningResource[];
  }) | undefined;
  const domainOrientation = overviewNode?.student_orientation as {
    whatItStudies?: string;
    whatPeopleDo?: string;
    whereProgrammeFits?: string;
    questions?: string[];
    howWorkHappens?: string[];
    outputs?: string[];
  } | undefined;
  const domainOverviewTerms = new Set<string>();
  const domainDefinition = displayText(overviewNode?.description, domainOverviewTerms);
  const domainDefinitionResources = d078DomainIntroductionResources(D078_DOMAIN_DEFINITION_TARGET_ID);
  const domainIntroductionResources = d078DomainIntroductionResources(D078_DOMAIN_OVERVIEW_TARGET_ID);
  const societyKnowledge = d078Node("runtime-item:domain:d078:d078-society-and-social-world-knowledge");
  const programmeThemes = programmeConnection?.programmeCurriculumThemes ?? [];
  const isSociologyProgramme = programmeConnection?.programmeId === "programme:social-sciences:sociology";
  const matchedThemeIds = new Set((graph.programme_transition.evidence_matched_theme_ids as string[] | undefined) ?? []);
  const matchedThemeKeys = new Set([...matchedThemeIds].map((id) => id.split(":").at(-1)?.toLocaleLowerCase()).filter((id): id is string => Boolean(id)));
  const graphMatchedOutcomeKeys = new Set(((graph.programme_transition.matched_transfer_outcome_ids as string[] | undefined) ?? [])
    .map((id) => id.replace(/^programme-outcome:sociology:/i, "").toLocaleLowerCase()));
  const outcomeKey = (id?: string | null) => String(id ?? "").replace(/^programme-outcome:sociology:/i, "").toLocaleLowerCase();
  const courseTitleByCode = new Map(programmeThemes.flatMap((theme) => theme.matchedCourseAnchors ?? [])
    .filter((course) => course.courseCode && course.courseTitle)
    .map((course) => [course.courseCode!.trim().toLocaleLowerCase(), course.courseTitle!]));
  const matchedOutcomes = programmeThemes.flatMap((theme) => {
    if (!matchedThemeKeys.has(theme.themeKey.toLocaleLowerCase())) return [];
    const matchedIds = new Set(theme.matchedOutcomeIds ?? []);
    return theme.programmeOutcomes.filter((outcome) => outcome.outcomeId
      && matchedIds.has(outcome.outcomeId)
      && graphMatchedOutcomeKeys.has(outcomeKey(outcome.outcomeId)))
      .map((outcome) => ({
        ...outcome,
        courseTitle: outcome.courseTitle || courseTitleByCode.get(String(outcome.courseCode ?? "").trim().toLocaleLowerCase()),
        themeTitle: theme.title,
      }));
  }).filter((outcome, index, all) => all.findIndex((candidate) => candidate.outcomeId === outcome.outcomeId) === index);
  const foundations = projection.foundations.map((item) => item.id);
  const layer2 = graph.domain_learning_layers.find((layer) => layer.layer === 2);
  const layer3 = graph.domain_learning_layers.find((layer) => layer.layer === 3);
  const layerItemIds = new Set([...(layer2?.item_ids ?? []), ...(layer3?.item_ids ?? [])]);
  const societyKnowledgeId = D078_SOCIETY_KNOWLEDGE_ITEM_ID;
  // Society/social-world knowledge is field orientation, not a method-gated
  // preparation item. Show it before the method choice and keep the remaining
  // Layer 2 items gated to the selected method/design.
  const layer2Ids = d078ApplicableLayerItems(2, selection)
    .filter((id) => id !== societyKnowledgeId && Boolean(d078Node(id)));
  const layer3Ids = d078ApplicableLayerItems(3, selection).filter((id) => Boolean(d078Node(id)));
  const allDomainIds = stableD078ItemOrder([...new Set([...projection.domainItemIds, ...projection.toolIds])].filter((id) => !layerItemIds.has(id)));
  const neededDomainIds = allDomainIds.filter((id) => requirementLane(d078Node(id)) === "needed");
  const conditionalDomainIds = allDomainIds.filter((id) => requirementLane(d078Node(id)) === "conditional");
  const usefulDomainIds = allDomainIds.filter((id) => !["needed", "conditional"].includes(requirementLane(d078Node(id))));
  const methodLearningIds = hasSelectedMethod ? [...new Set([...neededDomainIds, ...layer2Ids, ...layer3Ids, ...conditionalDomainIds, ...usefulDomainIds])] : [];
  const domainStageChoiceIds = stableD078ItemOrder([...new Set([
    ...allDomainIds,
    ...layer2Ids,
    ...layer3Ids,
  ])]);
  const selectedDesign = projection.combinations.find((combo) => combo.selected);
  const emptyText = projection.hiddenBecause === "choose_combination_design"
    ? "Your selected methods fit more than one reviewed plan for using them together. Choose the plan that best fits your question before viewing specialisations, jobs and later learning."
    : projection.hiddenBecause === "complete_combination_design"
      ? "Your selected methods are part of a larger reviewed plan. Add the missing method or remove a selection; unfinished plans do not open combined routes."
      : projection.hiddenBecause === "unsupported_method_combination"
        ? "There is no reviewed combined research design for this exact set of methods yet. Remove a method to continue with one supported route."
        : "Choose a method to see its specialisations and jobs.";
  const updateSelection = (next: D078Selection) => {
    selectionTouched.current = true;
    setSelection(next);
  };
  const toggleItem = (id: string) => updateSelection(toggleD078AddedItem(selection, id));
  const navigateArea = (areaId: string) => {
    const next = selectD078Area(selection, areaId);
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: domainKey, areaId }, routeStackState.activeStackId);
    const query = routeSelectionQuery({ ...next, areaId }, { ...guidanceContext, domainId: domainKey, areaId }, routeStackState, changes.current, true);
    router.push(`${exploreNav.base}/domain/${encodeURIComponent(domainKey)}/subgroup/${encodeURIComponent(areaId)}?${query}&d078_from_field=1&d078_domain_overview_seen=1` as never);
  };
  const undoRoute = () => {
    if (!undoSelection) return;
    const previous = { ...undoSelection };
    setUndoSelection(undefined);
    const restored = projectD078Route(previous);
    const role = restored.visibleRoles.find((entry) => entry.roleId === previous.roleId && entry.areaId === previous.areaId);
    const apiRole = role && d078CatalogueRole(domainRoles, role.label);
    if (role && apiRole) {
      const query = `${routeSelectionQuery(previous, { ...guidanceContext, domainId: domainKey, areaId: role.areaId }, routeStackState, changes.current, true)}&d078_role_id=${encodeURIComponent(role.roleId)}&d078_domain_overview_seen=1`;
      router.replace(`${exploreNav.base}/role/${encodeURIComponent(apiRole.key)}?${query}` as never);
    } else if (previous.areaId) {
      const query = `${routeSelectionQuery({ ...previous, roleId: undefined }, { ...guidanceContext, domainId: domainKey, areaId: previous.areaId }, routeStackState, changes.current, true)}&d078_domain_overview_seen=1`;
      router.replace(`${exploreNav.base}/domain/${encodeURIComponent(domainKey)}/subgroup/${encodeURIComponent(previous.areaId)}?${query}` as never);
    }
  };
  const methodsChanged = (next: D078Selection) => {
    methodChangePending.current = true;
    setSelection(next);
  };
  const clearMethods = () => {
    methodChangePending.current = true;
    clearMethodChangePending.current = true;
    setSelection(cascadeD078Selection({ ...INITIAL_D078_SELECTION, addedItemIds: selection.addedItemIds }));
  };

  return <SociologyReaderProvider value={sociology}><D078RelationshipNavigationProvider><Animated.View style={[styles.page, stageEntry.entryStyle]}>
    <D078JourneyPage stage="field" trayRevision={JSON.stringify(routeStackState)} tray={<D078JourneyTray sociologyReader={sociologyReader} changes={changes} onSaved={onSaved} made={changes.current.made} selection={selection} setSelection={setSelection} projection={projection} context={{ ...guidanceContext, domainId: domainKey }} programmeName={programmeName} routeStackState={routeStackState} setRouteStackState={changeRoutes} />}>
    <RouteHero><RouteTitleRow
      titleRef={stageEntry.titleRef}
      title={FIELD_TITLE}
      checked={Boolean(selection.domainInPlan)}
      saveAs={{ entityType: "domain", entityId: "D078" }}
      forStudent={Boolean(guidanceContext?.guidanceStudentId)}
      onToggle={() => setSelection(toggleDomainPlan(selection))}
    /></RouteHero>
    <DetailLines>
      <DetailLine question={DETAIL_QUESTIONS.what} moreLabel="More about this field" more={() => <>
        {domainDefinition ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What this field means</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{domainDefinition}</Text>
        </View> : null}
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>What the social sciences study</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(graph.programme_transition.domain_overview ?? overviewNode?.overview, domainOverviewTerms)}</Text>
        {domainOrientation?.whatItStudies ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Different viewpoints in this field</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(domainOrientation.whatItStudies, domainOverviewTerms)}</Text>
        </View> : null}
        {domainOrientation?.whatPeopleDo ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How researchers study social questions</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(domainOrientation.whatPeopleDo, domainOverviewTerms)}</Text>
        </View> : null}
        {domainOrientation?.questions?.length ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Questions people investigate</Text>
          {domainOrientation.questions.map((question, index) => <View key={`domain-question-${index}`}>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(question, domainOverviewTerms)}</Text>
          </View>)}
        </View> : null}
        {domainOrientation?.howWorkHappens?.length ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How a study usually proceeds</Text>
          {domainOrientation.howWorkHappens.map((step, index) => <View key={`domain-work-step-${index}`}>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{index + 1}. {displayText(step, domainOverviewTerms)}</Text>
          </View>)}
        </View> : null}
        {domainOrientation?.outputs?.length ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What a study may produce</Text>
          {domainOrientation.outputs.map((output, index) => <View key={`domain-output-${index}`}>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(output, domainOverviewTerms)}</Text>
          </View>)}
        </View> : null}
        {domainOrientation?.whereProgrammeFits ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Where Sociology fits</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{forReader(displayText(domainOrientation.whereProgrammeFits, domainOverviewTerms), sociology)}</Text>
        </View> : null}
        {domainDefinitionResources.length ? <LearningResourcesBlock resources={domainDefinitionResources} title="Learning resources for the field definition" presentation="compact" contextLevel="domain" /> : null}
        {domainIntroductionResources.length ? <LearningResourcesBlock resources={domainIntroductionResources} title="Learning resources for this field" presentation="compact" contextLevel="domain" /> : null}
      </>}>
        <DetailAnswer>{firstSentences(domainDefinition || String(graph.programme_transition.domain_overview ?? overviewNode?.overview ?? ""))}</DetailAnswer>
      </DetailLine>
      <DetailLine question={sociology ? DETAIL_QUESTIONS.have : "How studies connect to it"} moreLabel={sociology ? "More about your studies and this field" : "More about studies and this field"} more={() => <>
        <Text style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{sociology ? "Why your Sociology studies connect" : "How studies connect to this field"}</Text>
      {programmeName ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>{programmeName} → Social Sciences</Text> : null}
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{forReader(displayText(graph.programme_transition.transfer_summary, domainOverviewTerms), sociology)}</Text>
      <View style={styles.detailSection}>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{sociology ? "What your programme covers" : "What a programme covers"}</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{sociology
          ? "Your programme brings together themes from its courses. They remain part of your degree context; they are not extra field requirements."
          : "A programme brings together themes from its courses. They remain part of the degree context; they are not extra field requirements."}</Text>
        {programmeThemes.length ? <RouteButton accessibilityLabel={themesExpanded ? "Hide programme themes" : `See all ${programmeThemes.length} programme themes`} label={themesExpanded ? "Hide programme themes" : `See all ${programmeThemes.length} programme themes`} expanded={themesExpanded} onPress={() => setThemesExpanded((value) => !value)} variant="secondary" style={styles.accordionButton} /> : null}
        {themesExpanded ? programmeThemes.map((theme) => {
          const resources = isSociologyProgramme
            ? (d078Node(`programme-theme:sociology:${theme.themeKey}`)?.resources as CareerLearningResource[] | undefined) ?? []
            : [];
          return <View key={theme.themeKey} style={[styles.themeRow, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayText(theme.title, domainOverviewTerms)}</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(theme.summary || theme.narration, domainOverviewTerms)}</Text>
            {resources.length ? <LearningResourcesBlock
              resources={resources}
              title={`Learning resources for ${displayText(theme.title, domainOverviewTerms)}`}
              presentation="compact"
              contextLevel="programme"
            /> : null}
          </View>;
        }) : null}
      </View>
      {matchedOutcomes.length ? <View style={styles.detailSection}>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What carries into this field</Text>
        <Text style={[styles.compactContextCopy, { color: colors.textRole.secondary }]}>{`${matchedOutcomes.length} reviewed course outcomes connect selected Sociology themes to this field. Open them to see the course and outcome wording; they are starting points, not proof that every later skill has already been taught.`}</Text>
        {matchedOutcomes.length ? <RouteButton accessibilityLabel={outcomesExpanded ? "Hide matched course outcomes" : `See ${matchedOutcomes.length} matched course outcomes`} label={outcomesExpanded ? "Hide course outcomes" : `See ${matchedOutcomes.length} matched course outcomes`} expanded={outcomesExpanded} onPress={() => setOutcomesExpanded((value) => !value)} variant="secondary" style={styles.accordionButton} /> : null}
        {outcomesExpanded ? matchedOutcomes.map((outcome) => <View key={outcome.outcomeId} style={[styles.themeRow, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <Text style={[styles.meta, { color: colors.textRole.muted }]}>{displayText(outcome.themeTitle, domainOverviewTerms)}</Text>
          {outcome.courseTitle ? <Text style={[styles.courseHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayText(outcome.courseTitle, domainOverviewTerms)}</Text> : null}
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(outcome.studentText, domainOverviewTerms)}</Text>
        </View>) : null}
      </View> : null}
      </>}>
        <DetailAnswer>{forReader(firstSentences(String(graph.programme_transition.transfer_summary ?? "")), sociology)}</DetailAnswer>
      </DetailLine>
      <LearnLine lead="Everyone in this field learns:" ids={[...foundations, societyKnowledgeId]} names={foundations.map((id) => displayLabel(d078Node(id)?.label ?? id))}>
        <ItemLane title="Compulsory foundations" ids={foundations} selection={selection} foundations resources={domainResources} />
        <ItemLane title="Knowledge of society and the social world" ids={societyKnowledge?.label ? [societyKnowledgeId] : []} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={societyKnowledge?.label ? [societyKnowledgeId] : []} />
      </LearnLine>
      <DetailLine question={DETAIL_QUESTIONS.next}>
        <DetailAnswer>{hasSelectedMethod ? "The specialisations and jobs for your choice are below." : "First choose how you would like to study people. You then see the specialisations and jobs it leads to."}</DetailAnswer>
      </DetailLine>
    </DetailLines>
    <MethodChoicePanel
      selection={selection}
      onToggleMethod={(id) => methodsChanged(toggleD078Method(selection, id))}
      onToggleCombination={(id) => methodsChanged(toggleD078Combination(selection, id))}
      onToggleComponentMethod={(combo, method) => methodsChanged(toggleD078ComponentMethod(selection, combo, method))}
      onClear={clearMethods}
      headingRef={methodPickerHeadingRef}
    />
    {hasSelectedMethod ? <LearnLine lead={methodLearningIds.length ? "Useful for the method you selected:" : "Nothing more is recorded for the method you selected."} ids={methodLearningIds} names={methodLearningIds.map((id) => displayLabel(d078Node(id)?.label ?? id))}>
    <View style={styles.section} testID="d078-intermediate-learning-layers">
      <Text style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Preparation for your selected method</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>The extra knowledge and research options below appear only when the records connect them to the method or plan you chose. They are for that path, not a checklist for everyone. You can skip an optional choice unless its stated condition applies to your project.</Text>
      {layer2Ids.length ? <View style={styles.learningLayer}>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Field-wide knowledge and useful learning</Text>
        <ItemLane title={selectedDesign ? `Useful for ${selectedDesign.label}` : "Useful for the method you selected"} ids={layer2Ids} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={domainStageChoiceIds} />
      </View> : null}
      {layer3Ids.length ? <View style={styles.learningLayer}>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Research practices and conditional preparation</Text>
        <ItemLane title={selectedDesign ? `Use when the condition applies within ${selectedDesign.label}` : "Use when the condition applies to your selected method"} ids={layer3Ids} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={domainStageChoiceIds} />
      </View> : null}
      {!layer2Ids.length && !layer3Ids.length ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>No additional preparation is supported for this selected route. You can continue without inventing a prerequisite.</Text> : null}
    </View>
    {projection.hiddenBecause ? null : <>
        <ItemLane title="Needed for what you selected" ids={neededDomainIds} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={domainStageChoiceIds} />
        <ItemLane title="Use when this condition applies" ids={conditionalDomainIds} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={domainStageChoiceIds} />
        <ItemLane title="Useful. You can skip it" ids={usefulDomainIds} selection={selection} onToggle={toggleItem} resources={domainResources} stageChoiceIds={domainStageChoiceIds} />
    </>}
    </LearnLine> : null}
    {undoSelection ? <View accessibilityLiveRegion="polite" style={[styles.undoNotice, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>Updated the route to match the methods you selected.</Text>
      <RouteButton label="Undo" accessibilityLabel="Undo route change" variant="secondary" style={styles.hugSecondaryAction} onPress={undoRoute} />
    </View> : null}
    {projection.hiddenBecause ? <Text accessibilityLiveRegion="polite" style={[styles.empty, { color: colors.textRole.secondary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>{emptyText}</Text> : <Animated.View style={{ opacity: resultOpacity, transform: [{ translateY: d078MotionOffset(reducedMotion, 8) ? resultOffset : 0 }] }}>
      <View accessibilityLiveRegion="polite" style={styles.section}>
        {selectedDesign ? <View style={[styles.combinedDesignCard, { borderColor: colors.accentRole.action, backgroundColor: colors.surface.subtle }]} testID="d078-selected-combined-design">
          <Text style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>How your chosen methods work together</Text>
          <Text accessibilityRole="header" style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayLabel(selectedDesign.label)}</Text>
          {selectedDesign.whyCombine ? <View style={styles.detailSection}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Why these methods fit together</Text><Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(selectedDesign.whyCombine)}</Text></View> : null}
          {selectedDesign.howUsed ? <View style={styles.detailSection}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How the work proceeds</Text><Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(selectedDesign.howUsed)}</Text></View> : null}
          {selectedDesign.methodContributions.length ? <View style={styles.detailSection}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What each method contributes</Text>{selectedDesign.methodContributions.map((contribution) => <View key={contribution.methodId} style={styles.contributionRow}><Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayLabel(d078Node(contribution.methodId)?.label ?? contribution.methodId)}</Text><Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(contribution.contribution)}</Text></View>)}</View> : null}
          {selectedDesign.condition ? <View style={styles.detailSection}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>When to use this design</Text><Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(selectedDesign.condition)}</Text></View> : null}
          {selectedDesign.limits ? <View style={styles.detailSection}><Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Keep in mind</Text><Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(selectedDesign.limits)}</Text></View> : null}
        </View> : null}
      </View>
      <D078AreaResults projection={projection} onOpenArea={navigateArea} headingRef={areaResultsHeadingRef} />
    </Animated.View>}
    </D078JourneyPage>
  </Animated.View></D078RelationshipNavigationProvider></SociologyReaderProvider>;
}

export function D078AreaRoute({ domainKey, areaId, programmeName, initialSelection, initialRouteStacks, roles, guidanceContext, programmeConnection, returnToFieldOnBack = false, domainOverviewAlreadyPresented = true, areaResources = [], domainResources = [] }: {
  domainKey: string;
  areaId: string;
  programmeName?: string;
  initialSelection: D078Selection;
  initialRouteStacks?: D078RouteStackState;
  roles: DomainRoleSummary[];
  guidanceContext: GuidanceRouteContext;
  returnToFieldOnBack?: boolean;
  domainOverviewAlreadyPresented?: boolean;
  areaResources?: CareerLearningResource[];
  domainResources?: CareerLearningResource[];
  programmeConnection?: ProgrammeDomainConnection | null;
}) {
  // The account acting now: every selection event below is attributed to it.
  const userId = useAuth().user?.id;
  const { sociology, now: sociologyReader } = useSociologyReader(guidanceContext);
  const changes = useRouteChanges(userId);
  const onSaved = useSavedAddress(changes);
  const { colors } = useTheme();
  const heroInk = useHeroInk();
  const { width } = useWindowDimensions();
  const [routeContextOpen, setRouteContextOpen] = useState(false);
  const primaryActionStyle = d078PrimaryActionStyle(width, Platform.OS);
  const router = useRouter();
  const exploreNav = useExploreNav();
  const reducedMotion = useReducedMotion();
  const stageEntry = useD078StageEntry("horizontal");
  const [domainOverviewPresented, setDomainOverviewPresented] = useState(domainOverviewAlreadyPresented);
  useEffect(() => {
    setDomainOverviewPresented(domainOverviewAlreadyPresented);
  }, [areaId, domainOverviewAlreadyPresented]);
  const [routeStackState, setRouteStackState] = useState<D078RouteStackState>(() => initialD078RouteStackState({ ...initialSelection, areaId, roleId: undefined }, initialRouteStacks));
  const changeRoutes = (next: D078RouteStackState) => {
    changes.current.made += 1;
    setRouteStackState(next);
  };
  const selection = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId)?.selection ?? { ...initialSelection, areaId, roleId: undefined };
  const setSelection = (next: D078Selection | ((current: D078Selection) => D078Selection)) => {
    const active = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId);
    const current = active?.selection ?? selection;
    const resolved = typeof next === "function" ? next(current) : next;
    if (JSON.stringify(current) !== JSON.stringify(resolved)) configureD078SelectionTransition(reducedMotion);
    announceD078FocusChange(current, resolved, "area", normalizedAreaId);
    recordD078SelectionDelta(userId, current, resolved, { ...guidanceContext, domainId: domainKey, areaId: normalizedAreaId }, routeStackState.activeStackId);
    changes.current.made += 1;
    updateActiveD078Selection(setRouteStackState, resolved);
  };
  const projection = useMemo(() => projectD078Route(selection), [selection]);
  const area = projection.visibleAreas.find((entry) => entry.areaId === areaId || entry.nodeId === areaId);
  // An area opened from My World brings no method, so look for one in the saved route.
  const hasMethod = selection.methodIds.length + selection.combinationIds.length > 0;
  const [savedAreaRoute, setSavedAreaRoute] = useState<SavedD078AreaRoute | null>(null);
  useEffect(() => {
    if (hasMethod) return undefined;
    let active = true;
    void loadSavedD078AreaRoute(guidanceContext, areaId).then((saved) => { if (active) setSavedAreaRoute(saved); }).catch(() => undefined);
    return () => { active = false; };
  }, [areaId, guidanceContext.guidanceStudentId, guidanceContext.programmeId, hasMethod]);
  const normalizedAreaId = area?.areaId ?? areaId;
  const selectedTaskFamilyIds = selection.taskFamilyIdsByArea?.[normalizedAreaId] ?? [];
  const domainContextFamilyIds = new Set(area?.selectedDomainContextFamilyIds ?? []);
  const areaContextFamilyIds = new Set(area?.selectedAreaContextFamilyIds ?? []);
  const selectedContextFamilyIds = new Set([...domainContextFamilyIds, ...areaContextFamilyIds, ...selectedTaskFamilyIds]);
  const selectedContextFamilyKey = [...selectedContextFamilyIds].sort().join("|");
  const [showMoreTaskFamilies, setShowMoreTaskFamilies] = useState(() => selectedContextFamilyIds.size === 0);
  const [showOtherAreaTools, setShowOtherAreaTools] = useState(false);
  const [areaOverviewExpanded, setAreaOverviewExpanded] = useState(false);
  useEffect(() => {
    setShowMoreTaskFamilies(selectedContextFamilyIds.size === 0);
  }, [normalizedAreaId, selectedTaskFamilyIds.join("|"), selectedContextFamilyKey]);
  useEffect(() => {
    setShowOtherAreaTools(false);
  }, [selection.addedItemIds.join("|")]);
  useEffect(() => {
    setAreaOverviewExpanded(false);
  }, [normalizedAreaId]);
  const visibleTaskFamilyIds = selectedTaskFamilyIds.length && !showMoreTaskFamilies
    ? selectedTaskFamilyIds
    : selectedContextFamilyIds.size && !showMoreTaskFamilies
      ? [...selectedContextFamilyIds]
      : [...(area?.taskFamilyIds ?? [])].sort((left, right) =>
        Number(selectedContextFamilyIds.has(right)) - Number(selectedContextFamilyIds.has(left)),
      );
  const graphRoles = projection.visibleRoles.filter((role) => role.areaId === normalizedAreaId);
  const roleByGraphId = new Map<string, DomainRoleSummary>();
  graphRoles.forEach((role) => {
    const apiRole = d078CatalogueRole(roles, role.label);
    if (apiRole) roleByGraphId.set(role.roleId, apiRole);
  });
  const returnToField = () => {
    const canGoBack = typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
      && (router as typeof router & { canGoBack: () => boolean }).canGoBack();
    if (returnToFieldOnBack && canGoBack) {
      router.back();
      return;
    }
    const next = { ...selection, areaId: undefined, roleId: undefined };
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: domainKey }, routeStackState.activeStackId);
    const query = routeSelectionQuery(next, { ...guidanceContext, domainId: domainKey, areaId: undefined }, routeStackState, changes.current, false);
    router.replace(`${exploreNav.base}/domain/${encodeURIComponent(domainKey)}?${query}` as never);
  };
  if (!domainOverviewPresented) return <D078DomainOverviewStep
    sociology={sociology}
    destinationLabel={area?.label ?? "this specialisation"}
    continueLabel="Continue to the specialisation"
    onBack={returnToField}
    onContinue={() => setDomainOverviewPresented(true)}
  />;
  if (!area) {
    const openInSavedRoute = savedAreaRoute ? () => {
      const context = { ...guidanceContext, programmeId: savedAreaRoute.programmeId, domainId: domainKey, areaId: savedAreaRoute.selection.areaId };
      router.replace(`${exploreNav.base}/domain/D078/subgroup/${encodeURIComponent(areaId)}?${routeSelectionQuery(savedAreaRoute.selection, context, savedAreaRoute.stacks, { userId, ids: savedAreaRoute.routeId ? [savedAreaRoute.routeId] : [], made: 0, saved: 0 }, true)}&d078_domain_overview_seen=1` as never);
    } : undefined;
    const methods = hasMethod ? [] : d078MethodsForArea(areaId);
    return <SociologyReaderProvider value={sociology}><D078RelationshipNavigationProvider><Animated.View style={[styles.page, stageEntry.entryStyle]}>
      <Text ref={stageEntry.titleRef} accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{hasMethod ? "This specialisation is not in your selected route" : "Choose a method to open this specialisation"}</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{openInSavedRoute
        ? "Your route includes a method that leads to this specialisation."
        : methods.length
          ? `These methods lead to it: ${methods.join(", ")}. Choose one or more on the field page, then select this specialisation.`
          : "Choose a method or named combined research design on the field page to see the specialisations it supports."}</Text>
      {openInSavedRoute ? <RouteButton label="Open this specialisation in my route" onPress={openInSavedRoute} variant="primary" style={primaryActionStyle} /> : null}
      <RouteButton label={openInSavedRoute || hasMethod ? "Back to Social Sciences field" : "Choose a method"} onPress={returnToField} variant={openInSavedRoute ? "secondary" : "primary"} style={openInSavedRoute ? styles.hugSecondaryAction : primaryActionStyle} />
    </Animated.View></D078RelationshipNavigationProvider></SociologyReaderProvider>;
  }
  const visibleAreaMethodContributions = area.methodContributions.filter((contribution) =>
    contribution.taskFamilyIds.length === 0
    || contribution.taskFamilyIds.some((id) => selectedContextFamilyIds.has(id)),
  );
  const taskLinkedAreaLearningIds = selectedContextFamilyIds.size
    ? new Set([...selectedContextFamilyIds].flatMap((familyId) => [
      ...(area.areaItemIdsByTaskFamily[familyId] ?? []),
      ...(area.areaToolIdsByTaskFamily[familyId] ?? []),
    ]))
    : undefined;
  const selectedTaskFamilyToolIds = selectedContextFamilyIds.size
    ? [...selectedContextFamilyIds].flatMap((familyId) => area.areaToolIdsByTaskFamily[familyId] ?? [])
    : [];
  // A tool can have both a task-family relationship and a method-tool route.
  // Keep it in the same ordered area-learning stream as its linked items;
  // rendering a second, tool-only block can visually reverse a reviewed edge.
  const allAreaToolIds = [...new Set([
    ...selectedTaskFamilyToolIds,
    ...visibleAreaMethodContributions.flatMap((contribution) => contribution.toolIds),
  ])]
    .filter((toolId) => {
      const taskFamilyOwners = new Set([
        ...area.taskFamilyIds.filter((familyId) => area.areaItemIdsByTaskFamily[familyId]?.includes(toolId)),
        ...area.taskFamilyIds.filter((familyId) => area.areaToolIdsByTaskFamily[familyId]?.includes(toolId)),
        ...area.methodContributions
          .filter((contribution) => contribution.toolIds.includes(toolId))
          .flatMap((contribution) => contribution.taskFamilyIds),
        ...graph.typed_relationship_edges
          .filter((edge) => edge.relationship === "task_has_area_learning_item"
            && edge.status === "resolved_ready_for_use"
            && edge.targetId === toolId
            && area.taskFamilyIds.includes(edge.sourceId))
          .map((edge) => edge.sourceId),
      ]);
      if (taskFamilyOwners.size && ![...taskFamilyOwners].some((familyId) => selectedContextFamilyIds.has(familyId))) return false;
      return !taskLinkedAreaLearningIds
        || taskLinkedAreaLearningIds.has(toolId)
        || graph.typed_relationship_edges.some((edge) => edge.status === "resolved_ready_for_use"
          && progressiveRelationshipTypes.has(edge.relationship)
          && ((edge.sourceId === toolId && taskLinkedAreaLearningIds.has(edge.targetId))
            || (edge.targetId === toolId && taskLinkedAreaLearningIds.has(edge.sourceId))));
    });
  const areaFoundationIdSet = new Set(area.areaFoundationIds ?? []);
  const allAreaItemIds = stableD078ItemOrder([...new Set([
    ...(projection.areaItemIdsByArea[normalizedAreaId] ?? []),
    ...allAreaToolIds,
  ])].filter((id) => !areaFoundationIdSet.has(id)));
  const contextualAreaItemIds = selectedContextFamilyIds.size
    ? new Set([...selectedContextFamilyIds].flatMap((familyId) => area?.areaItemIdsByTaskFamily[familyId] ?? []))
    : null;
  const areaItemIds = contextualAreaItemIds
    ? allAreaItemIds.filter((id) => contextualAreaItemIds.has(id) || allAreaToolIds.includes(id))
    : allAreaItemIds;
  const areaFoundations = (area.areaFoundationIds ?? []).map((id) => d078Node(id)).filter((node) => Boolean(node));
  const inheritedDomainItemIds = stableD078ItemOrder([...new Set([
    ...(projection.domainItemIdsByArea[normalizedAreaId] ?? []),
    ...(projection.toolIdsByArea[normalizedAreaId] ?? []).filter((id) => id.startsWith("domain-item:") || id.startsWith("domain-emerging:")),
  ])].filter((id) => selection.addedItemIds.includes(id)));
  const needed = areaItemIds.filter((id) => requirementLane(d078Node(id)) === "needed");
  const usefulAndConditional = stableD078ItemOrder(areaItemIds.filter((id) => requirementLane(d078Node(id)) !== "needed"));
  const areaLaneDefinitions = [
    { key: "needed", title: "Needed for what you selected", ids: needed },
    { key: "useful", title: "Other useful and conditional learning for this route", ids: usefulAndConditional },
  ];
  const orderedAreaLaneKeys = areaLaneDefinitions.map((lane) => lane.key);
  const areaLanesByKey = new Map(areaLaneDefinitions.map((lane) => [lane.key, lane]));
  // Keep tools in the same selected work-focus context as the contribution
  // cards. Contributions without a task-family link remain general area tools.
  const areaStageChoiceIds = areaItemIds;
  const sociologyCurriculum = sociologyCurriculumConnectionForArea(normalizedAreaId, programmeConnection);
  const curriculumLearningItems = [...new Set((sociologyCurriculum?.courses ?? [])
    .flatMap((course) => course.outcomes.flatMap((outcome) => outcome.additionalLearningItemIds)))]
    .map((id: string) => {
      const node = d078Node(id);
      const resources = Array.isArray(node?.resources)
        ? (node.resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "subgroup"))
        : [];
      return {
        id,
        label: node?.label,
        studentVisible: node?.student_visible === true && node?.approval !== "unapproved",
        lane: requirementLane(node),
        resources,
      };
    })
    .filter((item): item is { id: string; label: string; studentVisible: true; lane: "needed" | "useful" | "optional" | "conditional"; resources: CareerLearningResource[] } => Boolean(item.label && item.studentVisible));
  const selectedAreaStageIds = areaStageChoiceIds.filter((id) => selection.addedItemIds.includes(id));
  const methodContributionToolIdsForSelection = visibleAreaMethodContributions
    .filter((contribution) => contribution.itemIds.some((id) => selectedAreaStageIds.includes(id)))
    .flatMap((contribution) => contribution.toolIds)
    .filter((id) => areaStageChoiceIds.includes(id));
  const focusedAreaStageIds = new Set([
    ...progressiveChoiceIds(areaStageChoiceIds, selection.addedItemIds),
    ...methodContributionToolIdsForSelection,
  ]);
  const hiddenAreaStageAlternatives = graphAlternativeIds(selectedAreaStageIds, areaStageChoiceIds);
  const hiddenAreaToolAlternatives = new Set(allAreaToolIds.filter((id) => hiddenAreaStageAlternatives.has(id)));
  const supports = [...area.supportingMethodIds.map((id) => projection.methods.find((method) => method.id === id)?.label), ...area.supportingCombinationIds.map((id) => projection.combinations.find((combo) => combo.id === id)?.label)].filter((label): label is string => Boolean(label));
  const areaNode = d078Node(area.nodeId);
  const areaLearningResources = Array.isArray(areaNode?.resources)
    ? (areaNode.resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "subgroup"))
    : [];
  const areaOrientation = areaNode?.student_orientation as {
    shortIntro?: string;
    whatItStudies?: string;
    whatPeopleDo?: string;
    approaches?: string[];
    questions?: string[];
    outputs?: string[];
    howWorkHappens?: string[];
    limits?: string;
    ethicalCare?: string;
  } | undefined;
  const addItem = (id: string) => setSelection((current) => toggleD078AddedItem(current, id));
  const toggleTaskFamily = (familyId: string) => setSelection((current) => toggleD078TaskFamily(current, normalizedAreaId, familyId));
  const removeAreaChoice = (next: D078Selection) => {
    const remains = projectD078Route(next).visibleAreas.some((entry) => entry.areaId === normalizedAreaId);
    if (remains) {
      setSelection(next);
      return;
    }
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: domainKey }, routeStackState.activeStackId);
    const fieldSelection = d078PickerSelection(next);
    const context = { ...guidanceContext, domainId: domainKey, areaId: undefined };
    const query = `${routeSelectionQuery(fieldSelection, context, routeStackState, changes.current, true)}&d078_undo_selection=${encodeURIComponent(JSON.stringify(selection))}`;
    router.replace(`${exploreNav.base}/domain/${encodeURIComponent(domainKey)}?${query}` as never);
  };
  const openRole = (roleId: string) => {
    const next = { ...selection, areaId: normalizedAreaId, roleId };
    const role = projection.visibleRoles.find((entry) => entry.roleId === roleId && entry.areaId === normalizedAreaId);
    const apiRole = roleByGraphId.get(roleId);
    if (!role || !apiRole) return;
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: domainKey, areaId: normalizedAreaId, roleId }, routeStackState.activeStackId);
    const query = `${routeSelectionQuery(next, { ...guidanceContext, domainId: domainKey, areaId: normalizedAreaId }, routeStackState, changes.current, true)}&d078_role_id=${encodeURIComponent(roleId)}&d078_from_area=1&d078_domain_overview_seen=1`;
    router.push(`${exploreNav.base}/role/${encodeURIComponent(apiRole.key)}?${query}` as never);
  };

  // Each area can be opened directly, so its own visible overview must define
  // terms on first use while avoiding repeated expansions in its later sections.
  const areaOverviewTerms = new Set<string>();
  const areaSummary = firstSentences(displayText(areaNode?.description ?? areaOrientation?.whatItStudies, new Set<string>()));
  const areaLearningIds = [...new Set([...areaFoundations.map((node) => node!.id), ...areaLaneDefinitions.flatMap((lane) => lane.ids)])];

  return <SociologyReaderProvider value={sociology}><D078RelationshipNavigationProvider><Animated.View style={[styles.page, stageEntry.entryStyle]}>
    <D078JourneyPage stage="area" trayRevision={JSON.stringify(routeStackState)} tray={<D078JourneyTray sociologyReader={sociologyReader} changes={changes} onSaved={onSaved} made={changes.current.made} selection={selection} setSelection={setSelection} onRemoveChoice={removeAreaChoice} projection={projection} context={{ ...guidanceContext, domainId: domainKey, areaId: normalizedAreaId }} programmeName={programmeName} routeStackState={routeStackState} setRouteStackState={changeRoutes} onActivateRoute={(next, state) => router.replace(`${exploreNav.base}/domain/D078?${routeSelectionQuery(next, { ...guidanceContext, domainId: domainKey }, state, changes.current, true)}` as never)} />}>
    <HeroBackButton label="Back to Social Sciences field" onPress={returnToField} />
    <RouteHero>
      <RouteTitleRow
        titleRef={stageEntry.titleRef}
        title={area.label}
        checked={selection.planAreaId === normalizedAreaId}
        saveAs={{ entityType: "subgroup", entityId: normalizedAreaId }}
        forStudent={Boolean(guidanceContext?.guidanceStudentId)}
        onToggle={() => setSelection(toggleAreaPlan(selection, normalizedAreaId))}
      />
      <Text style={[styles.body, { color: heroInk.body }]}>{`Shown because you selected ${supports.join(" and ")}.`}</Text>
    </RouteHero>
    <DetailLines>
      {areaSummary ? <DetailLine question={DETAIL_QUESTIONS.what} moreLabel="More about this specialisation" more={() => <>
      {typeof areaNode?.description === "string" ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(areaNode.description, areaOverviewTerms)}</Text> : null}
      {areaOrientation?.whatItStudies || areaOrientation?.whatPeopleDo ? <View style={[styles.areaContext, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
        {areaOrientation.whatItStudies ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What this specialisation studies</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(areaOrientation.whatItStudies, areaOverviewTerms)}</Text>
        </View> : null}
        {areaOrientation.whatPeopleDo ? <View style={styles.detailSection}>
          <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How researchers work in this specialisation</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(areaOrientation.whatPeopleDo, areaOverviewTerms)}</Text>
        </View> : null}
        <RouteButton
          label={areaOverviewExpanded ? "Hide examples and limits" : "See examples, questions, study steps and limits"}
          accessibilityLabel={areaOverviewExpanded ? "Hide specialisation examples and limits" : "See specialisation examples, questions, study steps and limits"}
          expanded={areaOverviewExpanded}
          onPress={() => setAreaOverviewExpanded((value) => !value)}
          variant="secondary"
          style={styles.accordionButton}
        />
        {areaOverviewExpanded ? <>
          {areaOrientation.approaches?.length ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Examples of approaches in this specialisation</Text>
            {areaOrientation.approaches.map((approach, index) => <Text key={`area-approach-${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(approach, areaOverviewTerms)}</Text>)}
          </View> : null}
          {areaOrientation.questions?.length ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Questions researchers might ask</Text>
            {areaOrientation.questions.map((question, index) => <Text key={`area-question-${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(question, areaOverviewTerms)}</Text>)}
          </View> : null}
          {areaOrientation.outputs?.length ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>What this work may produce</Text>
            {areaOrientation.outputs.map((output, index) => <Text key={`area-output-${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(output, areaOverviewTerms)}</Text>)}
          </View> : null}
          {areaOrientation.howWorkHappens?.length ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How a study proceeds</Text>
            {areaOrientation.howWorkHappens.map((step, index) => <Text key={`area-work-step-${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>{index + 1}. {displayText(step, areaOverviewTerms)}</Text>)}
          </View> : null}
          {areaOrientation.limits ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Limits to keep in mind</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(areaOrientation.limits, areaOverviewTerms)}</Text>
          </View> : null}
          {areaOrientation.ethicalCare ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Protecting people and their information</Text>
            <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(areaOrientation.ethicalCare, areaOverviewTerms)}</Text>
          </View> : null}
        </> : null}
      </View> : null}
    {areaLearningResources.length ? <LearningResourcesBlock
      resources={areaLearningResources}
      title={`Learning resources for ${area.label}`}
      presentation="compact"
      contextLevel="subgroup"
    /> : null}
      </>}>
        <DetailAnswer>{areaSummary}</DetailAnswer>
      </DetailLine> : null}
      <DetailLine question="What carries over" moreLabel="More about what carries over" more={() => <>
    <View style={[styles.handoff, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Carried forward from Social Sciences</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>This specialisation builds on the shared social-science foundations and the method or reviewed plan you chose. The field learning below appears only when your choice connects to this specialisation. These items carry over from your field path; they are not additional specialisation requirements.</Text>
      <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Field foundations</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{projection.foundations.map((item) => item.label).join(" · ")}</Text>
      <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Methods and designs selected</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{supports.join(" · ")}</Text>
      <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Field items you selected that connect to this specialisation</Text>
      {inheritedDomainItemIds.length
        ? inheritedDomainItemIds.map((id) => <Text key={id} style={[styles.body, { color: colors.textRole.secondary }]}>• {d078Node(id)?.label ?? id}</Text>)
        : <Text style={[styles.body, { color: colors.textRole.secondary }]}>No optional field item is selected for this specialisation. Your foundations and selected method or design still carry forward.</Text>}
    </View>
    {sociologyCurriculum ? <View style={[styles.areaContext, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Where Sociology curriculum connects to {area.label}</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>{sociologyCurriculum.application}</Text>
      <Text style={[styles.compactContextCopy, { color: colors.textRole.secondary }]}>This inline explanation connects course content and exact recorded outcomes to relevant work in this specialisation. It is not a separate route or a curriculum-link selection, and it does not prove personal mastery. Additional applied items and resources are learning opportunities.</Text>
      <Text style={[styles.meta, { color: colors.textRole.muted }]}>Source: National Universities Commission. 2023 Core Curriculum and Minimum Academic Standards for Nigerian Social Sciences; Bachelor of Science in Sociology.</Text>
      {sociologyCurriculum.courses.map((course) => <View key={course.courseCode} style={[styles.detailSection, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{`${course.courseCode} — ${displayText(course.courseTitle, areaOverviewTerms)}`}</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(course.curriculumContext, areaOverviewTerms)}</Text>
        {course.outcomes.map((link) => <View key={link.outcomeId} style={styles.detailSection}>
          <Text style={[styles.meta, { color: colors.textRole.muted }]}>Recorded course outcome</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(link.outcome.studentText, areaOverviewTerms)}</Text>
          <Text style={[styles.meta, { color: colors.textRole.muted }]}>How this outcome applies to {area.label}</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{link.connection}</Text>
          {link.taskFamilyIds.some((id) => area.taskFamilyIds.includes(id)) ? <View style={styles.detailSection}>
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>Related work focus in this specialisation</Text>
            {link.taskFamilyIds.filter((id) => area.taskFamilyIds.includes(id)).map((id) => <Text key={id} style={[styles.body, { color: colors.textRole.secondary }]}>• {d078Node(id)?.label ?? id}</Text>)}
          </View> : null}
          {link.additionalLearningItemIds.some((id) => curriculumLearningItems.some((item) => item.id === id)) ? <View style={styles.detailSection}>
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>Additional applied learning connected to this specialisation</Text>
            {link.additionalLearningItemIds.filter((id) => curriculumLearningItems.some((item) => item.id === id)).map((id) => {
              const item = d078Node(id);
              const lane = requirementLane(item);
              const laneLabel = lane === "needed" ? "needed for this selected route" : lane === "conditional" ? "conditional for this route" : lane === "optional" ? "optional" : "useful for this route";
              return <Text key={id} style={[styles.body, { color: colors.textRole.secondary }]}>• {item?.label ?? id} — {areaItemIds.includes(id) ? laneLabel : "additional learning; choose the related work focus to add it to your tray"}</Text>;
            })}
          </View> : null}
        </View>)}
      </View>)}
    </View> : null}
    {sociologyCurriculum && curriculumLearningItems.length ? <View style={[styles.areaContext, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Learning resources for the added skills</Text>
      {curriculumLearningItems.map((item) => <View key={item.id} style={styles.detailSection}>
        <Text style={[styles.meta, { color: colors.textRole.muted }]}>{item.label}</Text>
        {item.resources.length ? <>
          <LearningResourcesBlock
            resources={item.resources}
            title={`Resources for ${item.label}`}
            presentation="compact"
            contextLevel="subgroup"
          />
          {areaItemIds.includes(item.id) ? (() => {
            const inLearningTray = selection.addedItemIds.includes(item.id);
            return <RouteButton
              label={inLearningTray ? "Added to learning tray" : "Add this additional learning item to tray"}
              accessibilityLabel={inLearningTray ? `${item.label} is in the learning tray with its resources` : `Add ${item.label} to the learning tray with its resources`}
              selected={inLearningTray}
              disabled={inLearningTray}
              onPress={() => { if (!inLearningTray) addItem(item.id); }}
              variant={inLearningTray ? "selected" : "secondary"}
              style={styles.accordionButton}
            />;
          })() : null}
        </> : <Text style={[styles.meta, { color: colors.textRole.muted }]}>No approved learning links are available for this item yet.</Text>}
      </View>)}
    </View> : null}
      {area.methodContributions.length ? <View style={styles.detailSections}>
        <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How each method contributes to this route</Text>
        {hiddenAreaToolAlternatives.size ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>A tool explicitly marked as an alternative to your selected learning is hidden. Open the selected card’s connection details to compare it, or deselect your choice to restore the full set.</Text> : null}
        {selectedTaskFamilyIds.length > 0 && !visibleAreaMethodContributions.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>The selected work focus has no separate method-contribution note. Its linked specialisation items and jobs are shown below.</Text> : null}
        {visibleAreaMethodContributions.map((contribution) => <View key={contribution.methodId} style={[styles.themeRow, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{d078Node(contribution.methodId)?.label ?? "Selected method"}</Text>
          <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(contribution.contribution)}</Text>
          {contribution.taskFamilyIds.filter((id) => !selectedContextFamilyIds.size || selectedContextFamilyIds.has(id)).map((id) => d078Node(id)?.label ? <Text key={id} style={[styles.meta, { color: colors.textRole.secondary }]}>Work in this specialisation: {d078Node(id)?.label}</Text> : null)}
          {contribution.itemIds.filter((id) => !selectedContextFamilyIds.size || areaItemIds.includes(id)).length ? <View style={styles.detailSection}>
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>Learning connected to this method in this specialisation</Text>
            {contribution.itemIds.filter((id) => !selectedContextFamilyIds.size || areaItemIds.includes(id)).map((id) => d078Node(id)?.label ? <Text key={id} style={[styles.meta, { color: colors.textRole.secondary }]}>• {d078Node(id)?.label}</Text> : null)}
          </View> : null}
          {contribution.toolIds.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>This method also connects to tools in the specialisation learning choices below. Their cards appear there in the same selectable route list as specialisation skills, knowledge, and methods.</Text> : null}
        </View>)}
        <Text style={[styles.meta, { color: colors.textRole.muted }]}>The learning items below stay attached to the method and work they support; they are not treated as one undifferentiated checklist.</Text>
      </View> : null}
    <View style={[styles.handoff, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <RouteButton label="From your route" accessibilityLabel={`${routeContextOpen ? "Hide" : "Show"} what carries into ${area.label}`} expanded={routeContextOpen} onPress={() => setRouteContextOpen((open) => !open)} variant="secondary" style={styles.hugSecondaryAction} />
      {routeContextOpen ? <View style={styles.detailSections}>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>The three field foundations stay on your route. Your selected methods explain why this specialisation and its connected jobs are shown; selecting a method does not make a method a job requirement.</Text>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Foundations carried forward</Text>
        <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{projection.foundations.map((item) => item.label).join(" · ")}</Text>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Methods and designs you selected</Text>
        <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{supports.join(" · ")}</Text>
      </View> : null}
    </View>
      </>}>
        <DetailAnswer>{`Your field foundations and ${supports.join(" and ")}.`}</DetailAnswer>
      </DetailLine>
      {areaLearningIds.length || areaFoundations.length ? <LearnLine lead="Useful for what you selected:" ids={areaLearningIds} names={areaLearningIds.map((id) => displayLabel(d078Node(id)?.label ?? id))}>
    {areaFoundations.length ? <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Specialisation-specific starting point</Text>
      <Text style={[styles.summary, { color: colors.textRole.secondary }]}>This specialisation has a source-backed foundation before its work-context choices. It is recommended and selectable, but you can skip it and continue; it is not a progression blocker.</Text>
      {areaFoundations.map((foundation) => foundation ? <ProgressiveReveal key={foundation.id}>
        <ItemCard id={foundation.id} selection={selection} onToggle={addItem} resources={areaResources} contextLevel="subgroup" />
      </ProgressiveReveal> : null)}
    </View> : null}
    {orderedAreaLaneKeys.map((key) => {
      const lane = areaLanesByKey.get(key);
      return lane?.ids.length ? <ItemLane key={key} title={lane.title} ids={lane.ids} selection={selection} onToggle={addItem} resources={[...domainResources, ...areaResources]} contextLevel="subgroup" stageChoiceIds={areaStageChoiceIds} /> : null;
    })}
    {selectedAreaStageIds.length > 0 && focusedAreaStageIds.size < areaStageChoiceIds.length && !showOtherAreaTools ? <RouteButton
      label={hiddenAreaStageAlternatives.size ? "Show other specialisation choices and compare alternatives" : "Show more specialisation learning and tools"}
      accessibilityLabel={hiddenAreaStageAlternatives.size ? "Show other specialisation choices and compare alternatives" : "Show more specialisation learning and tools"}
      onPress={() => setShowOtherAreaTools(true)}
      variant="secondary"
      style={styles.hugSecondaryAction}
    /> : null}
      </LearnLine> : null}
    </DetailLines>
    {area.taskFamilyIds.length || area.methodContributions.length ? <View style={[styles.areaContext, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Choose a kind of work to explore</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>Choose one or more to see the jobs and learning linked to it.</Text>
      {visibleTaskFamilyIds.map((id) => {
        const familyNode = d078Node(id);
        const familyResources = familyNode?.student_visible === true && Array.isArray(familyNode.resources)
          ? (familyNode.resources as CareerLearningResource[]).filter((resource) => isStudentResource(resource, "subgroup"))
          : [];
        const familyTerms = new Set<string>();
        const label = familyNode?.label;
        const familyExplanation = displayText(familyNode?.task_evidence_text ?? familyNode?.meaning ?? familyNode?.description, familyTerms);
        const familyOutputs = (Array.isArray(familyNode?.learner_output) ? familyNode.learner_output : [familyNode?.learner_output])
          .map((output) => displayText(output, familyTerms)).filter(Boolean);
        const preparation = familyNode?.task_preparation_context as {
          heading?: string;
          summary?: string;
          learning_to_review?: string[];
          project_checks?: string[];
          display_when_selected?: boolean;
        } | undefined;
        const selected = selectedTaskFamilyIds.includes(id);
        const inheritedFromDomain = !selected && domainContextFamilyIds.has(id);
        const inheritedFromArea = !selected && areaContextFamilyIds.has(id);
        const inherited = inheritedFromDomain || inheritedFromArea;
        return label ? <ProgressiveReveal key={id}><View style={styles.taskFamilyChoice}>
          <RouteButton
            label={label}
            accessibilityLabel={inheritedFromDomain
              ? `Already in your route from selected field learning: ${label}`
              : inheritedFromArea
                ? `Already in your route from selected specialisation learning: ${label}`
                : `${selected ? "Remove" : "Select"} work focus: ${label}`}
            selected={selected || inherited}
            disabled={inherited}
            onPress={() => toggleTaskFamily(id)}
            variant={selected || inherited ? "selected" : "secondary"}
            labelStyle={styles.taskFamilyLabel}
            style={styles.taskFamilyAction}
          />
          {familyExplanation && familyExplanation !== label ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{selected || inherited ? familyExplanation : inOneSentence(familyExplanation)}</Text> : null}
          {(selected || inherited) && familyOutputs.length ? <View style={styles.detailSection}>
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>A useful result from this work</Text>
            {familyOutputs.map((output, index) => <Text key={`${id}:output:${index}`} style={[styles.meta, { color: colors.textRole.secondary }]}>{output}</Text>)}
          </View> : null}
          {selected && familyResources.length ? <LearningResourcesBlock
            resources={familyResources}
            title="Learning resources for this work focus"
            presentation="compact"
            contextLevel="subgroup"
          /> : null}
          {selected ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Selected work focus</Text> : null}
          {inheritedFromDomain ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Already carried here from the field learning you selected. Remove that field selection to remove this connection.</Text> : null}
          {inheritedFromArea ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Already carried here from a specialisation learning item you selected. Remove that item to remove this connection.</Text> : null}
          {selected && preparation && preparation.display_when_selected !== false ? <View style={styles.detailSection}>
            <Text accessibilityRole="header" style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{preparation.heading ?? "Preparation and project checks"}</Text>
            {preparation.summary ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(preparation.summary, familyTerms)}</Text> : null}
            {preparation.learning_to_review?.length ? <View style={styles.detailSection}>
              <Text style={[styles.meta, { color: colors.textRole.muted }]}>Learning to review for this work</Text>
              {preparation.learning_to_review.map((note, index) => <Text key={`${id}:prep:${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(note, familyTerms)}</Text>)}
            </View> : null}
            {preparation.project_checks?.length ? <View style={styles.detailSection}>
              <Text style={[styles.meta, { color: colors.textRole.muted }]}>Checks for your project</Text>
              {preparation.project_checks.map((note, index) => <Text key={`${id}:check:${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(note, familyTerms)}</Text>)}
            </View> : null}
          </View> : null}
        </View></ProgressiveReveal> : null;
      })}
      {selectedContextFamilyIds.size > 0 && !showMoreTaskFamilies ? <RouteButton
        label={selectedTaskFamilyIds.length ? "Add another work focus" : "Show other work contexts"}
        accessibilityLabel={selectedTaskFamilyIds.length ? "Add another work focus" : "Show other work contexts"}
        onPress={() => setShowMoreTaskFamilies(true)}
        variant="secondary"
        style={styles.hugSecondaryAction}
      /> : null}
    </View> : null}
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Jobs in this specialisation for your selected methods</Text>
      {graphRoles.length ? <Text style={[styles.summary, { color: colors.textRole.secondary }]}>They use the methods you selected. That does not make a method a requirement of the job.</Text> : null}
      {graphRoles.length ? <View style={styles.areaCardList}>{graphRoles.map((role) => {
        if (!roleByGraphId.has(role.roleId)) return null;
        return <View key={role.roleId} style={[styles.areaCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{titleCase(role.label)}</Text>
          <RouteButton label="Select job" accessibilityLabel={`Select job ${titleCase(role.label)}`} variant="primary" style={primaryActionStyle} onPress={() => openRole(role.roleId)} />
        </View>;
      })}</View> : <Text style={[styles.body, { color: colors.textRole.secondary }]}>{selectedContextFamilyIds.size
        ? "No job here is linked to the work focus you selected."
        : visibleTaskFamilyIds.length
          ? "Choose a kind of work above to see the jobs linked to it."
          : "No job here is linked to the methods you selected."}</Text>}
    </View>
    </D078JourneyPage>
  </Animated.View></D078RelationshipNavigationProvider></SociologyReaderProvider>;
}

export function D078RoleRoute({ areaId, roleId, roleName, roleKey, programmeName, initialSelection, initialRouteStacks, roles, guidanceContext, returnToAreaOnBack = false, domainOverviewAlreadyPresented = true, roleResources = [], domainResources = [] }: {
  areaId?: string;
  roleId?: string;
  roleName: string;
  roleKey: string;
  programmeName?: string;
  initialSelection: D078Selection;
  initialRouteStacks?: D078RouteStackState;
  roles: DomainRoleSummary[];
  guidanceContext: GuidanceRouteContext;
  returnToAreaOnBack?: boolean;
  domainOverviewAlreadyPresented?: boolean;
  roleResources?: CareerLearningResource[];
  domainResources?: CareerLearningResource[];
}) {
  // The account acting now: every selection event below is attributed to it.
  const userId = useAuth().user?.id;
  const { sociology, now: sociologyReader } = useSociologyReader(guidanceContext);
  const changes = useRouteChanges(userId);
  const onSaved = useSavedAddress(changes);
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const primaryActionStyle = d078PrimaryActionStyle(width, Platform.OS);
  const router = useRouter();
  const exploreNav = useExploreNav();
  const reducedMotion = useReducedMotion();
  const stageEntry = useD078StageEntry("vertical");
  const [domainOverviewPresented, setDomainOverviewPresented] = useState(domainOverviewAlreadyPresented);
  useEffect(() => {
    setDomainOverviewPresented(domainOverviewAlreadyPresented);
  }, [areaId, domainOverviewAlreadyPresented, roleId, roleName]);
  const normalizedRoleName = normalizeLabel(roleName);
  const resolvedRoleId = resolveD078RoleRouteId(initialSelection, areaId, roleId, normalizedRoleName);
  const [routeStackState, setRouteStackState] = useState<D078RouteStackState>(() => initialD078RouteStackState({ ...initialSelection, areaId, roleId: resolvedRoleId }, initialRouteStacks));
  const changeRoutes = (next: D078RouteStackState) => {
    changes.current.made += 1;
    setRouteStackState(next);
  };
  const selection = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId)?.selection ?? { ...initialSelection, areaId, roleId: resolvedRoleId };
  const setSelection = (next: D078Selection | ((current: D078Selection) => D078Selection)) => {
    const active = routeStackState.stacks.find((stack) => stack.id === routeStackState.activeStackId);
    const current = active?.selection ?? selection;
    const resolved = typeof next === "function" ? next(current) : next;
    if (JSON.stringify(current) !== JSON.stringify(resolved)) configureD078SelectionTransition(reducedMotion);
    announceD078FocusChange(current, resolved, "role", areaId);
    recordD078SelectionDelta(userId, current, resolved, { ...guidanceContext, domainId: "D078", areaId, roleId: resolvedRoleId }, routeStackState.activeStackId);
    changes.current.made += 1;
    updateActiveD078Selection(setRouteStackState, resolved);
  };
  const projection = useMemo(() => projectD078Route(selection), [selection]);
  const routeRole = projection.visibleRoles.find((role) => role.roleId === resolvedRoleId && role.areaId === areaId);
  const visible = routeRole !== undefined && !projection.requestedRoleHidden;
  const [showOtherRoleTools, setShowOtherRoleTools] = useState(false);
  useEffect(() => {
    setShowOtherRoleTools(false);
  }, [selection.addedItemIds.join("|")]);
  const returnToArea = (nextSelection = selection) => {
    const canGoBack = typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
      && (router as typeof router & { canGoBack: () => boolean }).canGoBack();
    if (areaId && returnToAreaOnBack && canGoBack && nextSelection === selection) {
      router.back();
      return;
    }
    const next = { ...nextSelection, areaId: areaId || undefined, roleId: undefined };
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: "D078", areaId: areaId || undefined }, routeStackState.activeStackId);
    const context = { ...guidanceContext, domainId: "D078", areaId: areaId || undefined, roleId: undefined };
    const query = `${routeSelectionQuery(next, context, routeStackState, changes.current, false)}${areaId ? "&d078_domain_overview_seen=1" : ""}`;
    const destination = areaId
      ? `${exploreNav.base}/domain/D078/subgroup/${encodeURIComponent(areaId)}`
      : `${exploreNav.base}/domain/D078`;
    router.replace(`${destination}?${query}` as never);
  };
  const returnToDomain = () => {
    const next = { ...d078PickerSelection(selection), areaId: undefined, roleId: undefined };
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: "D078" }, routeStackState.activeStackId);
    const context = { ...guidanceContext, domainId: "D078", areaId: undefined, roleId: undefined };
    const query = routeSelectionQuery(next, context, routeStackState, changes.current, false);
    router.replace(`${exploreNav.base}/domain/D078?${query}` as never);
  };
  if (!domainOverviewPresented) return <D078DomainOverviewStep
    sociology={sociology}
    destinationLabel={`the ${titleCase(roleName)} job`}
    continueLabel={visible && resolvedRoleId && areaId ? "Continue to the job" : "Continue to method choices"}
    onBack={() => areaId ? returnToArea() : returnToDomain()}
    onContinue={() => {
      if (visible && resolvedRoleId && areaId) setDomainOverviewPresented(true);
      else if (areaId) returnToArea();
      else returnToDomain();
    }}
  />;
  if (!visible || !resolvedRoleId || !areaId) return <SociologyReaderProvider value={sociology}><D078RelationshipNavigationProvider><Animated.View style={[styles.page, stageEntry.entryStyle]}>
    <Text ref={stageEntry.titleRef} accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>This job is not in your selected route</Text>
    <Text style={[styles.body, { color: colors.textRole.secondary }]}>{areaId
      ? "Return to the specialisation and choose a job connected to your method or reviewed plan for using methods together."
      : "Jobs appear after you choose a method, open one of its specialisations, and choose a type of work with a reviewed connection to the job."}</Text>
    <RouteButton label={areaId ? "Back to specialisation" : "Back to Social Sciences field"} onPress={() => returnToArea()} variant="primary" style={primaryActionStyle} />
  </Animated.View></D078RelationshipNavigationProvider></SociologyReaderProvider>;
  const roleNode = d078Node(resolvedRoleId);
  const aboutRole = displayText(completeSentences(roleNode?.overview ?? roleNode?.description));
  const routeTaskRoleItemIds = new Set(routeRole.taskContexts.flatMap((context) => context.roleItemIds));
  const roleItems = stableD078ItemOrder(projection.roleItemIds.filter((id) => routeTaskRoleItemIds.has(id)));
  const methodItems = stableD078ItemOrder(projection.methodSpecificRoleItemIds.filter((id) => routeTaskRoleItemIds.has(id) && !roleItems.includes(id)));
  const roleToolRoutes = projection.roleToolRoutes;
  const hasSelectedRoleContext = routeRole.taskContexts.length > 0;
  const roleStageChoiceIds = [...new Set([...roleItems, ...methodItems, ...roleToolRoutes.map((route) => route.tool_node_id)])];
  const selectedRoleStageIds = roleStageChoiceIds.filter((id) => selection.addedItemIds.includes(id));
  const focusedRoleStageIds = new Set(progressiveChoiceIds(roleStageChoiceIds, selection.addedItemIds));
  const hiddenRoleStageAlternatives = graphAlternativeIds(selectedRoleStageIds, roleStageChoiceIds);
  const hiddenRoleToolAlternatives = new Set(roleToolRoutes.map((route) => route.tool_node_id).filter((id) => hiddenRoleStageAlternatives.has(id)));
  const contextMatchedRoleTools = roleToolRoutes.filter((route) => route.contextualToSelection);
  const contextualRoleToolFocus = hasSelectedRoleContext && contextMatchedRoleTools.length > 0;
  const roleToolCandidates = showOtherRoleTools || !contextualRoleToolFocus ? roleToolRoutes : contextMatchedRoleTools;
  const visibleRoleToolRoutes = roleToolCandidates.filter((route) => showOtherRoleTools
    || focusedRoleStageIds.has(route.tool_node_id) && !hiddenRoleStageAlternatives.has(route.tool_node_id));
  const visibleTaskIds = new Set(routeRole.taskContexts.map((context) => context.taskId));
  const visibleRouteRoleToolRoutes = visibleRoleToolRoutes.filter((route) => Boolean(route.task_node_id && visibleTaskIds.has(route.task_node_id)));
  const renderedRoleTaskItemIds = new Set<string>();
  const renderedRoleTaskToolIds = new Set<string>();
  const addItem = (id: string) => setSelection((current) => toggleD078AddedItem(current, id));
  const inheritedDomainItemIds = stableD078ItemOrder([...new Set([
    ...(projection.domainItemIdsByArea[areaId] ?? []),
    ...(projection.toolIdsByArea[areaId] ?? []).filter((id) => id.startsWith("domain-item:") || id.startsWith("domain-emerging:")),
  ])].filter((id) => selection.addedItemIds.includes(id)));
  const inheritedAreaItemIds = stableD078ItemOrder((projection.areaItemIdsByArea[areaId] ?? []).filter((id) => selection.addedItemIds.includes(id)));
  // selectionBasis has no "method_route" member (d078RouteProjection.ts), so every context is kept.
  const selectedWorkFocusLabels = routeRole.taskContexts.map((context) => context.familyLabel);
  const otherAreas = projection.visibleAreas.filter((area) => area.areaId !== areaId && projection.visibleRoles.some((role) => role.roleId === resolvedRoleId && role.areaId === area.areaId));
  const taskNames = routeRole?.taskContexts.map((task) => displayText(task.taskLabel, new Set<string>())) ?? [];
  const roleLearningIds = [...new Set([...roleItems, ...methodItems, ...visibleRouteRoleToolRoutes.map((route) => route.tool_node_id)])];
  const apiRole = d078CatalogueRole(roles, roleName);
  const openOtherArea = (nextAreaId: string) => {
    const next = { ...selection, areaId: nextAreaId, roleId: resolvedRoleId };
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: "D078", areaId: nextAreaId, roleId: resolvedRoleId }, routeStackState.activeStackId);
    const query = `${routeSelectionQuery(next, { ...guidanceContext, areaId: nextAreaId, roleId }, routeStackState, changes.current, true)}&d078_role_id=${encodeURIComponent(resolvedRoleId)}&d078_domain_overview_seen=1`;
    router.push(`${exploreNav.base}/role/${encodeURIComponent(apiRole?.key ?? roleKey)}?${query}` as never);
  };
  const removeChoice = (next: D078Selection) => {
    const roleStillVisible = d078RoleStillVisible(next, resolvedRoleId, areaId);
    if (roleStillVisible) {
      setSelection(next);
      return;
    }
    recordD078SelectionDelta(userId, selection, next, { ...guidanceContext, domainId: "D078" }, routeStackState.activeStackId);
    const fieldSelection = d078PickerSelection(next);
    const context = { ...guidanceContext, domainId: "D078", areaId: undefined, roleId: undefined };
    const query = `${routeSelectionQuery(fieldSelection, context, routeStackState, changes.current, true)}&d078_undo_selection=${encodeURIComponent(JSON.stringify(selection))}`;
    router.replace(`${exploreNav.base}/domain/D078?${query}` as never);
  };

  return <SociologyReaderProvider value={sociology}><D078RelationshipNavigationProvider><Animated.View style={[styles.page, stageEntry.entryStyle]}>
    <D078JourneyPage stage="role" trayRevision={JSON.stringify(routeStackState)} tray={<D078JourneyTray sociologyReader={sociologyReader} changes={changes} onSaved={onSaved} made={changes.current.made} selection={selection} setSelection={setSelection} onRemoveChoice={removeChoice} projection={projection} context={{ ...guidanceContext, domainId: "D078", areaId, roleId: resolvedRoleId }} programmeName={programmeName} routeStackState={routeStackState} setRouteStackState={changeRoutes} onActivateRoute={(next, state) => router.replace(`${exploreNav.base}/domain/D078?${routeSelectionQuery(next, { ...guidanceContext, domainId: "D078" }, state, changes.current, true)}` as never)} />}>
    <HeroBackButton label={`Back to ${projection.visibleAreas.find((area) => area.areaId === areaId)?.label ?? "area"}`} onPress={() => returnToArea()} />
    <RouteHero>
      <RouteTitleRow
        titleRef={stageEntry.titleRef}
        title={titleCase(routeRole.label)}
        checked={selection.planRoleId === resolvedRoleId}
        saveAs={{ entityType: "role", entityId: roleKey ?? `D078|${roleName}` }}
        forStudent={Boolean(guidanceContext?.guidanceStudentId)}
        onToggle={() => {
          if (!areaId || !resolvedRoleId) return;
          setSelection(toggleRolePlan(selection, areaId, resolvedRoleId));
        }}
      />
    </RouteHero>
    <DetailLines>
      <DetailLine question={DETAIL_QUESTIONS.what} moreLabel="More about this job" more={() => <>
      {aboutRole ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{aboutRole}</Text> : null}
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>
        {`In ${projection.visibleAreas.find((area) => area.areaId === areaId)?.label ?? "this specialisation"}, this job is connected to the work examples below through your selected method or design. That choice helps you explore the work; it is not a requirement for everyone in the job.`}
      </Text>
      {roleResources.some((resource) => resource.resourceType === "role_reference") ? <LearningResourcesBlock
        resources={roleResources.filter((resource) => resource.resourceType === "role_reference")}
        title="Learning resources for this job"
        presentation="compact"
        contextLevel="role"
      /> : null}
      </>}>
        {aboutRole ? <DetailAnswer>{firstSentences(aboutRole)}</DetailAnswer> : null}
        {taskNames.length ? <DetailAnswer>{`Work it may do: ${shortList(taskNames)}.`}</DetailAnswer> : null}
      </DetailLine>
      <DetailLine question="What carries over" moreLabel="More about what carries over" more={() => <>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Foundations carried forward</Text>
        <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{projection.foundations.map((item) => item.label).join(" · ")}</Text>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Methods and designs you selected</Text>
        <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{projection.methods.filter((method) => selection.methodIds.includes(method.id)).map((method) => method.label).concat(projection.combinations.filter((combo) => selection.combinationIds.includes(combo.id)).map((combo) => combo.label)).join(" · ")}</Text>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Selected field learning linked to this specialisation</Text>
        {inheritedDomainItemIds.length
          ? inheritedDomainItemIds.map((id) => <Text key={id} style={[styles.body, { color: colors.textRole.secondary }]}>{d078Node(id)?.label ?? id}</Text>)
          : <Text style={[styles.body, { color: colors.textRole.secondary }]}>No optional field item is selected for this specialisation.</Text>}
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Selected learning from this specialisation</Text>
        {inheritedAreaItemIds.length
          ? inheritedAreaItemIds.map((id) => <Text key={id} style={[styles.body, { color: colors.textRole.secondary }]}>{d078Node(id)?.label ?? id}</Text>)
          : <Text style={[styles.body, { color: colors.textRole.secondary }]}>No optional specialisation item is selected yet.</Text>}
      </>}>
        <DetailAnswer>{`Your field foundations and ${shortList(projection.methods.filter((method) => selection.methodIds.includes(method.id)).map((method) => method.label).concat(projection.combinations.filter((combo) => selection.combinationIds.includes(combo.id)).map((combo) => combo.label)))}.`}</DetailAnswer>
      </DetailLine>
      <LearnLine lead={roleLearningIds.length ? "Useful for this job:" : "Each piece of work lists what helps with it."} ids={roleLearningIds} names={roleLearningIds.map((id) => displayLabel(d078Node(id)?.label ?? id))}>
        <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Work examples for this job</Text>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>Each section groups related work and shows how it connects to this specialisation and your selected method or design. Your other learning choices can bring relevant examples forward; they do not make every task part of the job.</Text>
        {selectedWorkFocusLabels.length ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Your selected learning connects to: {selectedWorkFocusLabels.join(", ")}. Each example below shows the job learning and tools linked to that work.</Text> : null}
        {routeRole.taskContexts.length ? routeRole.taskContexts.map((taskContext) => {
          const taskTerms = new Set<string>();
          const taskRoleItems = taskContext.roleItemIds.filter((id) => (roleItems.includes(id) || methodItems.includes(id)) && !renderedRoleTaskItemIds.has(id));
          taskRoleItems.forEach((id) => renderedRoleTaskItemIds.add(id));
          const taskNeeded = stableD078ItemOrder(taskRoleItems.filter((id) => requirementLane(d078Node(id)) === "needed"));
          const taskUsefulAndConditional = stableD078ItemOrder(taskRoleItems.filter((id) => requirementLane(d078Node(id)) !== "needed"));
          const taskTools = visibleRouteRoleToolRoutes.filter((route) => route.task_node_id === taskContext.taskId
            && !renderedRoleTaskToolIds.has(route.tool_node_id));
          taskTools.forEach((route) => renderedRoleTaskToolIds.add(route.tool_node_id));
          const allTaskTools = [...new Set(roleToolRoutes.filter((route) => route.task_node_id === taskContext.taskId).map((route) => route.tool_node_id))];
          const outputs = (Array.isArray(taskContext.learnerOutput) ? taskContext.learnerOutput : [taskContext.learnerOutput])
            .map((output) => displayText(output, taskTerms)).filter(Boolean);
          const taskLearningResources = (d078Node(taskContext.taskId)?.resources ?? []) as CareerLearningResource[];
          return <View key={`${taskContext.familyId}:${taskContext.taskId}`} style={styles.detailSection}>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{taskContext.familyLabel}</Text>
            <Text style={[styles.meta, { color: colors.textRole.muted }]}>{roleTaskContextBasisCopy(taskContext.selectionBasis)}</Text>
            <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Work this job may do in this context</Text>
            <Text style={[styles.itemTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{displayText(taskContext.taskLabel, taskTerms)}</Text>
            {taskContext.taskEvidenceText ? <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(taskContext.taskEvidenceText, taskTerms)}</Text> : null}
            {taskLearningResources.length ? <LearningResourcesBlock
              resources={taskLearningResources}
              title="Learning resources for this job task"
              presentation="compact"
              contextLevel="role"
            /> : null}
            {outputs.length ? <>
              <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Possible work products</Text>
              {outputs.map((output, index) => <Text key={`${taskContext.taskId}:output:${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>{output}</Text>)}
            </> : null}
            {taskContext.taskConditions?.length ? <View style={styles.detailSection}>
              <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Checks that depend on the project</Text>
              <Text style={[styles.meta, { color: colors.textRole.secondary }]}>These are not universal job prerequisites or a course checklist. They depend on the specific work, evidence and permissions involved.</Text>
              {taskContext.taskConditions.map((condition, index) => <Text key={`${taskContext.taskId}:condition:${index}`} style={[styles.body, { color: colors.textRole.secondary }]}>• {displayText(condition, taskTerms)}</Text>)}
            </View> : null}
            {taskContext.condition ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>When it applies: {displayText(taskContext.condition, taskTerms)}</Text> : null}
            {taskContext.fitClaimLimit ? <Text style={[styles.meta, { color: colors.textRole.muted }]}>{displayText(taskContext.fitClaimLimit, taskTerms)}</Text> : null}
            {taskContext.limitations?.length ? <View style={styles.detailSection}>
              <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Limits of this connection</Text>
              {taskContext.limitations.map((limit, index) => <Text key={`${taskContext.taskId}:limit:${index}`} style={[styles.meta, { color: colors.textRole.muted }]}>{displayText(limit, taskTerms)}</Text>)}
            </View> : null}
            {taskNeeded.length || taskUsefulAndConditional.length ? <View style={styles.detailSection}>
              <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Learning linked to this job task</Text>
              <Text style={[styles.meta, { color: colors.textRole.secondary }]}>These are the job-owned learning options connected to this work context. Each card says whether it is needed for this selected route or is useful/conditional. None is a universal employer requirement or a progression blocker.</Text>
              {taskNeeded.length ? <ItemLane title="Needed for what you selected" ids={taskNeeded} selection={selection} onToggle={addItem} roleItems resources={[...domainResources, ...roleResources]} contextLevel="role" stageChoiceIds={roleStageChoiceIds} roleRouteTaskId={taskContext.taskId} /> : null}
              {taskUsefulAndConditional.length ? <ItemLane title="Other useful and conditional learning for this job task" ids={taskUsefulAndConditional} selection={selection} onToggle={addItem} roleItems resources={[...domainResources, ...roleResources]} contextLevel="role" stageChoiceIds={roleStageChoiceIds} roleRouteTaskId={taskContext.taskId} /> : null}
            </View> : null}
            {taskTools.length ? <View style={styles.detailSection}>
              <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Optional tools for this task</Text>
              <Text style={[styles.meta, { color: colors.textRole.secondary }]}>Each tool is attached to the task it supports. Choose one only if it fits your project; tools do not become prerequisites.</Text>
              {taskTools.map((toolRoute) => <View key={`${toolRoute.role_id}:${toolRoute.tool_node_id}`} style={styles.detailSections}>
                <ProgressiveReveal><ItemCard id={toolRoute.tool_node_id} selection={selection} onToggle={addItem} roleItem resources={[...domainResources, ...roleResources]} contextLevel="role" roleRouteTaskId={toolRoute.task_node_id} /></ProgressiveReveal>
                <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>How this tool may help</Text>
                <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(toolRoute.contextual_use, new Set<string>())}</Text>
                <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Possible result</Text>
                <Text style={[styles.body, { color: colors.textRole.secondary }]}>{displayText(toolRoute.expected_output, new Set<string>())}</Text>
                {toolRoute.learning_resource?.why_this_resource ? <Text style={[styles.meta, { color: colors.textRole.secondary }]}>{toolRoute.learning_resource.why_this_resource}</Text> : null}
                {toolRoute.official_reference?.url ? <ExternalLinkGuard url={toolRoute.official_reference.url} label="Open official tool page" description={`Official information about ${toolRoute.name}.`} controlRole="button" /> : null}
                {toolRoute.learning_resource?.url ? <ExternalLinkGuard url={toolRoute.learning_resource.url} label={toolRoute.learning_resource.title ?? `Open ${toolRoute.name} learning guide`} description={toolRoute.learning_resource.access ?? `A learning guide selected for this ${titleCase(routeRole.label)} task.`} controlRole="button" /> : null}
              </View>)}
              {taskTools.length < allTaskTools.length ? <RouteButton
                label={hiddenRoleToolAlternatives.size ? "Show other tools and compare alternatives" : "Show other tools for this task"}
                accessibilityLabel={hiddenRoleToolAlternatives.size ? "Show other task tools and compare alternatives" : "Show more tools for this job task"}
                onPress={() => setShowOtherRoleTools(true)}
                variant="secondary"
                style={styles.hugSecondaryAction}
              /> : null}
            </View> : null}
          </View>;
        }) : <Text style={[styles.body, { color: colors.textRole.secondary }]}>A specific work example has not been recorded for this path yet. The job is linked to the selected specialisation and method or design, but this page cannot show which task connects them.</Text>}
    {selectedWorkFocusLabels.length && !routeRole.taskContexts.length ? <View style={[styles.handoff, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
      <Text style={[styles.detailHeading, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Job learning for this selected context</Text>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>The graph has not approved a direct link from this selected work context to an individual job-learning item. Any job learning shown below still belongs to this selected field, method or design, specialisation, and job path; it is not a detached choice or a claim that this particular task requires the item.</Text>
    </View> : null}
      </LearnLine>
      {otherAreas.length ? <DetailLine question={DETAIL_QUESTIONS.next}>
        <DetailAnswer>The same job in other specialisations:</DetailAnswer>
        {otherAreas.map((area) => <RouteButton key={area.areaId} label={`Also in ${area.label}`} onPress={() => openOtherArea(area.areaId)} variant="secondary" style={styles.hugSecondaryAction} />)}
      </DetailLine> : null}
    </DetailLines>
    </D078JourneyPage>
  </Animated.View></D078RelationshipNavigationProvider></SociologyReaderProvider>;
}

/**
 * The catalogue's record for a role on the route. The key is the identity
 * ("D078|media scientist"); the name is a display label that may be worded
 * differently ("Media Researcher"), so it only decides when there is no key.
 */
export function d078CatalogueRole<T extends { key?: string | null; name: string }>(roles: T[], routeLabel: string): T | undefined {
  const label = normalizeLabel(routeLabel);
  return roles.find((entry) => {
    const key = /^d078\|(.+)$/i.exec((entry.key ?? "").trim());
    return normalizeLabel(key ? key[1] : entry.name) === label;
  });
}

export function normalizeLabel(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function titleCase(value: string): string {
  return value.replace(/\b[\p{L}][\p{L}\p{M}'’-]*/gu, (part) => part.charAt(0).toLocaleUpperCase() + part.slice(1));
}

function withoutPlanKeys(selection: D078Selection, keys: Array<"domainInPlan" | "planAreaId" | "planRoleId">): D078Selection {
  const next = { ...selection };
  keys.forEach((key) => { delete next[key]; });
  return next;
}

function toggleDomainPlan(selection: D078Selection): D078Selection {
  return selection.domainInPlan
    ? withoutPlanKeys(selection, ["domainInPlan", "planAreaId", "planRoleId"])
    : { ...selection, domainInPlan: true };
}

function toggleAreaPlan(selection: D078Selection, areaId: string): D078Selection {
  return selection.planAreaId === areaId
    ? withoutPlanKeys(selection, ["planAreaId", "planRoleId"])
    : { ...selection, planAreaId: areaId };
}

function toggleRolePlan(selection: D078Selection, areaId: string, roleId: string): D078Selection {
  return selection.planRoleId === roleId
    ? withoutPlanKeys(selection, ["planRoleId"])
    : { ...selection, planAreaId: selection.planAreaId ?? areaId, planRoleId: roleId };
}

function RouteTitleRow({
  title,
  titleRef,
  checked,
  saveAs,
  forStudent,
  onToggle,
}: {
  title: string;
  titleRef?: React.Ref<Text>;
  checked: boolean;
  /** What My World keeps when this is saved. */
  saveAs: { entityType: SavedEntityType; entityId: string };
  /** Staff choose for the student's plan; nothing goes to their own My World. */
  forStudent?: boolean;
  onToggle: () => void;
}) {
  const heroInk = useHeroInk();
  return <View style={styles.routeTitleRow}>
    <Text ref={titleRef} accessibilityRole="header" style={[styles.title, styles.routeTitleText, { color: heroInk.title }, CompassFonts.displayBold]}>{title}</Text>
    {forStudent ? <RouteButton
      label={checked ? "Selected" : "Select"}
      accessibilityLabel={`${checked ? "Deselect" : "Select"} ${title}`}
      variant={checked ? "selected" : "quiet"}
      onPress={onToggle}
    /> : <SaveButton {...saveAs} label={title} compact plan={{ selected: checked, set: (on) => { if (on !== checked) onToggle(); } }} />}
  </View>;
}

function RouteHero({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  return <PageTitleHero inset={d078ContentGutter(width)} style={styles.hero}>{children}</PageTitleHero>;
}

function HeroBackButton({ label, onPress }: { label: string; onPress: () => void }) {
  const ink = useHeroInk();
  return <RouteButton
    label={label}
    onPress={onPress}
    variant="secondary"
    style={[styles.hugSecondaryAction, ink.navy ? { borderColor: ink.line, zIndex: 1 } : null]}
    labelStyle={{ color: ink.title }}
  />;
}

function supportReason(area: D078Projection["visibleAreas"][number], projection: D078Projection): string {
  const labels = [
    ...area.supportingMethodIds.map((id) => projection.methods.find((method) => method.id === id)?.label),
    ...area.supportingCombinationIds.map((id) => projection.combinations.find((combo) => combo.id === id)?.label),
  ].filter((label): label is string => Boolean(label));
  const routeReason = `Shown because you selected ${labels.join(" and ")}.`;
  return area.selectedDomainContextFamilyIds.length
    ? `${routeReason} Your selected field learning also connects to ${area.selectedDomainContextFamilyIds.length} work context${area.selectedDomainContextFamilyIds.length === 1 ? "" : "s"} in this specialisation.`
    : routeReason;
}

function roleTaskContextBasisCopy(basis: D078Projection["visibleRoles"][number]["taskContexts"][number]["selectionBasis"]): string {
  if (basis === "selected_work_focus") return "You chose this kind of work in the specialisation.";
  if (basis === "selected_domain_learning") return "This work connects to field learning you chose.";
  if (basis === "selected_area_learning") return "This work connects to learning you chose in this specialisation.";
  return "This work connects to field or specialisation learning you chose.";
}

const styles = StyleSheet.create({
  page: { width: "100%", alignSelf: "stretch", gap: 22, paddingBottom: Spacing.xxl },
  journeyLayout: { width: "100%", gap: 22 },
  readingColumn: { width: "100%", maxWidth: "100%", minWidth: 0, gap: 22 },
  backActions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  learningPlanDockWeb: { position: "fixed" as any, right: 16, bottom: 16, zIndex: 50, alignItems: "flex-end" },
  learningPlanDockNative: { position: "absolute", right: 16, bottom: 16, zIndex: 50, alignItems: "flex-end" },
  learningPlanFallbackDock: { alignItems: "flex-end", paddingVertical: Spacing.sm },
  clearedNotice: { maxWidth: 420, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md, marginBottom: Spacing.sm, gap: Spacing.xs },
  mobileTrayDock: { zIndex: 50, alignSelf: "flex-end" },
  mobileTrayDockWeb: { alignSelf: "flex-end" },
  mobileTrayDockNative: { alignSelf: "flex-end", zIndex: 50 },
  trayPanelCompact: { maxHeight: "70vh" as any, padding: Spacing.md },
  trayPanelMid: { maxHeight: "65vh" as any, padding: Spacing.md },
  mobileTrayBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(5, 12, 28, 0.52)" },
  mobileTraySheet: { width: "100%", maxHeight: "85%" as any, padding: Spacing.md, paddingBottom: Spacing.xl, borderTopWidth: 1, borderTopLeftRadius: Radius.xl, borderTopRightRadius: Radius.xl },
  hero: { gap: Spacing.sm },
  fieldEntryRow: { gap: Spacing.md },
  fieldEntryRowWide: { flexDirection: "row", alignItems: "stretch" },
  fieldEntryCardWide: { flex: 1, minWidth: 0 },
  fieldOverviewCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  buildEntryCard: { gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  buildEntryAction: { alignSelf: "flex-start" },
  domainKnowledgeNote: { gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, marginTop: Spacing.xs },
  overviewSources: { gap: Spacing.xs, paddingTop: Spacing.xs },
  title: { fontSize: 26, lineHeight: 32 },
  routeTitleRow: { width: "100%", flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.md },
  routeTitleText: { flex: 1, minWidth: 0 },
  trayExpanded: { height: "78vh" as any, maxHeight: "78vh" as any, minHeight: 320, flex: 0, alignSelf: "flex-end" },
  section: { gap: Spacing.sm },
  learningLayer: { gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  itemLane: { gap: 8 },
  sectionTitle: { fontSize: 20, lineHeight: 26 },
  body: { fontSize: 16, lineHeight: 24 },
  compactContextCopy: { fontSize: 15, lineHeight: 22 },
  meta: { fontSize: 15, lineHeight: 22 },
  sourceLink: { fontSize: 15, lineHeight: 22 },
  orderNote: { fontSize: 15, lineHeight: 22 },
  handoff: { gap: Spacing.md, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md },
  detailHeading: { fontSize: 16, lineHeight: 22 },
  hugSecondaryAction: { alignSelf: "flex-start" },
  accordionButton: { alignSelf: "flex-start" },
  themeRow: { gap: Spacing.xs, padding: Spacing.sm, borderWidth: 1, borderRadius: Radius.md },
  courseHeading: { fontSize: 16, lineHeight: 22 },
  itemCard: { gap: Spacing.sm, padding: 12, borderWidth: 1, borderRadius: Radius.md },
  type: { fontSize: 15, lineHeight: 22 },
  itemTitle: { fontSize: 16, lineHeight: 22 },
  lane: { fontSize: 15, lineHeight: 22, fontWeight: "600" },
  summary: { fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, paddingTop: Spacing.xs },
  detailSections: { gap: 8, paddingTop: Spacing.sm },
  detailSection: { gap: Spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(127,127,127,0.25)", paddingTop: Spacing.sm },
  resourceList: { gap: 8 },
  relatedPreview: { gap: Spacing.sm, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md, borderColor: "#64748b" },
  detailBody: { fontSize: 16, lineHeight: 24 },
  empty: { padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md, fontSize: 16, lineHeight: 24 },
  areaCardList: { gap: 8 },
  areaCard: { gap: Spacing.sm, padding: 12, borderWidth: 1, borderRadius: Radius.md },
  areaContext: { gap: Spacing.sm, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md },
  taskFamily: { fontSize: 16, lineHeight: 24, paddingLeft: Spacing.sm, borderLeftWidth: 2, borderLeftColor: "rgba(100,116,139,0.4)" },
  taskFamilyChoice: { gap: Spacing.xs, alignItems: "stretch" },
  taskFamilyAction: { width: "100%", justifyContent: "flex-start" },
  taskFamilyLabel: { fontSize: 16, lineHeight: 24, textAlign: "left", flex: 1 },
  trayWrap: { zIndex: 10 },
  trayWrapFull: { height: 56, maxHeight: 56 },
  desktopFullTrayBackdrop: { flex: 1, justifyContent: "center", alignItems: "stretch", backgroundColor: "rgba(5, 12, 28, 0.56)" },
  desktopFullTraySurface: { flex: 1, borderWidth: 1, borderRadius: Radius.lg, overflow: "hidden", minHeight: 0 },
  combinedDesignCard: { gap: Spacing.sm, padding: Spacing.md, borderWidth: 2, borderRadius: Radius.lg },
  contributionRow: { gap: Spacing.xs, paddingVertical: Spacing.xs, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(127,127,127,0.25)" },
  trayFull: { flex: 1, height: "100%" as any, minHeight: 0 },
  trayNotice: { marginTop: Spacing.xs, fontSize: 15, lineHeight: 22 },
  undoNotice: { gap: Spacing.xs, padding: Spacing.md, borderWidth: 1, borderRadius: Radius.md },
});

