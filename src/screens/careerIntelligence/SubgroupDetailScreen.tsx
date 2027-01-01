import { openExternalUrl } from "@/lib/safeUrl";
import React, { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  CertPlacementList,
  ContextualItemList,
  DetailScaffold,
  SectionLabel,
  ToolGroupsBlock,
  GuidanceContinuation,
  EntityUnavailableCard,
  HierarchyOrientationCard,
} from "@/components/careerIntelligence";
import { careerData } from "@/lib/careerData";
import { formatCareerLabel, studentSummary } from "@/lib/careerLabels";
import { areaRoleOptions, type AreaRoleOption } from "@/lib/d078RoutePresentation";
import { useExploreNav } from "@/lib/exploreNav";
import { inGuidedSession } from "@/lib/guidedSession";
import { parentPageAddress } from "@/lib/parentPageAddress";
import { areaTarget } from "@/lib/planView";
import type { GuidanceRouteContext } from "@/lib/guidanceRouteContext";
import { pending, type DataState, type DomainV2 } from "@/types/career";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { studentFacingCopy } from "@/lib/studentExplanation";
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
      requiresAccountForDetails
      guestDescription={subgroup?.whatPeopleDo || subgroup?.description}
    >
      {() => subgroup ? (state.data?.id === "D078" ? <D078RuntimeBoundary>{({ D078AreaRoute, resolveD078AreaId }) => <D078AreaRoute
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
      {/* {() => false && subgroup ? (
        <View style={styles.body}>
           <View style={styles.pathPill}>
             <Text style={[styles.pathText, { color: colors.textRole.muted }]}>{state.data?.name ?? "Domain"} / {subgroup.name}</Text>
           </View>
           {programmeConnection ? (
             <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
               <SectionLabel>Why this area is in your programme route</SectionLabel>
               <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{programmeConnection.explanation}</Text>
               {programmeConnection.courseAnchors?.length ? (
                 <Text style={[styles.copy, { color: colors.textRole.muted }]}>Based on learning in: {programmeConnection.courseAnchors.slice(0, 3).map((anchor) => anchor.title).join("; ")}</Text>
               ) : null}
             </View>
           ) : null}
          <View style={styles.section}>
              <SectionLabel>Area overview</SectionLabel>
              <Text style={[styles.heading, { color: colors.textRole.primary }]}>What people do in this area</Text>
              <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{subgroup.whatPeopleDo || subgroup.description || "A plain-language description for this area is not available yet. Explore the attached capabilities, tools, evidence and roles to understand the area."}</Text>
              <Text style={[styles.copy, { color: colors.textRole.muted }]}>This is one focused area inside the wider domain. Understand the area first, then compare the roles organised here.</Text>
              <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
                <SectionLabel>What carries over from the domain</SectionLabel>
                <Text style={[styles.copy, { color: colors.textRole.secondary }]}>This area adds a focused set of capabilities; it does not replace the wider domain foundation.</Text>
                {inheritedFoundation.length ? <View style={styles.skillList}>{inheritedFoundation.map((item) => <Text key={item.skill} style={[styles.skill, { color: colors.textRole.secondary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>{item.skill}</Text>)}</View> : <Text style={[styles.copy, { color: colors.textRole.muted }]}>The domain foundation is not available in this response yet.</Text>}
              </View>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded((value) => !value)} style={[styles.more, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.moreText, { color: colors.accentRole.action }]}>{expanded ? "Show less work context" : "See typical work context"}</Text>
              </TouchableOpacity>
              {expanded ? (
                <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
                  <SectionLabel>Typical work context</SectionLabel>
                  {subgroup.workContext?.length ? subgroup.workContext.map((context) => <Text key={`${context.name}-${context.frequency ?? ""}`} style={[styles.copy, { color: colors.textRole.secondary }]}>• {context.name}{context.frequency ? ` — ${context.frequency}` : ""}</Text>) : <Text style={[styles.copy, { color: colors.textRole.muted }]}>No additional work context is recorded for this area yet.</Text>}
                </View>
              ) : null}
            </View>
          <View style={styles.section}>
              <SectionLabel>Learn and prepare for this area</SectionLabel>
              {subgroup.clusterSkills.length ? <View style={styles.detail}><SectionLabel>Capabilities to build in this area</SectionLabel><Text style={[styles.copy, { color: colors.textRole.muted }]}>Start with the capabilities shown first. The remaining ones are available when you want the full picture.</Text><View style={styles.skillList}>{(skillsExpanded ? subgroup.clusterSkills : subgroup.clusterSkills.slice(0, 3)).map((skill) => <Text key={skill} style={[styles.skill, { color: colors.textRole.secondary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}>{skill}</Text>)}</View>{subgroup.clusterSkills.length > 3 ? <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: skillsExpanded }} onPress={() => setSkillsExpanded((value) => !value)} style={[styles.more, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.moreText, { color: colors.accentRole.action }]}>{skillsExpanded ? "Show fewer capabilities" : `See all ${subgroup.clusterSkills.length} capabilities`}</Text></TouchableOpacity> : null}</View> : null}
               <ContextualItemList items={subgroup.contextItems} itemTypes={["skill", "competency", "method", "knowledge"]} resources={subgroup.resources} title="Skills, methods and knowledge for this area" contextLevel="subgroup" learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} learningFocus targetStudentId={targetStudentId} />
               <ToolGroupsBlock tools={subgroup.tools} resources={subgroup.resources} contextItems={subgroup.contextItems} contextLevel="subgroup" title="Tools used in this area" commonLabel="Useful across this area" distinctiveLabel="More specialised tools in this area" explanation="These tools are attached to this area of work. They are options to understand and practise, not a requirement to learn every tool." learningFocus targetStudentId={targetStudentId} learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} />
        {subgroup.methodEvidence?.length ? <Text style={[styles.copy, { color: colors.textRole.muted }]}>The method records are shown inside the skills and competency guidance because they explain how the capabilities are applied, not a separate qualification.</Text> : null}
              <View style={styles.detail}><SectionLabel>Credentials to understand</SectionLabel><CertPlacementList subgroup={subgroup.certifications} contextItems={subgroup.contextItems} /></View>
             </View>

          <View style={styles.section}>
              <SectionLabel>Roles in this area</SectionLabel>
              <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Roles are organised under this area. Open one after you understand the area to see what the work involves.</Text>
              {roles.length ? <View style={styles.roleGrid}>{roles.map((role) => <TouchableOpacity key={role.key} accessibilityRole="button" onPress={() => exploreNav.role(router, role.key, guidanceContext)} style={[styles.role, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}><View style={{ flex: 1, gap: Spacing.xs }}><Text style={[styles.roleTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{role.name}</Text><Text style={[styles.copy, { color: colors.textRole.muted }]}>{role.description || "Open this role to see its work summary and connected learning guidance."}</Text></View><Text style={[styles.moreText, { color: colors.accentRole.action }]}>Open</Text></TouchableOpacity>)}</View> : <Text style={[styles.copy, { color: colors.textRole.muted }]}>Roles for this area are not available yet.</Text>}
            </View>
        </View>
      ) : null} */}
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
  return (
    <View style={styles.body}>
      <Text style={[styles.pathText, { color: colors.textRole.muted }]}>{domain?.name ?? "Field"} / {formatCareerLabel(subgroup.name)}</Text>
      <View style={styles.section}>
        <HierarchyOrientationCard
          level="area"
          title={subgroup.name}
          parentLabel={domain?.name ?? "the wider field"}
          summary={subgroup.studentOrientation?.whatItStudies || subgroup.studentOrientation?.whatPeopleDo || subgroup.whatPeopleDo || subgroup.description}
            description={subgroup.description}
          workContext={subgroup.workContext}
          orientation={subgroup.studentOrientation}
        />
        {subgroup.isCurrentAreaOfSpecialization && subgroup.areaSources?.length ? <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <SectionLabel>Sources for this specialisation description</SectionLabel>
          {subgroup.areaSources.map((source, index) => <TouchableOpacity key={`${source.id ?? source.url}-${index}`} accessibilityRole="link" onPress={() => { void openExternalUrl(source.url); }}>
            <Text style={[styles.moreText, { color: colors.accentRole.action }]}>{source.title ?? "Open source"} ↗</Text>
          </TouchableOpacity>)}
        </View> : null}
      </View>
      {studentConnection ? <ProgrammeOutcomeBridge connection={studentConnection} nextLayer="area" /> : programmeConnection ? <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}><SectionLabel>Programme connection not available yet</SectionLabel><Text style={[styles.copy, { color: colors.textRole.secondary }]}>We do not have enough verified information to explain this programme-to-specialisation connection safely.</Text></View> : null}
      {domain?.studentOrientation || domain?.description ? <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
        <SectionLabel>{`What the ${domain?.name ?? "field"} studies`}</SectionLabel>
        <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: domain?.studentOrientation?.shortIntro, whatItStudies: domain?.studentOrientation?.whatItStudies, whatPeopleDo: domain?.studentOrientation?.whatPeopleDo, description: domain?.description, fallback: "This section explains the wider field before showing its shared starting points." })}</Text>
      </View> : null}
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
      <View style={styles.section}>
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
        <ToolGroupsBlock tools={subgroup.tools} resources={subgroupResources} contextItems={subgroupItems} contextLevel="subgroup" title="Tools for work in this specialisation" commonLabel="Used across this specialisation" distinctiveLabel="Useful for particular work" explanation="These named tools are connected to reviewed work in this specialisation. Open one for its purpose, route, relationships and limits; the list is not a requirement to learn every tool." learningFocus targetStudentId={targetStudentId} learningRoute={{ programmeId: guidanceContext.programmeId, domainId: domain?.id, areaId: subgroup.id }} areaName={subgroup.name} />
        <View style={[styles.detail, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}><SectionLabel>Credentials and professional routes</SectionLabel><CertPlacementList subgroup={subgroup.certifications} contextItems={subgroupItems} resources={subgroupResources} contextLevel="subgroup" learningFocus targetStudentId={targetStudentId} emptyMessage="No reviewed specialisation-level credential is recorded here. A credential may apply only to a specific job." /></View>
      </View>
      <View style={styles.section}>
        <View style={styles.badgeRow}><Feather name="users" size={18} color={colors.accentRole.action} /><SectionLabel>Jobs inside this specialisation</SectionLabel></View>
        <Text style={[styles.copy, { color: colors.textRole.secondary }]}>Jobs are shown here only when the reviewed evidence connects their work to this specialisation. A conditional route applies only in the stated work context; it is not a promise of employment or a qualification decision.</Text>
          {roles.length ? <View style={styles.roleGrid}>{roles.map((role) => {
            const areaOption = role as AreaRoleOption;
            const route = role.areaRoutes?.find((candidate) => candidate.areaId === subgroup.id)
              ?? (areaOption.areaRouteStatus ? {
                status: areaOption.areaRouteStatus,
                rationale: areaOption.areaRouteReason,
                condition: areaOption.areaRouteCondition,
                positiveTaskEvidence: areaOption.areaTaskEvidence,
                sourceReferences: areaOption.areaRouteSources,
              } : undefined);
            return <TouchableOpacity key={role.key} accessibilityRole="button" onPress={() => exploreNav.role(router, role.key, { ...guidanceContext, areaId: subgroup.id })} style={[styles.role, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
              <Feather name="user" size={20} color={colors.accentRole.action} />
              <View style={{ flex: 1, gap: Spacing.xs }}>
                <Text style={[styles.roleTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>{formatCareerLabel(role.name)}</Text>
                {route?.status ? <Text style={[styles.tierLabel, { color: colors.textRole.muted }]}>{route.status === "reviewed_conditional" ? "Connected in a specific work context" : "Connected to this specialisation"}</Text> : null}
                <Text style={[styles.copy, { color: colors.textRole.secondary }]}>{studentSummary({ shortIntro: role.studentOrientation?.shortIntro, whatPeopleDo: role.studentOrientation?.whatPeopleDo, whatItStudies: role.studentOrientation?.whatItStudies, description: role.description, fallback: "A plain-language explanation of this job is not available yet." })}</Text>
                {route?.condition ? <View style={styles.routeNote}><Text style={[styles.tierLabel, { color: colors.textRole.primary }]}>When this route applies</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{route.condition}</Text></View> : null}
                {route?.positiveTaskEvidence ? <View style={styles.routeNote}><Text style={[styles.tierLabel, { color: colors.textRole.primary }]}>Why this job connects to the specialisation</Text><Text style={[styles.copy, { color: colors.textRole.secondary }]}>{studentFacingCopy(route.positiveTaskEvidence)}</Text></View> : null}
                {role.areaRoutes?.filter((candidate) => candidate.areaId !== subgroup.id && ["reviewed_supported", "reviewed_conditional"].includes(candidate.status ?? "") && candidate.areaName).length ? <Text style={[styles.copy, { color: colors.textRole.muted }]}>Also connected to: {role.areaRoutes.filter((candidate) => candidate.areaId !== subgroup.id && ["reviewed_supported", "reviewed_conditional"].includes(candidate.status ?? "") && candidate.areaName).map((candidate) => candidate.areaName).join(", ")}</Text> : null}
                <Text style={[styles.moreText, { color: colors.accentRole.action }]}>Explore job →</Text>
              </View>
            </TouchableOpacity>;
          })}</View> : <Text accessibilityLabel={`Job routes not returned for ${subgroup.name}`} style={[styles.copy, { color: colors.textRole.muted }]}>No reviewed job routes were returned for this specialisation. This response may be incomplete; it does not mean that no jobs fit.</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.md, paddingBottom: Spacing.xxl },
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
