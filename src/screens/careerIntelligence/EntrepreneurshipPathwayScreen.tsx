/**
 * Build: reviewed project, service and venture ideas for one domain.
 *
 * Everything listed here comes from GET /api/entrepreneurship/opportunity-map.
 * When there are no rows the screen says so and points to pages that do have
 * content; when the request fails it offers a retry. It never shows samples.
 */
import React from "react";
import { Feather } from "@expo/vector-icons";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { careerData } from "@/lib/careerData";
import { entrepreneurshipData } from "@/lib/entrepreneurshipData";
import { ADMIN_EXPLORE_BASE, useExploreNav } from "@/lib/exploreNav";
import { pending, type DataState } from "@/types/career";
import type {
  EntrepreneurshipEvidence,
  EntrepreneurshipOpportunityMap,
  EntrepreneurshipRole,
  OpportunityLens,
  VentureMode,
} from "@/types/entrepreneurship";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  FontWeight,
  CompassFonts,
  webContainer,
  type ColorPalette,
} from "@/theme";
import CareerDisclaimer from "@/components/careerIntelligence/CareerDisclaimer";
import { DataStateView } from "@/components/careerIntelligence/DataStateView";
import { a11yState, a11yToggle } from "@/components/onboarding/a11y";

const VENTURE_MODE_LABEL: Record<VentureMode, string> = {
  micro: "Working for yourself",
  service: "Offering a service",
  creator: "Making a product or content",
  scalable: "Growing a larger venture",
  research: "Research-led product",
  trade: "Skilled trade business",
};

const LENS_LABEL: Record<OpportunityLens, string> = {
  replicate: "Do what already works",
  adapt: "Adapt to a local need",
  digitize: "Use technology",
  productize: "Turn it into a product",
  distribute: "Reach more people",
  regulated: "Regulated work",
};

/** The API sends this sentence when a context field is empty. */
const NO_CONTEXT = "Not yet evidenced.";

const BUILD_ROUTE = "/(tabs)/build";

export interface EntrepreneurshipPathwayScreenProps {
  /** Render as the Build component inside the shared Pathways product. */
  embedded?: boolean;
  /** Context passed from a selected programme/domain before entering Build. */
  initialProgrammeName?: string;
  initialDomainId?: string;
}

function firstParam(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value) || undefined;
}

