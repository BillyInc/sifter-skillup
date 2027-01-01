/**
 * DomainDetailScreen — the heart of the v2 taxonomy: a single field, its common
 * skills, the tools/certs that gate it, and the roles within it grouped by
 * sub-cluster.
 *
 * Consumes the v2 contract via careerData.getDomainV2(domainKey) → DataState<DomainV2>.
 *
 * D078 (Social Sciences) has its own method-aware journey. Every other domain
 * uses the body below, so nothing in it may assume a particular programme or
 * field. Learning sections appear only when they have something to show.
 *
 * Loading / coming_soon / error are handled by DetailScaffold's DataStateView.
 */
import { BuildIdeasLink } from "@/components/careerIntelligence/BuildIdeasLink";
import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useTheme, Spacing, Radius, FontSize, CompassFonts } from "@/theme";
import { getClusterColor } from "@/data/clusterMaps";
import { careerData } from "@/lib/careerData";
import { formatCareerLabel, studentSummary } from "@/lib/careerLabels";
import { visibleDomainAreas } from "@/lib/d078RoutePresentation";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { inGuidedSession } from "@/lib/guidedSession";
import { compareCareerRoles } from "@/lib/careerRoleOrdering";
import { fieldTarget } from "@/lib/planView";
import { D078RuntimeBoundary } from "@/components/careerIntelligence/D078RuntimeBoundary";
import { parseD078RouteStacks, parseD078Selection } from "@/lib/d078RouteStacks";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import {
  pending,
  type CareerContextItem,
  type DataState,
  type DomainStudentOrientation,
  type DomainV2,
} from "@/types/career";
import {
  DetailScaffold,
  DomainIcon,
  ToolGroupsBlock,
  CertPlacementList,
  ContextualItemList,
  LearningResourcesBlock,
  ExternalLinkGuard,
  ProgrammeCurriculumCarryForward,
  GuidanceContinuation,
} from "@/components/careerIntelligence";
import { isStudentResource } from "@/components/careerIntelligence/resourceLinks";
import { hasContextualItems } from "@/components/careerIntelligence/ContextualItemList";
import { hasStudentTools } from "@/components/careerIntelligence/ToolGroupsBlock";
import { hasStudentCertifications } from "@/components/careerIntelligence/CertPlacementList";

export interface DomainDetailScreenProps {
  /** Stable domain key (e.g. "D001"). */
  domainId?: string;
}

/**
 * Where Back goes, in words. A page is named only when that page said it opened
 * this one: a programme or student id in the URL is context, not the origin.
 */
export function domainBackLabel({ hasHistory, openedFrom, targetStudentId, sessionProgrammeId }: {
  /** False on a shared link, where Back opens the domain list. */
  hasHistory: boolean;
  openedFrom?: string;
  targetStudentId?: string;
  /** The programme staff are guiding someone about. */
  sessionProgrammeId?: string;
}): string {
  if (!hasHistory) return sessionProgrammeId ? "Back to programme" : "Back to all domains";
  if (openedFrom === "programme") return "Back to programme";
  if (openedFrom === "guidance" && targetStudentId) return "Back to student guidance";
  return "Back";
}

