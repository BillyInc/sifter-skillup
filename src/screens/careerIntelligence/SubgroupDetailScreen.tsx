import { openExternalUrl } from "@/lib/safeUrl";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  CertPlacementList,
  ContextualItemList,
  DetailScaffold,
  SectionLabel,
  ToolGroupsBlock,
  EntityUnavailableCard,
  HierarchyOrientationCard,
} from "@/components/careerIntelligence";
import { DETAIL_QUESTIONS, DetailAnswer, DetailLine, DetailLines, LinkRow, shortList } from "@/components/careerIntelligence/DetailLines";
import { JobRows } from "@/components/careerIntelligence/JobRows";
import { RouteButton } from "@/components/careerIntelligence/RouteButton";
import { hasContextualItems } from "@/components/careerIntelligence/ContextualItemList";
import { hasStudentTools } from "@/components/careerIntelligence/ToolGroupsBlock";
import { hasStudentCertifications } from "@/components/careerIntelligence/CertPlacementList";
import { showAnswer } from "@/lib/bringIntoView";
import { fieldJobs } from "@/lib/fieldJobs";
import { careerData } from "@/lib/careerData";
import { formatCareerLabel, studentSummary } from "@/lib/careerLabels";
import { areaRoleOptions, type AreaRoleOption } from "@/lib/d078RoutePresentation";
import { orientationAdds } from "@/components/careerIntelligence/HierarchyOrientationCard";
import { useExploreNav } from "@/lib/exploreNav";
import { inGuidedSession } from "@/lib/guidedSession";
import { parentPageAddress } from "@/lib/parentPageAddress";
import { areaTarget } from "@/lib/planView";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { pending, type DataState, type DomainV2 } from "@/types/career";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { isStudentResource } from "@/components/careerIntelligence/resourceLinks";
import { ProgrammeOutcomeBridge } from "@/components/careerIntelligence/ProgrammeCurriculumCarryForward";
import { D078RuntimeBoundary } from "@/components/careerIntelligence/D078RuntimeBoundary";
import { parseD078RouteStacks, parseD078Selection } from "@/lib/d078RouteStacks";

