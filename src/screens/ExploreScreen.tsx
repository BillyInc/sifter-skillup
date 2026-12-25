/**
 * ExploreScreen — the core entry point (and the guest landing).
 *
 * Editorial front page with:
 *  1. Scoped disambiguation search across the public career catalogue
 *  2. Hero cluster carousel (8 signature clusters with signature colours)
 *  3. Browse clusters / pathways / admission intelligence / elite pathways
 *  4. Typed search results grouped by domain → role → programme
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Platform,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  type TierType,
  hScroll,
} from "@/theme";
import {
  DataStateView,
  LockedPill,
  TierBadgeView,
  ExploreGuide,
  FilterChip,
  ListRow,
  SearchResultsGroup,
  SectionLabel,
} from "@/components/careerIntelligence";
import { SifterButton, SifterCard, PressableCard } from "@/components/ui";
import { careerData } from "@/lib/careerData";
import { announceGlobalSearch } from "@/lib/globalSearchEvent";
import { useExploreNav, type ExploreNav } from "@/lib/exploreNav";
import { locked, type DataState, type CareerSearchResult, type SearchResult } from "@/types/career";
import { useAuth } from "@/hooks/useAuth";
import { TOUCH_TARGET_MIN, controlMinHeight } from "@/theme/touchTarget";
import { useResponsive } from "@/hooks/useResponsive";
import { StaggerReveal } from "@/components/animations/StaggerReveal";
import { SaveButton } from "@/components/careerIntelligence/SaveButton";
import { SkillDiscoveryPanel } from "@/components/careerIntelligence/SkillDiscoveryPanel";
import { CareerDisclaimer } from "@/components/careerIntelligence/CareerDisclaimer";
import { getStartingPoint, wasProfessional } from "@/lib/startingPoint";
import { browseByTypeLabels, openBrowseByType, openExploreEntry, openUndergraduateProgrammes, savedProgrammeId } from "@/lib/exploreEntry";
import { undergraduateProgramme } from "@/lib/homeStage";
import { PROFESSIONAL_EXPLORE_ENTRY } from "@/lib/typeSurfaces";
import { graduateUniversityRow, hidesUniversities } from "@/lib/searchResults";
import { BeforeYouChoosePanel } from "@/components/careerIntelligence/BeforeYouChoosePanel";
import { exploreJsStage, resolveJsStage } from "@/lib/beforeYouChoose";
import { featureFlags } from "@/lib/featureFlags";
import { exactResultsFirst } from "@/lib/exactMatchFirst";
import { useClearSearchField, useSearchLauncher } from "@/components/shell/searchLauncher";
import { parseExploreQuery, searchScopeForExplore } from "@/lib/exploreQuery";
import { browseStateKey, readBrowseState, writeBrowseState } from "@/lib/browseSessionState";
import { useBrowseScroll } from "@/hooks/useBrowseScroll";
import type { StartingPointProfile } from "@/types/onboarding";

// ─── Cluster hero data ───────────────────────────────────────────
// The 8 signature clusters from BUILD_PLAN.md with their defined
// colours and Feather icon mappings. `cluster` is the catalogue's own name for
// the field, so the card opens the DomainExplorerScreen on that field.
export const CLUSTER_HEROES: {
  id: string;
  name: string;
  description: string;
  color: string;
  icon: keyof typeof Feather.glyphMap;
  cluster: string;
}[] = [
  { id: "ict", name: "Technology", description: "Digital fields, systems and data", color: "#3B3AC4", icon: "code", cluster: "Information & Communication Technology" },
  { id: "health", name: "Health", description: "People, health and wellbeing", color: "#0E9F6E", icon: "heart", cluster: "Health & Biomedical" },
  { id: "eng", name: "Engineering", description: "Design, infrastructure and making", color: "#D97706", icon: "tool", cluster: "Engineering & Built Environment" },
  { id: "finance", name: "Finance", description: "Money, markets and organisations", color: "#0D9488", icon: "trending-up", cluster: "Financial Services" },
  { id: "legal", name: "Legal", description: "Rules, justice and public systems", color: "#111111", icon: "shield", cluster: "Legal & Compliance" },
  { id: "agri", name: "Agriculture", description: "Agricultural science and food science", color: "#F5A65B", icon: "sun", cluster: "Agriculture & Food Systems" },
  { id: "edu", name: "Education", description: "Learning, teaching and development", color: "#2563EB", icon: "book-open", cluster: "Education & Research" },
  { id: "creative", name: "Creative", description: "Media, design and expression", color: "#F5A65B", icon: "star", cluster: "Creative & Media" },
];

const MIN_QUERY = 2;
const TIERS: readonly TierType[] = ["entry", "mid", "senior"];
type ResultFilter = "all" | "programmes" | "universities" | "domains" | "subgroups" | "roles" | "skills" | "tools" | "certifications" | "opportunities";
const EXPLORE_FILTER_VALUES: readonly ResultFilter[] = ["all", "programmes", "universities", "domains", "subgroups", "roles", "skills", "tools", "certifications", "opportunities"];
const asTier = (t?: string): TierType | undefined =>
  t && (TIERS as readonly string[]).includes(t) ? (t as TierType) : undefined;

const isEmptyResult = (r: CareerSearchResult): boolean =>
  r.domains.length === 0 &&
  r.roles.length === 0 &&
  r.programmes.length === 0 &&
  (r.universities?.length ?? 0) === 0 &&
  (r.subgroups?.length ?? 0) === 0 &&
  (r.skills?.length ?? 0) === 0 &&
  (r.tools?.length ?? 0) === 0 &&
  (r.certifications?.length ?? 0) === 0 &&
  (r.opportunities?.length ?? 0) === 0;

export interface ExploreScreenProps {
  /**
   * Seeds the search box. Used by the admin dashboard's search entry point so
   * a hand-off arrives on results rather than on an empty landing.
   */
  initialQuery?: string;
  /**
   * Rendered between the header and the search box. The admin stack passes an
   * audience-specific explainer here; the student stack passes nothing.
   */
  intro?: React.ReactNode;
  /** Overrides the student-facing headline for other audiences. */
  heading?: string;
  /** Uses an audience-specific admin landing instead of student entry cards. */
  adminAudience?: "school" | "university";
  /** Exact organisation type for the skill-discovery lens. */
  adminType?: string | null;
}