export function DomainDetailScreen(props: DomainDetailScreenProps) {
  const params = useLocalSearchParams<{ id: string; opened_from?: string | string[]; programme_id?: string | string[]; jamb_programme_id?: string | string[]; school_id?: string | string[]; user_type?: string | string[]; journey_mode?: string | string[]; guidance_student_id?: string | string[]; guidance_target?: string | string[]; guidance_entry?: string | string[]; focus?: string | string[]; resume?: string | string[]; d078_selection?: string | string[]; d078_route_stacks?: string | string[]; d078_undo_selection?: string | string[] }>();
  const domainKey = props.domainId ?? String(params.id ?? "");
  const router = useRouter();
  const exploreNav = useExploreNav();
  const scrollRef = useRef<ScrollView>(null);
  const targetStudentId = Array.isArray(params.guidance_student_id)
    ? params.guidance_student_id[0]
    : params.guidance_student_id;
  const focusedGuidance = (Array.isArray(params.focus) ? params.focus[0] : params.focus) === "guidance";
  const guidanceContext: GuidanceRouteContext = {
    programmeId: Array.isArray(params.programme_id) ? params.programme_id[0] : params.programme_id,
    jambProgrammeId: Array.isArray(params.jamb_programme_id) ? params.jamb_programme_id[0] : params.jamb_programme_id,
    schoolId: Array.isArray(params.school_id) ? params.school_id[0] : params.school_id,
    userType: Array.isArray(params.user_type) ? params.user_type[0] : params.user_type,
    journeyMode: Array.isArray(params.journey_mode) ? params.journey_mode[0] : params.journey_mode,
    guidanceTarget: Array.isArray(params.guidance_target) ? params.guidance_target[0] : params.guidance_target,
    guidanceStudentId: targetStudentId,
    entryPath: Array.isArray(params.guidance_entry) ? params.guidance_entry[0] : params.guidance_entry,
    focused: focusedGuidance,
  };

  const [state, setState] = useState<DataState<DomainV2>>(() =>
    pending<DomainV2>("Loading domain details..."),
  );

  const loadDomain = useCallback(() => {
    setState(pending<DomainV2>("Loading domain details..."));
    let alive = true;
    void careerData.getDomainV2ForStudent(domainKey, guidanceContext.programmeId).then((res) => {
      if (alive) setState(res);
    });
    return () => {
      alive = false;
    };
  }, [domainKey, guidanceContext.programmeId]);

  useEffect(() => loadDomain(), [loadDomain]);

  const hasHistory = useCallback(() =>
    typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
      && (router as typeof router & { canGoBack: () => boolean }).canGoBack(),
  [router]);
  // After a reload there is no page to return to. While guiding someone, Back
  // stays in the session: the programme it is about, as it was left.
  const sessionProgrammeId = focusedGuidance && exploreNav.base === ADMIN_EXPLORE_BASE
    ? guidanceContext.jambProgrammeId ?? guidanceContext.programmeId
    : undefined;
  const onBack = () => {
    if (hasHistory()) router.back();
    else if (sessionProgrammeId) exploreNav.programme(router, sessionProgrammeId, { ...guidanceContext, resumeStage: Array.isArray(params.resume) ? params.resume[0] : params.resume });
    else router.replace(inGuidedSession(`${exploreNav.base}/domains`) as never);
  };

  return (
    <DetailScaffold
      eyebrow="DOMAIN"
      title={state.data?.name ?? "Domain"}
      backLabel={domainBackLabel({
        hasHistory: hasHistory(),
        openedFrom: Array.isArray(params.opened_from) ? params.opened_from[0] : params.opened_from,
        targetStudentId,
        sessionProgrammeId,
      })}
      onBack={onBack}
      save={focusedGuidance ? undefined : { entityType: "domain", entityId: domainKey, label: state.data?.name }}
      planTarget={!state.data ? undefined : fieldTarget(state.data.id, state.data.name)}
      reportSelection={domainKey === "D078" ? undefined : { kind: "domains", id: domainKey, name: state.data?.name ?? "Domain" }}
      targetStudentId={targetStudentId}
      state={state}
      onRetry={loadDomain}
      scrollRef={scrollRef}
      wideContent={state.data?.id === "D078"}
      hideScreenTitle={state.data?.id === "D078"}
      hideEyebrow={state.data?.id === "D078"}
      requiresAccountForDetails
      guestDescription={state.data?.description}
    >
      {(domain) => (
        <>
          <DomainBody domain={domain} domainKey={domainKey} targetStudentId={targetStudentId} focusedGuidance={focusedGuidance} guidanceContext={guidanceContext} scrollRef={scrollRef} initialD078Selection={parseD078Selection(params.d078_selection)} initialD078RouteStacks={parseD078RouteStacks(params.d078_route_stacks, parseD078Selection(params.d078_selection))} initialD078UndoSelection={params.d078_undo_selection ? parseD078Selection(params.d078_undo_selection) : undefined} />
          {focusedGuidance ? null : <BuildIdeasLink domainId={domain.id} domainName={formatCareerLabel(domain.name)} />}
        </>
      )}
    </DetailScaffold>
  );
}

