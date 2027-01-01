/**
 * OpportunitiesScreen — the live Opportunities hub.
 *
 * Opportunities (local · global · remote). Only an item whose own record is
 * verified says so, on its card.
 *
 * Phase 10 redesign: editorial header, FilterChip rail, responsive card grid,
 * all legacy tokens migrated.
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import { useAuth } from "@/hooks/useAuth";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
} from "@/theme";
import { careerData } from "@/lib/careerData";
import { opportunitiesNav } from "@/lib/opportunitiesNav";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { useResponsive } from "@/hooks/useResponsive";
import {
  pending,
  type DataState,
  type Opportunity,
  type OpportunityFilter,
  type OpportunityScope,
  type OpportunityType,
  type Likelihood,
} from "@/types/career";
import { StaggerReveal } from "@/components/animations/StaggerReveal";
import {
  DataStateView,
  OpportunityCard,
  SubscribeButton,
  SearchBar,
  FilterChip,
} from "@/components/careerIntelligence";
import { TypeSurfacePrompt } from "@/components/careerIntelligence/TypeSurfacePrompt";

const SCOPE_OPTIONS: { label: string; value?: OpportunityScope }[] = [
  { label: "All" },
  { label: "Local", value: "local" },
  { label: "Global", value: "global" },
  { label: "Remote", value: "remote" },
];

const TYPE_OPTIONS: { label: string; value?: OpportunityType }[] = [
  { label: "All" },
  { label: "Internship", value: "internship" },
  { label: "Graduate Trainee", value: "graduate_trainee" },
  { label: "Entry-level", value: "entry_level" },
  { label: "Fellowship", value: "fellowship" },
  { label: "Contract", value: "contract" },
];

const LIKELIHOOD_OPTIONS: { label: string; value?: Likelihood }[] = [
  { label: "All" },
  { label: "High", value: "high" },
  { label: "Medium", value: "medium" },
];

/** The most listings the server sends, newest first. A full list may leave older ones out. */
const MOST_LISTED = 100;

/** The choices that can tell the listings apart. With a full list an older listing may have any of them. */
function offered<T extends string>(options: { label: string; value?: T }[], present: (T | null | undefined)[]) {
  if (present.length >= MOST_LISTED) return options;
  if (new Set(present.map((value) => value ?? "")).size < 2) return [];
  const shown = options.filter((option) => !option.value || present.includes(option.value));
  return shown.length > 1 ? shown : [];
}

const matches = (item: Opportunity, words: string) =>
  `${item.title} ${item.organisation?.name ?? ""}`.toLowerCase().includes(words);

