/**
 * Pathways: find a role through its domain and area, then open its page.
 *
 * Everything listed here comes from the career API: domains, their areas and
 * roles, and published pathway rows. Skills, credentials and sources stay on
 * the role page, which already applies the review rules. When there is nothing
 * to show the page says so; it never fills gaps with template text.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Feather } from "@expo/vector-icons";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";
import { DetailScaffold } from "@/components/careerIntelligence/DetailScaffold";
import { DataStateView } from "@/components/careerIntelligence/DataStateView";
import { a11yToggle } from "@/components/onboarding/a11y";
import { careerData, type DomainClusterGroup } from "@/lib/careerData";
import { rolesForPathwaySelection } from "@/lib/areaRoleOptions";
import { useExploreNav } from "@/lib/exploreNav";
import {
  BRIDGE_LAYER_ORDER,
  pending,
  type BridgeLayer,
  type BridgePlan,
  type DataState,
  type DomainV2,
  type ElitePathway,
  type ElitePathwaySummary,
} from "@/types/career";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, type ColorPalette } from "@/theme";

export type PathwayRequirementFocus = "qualification" | "credentials" | "research" | "elite";

export interface PathwaysHubScreenProps {
  /** Opens one published pathway instead of the role finder. */
  pathwayId?: string;
  /** The topic of a direct link such as /pathways/phd. */
  requirementFocus?: PathwayRequirementFocus;
}

const FOCUS_COPY: Record<PathwayRequirementFocus, { title: string; note: string }> = {
  qualification: {
    title: "Qualification upgrades",
    note: "We do not have checked upgrade routes to show yet. You can still choose a job and see what is recorded for it.",
  },
  credentials: {
    title: "Credentials",
    note: "We do not have a separate list of credentials to show yet. Choose a job: any reviewed credentials for it are on its page.",
  },
  research: {
    title: "PhD and research routes",
    note: "We do not have checked PhD or research routes to show yet. You can still choose a job and see what is recorded for it.",
  },
  elite: { title: "Published pathways", note: "" },
};

export function PathwaysHubScreen({ pathwayId, requirementFocus }: PathwaysHubScreenProps) {
  return pathwayId
    ? <PublishedPathway key={pathwayId} pathwayId={pathwayId} />
    : <RoleFinder focus={requirementFocus} />;
}

function RoleFinder({ focus }: { focus?: PathwayRequirementFocus }) {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [domains, setDomains] = useState<DataState<DomainClusterGroup[]>>(() => pending());
  const [published, setPublished] = useState<DataState<ElitePathwaySummary[]>>(() => pending());
  const [chosen, setChosen] = useState<{ id: string; name: string } | null>(null);
  const [domainState, setDomainState] = useState<DataState<DomainV2>>(() => pending());
  const [areaId, setAreaId] = useState<string | null>(null);
  /** Only the latest request may fill the page. */
  const domainRequest = useRef(0);
  const publishedRequest = useRef(0);

  const loadDomains = useCallback(() => {
    setDomains(pending());
    void careerData.getDomainClusters().then(setDomains);
  }, []);

  const loadPublished = useCallback(() => {
    const request = ++publishedRequest.current;
    setPublished(pending());
    void careerData.getElitePathways().then((next) => {
      if (request === publishedRequest.current) setPublished(next);
    });
  }, []);

  useEffect(() => {
    loadDomains();
    loadPublished();
  }, [loadDomains, loadPublished]);

  const chooseDomain = (domain: { id: string; name: string }) => {
    const request = ++domainRequest.current;
    setChosen({ id: domain.id, name: domain.name });
    setAreaId(null);
    setDomainState(pending());
    void careerData.getDomainV2ForStudent(domain.id).then((next) => {
      if (request === domainRequest.current) setDomainState(next);
    });
  };

  const changeDomain = () => {
    domainRequest.current += 1;
    setChosen(null);
    setAreaId(null);
  };

  const copy = focus ? FOCUS_COPY[focus] : null;
  const rows = (published.status === "real" && published.data) || [];

  return (
    <DetailScaffold eyebrow="PATHWAYS" title={copy?.title ?? "Find a job"} state={{ status: "real", data: true }}>
      {() => (
        <View style={styles.body}>
          {copy?.note ? <Copy colors={colors}>{copy.note}</Copy> : null}

          {rows.length ? (
            <View style={styles.section}>
              {focus === "elite" ? null : <Heading colors={colors}>Published pathways</Heading>}
              {rows.map((path) => (
                <RowButton
                  key={path.id}
                  title={path.name}
                  detail={path.cluster}
                  onPress={() => exploreNav.elitePathway(router, path.id)}
                  colors={colors}
                />
              ))}
            </View>
          ) : focus === "elite" ? (
            published.status === "pending" ? (
              <ActivityIndicator accessibilityLabel="Loading published pathways" color={colors.accentRole.action} />
            ) : published.status === "error" ? (
              <LoadFailed state={published} onRetry={loadPublished} />
            ) : (
              <Copy colors={colors}>There are no published pathways to show right now. You can still choose a job and see what is recorded for it.</Copy>
            )
          ) : null}

          <View style={styles.section}>
            <Heading colors={colors}>{chosen ? chosen.name : "Choose a field"}</Heading>
            {chosen ? (
              <>
                <TextLink label="Choose another field" onPress={changeDomain} colors={colors} />
                <DataStateView state={domainState} spinnerOnPending onRetry={() => chooseDomain(chosen)}>
                  {(domain) => (
                    <DomainRoles
                      domain={domain}
                      areaId={areaId}
                      onArea={setAreaId}
                      onRole={(key) => exploreNav.role(router, key, areaId && domain.id === "D078" ? { areaId } : undefined)}
                      colors={colors}
                    />
                  )}
                </DataStateView>
              </>
            ) : (
              <DataStateView
                state={domains}
                spinnerOnPending
                empty={(groups) => !groups.some((group) => group.domains.length)}
                emptyTitle="No fields to show"
                emptyBody="Please try again later."
                onRetry={loadDomains}
              >
                {(groups) => groups.map((group) => (
                  <View key={group.cluster} style={styles.group}>
                    <Text style={[styles.groupTitle, { color: colors.textRole.secondary }, CompassFonts.bodySemibold]}>{group.cluster}</Text>
                    <View style={styles.chips}>
                      {group.domains.map((domain) => (
                        <Chip key={domain.id} label={domain.name} onPress={() => chooseDomain(domain)} colors={colors} />
                      ))}
                    </View>
                  </View>
                ))}
              </DataStateView>
            )}
          </View>

          <View style={styles.section}>
            <Heading colors={colors}>Other places to look</Heading>
            <TextLink label="See fields your skills could carry into" onPress={() => exploreNav.careerChange(router)} colors={colors} />
            <TextLink label="See build ideas" onPress={() => exploreNav.entrepreneurship(router)} colors={colors} />
          </View>
        </View>
      )}
    </DetailScaffold>
  );
}