function OrientationEvidenceLinks({
  orientation,
  field,
  colors,
}: {
  orientation?: DomainStudentOrientation;
  field: string;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  const sources = orientation?.evidenceByField?.[field] ?? [];
  if (!sources.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs }}>
      {sources.map((source) => (
        <ExternalLinkGuard
          key={`${source.title}:${source.locator}`}
          url={source.url}
          label={source.shortLabel || source.title}
          description={`${source.title}; ${source.locator}`}
          textStyle={{ color: colors.accentRole.action, fontSize: FontSize.xs }}
        />
      ))}
    </View>
  );
}

const FOUNDATION_ITEM_TYPES: CareerContextItem["itemType"][] = ["skill", "competency", "method", "knowledge", "tool", "certification"];
/** Tools and credentials have their own blocks. */
const OPTION_ITEM_TYPES: CareerContextItem["itemType"][] = ["skill", "competency", "method", "knowledge"];

function DomainBody({
  domain,
  domainKey,
  targetStudentId,
  guidanceContext,
  focusedGuidance,
  initialD078Selection,
  initialD078RouteStacks,
  initialD078UndoSelection,
}: {
  domain: DomainV2;
  domainKey: string;
  targetStudentId?: string;
  focusedGuidance: boolean;
  guidanceContext: GuidanceRouteContext;
  scrollRef: React.RefObject<ScrollView | null>;
  initialD078Selection: ReturnType<typeof parseD078Selection>;
  initialD078RouteStacks?: NonNullable<ReturnType<typeof parseD078RouteStacks>>;
  initialD078UndoSelection?: ReturnType<typeof parseD078Selection>;
}) {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  // D078's historical subgroups are retired; expose only its current canonical
  // areas of specialization even if an older API payload still contains them.
  const visibleAreas = visibleDomainAreas(domain);
  // Roles no listed area leads to open from here, so each role has a way in.
  const areaIds = new Set(visibleAreas.map((area) => area.id));
  const fieldRoles = (domain.roles ?? [])
    .filter((role) => role.guidanceAvailable !== false && !(role.subgroupId && areaIds.has(role.subgroupId)))
    .sort(compareCareerRoles);
  const hasAreas = visibleAreas.length > 0;
  const showAreas = hasAreas || !fieldRoles.length;
  const [allRoles, setAllRoles] = useState(false);
  const shownRoles = allRoles ? fieldRoles : fieldRoles.slice(0, FIELD_ROLES_FIRST);
  const connection = domain.programmeConnection;
  const studentConnection = connection && !connection.reviewRequired && !connection.sourceReviewRequired
    ? connection
    : null;
  const orientation = domain.studentOrientation;
  const domainItems = (domain.contextItems ?? []).filter((item) =>
    item.contextLevel === "domain"
    && item.guidanceOwner === "domain"
    && item.dataState === "source_backed"
    && item.sourceConfidence !== "unsourced"
    && item.claimReviewState === "approved"
    && item.linkState === "linked",
  );
  const domainResources = (domain.resources ?? []).filter((resource) =>
    isStudentResource(resource, "domain"),
  );
  // A route parameter is navigation context, not mapping evidence. If the
  // approved programme connection is absent, do not turn a stale or review-
  // only URL value into a relationship label.
  const relationship = studentConnection?.relationship;
  const orientationResources = domainResources.filter((resource) => resource.resourceType === "domain_overview");
  const relationshipLabel = relationship === "direct"
    ? "Primary connection"
    : relationship === "functional"
      ? "Related application"
      : relationship === "adjacent"
        ? "Nearby direction"
        : "Connected field";

  if (domain.id === "D078") {
    return <D078RuntimeBoundary>{({ D078MethodAwareJourney }) => <D078MethodAwareJourney
      domainKey={domainKey}
      programmeName={connection?.programmeName}
      programmeConnection={connection}
      guidanceContext={guidanceContext}
      initialSelection={initialD078Selection}
      initialRouteStacks={initialD078RouteStacks}
      initialUndoSelection={initialD078UndoSelection}
      domainRoles={domain.roles}
      domainResources={domain.resources}
    />}</D078RuntimeBoundary>;
  }

  const hasOverview = Boolean(domain.description) || [
    orientation?.whatItStudies, orientation?.whatPeopleDo, orientation?.questions, orientation?.outputs, orientation?.howWorkHappens,
    studentConnection ? undefined : orientation?.whereProgrammeFits, orientation?.globalContext, orientation?.nigerianContext,
    orientation?.entryExpectations, orientation?.opportunitiesAndConstraints, orientation?.sourceNote,
  ].some((value) => Boolean(value?.length));
  // These mirror the filters inside each block, so a heading or card is only
  // drawn when the block below it has something to show.
  const itemScopeProps = { items: domainItems, resources: domainResources, contextLevel: "domain" } as const;
  const hasFoundations = hasContextualItems({ ...itemScopeProps, itemScope: "shared-foundation", itemTypes: FOUNDATION_ITEM_TYPES });
  const hasOptions = hasContextualItems({ ...itemScopeProps, itemScope: "learning-options", itemTypes: OPTION_ITEM_TYPES });
  const hasTools = hasStudentTools(domain.tools, domainItems, "domain");
  const hasCredentials = hasStudentCertifications([domain.gatewayCertifications, domain.roleHintCertifications], domainItems, "domain");
  const hasFurtherLearning = hasOptions || hasTools || hasCredentials;
  const hasLearning = hasFoundations || hasFurtherLearning;
  const programmeName = studentConnection?.programmeName?.trim();
  const programmeTopics = (studentConnection?.courseAnchors ?? []).slice(0, 3).map((course) => course.title);
  const learningRoute = { programmeId: guidanceContext.programmeId, domainId: domain.id };

  return (
    <View style={refinedStyles.page}>
      <View style={[refinedStyles.hero, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <View style={[refinedStyles.iconBox, { backgroundColor: getClusterColor(domain.cluster ?? "") + "18" }]}>
          <DomainIcon cluster={domain.cluster ?? domain.clusters?.[0]} size={30} />
        </View>
        <View style={refinedStyles.copyBlock}>
          {domain.cluster ? <Text style={[refinedStyles.eyebrow, { color: colors.textRole.muted }]}>{domain.cluster}</Text> : null}
          {/* Not a heading: DetailScaffold already renders the domain name as the page heading. */}
          <Text style={[refinedStyles.heroTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{formatCareerLabel(domain.name)}</Text>
          <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: orientation?.shortIntro, whatPeopleDo: orientation?.whatPeopleDo, whatItStudies: orientation?.whatItStudies, description: domain.description, fallback: "A reviewed plain-language explanation of this field is not available yet." })}</Text>
          {domain.descriptionSources?.map((source) => <ExternalLinkGuard key={`${source.title}:${source.locator}`} url={source.url} label={source.shortLabel || source.title} description={`This opens the source used to explain ${domain.name}.`} textStyle={[refinedStyles.meta, { color: colors.accentRole.action }]} />)}
        </View>
      </View>

      {hasOverview ? <View style={[refinedStyles.card, refinedStyles.orientationCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <View style={refinedStyles.cardHeading}>
          <Feather name="compass" size={17} color={colors.accentRole.action} />
          <View style={refinedStyles.copyBlock}>
            <Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Understand {domain.name}{hasAreas ? " before choosing an area" : ""}</Text>
          </View>
        </View>
        {!orientation?.whatItStudies && domain.description ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>What this field is about</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{domain.description}</Text>{domain.descriptionSources?.map((source) => <ExternalLinkGuard key={`${source.title}:${source.locator}`} url={source.url} label={source.shortLabel || source.title} description={`This source supports the overview of ${domain.name}.`} textStyle={[refinedStyles.meta, { color: colors.accentRole.action }]} />)}</View> : null}
        {orientation?.whatItStudies ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>What this field studies</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.whatItStudies}</Text><OrientationEvidenceLinks orientation={orientation} field="whatItStudies" colors={colors} /></View> : null}
        {orientation?.whatPeopleDo ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>What people in it do</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.whatPeopleDo}</Text><OrientationEvidenceLinks orientation={orientation} field="whatPeopleDo" colors={colors} /></View> : null}
        {orientation?.questions?.length ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Questions this field helps answer</Text><View style={refinedStyles.infoGrid}>{orientation.questions.map((question) => <View key={question} style={[refinedStyles.infoCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}><Feather name="help-circle" size={15} color={colors.accentRole.action} /><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{question}</Text></View>)}</View><OrientationEvidenceLinks orientation={orientation} field="questions" colors={colors} /></View> : null}
        {orientation?.outputs?.length ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>What the work can produce</Text><View style={refinedStyles.infoGrid}>{orientation.outputs.map((output) => <View key={output} style={[refinedStyles.infoCard, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}><Feather name="file-text" size={15} color={colors.accentRole.action} /><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{output}</Text></View>)}</View><OrientationEvidenceLinks orientation={orientation} field="outputs" colors={colors} /></View> : null}
        {orientation?.howWorkHappens?.length ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>How the work can happen</Text><View style={refinedStyles.steps}>{orientation.howWorkHappens.map((step, index) => <View key={step} style={refinedStyles.step}><View style={[refinedStyles.stepNumber, { backgroundColor: colors.accentRole.action }]}><Text style={refinedStyles.stepNumberText}>{index + 1}</Text></View><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{step}</Text></View>)}</View><OrientationEvidenceLinks orientation={orientation} field="howWorkHappens" colors={colors} /></View> : null}
        {!studentConnection && orientation?.whereProgrammeFits ? <View style={[refinedStyles.subsection, refinedStyles.highlight]}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Where your programme fits</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.whereProgrammeFits}</Text><OrientationEvidenceLinks orientation={orientation} field="whereProgrammeFits" colors={colors} /></View> : null}
        {orientation?.globalContext ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Global context</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.globalContext}</Text><OrientationEvidenceLinks orientation={orientation} field="globalContext" colors={colors} /></View> : null}
        {orientation?.nigerianContext ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Nigerian context</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.nigerianContext}</Text><OrientationEvidenceLinks orientation={orientation} field="nigerianContext" colors={colors} /></View> : null}
        {orientation?.entryExpectations ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Common ways people enter this field</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.entryExpectations}</Text><OrientationEvidenceLinks orientation={orientation} field="entryExpectations" colors={colors} /></View> : null}
        {orientation?.opportunitiesAndConstraints ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Opportunities and constraints</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{orientation.opportunitiesAndConstraints}</Text><OrientationEvidenceLinks orientation={orientation} field="opportunitiesAndConstraints" colors={colors} /></View> : null}
         {orientation?.sourceNote ? <Text style={[refinedStyles.meta, { color: colors.textRole.muted }]}>Reference basis: {orientation.sourceNote}</Text> : null}
      </View> : null}

      {studentConnection ? (
        <View style={refinedStyles.card}>
          <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          <View style={refinedStyles.cardHeading}><Feather name="book-open" size={17} color={colors.accentRole.action} /><Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{`Why your ${programmeName ? `${programmeName} ` : ""}programme connects to this field`}</Text></View>
          <Text style={[refinedStyles.badge, { color: colors.accentRole.action }]}>{relationshipLabel}</Text>
          <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{studentConnection.explanation}</Text>
          {studentConnection.transferableLearningNarrative ? <View style={refinedStyles.subsection}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>How your learning carries into the field</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{studentConnection.transferableLearningNarrative}</Text></View> : null}
          <Text style={[refinedStyles.meta, { color: colors.textRole.muted }]}>{[
            "Your programme provides a starting point.",
            hasFoundations ? "The compulsory domain path below adds field-wide learning." : "",
            hasFurtherLearning ? "The optional choices below support particular work." : "",
            hasLearning
              ? "This connection does not claim that your course teaches every later item or that you are job-ready."
              : "This connection does not claim that your course teaches everything used in this field or that you are job-ready.",
          ].filter(Boolean).join(" ")}</Text>
          {!hasFoundations && programmeTopics.length ? <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>Programme topics connected to this field: {programmeTopics.join(", ")}.</Text> : null}
          </View>
          <ProgrammeCurriculumCarryForward connection={studentConnection} fieldName={domain.name} />
        </View>
      ) : connection ? (
        <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>
          <View style={refinedStyles.cardHeading}><Feather name="info" size={17} color={colors.textRole.muted} /><Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Programme connection not available yet</Text></View>
          <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>We do not have enough verified information to explain this programme-to-field connection safely.</Text>
        </View>
      ) : null}

      {orientationResources.length ? <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Understand {domain.name}</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>Read an introductory guide to the field{hasAreas ? " before choosing an area" : ""}.</Text><LearningResourcesBlock resources={orientationResources} presentation="buttons" title="Field guide" buttonLabel={`Understand ${domain.name}`} /></View> : null}

      {hasFoundations ? <>
        <View style={refinedStyles.sectionHeading}>
          <View style={refinedStyles.cardHeading}><Feather name="layers" size={17} color={colors.accentRole.action} /><Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Your shared starting point</Text></View>
          <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{programmeName ? `Your ${programmeName} studies are the starting point. These shared foundations add to them and carry forward as you explore areas and roles.` : "These shared foundations help with work across this field. They carry forward as you explore areas and roles."}</Text>
        </View>
        <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <ContextualItemList {...itemScopeProps} itemTypes={FOUNDATION_ITEM_TYPES} itemScope="shared-foundation" title="Foundations for this field" learningRoute={learningRoute} domainName={domain.name} learningFocus targetStudentId={targetStudentId} showCaption={false} />
        </View>
      </> : null}
      {/* This block sets out the compulsory path, so it needs a compulsory item. */}
      {hasFoundations ? <GuidanceContinuation programmeName={studentConnection?.programmeName} connection={studentConnection} domainId={domain.id} domainName={domain.name} domainHasAreas={visibleAreas.length > 0} domainFoundation={domain.foundationSkills} domainItems={domainItems} /> : null}
      {hasFurtherLearning ? <View style={refinedStyles.sectionHeading}>
        <View style={refinedStyles.cardHeading}><Feather name="compass" size={17} color={colors.accentRole.action} /><Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Build further across the field</Text></View>
        <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{hasFoundations ? "The foundations above give you a shared base. " : ""}These choices can deepen your learning for particular interests or tasks. Choose the ones that fit the direction you want to explore.</Text>
      </View> : null}
      {/* Display bands (methods, extensions and so on) exist only in the D078
          contract, so other fields show their optional items in one list. */}
      {hasOptions ? <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <ContextualItemList {...itemScopeProps} itemTypes={OPTION_ITEM_TYPES} itemScope="learning-options" title="Optional field learning choices" learningRoute={learningRoute} domainName={domain.name} learningFocus targetStudentId={targetStudentId} showCaption={false} />
      </View> : null}
      {hasTools ? <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <ToolGroupsBlock tools={domain.tools} resources={domainResources} contextItems={domainItems} contextLevel="domain" title="Tools used in this field" commonLabel="Used across this field" distinctiveLabel="Useful for particular work" explanation="Choose one suitable tool to start with. You do not need to learn them all." learningFocus targetStudentId={targetStudentId} learningRoute={learningRoute} />
      </View> : null}
      {hasCredentials ? <View style={[refinedStyles.card, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <Text style={[refinedStyles.subheading, { color: colors.textRole.primary }]}>Credentials and professional routes</Text>
        <CertPlacementList gateway={domain.gatewayCertifications} roleHint={domain.roleHintCertifications} contextItems={domainItems} resources={domainResources} contextLevel="domain" learningFocus targetStudentId={targetStudentId} />
      </View> : null}

      {showAreas ? <><View style={refinedStyles.sectionHeading}>
        <View style={refinedStyles.cardHeading}><Feather name="grid" size={17} color={colors.accentRole.action} /><Text style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>Choose a focused area</Text></View>
        <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{hasFoundations ? "Each area keeps the field foundation and adds a more specific way to study or work." : "Each area is a more specific way to study or work in this field."} {fieldRoles.length ? "Open an area to see its roles." : "Roles appear inside the area, not on this page."}</Text>
      </View>
      {visibleAreas.length ? <View style={refinedStyles.grid}>{visibleAreas.map((subgroup) => <TouchableOpacity key={subgroup.id} accessibilityRole="button" onPress={() => exploreNav.subgroup(router, domainKey, subgroup.id, guidanceContext)} style={[refinedStyles.tile, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><Feather name="grid" size={20} color={colors.accentRole.action} /><Text style={[refinedStyles.tileTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{formatCareerLabel(subgroup.name)}</Text><Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: subgroup.studentOrientation?.shortIntro, whatPeopleDo: subgroup.studentOrientation?.whatPeopleDo || subgroup.whatPeopleDo, whatItStudies: subgroup.studentOrientation?.whatItStudies, description: subgroup.description, fallback: "A plain-language explanation of this focused area is not available yet." })}</Text><Text style={[refinedStyles.meta, { color: colors.textRole.muted }]}>{subgroup.roleCount ?? 0} {(subgroup.roleCount ?? 0) === 1 ? "role" : "roles"} in this area</Text><Text style={[refinedStyles.actionText, { color: colors.accentRole.action }]}>Explore area →</Text></TouchableOpacity>)}</View> : <Text style={[refinedStyles.copy, { color: colors.textRole.muted }]}>No reviewed areas are available yet.</Text>}</> : null}
      {shownRoles.length ? <>
        <View style={refinedStyles.sectionHeading}>
          <View style={refinedStyles.cardHeading}><Feather name="briefcase" size={17} color={colors.accentRole.action} /><Text accessibilityRole="header" style={[refinedStyles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{hasAreas ? "Other roles in this field" : "Roles in this field"}</Text></View>
          <Text style={[refinedStyles.copy, { color: colors.textRole.secondary }]}>{hasAreas ? "These roles belong to the field and are not listed under one of the areas above." : "Open a role to see what the work is."}</Text>
        </View>
        <View style={refinedStyles.grid}>{shownRoles.map((role) => <TouchableOpacity key={role.key} accessibilityRole="button" onPress={() => exploreNav.role(router, role.key, guidanceContext)} style={[refinedStyles.tile, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><Text style={[refinedStyles.tileTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{formatCareerLabel(role.name)}</Text><Text style={[refinedStyles.actionText, { color: colors.accentRole.action }]}>Explore role →</Text></TouchableOpacity>)}</View>
        {fieldRoles.length > shownRoles.length ? <TouchableOpacity accessibilityRole="button" onPress={() => setAllRoles(true)} style={[refinedStyles.trayAction, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><Text style={[refinedStyles.actionText, { color: colors.accentRole.action }]}>Show all {fieldRoles.length} roles</Text></TouchableOpacity> : null}
      </> : null}
      {!hasLearning ? <Text style={[refinedStyles.copy, { color: colors.textRole.muted }]}>No reviewed skills, tools or credentials are listed for this whole field yet.{visibleAreas.length ? " You can still open an area above." : ""}</Text> : null}
    </View>
  );
}

/** A field can hold many roles: the page shows the first ones and a button for the rest. */
const FIELD_ROLES_FIRST = 12;

const refinedStyles = StyleSheet.create({
  page: { gap: Spacing.lg, paddingBottom: Spacing.xxl },
  hero: { flexDirection: "row", gap: Spacing.md, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg },
  iconBox: { width: 54, height: 54, borderRadius: Radius.md, alignItems: "center", justifyContent: "center" },
  heroTitle: { fontSize: FontSize.xxl, lineHeight: FontSize.xxl * 1.12 },
  eyebrow: { fontSize: FontSize.xs, letterSpacing: 0.8, textTransform: "uppercase" },
  copyBlock: { flex: 1, gap: Spacing.xs },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  orientationCard: { gap: Spacing.md },
  cardHeading: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  cardTitle: { fontSize: 18, lineHeight: 25, flex: 1 },
  copy: { fontSize: 16, lineHeight: 25 },
  meta: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.45 },
  badge: { fontSize: FontSize.xs, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 },
  subsection: { gap: Spacing.xs, paddingTop: Spacing.sm },
  subheading: { fontSize: 18, lineHeight: 25, ...CompassFonts.bodySemibold },
  infoGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  infoCard: { flex: 1, minWidth: 220, flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md },
  steps: { gap: Spacing.sm },
  step: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm },
  stepNumber: { width: 24, height: 24, borderRadius: Radius.full, alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "#FFFFFF", fontSize: FontSize.xs, fontWeight: "800" },
  highlight: { borderLeftWidth: 3, paddingLeft: Spacing.md },
  sectionHeading: { gap: Spacing.sm },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  tile: { flex: 1, minWidth: 250, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.md, gap: Spacing.sm },
  tileTitle: { fontSize: 18, lineHeight: 25 },
  action: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, marginTop: Spacing.xs },
  trayAction: { alignSelf: "flex-start", minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  actionText: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  tabIntro: { flexDirection: "row", gap: Spacing.md, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg },
});

export default DomainDetailScreen;