export function OpportunitiesScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const resp = useResponsive();
  const { user } = useAuth();
  const isGuest = !user || user.auth_provider === "guest";
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<OpportunityFilter>({});
  const [state, setState] = useState<DataState<Opportunity[]>>(() =>
    pending<Opportunity[]>("Loading opportunities…"),
  );

  // Every listing, before any filter: it decides which filters are worth showing.
  const [all, setAll] = useState<Opportunity[]>([]);
  // A list that could not be read keeps its link, and its page offers the retry.
  const [links, setLinks] = useState({ scholarships: false, windows: false });

  useEffect(() => {
    if (isGuest) return undefined;
    let active = true;
    void careerData.getScholarships().then((result) => {
      if (active) setLinks((now) => ({ ...now, scholarships: result.status === "error" || Boolean(result.data?.length) }));
    });
    void careerData.getApplicationWindows().then((result) => {
      if (active) setLinks((now) => ({ ...now, windows: result.status === "error" || Boolean(result.data?.length) }));
    });
    return () => { active = false; };
  }, [isGuest]);

  const loadOpportunities = useCallback(() => {
    setState(pending<Opportunity[]>("Loading opportunities…"));
    if (isGuest) return () => undefined;
    let active = true;
    void (async () => {
      const result = await careerData.getOpportunities({ ...filter, limit: MOST_LISTED });
      if (!active) return;
      setState(result);
      if (!Object.values(filter).some(Boolean)) setAll(result.data ?? []);
    })();
    return () => { active = false; };
  }, [filter, isGuest]);

  useEffect(() => loadOpportunities(), [loadOpportunities]);

  const words = query.trim().toLowerCase();
  const groups = [
    { title: "Scope", key: "scope" as const, options: offered(SCOPE_OPTIONS, all.map((item) => item.scope)) },
    { title: "Type", key: "type" as const, options: offered(TYPE_OPTIONS, all.map((item) => item.type)) },
    { title: "Likelihood", key: "likelihood" as const, options: offered(LIKELIHOOD_OPTIONS, all.map((item) => item.likelihood)) },
  ].filter((group) => group.options.length);
  const narrowed = Boolean(words) || Object.values(filter).some(Boolean);
  const clear = () => { setQuery(""); setFilter((f) => (Object.values(f).some(Boolean) ? {} : f)); };

  const isDesktop = resp.isDesktop && resp.isWeb;
  const isTablet = resp.isTablet;

  if (isGuest) {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: colors.surface.base }} contentContainerStyle={styles.guestScroll}>
        <View style={[styles.guestCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <View style={[styles.guestIcon, { backgroundColor: colors.accentRole.action + "14" }]}>
            <Feather name="briefcase" size={22} color={colors.accentRole.action} />
          </View>
          <Text style={[styles.eyebrow, { color: colors.accentRole.action }, CompassFonts.bodySemibold]}>OPPORTUNITIES</Text>
          <Text accessibilityRole="header" style={[styles.guestTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>Opportunities are for your saved direction</Text>
          <Text style={[styles.guestBody, { color: colors.textRole.secondary }]}>Create an account to see opportunities connected to your programmes, fields and jobs, and to save the ones you want to revisit.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => router.push("/(auth)/signup" as never)} style={styles.guestAction}>
            <Text style={[styles.guestActionText, { color: colors.accentRole.action }]}>Create account to start →</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Editorial hero ───────────────────────────────────── */}
      <View style={styles.hero}>
        <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>
          OPPORTUNITIES
        </Text>
        <Text accessibilityRole="header" style={[styles.heading, CompassFonts.displayBold, { color: colors.textRole.primary }]}>
          Opportunities
        </Text>
        <Text style={[styles.subtitle, { color: colors.textRole.secondary }]}>
          Local, global and remote opportunities
        </Text>
      </View>

      <TypeSurfacePrompt />

      {/* ── Quick links ────────────────────────────────────── */}
      {links.scholarships || links.windows ? <View style={styles.quickLinks}>
        {links.scholarships ? <TouchableOpacity
          accessibilityRole="button"
          onPress={() => opportunitiesNav.scholarships(router)}
          activeOpacity={0.85}
          style={[styles.quickLink, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
        >
          <Feather name="award" size={14} color={colors.accentRole.status} style={{ marginRight: Spacing.xs }} />
          <Text style={[styles.quickLinkText, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>
            Scholarships
          </Text>
        </TouchableOpacity> : null}
        {links.windows ? <TouchableOpacity
          accessibilityRole="button"
          onPress={() => opportunitiesNav.windows(router)}
          activeOpacity={0.85}
          style={[styles.quickLink, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}
        >
          <Feather name="calendar" size={14} color={colors.accentRole.action} style={{ marginRight: Spacing.xs }} />
          <Text style={[styles.quickLinkText, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>
            Application windows
          </Text>
        </TouchableOpacity> : null}
      </View> : null}

      {/* ── Search ──────────────────────────────────────────── */}
      {all.length > 1 ? (
        <SearchBar value={query} onChangeText={setQuery} placeholder="Search by title or organisation" />
      ) : null}

      {/* ── Filter chips ────────────────────────────────────── */}
      {groups.length ? (
        <View style={styles.filterRail}>
          {groups.map((group) => (
            <View key={group.key} style={styles.filterGroup}>
              <Text style={[styles.filterLabel, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>{group.title}</Text>
              <View style={styles.chipRow}>
                {group.options.map((opt) => (
                  <FilterChip
                    key={opt.label}
                    label={opt.label}
                    active={filter[group.key] === opt.value}
                    onPress={() => setFilter((f) => ({ ...f, [group.key]: opt.value }))}
                  />
                ))}
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {/* ── Results ─────────────────────────────────────────── */}
      <View style={styles.results}>
        <DataStateView state={state} empty={(d) => !narrowed && d.length === 0}
          emptyTitle="No opportunities yet"
          emptyBody="Listings appear here once they have been checked. Until then, you can explore fields and the jobs in them."
          spinnerOnPending={!state.data} onRetry={loadOpportunities}>
          {(listed) => {
            const opportunities = words ? listed.filter((item) => matches(item, words)) : listed;
            const older = words && listed.length >= MOST_LISTED ? <Text style={[styles.subtitle, { color: colors.textRole.secondary }]}>{`This searches the newest ${MOST_LISTED} listings. A filter can bring up older ones.`}</Text> : null;
            return opportunities.length === 0 ? (
              <View style={styles.noMatch}>
                <Text accessibilityLiveRegion="polite" style={[styles.subtitle, { color: colors.textRole.primary }]}>No opportunities match that.</Text>
                {older}
                <WayOn label="Show all opportunities" onPress={clear} />
              </View>
            ) : (
            <>{older}<View style={[styles.cards, (isDesktop || isTablet) ? styles.cardsGrid : undefined]}>
              {opportunities.map((o, i) => (
                <View key={o.id} style={(isDesktop || isTablet) ? styles.cardWrap : undefined}>
                  <StaggerReveal index={i}>
                    <OpportunityCard
                      opportunity={o}
                      onPress={() => opportunitiesNav.opportunity(router, o.id)}
                      subscribeSlot={
                        <SubscribeButton target="opportunity" targetId={o.id} />
                      }
                    />
                  </StaggerReveal>
                </View>
              ))}
            </View></>
            );
          }}
        </DataStateView>
        {(state.status === "real" || state.status === "coming_soon") && !narrowed && !state.data?.length ? (
          <WayOn label="Browse fields and jobs" onPress={() => router.push("/(tabs)/explore/domains" as never)} />
        ) : null}
      </View>
    </ScrollView>
  );
}

function WayOn({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.guestAction}>
      <Text style={[styles.guestActionText, { color: colors.accentRole.action }]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default OpportunitiesScreen;

const styles = StyleSheet.create({
  guestScroll: { flexGrow: 1, padding: Spacing.xl, justifyContent: "center" },
  guestCard: { width: "100%", maxWidth: 680, alignSelf: "center", borderWidth: 1, borderRadius: Radius.xl, padding: Spacing.xl, gap: Spacing.sm },
  guestIcon: { width: 52, height: 52, borderRadius: Radius.md, alignItems: "center", justifyContent: "center", marginBottom: Spacing.xs },
  guestTitle: { fontSize: FontSize.xl, lineHeight: FontSize.xl * 1.18 },
  guestBody: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5, marginBottom: Spacing.sm },
  guestAction: { minHeight: TOUCH_TARGET_MIN, justifyContent: "center", alignSelf: "flex-start", paddingVertical: Spacing.xs },
  guestActionText: { fontSize: FontSize.md, ...CompassFonts.bodySemibold },
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.sm,
    flexGrow: 1,
  },
  hero: { gap: 4, marginBottom: Spacing.xs },
  eyebrow: {
    fontSize: FontSize.md,
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  heading: {
    fontSize: FontSize.display,
    lineHeight: FontSize.display * 1.15,
  },
  subtitle: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.4,
    marginTop: 4,
  },

  // ── Quick links ──────────────────────────────────────────
  quickLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  quickLink: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    minHeight: TOUCH_TARGET_MIN,
  },
  quickLinkText: { fontSize: FontSize.md },

  // ── Filter rail ──────────────────────────────────────────
  filterRail: {
    gap: Spacing.sm,
  },
  filterGroup: {
    gap: Spacing.xs,
  },
  filterLabel: {
    fontSize: FontSize.md,
    letterSpacing: 0.7,
    textTransform: "uppercase",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },

  // ── Results ──────────────────────────────────────────────
  noMatch: { gap: Spacing.xs },
  results: { marginTop: Spacing.xs },
  cards: { gap: Spacing.sm },
  cardsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  cardWrap: {
    flexBasis: 320,
    flexGrow: 1,
    minWidth: 280,
  },
});