function DomainRoles({ domain, areaId, onArea, onRole, colors }: {
  domain: DomainV2;
  areaId: string | null;
  onArea: (id: string | null) => void;
  onRole: (key: string) => void;
  colors: ColorPalette;
}) {
  const roles = rolesForPathwaySelection(domain, areaId);
  // D078 roles are only reviewed per area, so an area has to be chosen first.
  const needsArea = domain.id === "D078" && !areaId;
  return (
    <View style={styles.section}>
      {domain.subgroups.length ? (
        <>
          <Heading colors={colors}>Choose a specialisation</Heading>
          <View style={styles.chips}>
            {domain.id === "D078" ? null : <Chip label="All specialisations" active={!areaId} onPress={() => onArea(null)} colors={colors} />}
            {domain.subgroups.map((area) => (
              <Chip key={area.id} label={area.name} active={area.id === areaId} onPress={() => onArea(area.id)} colors={colors} />
            ))}
          </View>
        </>
      ) : null}
      <Heading colors={colors}>Choose a job</Heading>
      {roles.length ? (
        roles.map((role) => <RowButton key={role.key} title={role.name} onPress={() => onRole(role.key)} colors={colors} />)
      ) : (
        <Copy colors={colors}>
          {needsArea ? "Choose a specialisation above to see its jobs." : areaId ? "No jobs are recorded for this specialisation yet." : "No jobs are recorded for this field yet."}
        </Copy>
      )}
    </View>
  );
}