export default function ExploreScreen({
  initialQuery = "",
  intro,
  heading,
  adminAudience,
  adminType,
}: ExploreScreenProps = {}) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const routeQuery = parseExploreQuery(params);
  const exploreNav = useExploreNav();
  const responsive = useResponsive();
  const openSearch = useSearchLauncher();
  const clearSearchField = useClearSearchField();
  const launchSearch = (term?: string, scope?: import("@/types/career").SearchScope) => {
    announceGlobalSearch(term);
    openSearch(term, scope);
  };
  const isGuest = !user || user.auth_provider === "guest";
  const hasSession = Boolean(user);
  const [searchUserType, setSearchUserType] = useState<string | null>(null);
  const [searchSchoolId, setSearchSchoolId] = useState<string | null>(null);
  const [startingPoint, setStartingPoint] = useState<StartingPointProfile | null>(null);
  const [startingPointResolved, setStartingPointResolved] = useState(false);
  const [schoolMatcherOpen, setSchoolMatcherOpen] = useState(false);

  // Returning from a result restores the student's own search and filter. An
  // explicit hand-off (?q= / ?scope= or initialQuery) always wins over it.
  const browseKey = browseStateKey("explore", user?.id, exploreNav.base);
  const restored = useRef<{ query: string; filter: ResultFilter } | null | undefined>(undefined);
  if (restored.current === undefined) {
    const saved = readBrowseState(browseKey);
    const explicitText = initialQuery || routeQuery.text;
    const savedQuery = typeof saved?.fields.query === "string" ? saved.fields.query : "";
    const savedFilter = saved?.fields.filter;
    // The URL's own ?q= wins, but the same search keeps its chosen filter.
    const sameSearch = !explicitText || explicitText === savedQuery;
    // A different search starts from the top, not at the old scroll offset.
    if (saved && !sameSearch) writeBrowseState(browseKey, { scrollY: 0 });
    restored.current = saved && sameSearch && routeQuery.scope === "all"
      ? {
          query: savedQuery,
          filter: typeof savedFilter === "string" && EXPLORE_FILTER_VALUES.includes(savedFilter as ResultFilter)
            ? savedFilter as ResultFilter
            : "all",
        }
      : null;
  }
  const [query, setQuery] = useState(initialQuery || restored.current?.query || "");
  const [chosenFilter, setFilter] = useState<ResultFilter>(restored.current?.filter ?? "all");
  useEffect(() => {
    writeBrowseState(browseKey, { fields: { query, filter: chosenFilter } });
  }, [browseKey, chosenFilter, query]);
  const browseScroll = useBrowseScroll(browseKey);
  const [loading, setLoading] = useState(false);
  const [searchTry, setSearchTry] = useState(0);
  // Starts EMPTY. This was seeded with ["Medicine", "Data analyst", "Law"] and
  // labelled "Recent" — three searches the user had never run, presented as
  // their own history. In a product whose stated rule is "degrade to '—'
  // rather than invent a number", inventing history is the same defect with a
  // friendlier face. Suggested searches below are honestly labelled as such.
  const [recents, setRecents] = useState<string[]>([]);
  const [results, setResults] = useState<DataState<CareerSearchResult> | null>(
    null,
  );

  // A restored filter must survive the URL sync while the URL itself carries
  // no scope; any real scope change in the URL still drives the filter.
  const lastScope = useRef(routeQuery.scope);
  useEffect(() => {
    if (routeQuery.text) setQuery(routeQuery.text);
    const scopeUnchangedAll = routeQuery.scope === "all" && lastScope.current === "all";
    lastScope.current = routeQuery.scope;
    if (restored.current && scopeUnchangedAll) return;
    if (routeQuery.scope) setFilter(searchScopeForExplore(routeQuery.scope) as ResultFilter);
  }, [routeQuery.scope, routeQuery.text]);

  useEffect(() => {
    let active = true;
    if (!user?.id || isGuest) {
      setSearchUserType(null);
      setSearchSchoolId(null);
      setStartingPoint(null);
      setStartingPointResolved(true);
      return () => { active = false; };
    }
    setStartingPointResolved(false);
    void getStartingPoint(user.id).then(async (saved) => {
      // An unread profile is not a general reader when the type is known here.
      const profile = saved ?? ((await wasProfessional(user.id)) ? { userType: "professional" as const } : null);
      if (!active) return;
      setStartingPoint(profile);
      setSearchUserType(profile?.userType ?? null);
      setSearchSchoolId(profile?.preferredSchoolId ?? null);
      setStartingPointResolved(true);
    });
    return () => { active = false; };
  }, [isGuest, user?.id]);

  useEffect(() => {
    const q = query.trim();
    setLoading(false);
    if (q.length < MIN_QUERY) {
      setResults(null);
      return;
    }
    if (!hasSession) {
      setResults(
        locked<CareerSearchResult>(
          "Start a guest session to search programmes, domains and roles.",
        ),
      );
      return;
    }
    let active = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const state = await careerData.searchCareer(q, undefined, searchUserType, searchSchoolId);
      if (active) {
        setResults(state.data ? { ...state, data: exactResultsFirst(state.data, q) } : state);
        setLoading(false);
      }
    }, 275);
    return () => {
      active = false;
      clearTimeout(t);
      setLoading(false);
    };
  }, [hasSession, isGuest, query, searchSchoolId, searchTry, searchUserType]);

  // Stage-aware Before You Choose: only for a signed-in student whose saved
  // starting point records a JS stage. Everyone else sees Explore unchanged.
  const jsStage = exploreJsStage({ adminAudience, isGuest, startingPointResolved, startingPoint });
  const universitiesHidden = hidesUniversities({ jsUserTypes: featureFlags.jsUserTypes, signedIn: !isGuest && !adminAudience, profileRead: startingPointResolved, jsStage });
  // A professional starts from current work: fields, roles and skills, with no
  // admission or JAMB entry.
  const professional = !isGuest && !adminAudience && startingPoint?.userType === "professional";
  // A filter from a link or an earlier visit can name what is not offered here.
  const hiddenFilters: readonly ResultFilter[] = professional ? ["programmes", "universities"] : universitiesHidden ? ["universities"] : [];
  const filter = hiddenFilters.includes(chosenFilter) ? "all" : chosenFilter;
  const shownResults = useMemo(
    () => (universitiesHidden && results?.data ? { ...results, data: { ...results.data, universities: [] } } : results),
    [results, universitiesHidden],
  );

  const undergraduate = startingPoint?.userType === "student";
  const ownProgramme = undergraduate && startingPoint && savedProgrammeId(startingPoint) ? undergraduateProgramme(startingPoint) : null;

  const trimmed = query.trim();
  const searching = trimmed.length >= MIN_QUERY;
  const filters = [
    { value: "all" as const, label: "All" },
    { value: "programmes" as const, label: "Programmes" },
    { value: "universities" as const, label: "Universities" },
    { value: "domains" as const, label: "Domains" },
    { value: "subgroups" as const, label: "Areas of specialisation" },
    { value: "roles" as const, label: "Roles" },
    { value: "skills" as const, label: "Skills" },
    { value: "tools" as const, label: "Tools" },
    { value: "certifications" as const, label: "Credentials" },
    { value: "opportunities" as const, label: "Opportunities" },
  ].filter((item) => !hiddenFilters.includes(item.value));

  // Back to the Explore landing. The address drops the search too, so a refresh
  // or a return from another page does not bring it back, and so does the
  // search field in the header.
  const clearSearch = () => {
    restored.current = null;
    clearSearchField();
    setQuery("");
    setFilter("all");
    writeBrowseState(browseKey, { scrollY: 0 });
    browseScroll.ref.current?.scrollTo({ y: 0, animated: false });
    if (routeQuery.text || routeQuery.scope !== "all") {
      (router as { setParams?: (params: object) => void }).setParams?.({ q: undefined, scope: undefined });
    }
  };

  // A link to the stream comparison (COMPARE_STREAMS_HREF) asks for the
  // landing, where that step is, so a search left open gives way to it.
  const before = Array.isArray(params.before) ? params.before[0] : params.before;
  const searchInTheWay = before === "compare_streams" && Boolean(jsStage) && query !== "";
  useEffect(() => {
    if (searchInTheWay) clearSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per such link
  }, [searchInTheWay]);

  const rememberSearch = () => {
    const q = query.trim();
    if (q.length < MIN_QUERY) return;
    setRecents((prev) => [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 5));
  };

  const padH = responsive.isWide ? Spacing.xxl : responsive.isDesktop ? Spacing.xl : Spacing.lg;
  const showSkillMatcher = !adminAudience || (
    adminType === "secondary_school" ||
    adminType === "tutorial_centre" ||
    adminType === "jamb_cafe"
  );

  return (
    <ScrollView
      ref={browseScroll.ref}
      onScroll={browseScroll.onScroll}
      onLayout={browseScroll.onLayout}
      onContentSizeChange={browseScroll.onContentSizeChange}
      scrollEventThrottle={browseScroll.scrollEventThrottle}
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={[
        styles.scroll,
        { paddingHorizontal: padH },
        responsive.isWeb ? { maxWidth: 1088, width: "100%", alignSelf: "center" } : null,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      // On web this fires for every scroll, also one the reader did not make, and
      // would take the focus out of the header search standing over this page.
      keyboardDismissMode={Platform.OS === "web" ? "none" : "on-drag"}
    >
      {/* ── Header ────────────────────────────────────────────── */}
      <Text style={[styles.eyebrow, { color: colors.textRole.muted }]}>
        EXPLORE
      </Text>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textRole.primary }]}>
          {heading ?? (adminAudience ? "Explore learning and career routes" : professional ? "Find fields, roles\nand skills" : `Find your domain, role\nor programme`)}
        </Text>
      </View>

      {!adminAudience && !searching ? <ExploreGuide isGuest={isGuest} universitiesHidden={universitiesHidden} /> : null}

      {isGuest ? (
        <View
          style={[
            styles.banner,
            {
              backgroundColor: colors.surface.subtle,
              borderColor: colors.borderRole.subtle,
            },
          ]}
        >
          <Text style={[styles.bannerText, { color: colors.textRole.secondary }]}>
            You&apos;re browsing as a guest. Create an account to save matches and
            get alerts.
          </Text>
        </View>
      ) : null}

      {intro}

      {/* ── Search ────────────────────────────────────────────── */}
      {!isGuest && !adminAudience && !searching ? <Text style={[styles.stateLine, { color: colors.textRole.muted }]}>Use Search in the header to find {professional ? "" : `programmes, ${universitiesHidden ? "" : "universities, "}`}domains, roles or skills. The results open here.</Text> : null}

      {/* While a search is open the page is that search: the words, the way out,
          the filters and the results. The landing returns with Clear. */}
      {searching ? (
        <View style={styles.searchHead}>
          <Text accessibilityRole="header" aria-level={2} style={[styles.searchTitle, { color: colors.textRole.primary }]}>
            Results for &ldquo;{trimmed}&rdquo;
          </Text>
          <TouchableOpacity
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Clear search results"
            onPress={clearSearch}
            style={[styles.searchClear, { minHeight: controlMinHeight(36, responsive), borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}
          >
            <Feather name="x" size={16} color={colors.accentRole.action} />
            <Text style={[styles.searchClearText, { color: colors.accentRole.action }]}>Clear</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {!isGuest && !adminAudience && searching ? <View style={styles.filterRow}>
        {filters.map((item) => (
          <FilterChip
            key={item.value}
            label={item.label}
            active={filter === item.value}
            onPress={() => setFilter(item.value)}
          />
        ))}
      </View> : null}

      {jsStage && !searching ? (
        <BeforeYouChoosePanel
          stage={jsStage}
          userId={user?.id}
          schoolClasses={featureFlags.jsUserTypes}
          actions={{
            openRoles: () => launchSearch("", "roles"),
            openDomains: () => exploreNav.domains(router),
            openSkillsMatcher: () => exploreNav.skillsMatcher(router),
            openProgrammeRequirements: () => exploreNav.admissionHub(router, "programme", null, { entry: "programme_search" }),
            openProgramme: (id) => exploreNav.programme(router, id),
          }}
        />
      ) : null}

      {/* The main student task belongs immediately below search. It should not
          be buried beneath the skill workspace or field discovery cards. */}
      {!adminAudience && !searching && !jsStage && (isGuest || startingPointResolved) ? (
        <AdmissionEntryCard
          isGuest={isGuest}
          undergraduate={undergraduate}
          ownProgramme={ownProgramme}
          graduate={startingPoint?.userType === "graduate"}
          professional={startingPoint?.userType === "professional"}
          onPress={() => openExploreEntry(router, exploreNav as never, { isGuest, startingPoint })}
        />
      ) : null}
      {ownProgramme && !adminAudience && !searching && !isGuest ? (
        <View style={styles.programmeLinks}>
          <FilterChip label="Change my programme" onPress={() => router.push("/(auth)/onboarding?restart=1" as never)} />
          <FilterChip label="Look at other programmes" onPress={() => openUndergraduateProgrammes(router, exploreNav as never)} />
        </View>
      ) : null}

      {/* Blueprint section 8: Skills Matcher follows the main search and
          starting points and precedes the broader catalogue categories. */}
      {!adminAudience && !searching ? (
        <TouchableOpacity
          activeOpacity={0.88}
          accessibilityRole="button"
          accessibilityLabel="Skills Matcher. See where your skills could connect to domains and roles."
          onPress={() => exploreNav.skillsMatcher(router)}
          style={[styles.admissionCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
        >
          <View style={[styles.admissionIcon, { backgroundColor: colors.accentRole.action + "14" }]}>
            <Feather name="compass" size={22} color={colors.accentRole.action} />
          </View>
          <View style={styles.admissionLeft}>
            <Text style={[styles.admissionEyebrow, { color: colors.accentRole.action }]}>SKILLS MATCHER</Text>
            <Text style={[styles.admissionTitle, { color: colors.textRole.primary }]}>Start from what you can do</Text>
            <Text style={[styles.admissionBody, { color: colors.textRole.secondary }]}>{isGuest ? "Create an account to add the skills you have and see the domains and roles they could connect to." : "Add skills you have or want to learn and see the domains and roles they could connect to."}</Text>
            <Text style={[styles.admissionAction, { color: colors.accentRole.action }]}>Open Skills Matcher <Text style={{ fontSize: 16 }}>→</Text></Text>
          </View>
          <Feather name="arrow-up-right" size={20} color={colors.textRole.muted} />
        </TouchableOpacity>
      ) : null}

      {!adminAudience && !searching ? (
        <View style={styles.section}>
          <SectionLabel>Browse by type</SectionLabel>
          <Text style={[styles.guestExploreIntro, { color: colors.textRole.secondary }]}>Choose a catalogue area to explore. Opening a result is optional; you can browse without starting a guidance workflow.</Text>
          <View style={styles.filterRow}>
            {professional ? null : <FilterChip label={browseByTypeLabels(startingPoint).programme} onPress={() => openBrowseByType(router, exploreNav as never, "programme", startingPoint)} />}
            {universitiesHidden || professional ? null : <FilterChip label={browseByTypeLabels(startingPoint).school} onPress={() => openBrowseByType(router, exploreNav as never, "school", startingPoint)} />}
            <FilterChip label="Domains" onPress={() => exploreNav.domains(router)} />
            <FilterChip label="Areas of specialisation" onPress={() => launchSearch("", "subgroups")} />
            <FilterChip label="Roles" onPress={() => launchSearch("", "roles")} />
            <FilterChip label="Skills and tools" onPress={() => launchSearch("", "skills")} />
          </View>
        </View>
      ) : null}

      {/* Skills Match is an independent optional tool. Keep the main search
          primary and expose this flipped-discovery route after its scope. */}
      {trimmed.length > 0 && trimmed.length < MIN_QUERY ? (
        <Text style={[styles.stateLine, { color: colors.textRole.muted }]}>
          Type at least {MIN_QUERY} characters to search the career map.
        </Text>
      ) : null}

      {/* ── Idle / Search / Results ────────────────────────────── */}
      {!searching ? (
        <ExploreIdle
          recents={recents}
          isGuest={isGuest}
          router={router}
          nav={exploreNav}
          startingPoint={startingPoint}
          startingPointResolved={startingPointResolved}
          onPick={(term) => {
            setQuery(term);
            launchSearch(term);
          }}
          onFocusSearch={launchSearch}
          adminAudience={adminAudience}
          adminType={adminType}
        />
      ) : !hasSession ? (
        // Gate on "no session at all", NOT on isGuest. A guest IS a session:
        // gating on isGuest made this branch permanent for every guest, so the
        // "Start guest preview" button re-created a guest profile and rendered
        // the same panel again — search results were unreachable for guests,
        // even though the fetch had already succeeded. Every other gate in this
        // file (the search effect at 135, the banner CTA at 219) already uses
        // hasSession; this was the one that drifted.
        <GuestLimitedSearch query={trimmed} />
      ) : loading ? (
        <SearchLoadingRows />
      ) : searching && shownResults ? (
        <DataStateView
          state={shownResults}
          empty={isEmptyResult}
          onRetry={() => setSearchTry((n) => n + 1)}
          emptyTitle={`No matches for \u201c${trimmed}\u201d`}
          emptyBody="Try a broader term — a domain, a role title, or a programme."
        >
          {(data) => (
            <View style={styles.results}>
              {(filter === "all" || filter === "domains") && data.domains.length ? (
                <View style={styles.group}>
                  <SectionLabel>Domains</SectionLabel>
                  {(isGuest ? data.domains.slice(0, 2) : data.domains).map((d, i) => (
                    <StaggerReveal key={d.id} index={i}>
                      <ListRow
                        onPress={() => exploreNav.domain(router, d.id)}
                        icon="compass"
                        title={d.name}
                        subtitle={d.cluster}
                        meta="Domain route"
                        right={!isGuest ? <SaveButton entityType="domain" entityId={d.id} label={d.name} compact /> : undefined}
                      />
                    </StaggerReveal>
                  ))}
                </View>
              ) : null}

              {(filter === "all" || filter === "roles") && data.roles.length ? (
                <View style={styles.group}>
                  <SectionLabel>Roles</SectionLabel>
                  {(isGuest ? data.roles.slice(0, 2) : data.roles).map((r, ri) => {
                    const single = r.domains.length === 1 ? r.domains[0] : undefined;
                    const roleBody = (
                      <View>
                        <View style={styles.roleHead}>
                          <Text
                            style={[styles.rowTitle, { color: colors.textRole.primary }]}
                            numberOfLines={2}
                          >
                            {r.name}
                          </Text>
                          <TierBadgeView tier={asTier(r.tier)} />
                        </View>
                        {single ? (
                          <Text
                            style={[styles.rowMeta, styles.roleField, { color: colors.textRole.muted }]}
                            numberOfLines={1}
                          >
                            in {single.domainName}
                          </Text>
                        ) : (
                          <View style={styles.chips}>
                            {r.domains.map((ctx) => (
                              <TouchableOpacity
                                key={ctx.roleKey}
                                activeOpacity={0.75}
                                accessibilityRole="button"
                                accessibilityLabel={`${r.name} in ${ctx.domainName}`}
                                onPress={() => exploreNav.role(router, ctx.roleKey)}
                                style={[
                                  styles.chip,
                                  {
                                    minHeight: controlMinHeight(32, responsive),
                                    minWidth: controlMinHeight(32, responsive),
                                    backgroundColor: colors.surface.subtle,
                                    borderColor: colors.borderRole.subtle,
                                  },
                                ]}
                              >
                                <Text
                                  style={[styles.chipText, { color: colors.textRole.secondary }]}
                                  numberOfLines={1}
                                >
                                  {ctx.domainName}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}
                      </View>
                    );
                    return (
                      <StaggerReveal key={`${r.name}-${ri}`} index={ri}>
                        {single ? (
                          <PressableCard
                            onPress={() => exploreNav.role(router, single.roleKey)}
                            glowColor={colors.accentRole.action}
                            aside={!isGuest ? <View style={styles.roleSave}><SaveButton entityType="role" entityId={single.roleKey} label={r.name} compact /></View> : undefined}
                          >
                            {roleBody}
                          </PressableCard>
                        ) : (
                          <SifterCard>{roleBody}</SifterCard>
                        )}
                      </StaggerReveal>
                    );
                  })}
                </View>
              ) : null}

              {(filter === "all" || filter === "programmes") && data.programmes.length ? (
                <View style={styles.group}>
                  <View style={styles.groupHead}>
                    <SectionLabel>Programmes</SectionLabel>
                    {!isGuest ? <TouchableOpacity
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      onPress={() =>
                        exploreNav.compare(
                          router,
                          data.programmes.slice(0, 4).map((p) => p.id),
                        )
                      }
                      style={styles.compareLink}
                    >
                      <Text style={[styles.compareText, { color: colors.accentRole.action }]}>
                        Compare visible →
                      </Text>
                    </TouchableOpacity> : (
                      <Text style={[styles.compareText, { color: colors.textRole.muted }]}>Sign in to compare</Text>
                    )}
                  </View>
                  {(isGuest ? data.programmes.slice(0, 2) : data.programmes).map((p, i) => {
                    const meta = p.discipline ?? p.institutionType;
                    return (
                      <StaggerReveal key={p.id} index={i}>
                        <ListRow
                          onPress={() => exploreNav.programme(router, p.id, searchUserType === "student"
                            ? { userType: "student", schoolId: searchSchoolId ?? undefined, journeyMode: "undergraduate_career" }
                            : searchUserType === "graduate"
                              ? { userType: "graduate" }
                              : undefined)}
                          icon="book-open"
                          title={p.name}
                          subtitle={meta}
                          meta={p.institutionType ?? "Programme"}
                          right={!isGuest ? <SaveButton entityType="programme" entityId={p.id} label={p.name} compact /> : undefined}
                        />
                      </StaggerReveal>
                    );
                  })}
                </View>
              ) : null}
              {isGuest && (
                data.domains.length > 2 || data.roles.length > 2 || data.programmes.length > 2 ||
                (data.universities?.length ?? 0) > 2 || (data.subgroups?.length ?? 0) > 2 ||
                (data.skills?.length ?? 0) > 2 || (data.tools?.length ?? 0) > 2 ||
                (data.certifications?.length ?? 0) > 2 || (data.opportunities?.length ?? 0) > 2
              ) ? <GuestSearchPrompt onSignIn={() => router.push("/(auth)/sign-in" as any)} /> : null}
              {buildExtendedSearchGroups(data, exploreNav.base)
                .filter((group) => filter === "all" || filter === group.scope)
                .map((group) => (
                  <SearchResultsGroup
                    key={group.label}
                    label={group.label}
                    results={group.items}
                    query={trimmed}
                    onResultPress={(item) => {
                      if (item.href) router.push(item.href as any);
                    }}
                    onMorePress={isGuest ? () => router.push("/(auth)/sign-in" as any) : undefined}
                    maxRows={isGuest ? 2 : undefined}
                    showSave={!isGuest}
                  />
                ))}
            </View>
          )}
        </DataStateView>
      ) : (
        <DataLimitedState />
      )}
      {showSkillMatcher && adminAudience === "school" ? (
        <View style={{ gap: Spacing.sm, marginTop: Spacing.lg }}>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityState={{ expanded: schoolMatcherOpen }}
            onPress={() => setSchoolMatcherOpen((open) => !open)}
            style={[styles.schoolMatcherToggle, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}
          >
            <Text style={[styles.schoolMatcherTitle, { color: colors.textRole.primary }]}>{schoolMatcherOpen ? "Close skill matcher" : "Optional: explore a learner’s skills"}</Text>
            <Text style={[styles.schoolMatcherBody, { color: colors.textRole.muted }]}>{adminType === "tutorial_centre" || adminType === "jamb_cafe" ? "Use this JAMB-focused tool only when a learner is ready to connect skills with study routes." : "Use this secondary-school tool only when a learner is ready to connect skills with study routes."}</Text>
          </TouchableOpacity>
          {schoolMatcherOpen ? <SkillDiscoveryPanel adminType={adminType ?? null} /> : null}
        </View>
      ) : null}
      <CareerDisclaimer variant="footer" />
    </ScrollView>
  );
}

// ─── Idle state (editorial front page) ───────────────────────────

function ExploreIdle({
  recents,
  isGuest,
  router,
  nav,
  onPick,
  onFocusSearch,
  startingPoint,
  startingPointResolved,
  adminAudience,
  adminType,
}: {
  recents: string[];
  isGuest: boolean;
  router: ReturnType<typeof useRouter>;
  /** Base-aware: the same cards route into whichever stack is mounted. */
  nav: ExploreNav;
  onPick: (term: string) => void;
  onFocusSearch: () => void;
  startingPoint: StartingPointProfile | null;
  startingPointResolved: boolean;
  adminAudience?: "school" | "university";
  adminType?: string | null;
}) {
  const { colors } = useTheme();
  const { isMobile, columns } = useResponsive();
  const visibleClusters = isGuest || adminAudience ? CLUSTER_HEROES.slice(0, 4) : CLUSTER_HEROES;
  const advisoryOrg = adminType === "tutorial_centre" || adminType === "jamb_cafe";
  const exploreLabel = adminAudience === "university"
    ? "Fields connected to your programmes"
    : advisoryOrg
      ? "JAMB fields to explore with learners"
      : adminAudience === "school"
        ? "Learning fields for SS1–SS3"
        : "Explore by domain";
  const openDomains = (cluster?: string) => {
    if (isGuest) {
      router.push("/(auth)/signup" as never);
      return;
    }
    nav.domains(router, cluster);
  };
  return (
    <View style={styles.idle}>
      {/* ── Hero cluster carousel ──────────────────────────────── */}
      <View style={styles.section}>
        <SectionLabel>{exploreLabel}</SectionLabel>
        {isMobile ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={hScroll}
            contentContainerStyle={styles.clusterCarousel}
            decelerationRate="fast"
            snapToInterval={CLUSTER_CARD_W + Spacing.sm}
            snapToAlignment="start"
          >
            {visibleClusters.map((c, i) => (
              <StaggerReveal key={c.id} index={i} style={{ width: adminAudience ? 190 : CLUSTER_CARD_W, flexShrink: 0 }}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  onPress={() => openDomains(c.cluster)}
                  style={[styles.clusterCard, adminAudience ? styles.clusterCardCompact : null, { borderColor: c.color + "30" }]}
                >
                  <View style={[styles.clusterAccent, { backgroundColor: c.color }]} />
                  <View style={[styles.clusterIconWrap, { backgroundColor: c.color + "12" }]}>
                    <Feather name={c.icon} size={22} color={c.color} />
                  </View>
                  <View style={styles.clusterCardCopy}>
                    <Text style={[styles.clusterCardName, { color: colors.textRole.primary }]}>{c.name}</Text>
                    <Text style={[styles.clusterCardDescription, { color: colors.textRole.secondary }]}>{c.description}</Text>
                  </View>
                  <Feather name="arrow-up-right" size={16} color={colors.textRole.muted} />
                </TouchableOpacity>
              </StaggerReveal>
            ))}
          </ScrollView>
        ) : (
          <View style={styles.clusterGrid}>
            {visibleClusters.map((c, i) => {
              const cardW = isGuest ? "23%" : columns === 2 ? "48%" : columns === 3 ? "31%" : "23%";
              return (
                <StaggerReveal key={c.id} index={i} style={{ width: adminAudience ? (columns === 2 ? "48%" : "23%") : cardW, flexShrink: 0 }}>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    onPress={() => openDomains(c.cluster)}
                    style={[
                      styles.clusterGridCard,
                      adminAudience ? styles.clusterGridCardCompact : null,
                      { borderColor: c.color + "30", width: "100%" },
                    ]}
                  >
                    <View style={[styles.clusterAccent, { backgroundColor: c.color }]} />
                    <View style={[styles.clusterIconWrap, { backgroundColor: c.color + "12" }]}>
                      <Feather name={c.icon} size={22} color={c.color} />
                    </View>
                    <View style={styles.clusterCardCopy}>
                      <Text style={[styles.clusterCardName, { color: colors.textRole.primary }]}>{c.name}</Text>
                      <Text style={[styles.clusterCardDescription, { color: colors.textRole.secondary }]}>{c.description}</Text>
                    </View>
                    <Feather name="arrow-up-right" size={16} color={colors.textRole.muted} />
                  </TouchableOpacity>
                </StaggerReveal>
              );
            })}
          </View>
        )}
        <TouchableOpacity
          activeOpacity={0.75}
          accessibilityRole="button"
          onPress={() => openDomains()}
          style={styles.seeAllLink}
        >
          <Text style={[styles.seeAllText, { color: colors.accentRole.action }]}>
            {isGuest ? "Create an account to browse all fields →" : adminAudience ? "Browse the full field catalogue →" : "Browse all fields →"}
          </Text>
        </TouchableOpacity>
      </View>

      {adminAudience ? (
        <AdminExploreActions audience={adminAudience} adminType={adminType} router={router} nav={nav} />
      ) : null}

      {/* Pathways remain available by direct route while their product surface
          is intentionally not promoted from the student Explore landing. */}
      {/* ── Suggested searches ─────────────────────────────────── */}
      {!adminAudience && !isGuest ? <View style={styles.section}>
        <SectionLabel>Suggested searches</SectionLabel>
        <View style={styles.filterRow}>
          {["Nursing", "Software engineer", "Accounting", "Civil engineering"].map(
            (term) => (
              <FilterChip key={term} label={term} onPress={() => onPick(term)} />
            ),
          )}
        </View>
      </View> : null}

      {/* ── Recents ────────────────────────────────────────────── */}
      {recents.length ? (
        <View style={styles.section}>
          <SectionLabel>Recent</SectionLabel>
          {recents.map((term, i) => (
            <StaggerReveal key={term} index={i}>
              <ListRow
                title={term}
                subtitle="Search again"
                meta="Recent query"
                icon="clock"
                onPress={() => onPick(term)}
              />
            </StaggerReveal>
          ))}
        </View>
      ) : null}

      {/* Signed-in users get the three guided doors. Guests see the same
          choices as explicit account-entry actions rather than entering a
          partially initialised guidance route. */}
      {!adminAudience && isGuest ? (
        <GuestExploreActions onCreateAccount={() => router.push("/(auth)/signup" as never)} />
      ) : !adminAudience && startingPointResolved && (startingPoint?.userType === "student" || startingPoint?.userType === "graduate" || startingPoint?.userType === "professional" || resolveJsStage(startingPoint)) ? null
      : !adminAudience && startingPointResolved ? (
        <View style={styles.section}>
          <SectionLabel>Starting points</SectionLabel>
          {DOORS.map((d, i) => (
            <StaggerReveal key={d.key} index={i}>
              <TouchableOpacity
                activeOpacity={0.85}
                accessibilityRole="button"
                onPress={
                  d.key === "know"
                    ? () => nav.admissionHub(router, "programme", null, {
                        entry: "programme_and_university",
                        userType: startingPoint?.userType,
                        className: startingPoint?.ssClass,
                        stream: startingPoint?.stream,
                      })
                    : d.key === "what"
                      ? () => nav.admissionHub(router, "programme", null, {
                          entry: "programme_search",
                          userType: startingPoint?.userType,
                          className: startingPoint?.ssClass,
                          stream: startingPoint?.stream,
                        })
                      : () => nav.admissionHub(router, "subjects", null, {
                          entry: "subject_match",
                          userType: startingPoint?.userType,
                          className: startingPoint?.ssClass,
                          stream: startingPoint?.stream,
                          examType: startingPoint?.userType === "senior_secondary" ? "olevel" : "combined",
                        })
                }
                style={[
                  styles.card,
                  { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
                ]}
              >
                <View style={[styles.cardIconBox, { backgroundColor: colors.surface.subtle }]}>
                  <Feather name={d.icon} size={18} color={colors.accentRole.action} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.cardHeadRow}>
                    <Text style={[styles.cardTitle, { color: colors.textRole.primary }]}>
                      {d.title}
                    </Text>
                    {d.live ? null : <LockedPill />}
                  </View>
                  <Text style={[styles.cardBody, { color: colors.textRole.secondary }]}>
                    {d.body}
                  </Text>
                </View>
              </TouchableOpacity>
            </StaggerReveal>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function AdmissionEntryCard({ isGuest, undergraduate, ownProgramme = null, graduate = false, professional = false, onPress }: { isGuest: boolean; undergraduate: boolean; /** An undergraduate's saved programme, when it can be opened. */ ownProgramme?: { programme: string | null; university: string | null } | null; graduate?: boolean; professional?: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  if (professional && !isGuest) {
    return (
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${PROFESSIONAL_EXPLORE_ENTRY.eyebrow}. ${PROFESSIONAL_EXPLORE_ENTRY.title}. ${PROFESSIONAL_EXPLORE_ENTRY.body} ${PROFESSIONAL_EXPLORE_ENTRY.action}.`}
        style={[styles.admissionCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
      >
        <View style={[styles.admissionIcon, { backgroundColor: colors.accentRole.action + "14" }]}>
          <Feather name="compass" size={22} color={colors.accentRole.action} />
        </View>
        <View style={styles.admissionLeft}>
          <Text style={[styles.admissionEyebrow, { color: colors.accentRole.action }]}>{PROFESSIONAL_EXPLORE_ENTRY.eyebrow}</Text>
          <Text style={[styles.admissionTitle, { color: colors.textRole.primary }]}>{PROFESSIONAL_EXPLORE_ENTRY.title}</Text>
          <Text style={[styles.admissionBody, { color: colors.textRole.secondary }]}>{PROFESSIONAL_EXPLORE_ENTRY.body}</Text>
          <Text style={[styles.admissionAction, { color: colors.accentRole.action }]}>{PROFESSIONAL_EXPLORE_ENTRY.action} <Text style={{ fontSize: 16 }}>→</Text></Text>
        </View>
        <Feather name="arrow-up-right" size={20} color={colors.textRole.muted} />
      </TouchableOpacity>
    );
  }
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.admissionCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
    >
      <View style={[styles.admissionIcon, { backgroundColor: colors.accentRole.action + "14" }]}>
        <Feather name="book-open" size={22} color={colors.accentRole.action} />
      </View>
      <View style={styles.admissionLeft}>
        <Text style={[styles.admissionEyebrow, { color: colors.accentRole.action }]}>{graduate || ownProgramme ? "MY PROGRAMME" : undergraduate ? "MY UNIVERSITY" : "PROGRAMME + UNIVERSITY"}</Text>
        <Text style={[styles.admissionTitle, { color: colors.textRole.primary }]}>{graduate ? "Explore the programme I completed" : ownProgramme ? ownProgramme.programme ?? "The programme I’m studying" : undergraduate ? "I’m studying this programme" : "Find a programme and university"}</Text>
        <Text style={[styles.admissionBody, { color: colors.textRole.secondary }]}>
          {isGuest ? "Create an account to start connected guidance." : graduate ? "See the domains, roles and skills your completed programme connects to. These are possible directions, not guaranteed outcomes." : ownProgramme ? `${ownProgramme.university ? `You are studying this at ${ownProgramme.university}. ` : ""}See the domains, roles and skills it connects to. These are possible directions, not guaranteed outcomes.` : undergraduate ? "Choose your university and programme, then follow what you are learning into domains, subgroups, roles and next skills." : "Start with what you know, your subjects, or a university and compare the right options."}
        </Text>
        <Text style={[styles.admissionAction, { color: colors.accentRole.action }]}>
          {isGuest ? "Create account to start" : graduate ? "Explore programme" : ownProgramme ? "Open my programme" : "Start matching"} <Text style={{ fontSize: 16 }}>→</Text>
        </Text>
      </View>
      <Feather name="arrow-up-right" size={20} color={colors.textRole.muted} />
    </TouchableOpacity>
  );
}

function GuestExploreActions({ onCreateAccount }: { onCreateAccount: () => void }) {
  const { colors } = useTheme();
  const actions = [
    { icon: "book-open" as const, title: "Find a programme and university", body: "Start with a programme idea or compare university options." },
    { icon: "check-circle" as const, title: "Match from subjects", body: "Use your O’level or UTME subjects to find possible programmes." },
    { icon: "compass" as const, title: "Explore fields and roles", body: "Browse the career map and see where each field can lead." },
  ];
  return (
    <View style={styles.section}>
      <SectionLabel>What do you want to do?</SectionLabel>
      <Text style={[styles.guestExploreIntro, { color: colors.textRole.secondary }]}>Choose a starting point. We’ll ask you to create an account when you’re ready to continue and save your choices.</Text>
      <View style={styles.guestActionGrid}>
        {actions.map((action) => (
          <TouchableOpacity key={action.title} accessibilityRole="button" activeOpacity={0.86} onPress={onCreateAccount} style={[styles.guestActionCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <View style={[styles.guestActionIcon, { backgroundColor: colors.surface.subtle }]}><Feather name={action.icon} size={18} color={colors.accentRole.action} /></View>
            <Text style={[styles.guestActionTitle, { color: colors.textRole.primary }]}>{action.title}</Text>
            <Text style={[styles.guestActionBody, { color: colors.textRole.secondary }]}>{action.body}</Text>
            <Text style={[styles.guestActionLink, { color: colors.accentRole.action }]}>Create account to start →</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

function AdminExploreActions({
  audience,
  adminType,
  router,
  nav,
}: {
  audience: "school" | "university";
  adminType?: string | null;
  router: ReturnType<typeof useRouter>;
  nav: ExploreNav;
}) {
  const { colors } = useTheme();
  const provider = adminType === "tutorial_centre" || adminType === "jamb_cafe";
  const items = audience === "university"
    ? [
        { title: "Review your programme mix", body: "Review programmes and connected domains in the institution dashboard.", onPress: () => router.push("/(admin)/dashboard" as never), icon: "bar-chart-2" as const },
        { title: "Compare peer universities", body: "Compare your programme and domain coverage with other universities.", onPress: () => router.push("/(admin)/peers" as never), icon: "users" as const },
        { title: "Audit domain reach", body: "Review direct, functional and adjacent domain connections.", onPress: () => router.push("/(admin)/domain-reach" as never), icon: "map" as const },
      ]
    : provider ? [
        { title: "Find a JAMB programme", body: "Compare universities and published requirements for a learner’s chosen programme.", onPress: () => nav.admissionHub(router, "programme", adminType), icon: "book-open" as const },
        { title: "Guide a JAMB subject choice", body: "Use a learner’s UTME subjects to explore possible programme routes.", onPress: () => nav.admissionHub(router, "subjects", adminType), icon: "compass" as const },
        { title: "Start a guidance session", body: "Open a temporary session without creating a school student roster.", onPress: () => router.push("/(admin)/session" as never), icon: "users" as const },
      ] : [
        { title: "Compare university options", body: "Review the universities with a student's programme and explain the differences.", onPress: () => nav.admissionHub(router, "programme", adminType), icon: "users" as const },
        { title: "Guide from a student's choice", body: "Start with subjects or a programme idea and explain the available routes.", onPress: () => nav.admissionHub(router, "subjects", adminType), icon: "compass" as const },
        { title: "Review your students", body: "Open the cohort view for accounts, sessions and shared guidance signals.", onPress: () => router.push("/(admin)/guidance" as never), icon: "book-open" as const },
      ];

  return (
    <View style={styles.section}>
      <SectionLabel>{audience === "university" ? "Institution planning" : provider ? "JAMB guidance" : "Secondary-school guidance"}</SectionLabel>
      <View style={styles.adminActionGrid}>
        {items.map((item) => (
          <TouchableOpacity key={item.title} accessibilityRole="button" activeOpacity={0.82} onPress={item.onPress} style={[styles.adminAction, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <Feather name={item.icon} size={18} color={colors.accentRole.action} />
            <Text style={[styles.adminActionTitle, { color: colors.textRole.primary }]}>{item.title}</Text>
            <Text style={[styles.adminActionBody, { color: colors.textRole.secondary }]}>{item.body}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

// ─── Sub-components ──────────────────────────────────────────────

const DOORS = [
  {
    key: "know",
    icon: "check-circle" as const,
    title: "I know what & where",
    body: "Pick your programme and see the domains and roles it connects to.",
    live: true,
  },
  {
    key: "what",
    icon: "map-pin" as const,
    title: "I know what, not where",
    body: "See which institutions offer it, then review cycle-labelled requirements.",
    live: true,
  },
  {
    key: "unsure",
    icon: "compass" as const,
    title: "I don't know yet",
    body: "Enter your strongest subjects and see possible programme matches.",
    live: true,
  },
];

function SearchLoadingRows() {
  return (
    <View style={styles.results}>
      <SectionLabel>Searching</SectionLabel>
      <ListRow title="Loading domain matches" icon="search" loading />
      <ListRow title="Loading role matches" icon="briefcase" loading />
      <ListRow title="Loading programme matches" icon="book-open" loading />
    </View>
  );
}

function GuestLimitedSearch({
  query,
}: {
  query: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.guestPanel,
        { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle },
      ]}
    >
      <SectionLabel>Guest preview</SectionLabel>
      <Text style={[styles.guestTitle, { color: colors.textRole.primary }]}>
        Limited results for &ldquo;{query}&rdquo;
      </Text>
      <Text style={[styles.guestBody, { color: colors.textRole.secondary }]}>
        Search is available from a guest session or an account. Create an account
        later to save, compare and unlock full guidance.
      </Text>
      <View style={styles.guestRows}>
        <ListRow title="Programme matches" subtitle="Preview available after guest session" meta="Limited" icon="book-open" locked />
        <ListRow title="Role matches" subtitle="Preview available after guest session" meta="Limited" icon="briefcase" locked />
      </View>
    </View>
  );
}

function GuestSearchPrompt({ onSignIn }: { onSignIn: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.guestPanel, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
      <SectionLabel>Continue your search</SectionLabel>
      <Text style={[styles.guestBody, { color: colors.textRole.secondary }]}>
        You are seeing a short public preview. Create an account to see all matches, follow the full guidance route, and save your direction.
      </Text>
      <SifterButton
        label="Sign in or create account"
        onPress={onSignIn}
        variant="track"
        color={colors.accentRole.action}
        size="sm"
        fullWidth={false}
      />
    </View>
  );
}

function DataLimitedState() {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.dataNotice,
        { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle },
      ]}
    >
      <SectionLabel>Data-limited</SectionLabel>
      <Text style={[styles.dataNoticeText, { color: colors.textRole.secondary }]}>
        This query is valid, but the current data source did not return a visible group.
        Try a broader term or switch the result filter.
      </Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────

function buildExtendedSearchGroups(
  data: CareerSearchResult,
  base: string,
): { label: string; scope: ResultFilter; items: SearchResult[] }[] {
  const basePath = base || "/(tabs)/explore";
  const undergraduate = data.userType === "student";
  const graduate = data.userType === "graduate";
  const professional = data.userType === "professional";
  return [
    {
      label: "Universities",
      scope: "universities" as const,
      items: (data.universities ?? []).map((item) => ({
        id: item.id,
        type: "university" as const,
        title: item.name,
        subtitle: [item.city, item.state].filter(Boolean).join(", ") || "University",
        ...(graduate
          ? graduateUniversityRow(item.id, basePath)
          : professional ? {
              meta: "Explore programmes",
              actionLabel: "View university programmes",
              contextHint: "Open a programme to see the domains, roles and skills it connects to.",
              href: `${basePath}/admission?mode=school&school_id=${encodeURIComponent(item.id)}`,
            } : {
              meta: undergraduate ? "Explore programmes" : "View programmes and requirements",
              actionLabel: undergraduate ? "Explore university programmes" : "Check university requirements",
              contextHint: undergraduate
                ? "Open a programme to follow its domains, subgroups, roles, and next skills."
                : "Review this university's programmes and admission requirements.",
              href: undergraduate
                ? `${basePath}/admission?mode=school&school_id=${encodeURIComponent(item.id)}&user_type=student&journey=undergraduate_programmes`
                : `${basePath}/admission?mode=school&school_id=${encodeURIComponent(item.id)}`,
            }),
        icon: "home",
      })),
    },
    {
      label: "Areas of specialisation",
      scope: "subgroups" as const,
      items: (data.subgroups ?? []).map((item) => ({
        id: item.id,
        type: "subgroup" as const,
        title: item.name,
        subtitle: item.domainName ? `In ${item.domainName}` : "Area of specialisation",
        href: item.domainId ? `${basePath}/domain/${encodeURIComponent(item.domainId)}/subgroup/${encodeURIComponent(item.id)}` : undefined,
        icon: "layers",
      })),
    },
    {
      label: "Skills",
      scope: "skills" as const,
      items: (data.skills ?? []).map((item) => ({
        id: item.id,
        type: "skill" as const,
        title: item.name,
        subtitle: item.domainName ? `Used in ${item.domainName}` : "Career skill",
        meta: item.context,
        href: item.domainId ? `${basePath}/domain/${encodeURIComponent(item.domainId)}` : undefined,
        icon: "check-circle",
      })),
    },
    {
      label: "Tools",
      scope: "tools" as const,
      items: (data.tools ?? []).map((item) => ({
        id: item.id,
        type: "tool" as const,
        title: item.name,
        subtitle: item.domainName ? `Used in ${item.domainName}` : "Career tool",
        meta: item.group,
        href: item.domainId ? `${basePath}/domain/${encodeURIComponent(item.domainId)}` : undefined,
        icon: "tool",
      })),
    },
    {
      label: "Credentials",
      scope: "certifications" as const,
      items: (data.certifications ?? []).map((item) => ({
        id: item.id,
        type: "certification" as const,
        title: item.name,
        subtitle: item.domainName ? `Relevant to ${item.domainName}` : "Career credential",
        meta: [item.region, item.level].filter(Boolean).join(" · ") || undefined,
        href: item.domainId ? `${basePath}/domain/${encodeURIComponent(item.domainId)}` : undefined,
        icon: "award",
      })),
    },
    {
      label: "Opportunities",
      scope: "opportunities" as const,
      items: (data.opportunities ?? []).map((item) => ({
        id: item.id,
        type: "opportunity" as const,
        title: item.title,
        subtitle: [item.type, item.scope].filter(Boolean).join(" · ") || "Opportunity",
        meta: item.region ?? undefined,
        href: `/(tabs)/opportunities/opportunity/${encodeURIComponent(item.id)}`,
        icon: "star",
      })),
    },
  ];
}

const CLUSTER_CARD_W = 220;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    gap: Spacing.sm,
    flexGrow: 1,
  },
  eyebrow: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    letterSpacing: 0.9,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    ...CompassFonts.displaySemi,
    lineHeight: FontSize.display * 1.15,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  banner: {
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    lineHeight: FontSize.md * 1.4,
  },
  stateLine: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    marginTop: -Spacing.xs,
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  programmeLinks: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs, marginTop: Spacing.sm },
  schoolMatcherToggle: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  schoolMatcherTitle: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },
  schoolMatcherBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },

  // ── Idle ─────────────────────────────────────────────────────
  idle: {
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  section: {
    gap: Spacing.xs,
  },
  adminActionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  adminAction: {
    flex: 1,
    minWidth: 220,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  adminActionTitle: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },
  adminActionBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },

  // Cluster carousel
  clusterCarousel: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  clusterCard: {
    width: CLUSTER_CARD_W,
    minHeight: 164,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    overflow: "hidden",
  },
  clusterCardCompact: {
    minHeight: 124,
    padding: Spacing.sm,
    gap: Spacing.xs,
  },
  clusterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  clusterGridCard: {
    minHeight: 148,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    overflow: "hidden",
  },
  clusterGridCardCompact: {
    minHeight: 112,
    padding: Spacing.sm,
    alignItems: "flex-start",
  },
  clusterAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  clusterIconWrap: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  clusterCardName: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    lineHeight: FontSize.md * 1.2,
  },
  clusterCardCopy: {
    gap: 5,
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  clusterCardDescription: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
    textAlign: "center",
  },
  seeAllLink: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingVertical: Spacing.xs,
  },
  seeAllText: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },

  // Pathways strip
  pathwayCarousel: {
    alignItems: "center",
    flexDirection: "row",
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  pathwayCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pathwayLabel: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },
  unifiedPathwayCard: {
    borderRadius: Radius.md,
    flex: 1,
  },
  unifiedPathwayCopy: {
    flex: 1,
    gap: 3,
  },
  unifiedPathwayBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
  },

  // Admission card
  admissionCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.md,
  },
  admissionLeft: {
    flex: 1,
    gap: Spacing.xs,
  },
  admissionIcon: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  admissionEyebrow: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    letterSpacing: 0.8,
  },
  admissionTitle: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    lineHeight: FontSize.md * 1.3,
  },
  admissionBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
  },
  admissionAction: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    marginTop: Spacing.xs,
  },
  admissionNumeral: {
    width: 72,
    height: 72,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  admissionNumeralText: {
    fontSize: 28,
    ...CompassFonts.displayBold,
    lineHeight: 30,
  },
  admissionNumeralUnit: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    letterSpacing: 0.5,
    marginTop: 1,
  },

  guestExploreIntro: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
    maxWidth: 720,
  },
  guestActionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  guestActionCard: {
    flex: 1,
    minWidth: 220,
    minHeight: 166,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: Spacing.sm,
  },
  guestActionIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  guestActionTitle: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    lineHeight: FontSize.md * 1.3,
  },
  guestActionBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.45,
    flex: 1,
  },
  guestActionLink: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },

  // Elite strip
  eliteStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  eliteTitle: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
  },
  eliteSub: {
    fontSize: FontSize.md,
    marginTop: 2,
  },

  // Doors
  card: {
    flexDirection: "row",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "flex-start",
  },
  cardIconBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  cardHeadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  cardTitle: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  cardBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
    marginTop: 2,
  },

  // ── Results ──────────────────────────────────────────────────
  results: { gap: Spacing.lg, marginTop: Spacing.xs },
  group: { gap: Spacing.sm },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    flexWrap: "wrap",
  },
  compareLink: {
    minHeight: TOUCH_TARGET_MIN,
    justifyContent: "center",
    paddingHorizontal: Spacing.xs,
  },
  compareText: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  rowTitle: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  rowMeta: { fontSize: FontSize.md, marginTop: 2 },
  searchHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md, marginTop: Spacing.md },
  searchTitle: { flex: 1, minWidth: 0, fontSize: FontSize.lg, lineHeight: FontSize.lg * 1.3, ...CompassFonts.bodySemibold },
  searchClear: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.md },
  searchClearText: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  roleHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    padding: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  roleField: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.sm },
  roleSave: { paddingRight: Spacing.md },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.xs,
  },
  chip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    justifyContent: "center",
    maxWidth: "100%",
  },
  chipText: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },

  // Guest / data-limited
  guestPanel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  guestTitle: {
    fontSize: FontSize.lg,
    ...CompassFonts.bodySemibold,
  },
  guestBody: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },
  guestRows: { gap: Spacing.sm, marginTop: Spacing.xs },
  dataNotice: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.sm,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  dataNoticeText: {
    fontSize: FontSize.md,
    ...CompassFonts.bodySemibold,
    lineHeight: FontSize.md * 1.5,
  },
});