export function EntrepreneurshipPathwayScreen({ embedded = false, initialProgrammeName, initialDomainId }: EntrepreneurshipPathwayScreenProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const isAdmin = exploreNav.base === ADMIN_EXPLORE_BASE;
  // The web shell mounts this screen without props, so the route's own
  // parameters are the fallback for the domain chosen on Build.
  const params = useLocalSearchParams<{ domain_id?: string; programme_name?: string }>();
  const domainId = initialDomainId ?? firstParam(params.domain_id);
  const programmeName = initialProgrammeName ?? firstParam(params.programme_name);

  const [state, setState] = React.useState<DataState<EntrepreneurshipOpportunityMap>>(() => pending());
  const [attempt, setAttempt] = React.useState(0);
  const [catalogueName, setCatalogueName] = React.useState<{ id: string; name: string } | null>(null);
  const [allDomains, setAllDomains] = React.useState(false);
  const [ventureModes, setVentureModes] = React.useState<VentureMode[]>([]);
  const [lenses, setLenses] = React.useState<OpportunityLens[]>([]);

  const clearFilters = React.useCallback(() => {
    setVentureModes([]);
    setLenses([]);
  }, []);

  React.useEffect(() => {
    let active = true;
    setState(pending());
    setAllDomains(false);
    clearFilters();
    void entrepreneurshipData.getOpportunityMap({ domainId, programmeName }).then((next) => {
      if (active) setState(next);
    });
    return () => {
      active = false;
    };
  }, [domainId, programmeName, attempt, clearFilters]);

  React.useEffect(() => {
    if (!domainId) return;
    let active = true;
    void careerData.getDomainClusters().then((clusters) => {
      const match = clusters.data?.flatMap((group) => group.domains).find((domain) => domain.id === domainId);
      if (active && match) setCatalogueName({ id: domainId, name: match.name });
    });
    return () => {
      active = false;
    };
  }, [domainId]);

  const map = state.data;
  const domainName = domainId
    ? (catalogueName?.id === domainId ? catalogueName.name : undefined)
      ?? map?.domains.find((domain) => domain.id === domainId)?.name
    : undefined;

  const rows = map?.roles ?? [];
  const domainRows = domainId
    ? entrepreneurshipData.filterRoles(rows, { domainId, ventureModes: [], lenses: [] })
    : rows;
  const inScope = allDomains ? rows : domainRows;
  const options = entrepreneurshipData.filterOptions(inScope);
  const visible = entrepreneurshipData.filterRoles(inScope, { domainId: null, ventureModes, lenses });
  /** The page is about the chosen domain, not the all-domains list. */
  const oneDomain = Boolean(domainId) && !allDomains;
  const hasOtherDomains = rows.length > domainRows.length;

  const changeScope = (next: boolean) => {
    setAllDomains(next);
    clearFilters();
  };

  const goToBuild = () => {
    if (isAdmin) exploreNav.domains(router);
    else router.push(BUILD_ROUTE as never);
  };

  const content = (
    <>
      {embedded ? (
        <TextLink label="Choose another domain" onPress={goToBuild} colors={colors} />
      ) : (
        <TouchableOpacity
          style={[styles.backButton, { borderColor: colors.borderRole.subtle }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace((isAdmin ? `${exploreNav.base}/domains` : BUILD_ROUTE) as never);
          }}
        >
          <Text style={[styles.backText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>Back</Text>
        </TouchableOpacity>
      )}

      <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodySemibold]}>BUILD</Text>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}
      >
        {oneDomain && domainName ? `Build in ${domainName}` : "Build ideas"}
      </Text>
      <Text style={[styles.lead, { color: colors.textRole.secondary }, CompassFonts.body]}>
        Project, service and venture ideas linked to {oneDomain ? "this domain" : "different domains"}. They are starting points to explore, not a promise of work or income.
      </Text>

      {state.status === "pending" ? (
        <ActivityIndicator accessibilityLabel="Loading build ideas" color={colors.accentRole.action} />
      ) : state.status === "error" ? (
        <DataStateView state={state} onRetry={() => setAttempt((value) => value + 1)}>
          {() => null}
        </DataStateView>
      ) : (
        <>
          {domainId && hasOtherDomains && (allDomains || domainRows.length > 0) ? (
            <View style={styles.toolbar}>
              <Chip label={domainName ?? "This domain"} active={!allDomains} onPress={() => changeScope(false)} colors={colors} />
              <Chip label="All domains" active={allDomains} onPress={() => changeScope(true)} colors={colors} />
            </View>
          ) : null}

          {inScope.length ? (
            <>
              <FilterGroup
                title="Way of working"
                options={options.ventureModes}
                labels={VENTURE_MODE_LABEL}
                selected={ventureModes}
                onChange={setVentureModes}
                colors={colors}
              />
              <FilterGroup
                title="Kind of idea"
                options={options.lenses}
                labels={LENS_LABEL}
                selected={lenses}
                onChange={setLenses}
                colors={colors}
              />
              {visible.length ? (
                <View style={styles.roleGrid}>
                  {visible.map((role) => <IdeaCard key={role.id} role={role} colors={colors} />)}
                </View>
              ) : (
                <View style={[styles.notice, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
                  <Text style={[styles.bodyText, { color: colors.textRole.secondary }, CompassFonts.body]}>
                    No ideas match these filters.
                  </Text>
                  <TextLink label="Clear filters" onPress={clearFilters} colors={colors} />
                </View>
              )}
            </>
          ) : (
            <View style={[styles.notice, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
              <Text accessibilityRole="header" style={[styles.noticeTitle, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
                {domainName ? `No build ideas to show for ${domainName} right now` : "No build ideas to show right now"}
              </Text>
              <Text style={[styles.bodyText, { color: colors.textRole.secondary }, CompassFonts.body]}>
                We only list ideas that have been reviewed. {domainId
                  ? "You can still look at the work, skills and roles in this domain."
                  : "You can still look at the work, skills and roles in each domain."}
              </Text>
              {domainId ? (
                <TextLink
                  label={`Open ${domainName ?? "this domain"}`}
                  onPress={() => exploreNav.domain(router, domainId)}
                  colors={colors}
                />
              ) : (
                <TextLink label="Browse domains" onPress={() => exploreNav.domains(router)} colors={colors} />
              )}
              {isAdmin ? null : (
                <TextLink label="Open the Skills Matcher" onPress={() => exploreNav.skillsMatcher(router)} colors={colors} />
              )}
              {hasOtherDomains ? (
                <TextLink label="See ideas from other domains" onPress={() => changeScope(true)} colors={colors} />
              ) : null}
            </View>
          )}
        </>
      )}
      {!embedded ? <CareerDisclaimer variant="footer" /> : null}
    </>
  );

  if (embedded) {
    return <View style={[styles.embedded, { backgroundColor: colors.surface.base }]}>{content}</View>;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[styles.scroll, webContainer as object]}
      showsVerticalScrollIndicator={false}
    >
      {content}
    </ScrollView>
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

function Chip({ label, active, onPress, colors }: { label: string; active: boolean; onPress: () => void; colors: ColorPalette }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      {...a11yToggle(active)}
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? colors.accentRole.action : colors.surface.raised,
          borderColor: active ? colors.accentRole.action : colors.borderRole.subtle,
        },
      ]}
    >
      <Text style={[styles.chipText, { color: active ? colors.textRole.inverse : colors.textRole.primary }, CompassFonts.bodyBold]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FilterGroup<T extends string>({
  title,
  options,
  labels,
  selected,
  onChange,
  colors,
}: {
  title: string;
  options: T[];
  labels: Record<T, string>;
  selected: T[];
  onChange: (next: T[]) => void;
  colors: ColorPalette;
}) {
  if (!options.length) return null;
  return (
    <View style={styles.filterGroup}>
      <Text style={[styles.smallLabel, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>{title}</Text>
      <View style={styles.toolbar}>
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <Chip
              key={option}
              label={labels[option] ?? option}
              active={active}
              onPress={() => onChange(active ? selected.filter((item) => item !== option) : [...selected, option])}
              colors={colors}
            />
          );
        })}
      </View>
    </View>
  );
}

/** One status line, so an idea can never read as both documented and unsupported. */
function statusLine(role: EntrepreneurshipRole): string {
  const status: Record<EntrepreneurshipEvidence["status"], string> = {
    verified: "Source checked",
    inferred: "Based on related sources",
    not_yet_evidenced: "No source recorded yet",
  };
  const text = status[role.evidence.status] ?? status.not_yet_evidenced;
  return role.roleType === "emerging" ? `Emerging idea · ${text}` : text;
}

function IdeaCard({ role, colors }: { role: EntrepreneurshipRole; colors: ColorPalette }) {
  const [open, setOpen] = React.useState(false);
  const contexts = [
    { title: "In Nigeria", body: role.nigeriaContext },
    { title: "In other countries", body: role.globalContext },
  ].filter((item) => item.body && item.body !== NO_CONTEXT);
  const lists = [
    { title: "Ways of working", items: role.ventureModes.map((mode) => VENTURE_MODE_LABEL[mode] ?? mode) },
    { title: "Skills involved", items: role.capabilityLayers },
    { title: "People you may need to work with", items: role.partnerRequirements },
    { title: "Rules and registration", items: role.regulationNotes },
    { title: "Market signals", items: role.marketSignals.map((signal) => signal.label) },
    { title: "Sources", items: role.evidence.sources },
  ].filter((list) => list.items.length);
  const hasDetails = lists.length + contexts.length > 0;

  return (
    <View style={[styles.roleCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <Text style={[styles.smallLabel, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>{statusLine(role)}</Text>
      <Text accessibilityRole="header" style={[styles.roleTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>{role.title}</Text>
      {role.summary ? <Text style={[styles.bodyText, { color: colors.textRole.secondary }, CompassFonts.body]}>{role.summary}</Text> : null}
      {open ? (
        <>
          {lists.map((list) => (
            <View key={list.title} style={styles.detailList}>
              <Text style={[styles.smallLabel, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{list.title}</Text>
              {list.items.map((item) => (
                <Text key={item} style={[styles.bodyText, { color: colors.textRole.secondary }, CompassFonts.body]}>- {item}</Text>
              ))}
            </View>
          ))}
          {contexts.map((item) => (
            <View key={item.title} style={styles.detailList}>
              <Text style={[styles.smallLabel, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>{item.title}</Text>
              <Text style={[styles.bodyText, { color: colors.textRole.secondary }, CompassFonts.body]}>{item.body}</Text>
            </View>
          ))}
        </>
      ) : null}
      {hasDetails ? (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${open ? "Hide" : "Show"} details for ${role.title}`}
          {...a11yState({ expanded: open })}
          onPress={() => setOpen((value) => !value)}
          style={styles.link}
        >
          <Text style={[styles.linkText, { color: colors.accentRole.action }, CompassFonts.bodySemibold]}>{open ? "Hide details" : "Show details"}</Text>
          <Feather name={open ? "chevron-up" : "chevron-down"} size={15} color={colors.accentRole.action} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export default EntrepreneurshipPathwayScreen;

const styles = StyleSheet.create({
  embedded: { gap: Spacing.md },
  scroll: {
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  backButton: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 44,
    justifyContent: "center",
  },
  backText: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  eyebrow: {
    fontSize: FontSize.sm,
    fontWeight: FontWeight.heavy,
    letterSpacing: 1.5,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    fontWeight: FontWeight.black,
    lineHeight: FontSize.display * 1.12,
  },
  lead: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
    maxWidth: 820,
  },
  toolbar: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  filterGroup: { gap: Spacing.xs },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: 44,
    justifyContent: "center",
  },
  chipText: { fontSize: FontSize.md },
  smallLabel: { fontSize: FontSize.sm },
  notice: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.xs,
    maxWidth: 820,
  },
  noticeTitle: { fontSize: FontSize.lg, lineHeight: FontSize.lg * 1.3 },
  bodyText: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  link: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: 44,
  },
  linkText: { fontSize: FontSize.md },
  roleGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  roleCard: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
    minWidth: 270,
    maxWidth: 820,
    flex: 1,
  },
  roleTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  detailList: { gap: Spacing.xs },
});