export default function SubgroupDetailScreen() {
  const params = useLocalSearchParams<{ id?: string; subgroupId?: string; programme_id?: string | string[]; jamb_programme_id?: string | string[]; school_id?: string | string[]; user_type?: string | string[]; journey_mode?: string | string[]; guidance_student_id?: string | string[]; guidance_target?: string | string[]; guidance_entry?: string | string[]; focus?: string | string[]; d078_selection?: string | string[]; d078_route_stacks?: string | string[]; d078_from_field?: string | string[]; d078_domain_overview_seen?: string | string[] }>();
  const nestedRoute = Boolean(params.subgroupId);
  const domainId = nestedRoute ? String(params.id ?? "") : "";
  const subgroupId = String(params.subgroupId ?? params.id ?? "");
  const targetStudentId = Array.isArray(params.guidance_student_id) ? params.guidance_student_id[0] : params.guidance_student_id;
  const focusedGuidance = (Array.isArray(params.focus) ? params.focus[0] : params.focus) === "guidance";
  const guidanceContext: GuidanceRouteContext = {
    domainId: nestedRoute ? domainId : undefined,
    areaId: nestedRoute ? subgroupId : undefined,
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
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [state, setState] = useState<DataState<DomainV2>>(() => pending("Loading specialisation details..."));

  const onBack = useCallback(() => {
    const canGoBack = typeof (router as typeof router & { canGoBack?: () => boolean }).canGoBack === "function"
      && (router as typeof router & { canGoBack: () => boolean }).canGoBack();
    if (canGoBack) router.back();
    else if (domainId) router.replace(inGuidedSession(parentPageAddress(exploreNav.base, domainId, params)) as never);
    else router.replace(inGuidedSession(`${exploreNav.base}/domains`) as never);
  }, [domainId, exploreNav.base, params, router]);

  const loadDomain = useCallback(() => {
    setState(pending("Loading specialisation details..."));
    let active = true;
    const request = nestedRoute
      ? careerData.getDomainV2ForStudent(domainId, guidanceContext.programmeId)
      : careerData.getSubgroupV2ForStudent(subgroupId, guidanceContext.programmeId);
    void request.then((value) => { if (active) setState(value); });
    return () => { active = false; };
  }, [domainId, guidanceContext.programmeId, nestedRoute, subgroupId]);

  useEffect(() => loadDomain(), [loadDomain]);

  const subgroup = state.data?.subgroups.find((item) => item.id === subgroupId);
  const resolvedDomainId = state.data?.id ?? domainId;
  const roles = areaRoleOptions(state.data?.id ?? "", subgroup, state.data?.roles ?? []);
  const programmeConnection = state.data?.programmeConnection;

  return (
    <DetailScaffold
      eyebrow="SPECIALISATION"
      path={focusedGuidance || !state.data ? undefined : [
        { label: "Explore", onPress: () => exploreNav.explore(router) },
        { label: formatCareerLabel(state.data.name), onPress: () => exploreNav.domain(router, state.data!.id, guidanceContext) },
      ]}
      title={formatCareerLabel(subgroup?.name ?? "Specialisation")}
      backLabel={`Back to ${state.data?.name ?? "domain"}`}
      onBack={onBack}
      save={focusedGuidance ? undefined : { entityType: "subgroup", entityId: subgroupId, label: subgroup ? formatCareerLabel(subgroup.name) : undefined }}
      planTarget={!state.data || !subgroup ? undefined : areaTarget(state.data.id, subgroup.id, subgroup.name)}
      reportSelection={domainId === "D078" || state.data?.id === "D078" ? undefined : { kind: "subgroups", id: subgroupId, name: subgroup?.name ?? "Specialisation", domainId: resolvedDomainId, domainName: state.data?.name }}
      targetStudentId={targetStudentId}
      state={state}
      onRetry={loadDomain}
      wideContent={state.data?.id === "D078"}
      hideScreenTitle={state.data?.id === "D078"}
      hideEyebrow={state.data?.id === "D078"}
      contentHasBack={state.data?.id === "D078" && Boolean(subgroup) && !targetStudentId}
    >
      {() => subgroup ? (state.data?.id === "D078" ? <D078RuntimeBoundary back={targetStudentId ? undefined : { label: `Back to ${state.data.name}`, onPress: onBack }}>{({ D078AreaRoute, resolveD078AreaId }) => <D078AreaRoute
        domainKey={domainId || "D078"}
        programmeName={programmeConnection?.programmeName}
        areaId={resolveD078AreaId(subgroup.id) ?? subgroup.id}
        initialSelection={parseD078Selection(params.d078_selection)}
        initialRouteStacks={parseD078RouteStacks(params.d078_route_stacks, parseD078Selection(params.d078_selection))}
        returnToFieldOnBack={(Array.isArray(params.d078_from_field) ? params.d078_from_field[0] : params.d078_from_field) === "1"}
        domainOverviewAlreadyPresented={(Array.isArray(params.d078_domain_overview_seen) ? params.d078_domain_overview_seen[0] : params.d078_domain_overview_seen) === "1"}
        roles={roles}
        guidanceContext={guidanceContext}
        programmeConnection={programmeConnection}
        areaResources={subgroup.resources}
        domainResources={state.data?.resources}
      />}</D078RuntimeBoundary> : <SubgroupBody subgroup={subgroup} domain={state.data} roles={roles} programmeConnection={programmeConnection} guidanceContext={guidanceContext} router={router} exploreNav={exploreNav} targetStudentId={targetStudentId} />) : (
        <EntityUnavailableCard
          entityLabel="focused specialisation"
          parentLabel={state.data?.name ?? "the field"}
          onBack={onBack}
          onRetry={loadDomain}
        />
      )}
    </DetailScaffold>
  );
}

function SubgroupBody({ subgroup, domain, roles, programmeConnection, guidanceContext, router, exploreNav, targetStudentId }: {
  subgroup: NonNullable<DomainV2["subgroups"]>[number];
  domain: DomainV2 | null | undefined;
  roles: DomainV2["roles"];
  programmeConnection: DomainV2["programmeConnection"];
  guidanceContext: GuidanceRouteContext;
  router: ReturnType<typeof useRouter>;
  exploreNav: ReturnType<typeof useExploreNav>;
  targetStudentId?: string;
}) {
  const { colors } = useTheme();
  const [allJobs, setAllJobs] = useState(false);
  const jobsRef = useRef<View>(null);
  const studentConnection = programmeConnection && !programmeConnection.reviewRequired && !programmeConnection.sourceReviewRequired
    ? programmeConnection
    : null;
  const domainItems = (domain?.contextItems ?? []).filter((item) =>
    item.contextLevel === "domain"
    && item.guidanceOwner === "domain"
    && item.dataState === "source_backed"
    && item.sourceConfidence !== "unsourced"
    && item.claimReviewState === "approved"
    && item.linkState === "linked",
  );
  const subgroupItems = (subgroup.contextItems ?? []).filter((item) =>
    item.contextLevel === "subgroup"
    && item.guidanceOwner === "subgroup"
    && item.dataState === "source_backed"
    && item.sourceConfidence !== "unsourced"
    && item.claimReviewState === "approved"
    && item.linkState === "linked",
  );
  const selectedAreaDomainTools = domainItems.filter((item) =>
    item.itemType === "tool"
    && (item.pathTargets ?? []).some((target) =>
      (target.targetLevel === "subgroup" && target.targetKey === subgroup.id)
      || (target.targetLevel === "role" && roles.some((role) => role.key === target.targetKey)),
    ),
  );
  const inheritedDomainCompulsory = domainItems.some((item) => item.requirementLevel === "needed");
  const inheritedDomainOptions = domainItems.some((item) => item.requirementLevel !== "needed"
    && (item.pathTargets ?? []).some((target) =>
      (target.targetLevel === "subgroup" && target.targetKey === subgroup.id)
      || (target.targetLevel === "role" && roles.some((role) => role.key === target.targetKey)),
    ));
  const subgroupResources = (subgroup.resources ?? []).filter((resource) =>
    isStudentResource(resource, "subgroup"),
  );
  const scope = { items: subgroupItems, resources: subgroupResources, contextLevel: "subgroup" } as const;
  const hasOwnItems = hasContextualItems({ ...scope, itemScope: "learning-options" }) || Boolean(subgroup.methodEvidence?.length);
  const hasTools = hasStudentTools(subgroup.tools, subgroupItems, "subgroup");
  const hasCredentials = hasStudentCertifications([subgroup.certifications], subgroupItems, "subgroup");
  const hasAdditions = hasOwnItems || hasTools || hasCredentials;
  const hasLearning = hasAdditions || inheritedDomainCompulsory || inheritedDomainOptions;
  const needed = [...domainItems, ...subgroupItems].filter((item) => item.requirementLevel === "needed").map((item) => item.name);
  const whatPeopleDo = subgroup.studentOrientation?.whatPeopleDo || subgroup.whatPeopleDo;
  const orientation = whatPeopleDo ? { ...subgroup.studentOrientation, whatPeopleDo } : subgroup.studentOrientation;
  const summary = studentSummary({ shortIntro: orientation?.shortIntro, whatItStudies: orientation?.whatItStudies, whatPeopleDo, description: subgroup.description, fallback: "" }, 320);
  const orientationHasMore = orientationAdds({ alreadySaid: summary, description: subgroup.description, workContext: subgroup.workContext, orientation });
  const hasSources = Boolean(subgroup.isCurrentAreaOfSpecialization && subgroup.areaSources?.length);
  const jobs = fieldJobs(roles, subgroup.name);
  const routeOf = (role: AreaRoleOption) => role.areaRoutes?.find((candidate) => candidate.areaId === subgroup.id)
    ?? (role.areaRouteStatus ? { status: role.areaRouteStatus, condition: role.areaRouteCondition } : undefined);
  return (
    <View style={styles.body}>
      <DetailLines>
        {summary || jobs.length || orientationHasMore || hasSources ? <DetailLine
          question={DETAIL_QUESTIONS.what}
          moreLabel="More about this specialisation"
          more={!orientationHasMore && !hasSources ? null : () => <>
        {orientationHasMore ? <HierarchyOrientationCard
          level="area"
          title={subgroup.name}
          parentLabel={domain?.name ?? "the wider field"}
          summary={orientation?.whatItStudies || whatPeopleDo || subgroup.description}
            description={subgroup.description}
          workContext={subgroup.workContext}
          orientation={orientation}
          detailsOnly
          alreadySaid={summary}
        /> : null}
        {subgroup.isCurrentAreaOfSpecialization && subgroup.areaSources?.length ? <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <SectionLabel>Sources for this specialisation description</SectionLabel>
          {subgroup.areaSources.map((source, index) => <TouchableOpacity key={`${source.id ?? source.url}-${index}`} accessibilityRole="link" onPress={() => { void openExternalUrl(source.url); }}>
            <Text style={[styles.moreText, { color: colors.accentRole.action }]}>{source.title ?? "Open source"} ↗</Text>
          </TouchableOpacity>)}
        </View> : null}
          </>}
        >
          {summary ? <DetailAnswer>{summary}</DetailAnswer> : null}
          {jobs.length ? <RouteButton label="See the jobs" variant="primary" onPress={() => { setAllJobs(true); showAnswer(jobsRef.current); }} style={styles.main} /> : null}
        </DetailLine> : null}

        {studentConnection ? <DetailLine
          question={DETAIL_QUESTIONS.have}
          moreLabel="More about your programme and this specialisation"
          more={!studentConnection.transferableLearningNarrative?.trim() && !studentConnection.curriculumOutcomes?.length ? null : () => (
            <ProgrammeOutcomeBridge connection={studentConnection} nextLayer="area" />
          )}
        >
          <DetailAnswer>{studentConnection.explanation}</DetailAnswer>
        </DetailLine> : null}

        {hasLearning ? <DetailLine
          question={DETAIL_QUESTIONS.add}
          moreLabel="See what to learn"
          more={() => <>
      {inheritedDomainCompulsory || inheritedDomainOptions ? <View style={styles.section}>
        <View style={styles.badgeRow}><Feather name="layers" size={18} color={colors.accentRole.action} /><Text style={[styles.roleTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{`What carries forward from ${domain?.name ?? "the field"}`}</Text></View>
        <Text style={[styles.copy, { color: colors.textRole.secondary }]}>The selected specialisation keeps relevant field learning in view. Compulsory foundations continue as inherited learning; useful edges remain optional choices and are not added unless you select them.</Text>
        {inheritedDomainCompulsory ? <ContextualItemList items={domainItems} itemTypes={["skill", "competency", "method", "knowledge", "tool", "certification"]} resources={domain?.resources} contextLevel="domain" itemScope="shared-foundation" title="Compulsory field foundations carried forward" learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} domainName={domain?.name} areaName={subgroup.name} learningFocus targetStudentId={targetStudentId} /> : null}
        {inheritedDomainOptions ? <>
          <ContextualItemList items={domainItems} itemTypes={["skill", "competency", "method", "knowledge", "tool", "certification"]} resources={domain?.resources} contextLevel="domain" itemScope="learning-options" title="Optional field edges relevant to this specialisation or its jobs" learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} domainName={domain?.name} areaName={subgroup.name} routeRoleIds={roles.map((role) => role.key)} learningFocus targetStudentId={targetStudentId} />
          <Text style={[styles.copy, { color: colors.textRole.muted }]}>These field-level options may support this specialisation or one of its jobs. They remain optional and are added to your route only if you choose them; opening this specialisation does not select them automatically.</Text>
        </> : null}
        {selectedAreaDomainTools.length ? <ToolGroupsBlock tools={{ common: [], distinctive: [] }} resources={domain?.resources} contextItems={selectedAreaDomainTools} contextLevel="domain" title="Field tools connected to this specialisation or its jobs" explanation="Only tools with an explicit reviewed connection to this specialisation or one of its jobs appear here. Open a tool to understand the work it supports, what it does not replace and how it relates to the selected route." learningFocus targetStudentId={targetStudentId} learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} areaName={subgroup.name} /> : null}
      </View> : null}
            {hasAdditions ? <View style={styles.section}>
        <View style={styles.badgeRow}><Feather name="layers" size={18} color={colors.accentRole.action} /><SectionLabel>What this specialisation adds</SectionLabel></View>
        <Text style={[styles.copy, { color: colors.textRole.secondary }]}>The field learning above carries into this specialisation. These are this specialisation’s own additions, shown in their reviewed order. Skills, tools, methods, knowledge, competencies and credentials stay together; optional useful edges can be skipped when you continue to a job.</Text>
        <ContextualItemList
          items={subgroupItems}
          itemTypes={["skill", "competency", "method", "knowledge", "tool", "certification"]}
          resources={subgroupResources}
          contextLevel="subgroup"
          itemScope="learning-options"
          sequenceBand="area_additions"
          title="Specialisation learning sequence"
          methods={subgroup.methodEvidence}
          learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }}
          domainName={domain?.name}
          areaName={subgroup.name}
          learningFocus
          targetStudentId={targetStudentId}
        />
        {hasTools ? <ToolGroupsBlock tools={subgroup.tools} resources={subgroupResources} contextItems={subgroupItems} contextLevel="subgroup" title="Tools for work in this specialisation" commonLabel="Used across this specialisation" distinctiveLabel="Useful for particular work" explanation="These named tools are connected to reviewed work in this specialisation. Open one for its purpose, route, relationships and limits; the list is not a requirement to learn every tool." learningFocus targetStudentId={targetStudentId} learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} areaName={subgroup.name} /> : null}
        {hasCredentials ? <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}><SectionLabel>Credentials and professional routes</SectionLabel><CertPlacementList subgroup={subgroup.certifications} contextItems={subgroupItems} resources={subgroupResources} contextLevel="subgroup" learningFocus targetStudentId={targetStudentId} /></View> : null}
      </View> : null}
          </>}
        >
          <DetailAnswer>{needed.length ? `Required on this path: ${shortList(needed)}.` : "Optional: choose what fits the work you want."}</DetailAnswer>
        </DetailLine> : null}

        <DetailLine ref={jobsRef} question={DETAIL_QUESTIONS.next}>
          {jobs.length ? <>
            <Text accessibilityRole="header" aria-level={3} style={[styles.roleTitle, { color: colors.textRole.primary }]}>Jobs inside this specialisation</Text>
            <JobRows
              jobs={jobs}
              all={allJobs}
              onAll={setAllJobs}
              noteOf={(job) => { const condition = routeOf(job as AreaRoleOption)?.condition; return condition ? `Only when: ${condition}` : undefined; }}
              onOpen={(job) => exploreNav.role(router, job.key, { ...guidanceContext, areaId: subgroup.id })}
            />
          </> : null}
          {domain ? <LinkRow label={`All jobs in ${formatCareerLabel(domain.name)}`} onPress={() => exploreNav.domain(router, domain.id, guidanceContext)} /> : null}
        </DetailLine>
      </DetailLines>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { paddingBottom: Spacing.md },
  main: { alignSelf: "flex-start", marginTop: Spacing.xs },
  pathPill: { paddingVertical: Spacing.xs },
  pathText: { fontSize: FontSize.sm, letterSpacing: 0.35 },
  section: { gap: Spacing.md },
  heading: { fontSize: 22, lineHeight: 29, ...CompassFonts.displayBold },
  copy: { fontSize: 16, lineHeight: 24 },
  more: { alignSelf: "flex-start", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  moreText: { fontSize: 16, lineHeight: 23, fontWeight: "800" },
  detail: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  skillList: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  skill: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, fontSize: FontSize.xs },
  tierLabel: { fontSize: FontSize.sm, letterSpacing: 0.4, textTransform: "uppercase" },
  routeNote: { gap: Spacing.xs, borderLeftWidth: 2, borderLeftColor: "#64748B", paddingLeft: Spacing.sm },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, flexWrap: "wrap" },
  roleGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  role: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, flex: 1, minWidth: 260 },
  roleTitle: { fontSize: 18, lineHeight: 25 },
  buildButton: { alignSelf: "flex-start", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
});