function PublishedPathway({ pathwayId }: { pathwayId: string }) {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const [state, setState] = useState<DataState<ElitePathway>>(() => pending());
  /** Null when the pathway names no bridge plan. */
  const [bridgeState, setBridgeState] = useState<DataState<BridgePlan> | null>(null);
  /** Only the latest request may fill the page. */
  const latest = useRef(0);

  const loadBridge = useCallback(async (planId: string) => {
    const id = ++latest.current;
    setBridgeState(pending());
    const plan = await careerData.getBridgePlan(planId);
    if (id === latest.current) setBridgeState(plan);
  }, []);

  const load = useCallback(async () => {
    const id = ++latest.current;
    setState(pending());
    setBridgeState(null);
    const next = await careerData.getElitePathway(pathwayId);
    if (id !== latest.current) return;
    setState(next);
    if (next.data?.bridgePlanId) void loadBridge(next.data.bridgePlanId);
  }, [loadBridge, pathwayId]);

  useEffect(() => {
    void load();
    return () => { latest.current += 1; };
  }, [load]);

  const pathway = state.data;
  const bridge = bridgeState?.data;
  // Until the steps have arrived, nobody knows whether more is recorded.
  const bridgeSettled = !bridgeState || (bridgeState.status !== "pending" && bridgeState.status !== "error");
  const layers = BRIDGE_LAYER_ORDER
    .map(({ key }) => bridge?.layers.find((layer) => layer.key === key))
    .filter((layer): layer is BridgeLayer => Boolean(layer && (layer.body || layer.items?.length)));

  return (
    <DetailScaffold eyebrow="PATHWAYS" title={pathway?.name ?? "Pathway"} state={{ status: "real", data: true }}>
      {() => state.status === "pending" ? (
        <ActivityIndicator accessibilityLabel="Loading pathway" color={colors.accentRole.action} />
      ) : state.status === "error" ? (
        <View style={styles.body}>
          <LoadFailed state={state} onRetry={() => { void load(); }} />
          <TextLink label="Find a job" onPress={() => exploreNav.pathways(router)} colors={colors} />
        </View>
      ) : (
        <View style={styles.body}>
          {pathway?.cluster ? <Copy colors={colors}>{pathway.cluster}</Copy> : null}
          {pathway?.description ? <Copy colors={colors}>{pathway.description}</Copy> : null}
          {pathway ? null : <Copy colors={colors}>We could not find this pathway. It may not be published yet.</Copy>}
          {pathway && !pathway.description && bridgeSettled && !layers.length ? <Copy colors={colors}>No more details are recorded for this pathway yet.</Copy> : null}
          {bridgeState?.status === "pending" ? <ActivityIndicator accessibilityLabel="Loading pathway steps" color={colors.accentRole.action} /> : null}
          {bridgeState?.status === "error" && pathway?.bridgePlanId ? (
            <LoadFailed state={bridgeState} onRetry={() => { void loadBridge(pathway.bridgePlanId!); }} />
          ) : null}
          {layers.map((layer) => (
            <View key={layer.key} style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
              <Heading colors={colors}>{layer.title}</Heading>
              {layer.body ? <Copy colors={colors}>{layer.body}</Copy> : null}
              {layer.items?.map((item) => <Copy key={item} colors={colors}>- {item}</Copy>)}
            </View>
          ))}
          <TextLink label="Find a job" onPress={() => exploreNav.pathways(router)} colors={colors} />
        </View>
      )}
    </DetailScaffold>
  );
}

/** A read that failed: what could not be loaded, and Try again. */
function LoadFailed({ state, onRetry }: { state: DataState<unknown>; onRetry: () => void }) {
  return (
    <View accessibilityLiveRegion="polite">
      <DataStateView state={state} onRetry={onRetry}>{() => null}</DataStateView>
    </View>
  );
}

function Heading({ colors, children }: { colors: ColorPalette; children: React.ReactNode }) {
  return <Text accessibilityRole="header" style={[styles.heading, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{children}</Text>;
}

function Copy({ colors, children }: { colors: ColorPalette; children: React.ReactNode }) {
  return <Text style={[styles.copy, { color: colors.textRole.secondary }, CompassFonts.body]}>{children}</Text>;
}

/** Without `active` this is a plain button; with it, a pressed or unpressed choice. */
function Chip({ label, active, onPress, colors }: { label: string; active?: boolean; onPress: () => void; colors: ColorPalette }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      {...(active === undefined ? null : a11yToggle(active))}
      onPress={onPress}
      style={[styles.chip, {
        backgroundColor: active ? colors.accentRole.action : colors.surface.raised,
        borderColor: active ? colors.accentRole.action : colors.borderRole.subtle,
      }]}
    >
      <Text style={[styles.linkText, { color: active ? colors.textRole.inverse : colors.textRole.primary }, CompassFonts.bodySemibold]}>{label}</Text>
    </TouchableOpacity>
  );
}

function RowButton({ title, detail, onPress, colors }: { title: string; detail?: string; onPress: () => void; colors: ColorPalette }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={[styles.row, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.linkText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{title}</Text>
        {detail ? <Copy colors={colors}>{detail}</Copy> : null}
      </View>
      <Feather name="chevron-right" size={18} color={colors.textRole.muted} />
    </TouchableOpacity>
  );
}

function TextLink({ label, onPress, colors }: { label: string; onPress: () => void; colors: ColorPalette }) {
  return (
    <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.link}>
      <Text style={[styles.linkText, { color: colors.accentRole.action }, CompassFonts.bodySemibold]}>{label}</Text>
      <Feather name="arrow-right" size={15} color={colors.accentRole.action} />
    </TouchableOpacity>
  );
}

export default PathwaysHubScreen;

const styles = StyleSheet.create({
  body: { gap: Spacing.lg },
  section: { gap: Spacing.sm },
  heading: { fontSize: FontSize.lg, lineHeight: FontSize.lg * 1.3 },
  copy: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, maxWidth: 820 },
  group: { gap: Spacing.xs, marginTop: Spacing.sm },
  groupTitle: { fontSize: FontSize.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 44,
    justifyContent: "center",
  },
  card: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.xs, maxWidth: 820 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    minHeight: 52,
    maxWidth: 820,
  },
  rowText: { flex: 1, gap: 2 },
  link: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Spacing.xs, minHeight: 44 },
  linkText: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 },
});
