/**
 * CareerChangerScreen — the PIVOT experience ("fields you can move into").
 *
 * Someone studied or worked in field X and wants to change direction. They
 * tell us their background field (via a debounced `searchCareer` box that
 * surfaces matching DOMAINS as tappable chips, or a pre-seeded `from` route
 * param), and we call `getPivot` to rank the fields their existing skills
 * transfer into, with an honest overlap strength and the shared skills.
 *
 * The tone is encouraging but honest: a big jump is named as a big jump. No
 * faked rows — every data-driven block is wrapped in <DataStateView>.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { DataStateView } from "@/components/careerIntelligence";
import { SifterCard, PressableCard, ProgressBar } from "@/components/ui";
import { careerData } from "@/lib/careerData";
import { useExploreNav, type ExploreNav } from "@/lib/exploreNav";
import {
  comingSoon,
  pending,
  type DataState,
  type PivotResult,
  type CareerSearchResult,
} from "@/types/career";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  FontWeight,
  CompassFonts,
  type ColorPalette,
} from "@/theme";
import CareerDisclaimer from "@/components/careerIntelligence/CareerDisclaimer";

const SEARCH_DEBOUNCE_MS = 250;
/** Below this overlap the top move is an honest stretch, not a neighbour. */
const STRETCH_THRESHOLD = 0.15;
/** How many shared-skill chips to surface per move before eliding. */
const MAX_SHARED_SKILLS = 4;

type BackgroundDomain = { id: string; name: string };
function goBackOrExplore(router: ReturnType<typeof useRouter>, base: string) {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(base as never);
}

export function CareerChangerScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const exploreNav = useExploreNav();
  const params = useLocalSearchParams<{ from?: string }>();

  // The chosen background domain drives the pivot lookup. Seeded from `from`.
  const seededFrom = typeof params.from === "string" ? params.from : undefined;
  const [background, setBackground] = useState<BackgroundDomain | null>(
    seededFrom ? { id: seededFrom, name: seededFrom } : null,
  );

  // Search box state (for background selection) → domain chips.
  const [query, setQuery] = useState("");
  const [searchState, setSearchState] = useState<DataState<CareerSearchResult>>(
    () => ({ status: "real", data: { domains: [], roles: [], programmes: [] } }),
  );

  // Pivot result (background → fields you can move into).
  const [pivotAttempt, setPivotAttempt] = useState(0);
  const [pivotState, setPivotState] = useState<DataState<PivotResult>>(() =>
    comingSoon<PivotResult>(),
  );

  // ── Debounced search ────────────────────────────────────────
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const q = query.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (q.length < 2) {
      setSearchState({
        status: "real",
        data: { domains: [], roles: [], programmes: [] },
      });
      return;
    }
    debounceRef.current = setTimeout(async () => {
      const result = await careerData.searchCareer(q);
      setSearchState(result);
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  // ── Pivot lookup whenever the background domain changes ──────
  useEffect(() => {
    if (!background) {
      setPivotState(comingSoon<PivotResult>());
      return;
    }
    let active = true;
    setPivotState(pending<PivotResult>());
    (async () => {
      const result = await careerData.getPivot(background.id);
      if (active) setPivotState(result);
    })();
    return () => {
      active = false;
    };
  }, [background, pivotAttempt]);

  const domainMatches = useMemo(
    () => searchState.data?.domains ?? [],
    [searchState.data],
  );

  function chooseDomain(d: { id: string; name: string }) {
    setBackground({ id: d.id, name: d.name });
    setQuery("");
    setSearchState({
      status: "real",
      data: { domains: [], roles: [], programmes: [] },
    });
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <TouchableOpacity
        onPress={() => goBackOrExplore(router, exploreNav.base)}
        hitSlop={10}
        style={styles.back}
      >
        <Text style={[styles.backText, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>← Back</Text>
      </TouchableOpacity>

      <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>
        CAREER CHANGE
      </Text>
      <Text style={[styles.title, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        Domains you can move into
      </Text>

      {/* ── Background picker ─────────────────────────────────── */}
      <View style={styles.pickerBlock}>
        <Text style={[styles.pickerLabel, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
          What did you study or do?
        </Text>
        <Text style={[styles.pickerHelp, { color: colors.textRole.muted }, CompassFonts.body]}>
          Tell us your background domain and we&apos;ll find the domains your existing
          skills transfer into.
        </Text>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.surface.base, borderColor: colors.borderRole.subtle },
          ]}
        >
          <Text style={styles.searchIcon}>🔎</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="e.g. Accounting, Nursing, Law…"
            placeholderTextColor={colors.textRole.muted}
            style={[styles.searchInput, { color: colors.textRole.primary }, CompassFonts.body]}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Text style={[styles.clear, { color: colors.textRole.muted }, CompassFonts.bodyBold]}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Domain chips from the search — only while typing. */}
        {query.trim().length >= 2 ? (
          <DataStateView
            state={searchState}
            empty={() => domainMatches.length === 0}
            emptyTitle="No matching domains"
            emptyBody="Try another word for what you studied or did."
            compact
          >
            {() => (
              <View style={styles.chips}>
                {domainMatches.map((d) => (
                  <TouchableOpacity
                    key={d.id}
                    onPress={() => chooseDomain(d)}
                    activeOpacity={0.7}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: `${colors.accentRole.action}14`,
                        borderColor: colors.borderRole.subtle,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: colors.textRole.primary }, CompassFonts.bodyBold]}>
                      {d.name}
                    </Text>
                    {d.cluster ? (
                      <Text
                        style={[styles.chipCluster, { color: colors.textRole.muted }, CompassFonts.body]}
                      >
                        {d.cluster}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </DataStateView>
        ) : null}

        {/* Current selection pill. */}
        {background ? (
          <View style={styles.selectedRow}>
            <View
              style={[
                styles.selectedPill,
                { backgroundColor: `${colors.accentRole.success}14`, borderColor: colors.accentRole.success },
              ]}
            >
              <Text style={[styles.selectedText, { color: colors.accentRole.success }, CompassFonts.bodyBold]}>
                Background: {pivotState.data?.fromDomain.id === background.id ? pivotState.data.fromDomain.name : background.name}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setBackground(null)}
              hitSlop={8}
              activeOpacity={0.7}
            >
              <Text style={[styles.change, { color: colors.accentRole.action }, CompassFonts.bodyBold]}>
                Change
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {!background ? (
        <IntroCard colors={colors} />
      ) : (
        <View style={styles.results}>
          <DataStateView
            state={pivotState}
            spinnerOnPending
            onRetry={() => setPivotAttempt((value) => value + 1)}
            empty={(d) => d.moves.length === 0}
            emptyTitle="No domains to suggest yet"
            emptyBody="We do not have skill overlaps recorded for this domain yet."
          >
            {(data) => <PivotResults data={data} colors={colors} router={router} />}
          </DataStateView>
        </View>
      )}
      <CareerDisclaimer variant="footer" />
    </ScrollView>
  );
}

/** Friendly explainer shown before a background field is chosen. */
function IntroCard({ colors }: { colors: ColorPalette }) {
  return (
    <SifterCard style={styles.introCard}>
      <Text style={styles.introIcon}>🧭</Text>
      <Text style={[styles.introTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        Changing direction isn&apos;t starting from zero
      </Text>
      <Text style={[styles.introBody, { color: colors.textRole.secondary }, CompassFonts.body]}>
        Pick the domain you studied or worked in above. We will list the domains
        that share skills with it, ordered by overlap, and show which skills
        carry over. Some are close; others would mean learning much more.
      </Text>
    </SifterCard>
  );
}

type PivotRouter = Parameters<ExploreNav["domain"]>[0];

function PivotResults({
  data,
  colors,
  router,
}: {
  data: PivotResult;
  colors: ColorPalette;
  router: PivotRouter;
}) {
  const exploreNav = useExploreNav();
  const topOverlap = data.moves[0]?.overlapScore ?? 0;
  const isStretch = topOverlap < STRETCH_THRESHOLD;

  return (
    <View style={styles.results}>
      <Text accessibilityRole="header" style={[styles.introTitle, { color: colors.textRole.primary }, CompassFonts.displayBold]}>
        From {data.fromDomain.name}
      </Text>

      {/* Honest distance banner. */}
      <View
        style={[
          styles.banner,
          {
            backgroundColor: isStretch ? `${colors.accentRole.status}14` : `${colors.accentRole.success}14`,
            borderColor: isStretch ? colors.accentRole.status : colors.accentRole.success,
          },
        ]}
      >
        <Text style={styles.bannerIcon}>{isStretch ? "💪" : "✨"}</Text>
        <Text
          style={[
            styles.bannerText,
            { color: isStretch ? colors.accentRole.status : colors.accentRole.success }, CompassFonts.bodyMedium,
          ]}
        >
          {isStretch
            ? "These are meaningful stretches — expect real re-skilling. The overlap below shows how much of a head start you already have."
            : "These domains share skills with your background. The strongest overlap is at the top."}
        </Text>
      </View>

      {data.moves.map((move) => {
        const pct = Math.round(move.overlapScore * 100);
        const shared = move.sharedSkills.slice(0, MAX_SHARED_SKILLS);
        const extra = move.sharedSkills.length - shared.length;
        const barColor =
          move.overlapScore >= 0.4
            ? colors.accentRole.success
            : move.overlapScore >= STRETCH_THRESHOLD
              ? colors.accentRole.status
              : colors.accentRole.warning;

        return (
          <PressableCard
            key={move.domainId}
            onPress={() => exploreNav.domain(router, move.domainId)}
          >
            <View style={styles.moveCard}>
              <View style={styles.moveHeader}>
                <View style={styles.moveTitleWrap}>
                  <Text
                    style={[styles.moveName, { color: colors.textRole.primary }, CompassFonts.displayBold]}
                    numberOfLines={2}
                  >
                    {move.domainName}
                  </Text>
                  {move.cluster ? (
                    <Text
                      style={[styles.moveCluster, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}
                    >
                      {move.cluster}
                    </Text>
                  ) : null}
                </View>
              </View>

              {/* Overlap strength. */}
              <View style={styles.overlapRow}>
                <ProgressBar
                  progress={move.overlapScore}
                  color={barColor}
                  height={6}
                  animate={false}
                  style={styles.overlapBar}
                />
                <Text style={[styles.overlapPct, { color: barColor }]}>
                  {pct}% skill match
                </Text>
              </View>

              {/* Shared skills that carry over. */}
              {shared.length > 0 ? (
                <View style={styles.sharedWrap}>
                  <Text style={[styles.sharedLabel, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>
                    shared:
                  </Text>
                  {shared.map((s) => (
                    <View
                      key={s}
                      style={[
                        styles.sharedChip,
                        { backgroundColor: colors.surface.subtle },
                      ]}
                    >
                      <Text
                        style={[styles.sharedChipText, { color: colors.textRole.secondary }, CompassFonts.bodyMedium]}
                      >
                        {s}
                      </Text>
                    </View>
                  ))}
                  {extra > 0 ? (
                    <Text style={[styles.sharedMore, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>
                      +{extra} more
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          </PressableCard>
        );
      })}
    </View>
  );
}

export default CareerChangerScreen;

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  back: { paddingVertical: 4 },
  backText: { fontSize: FontSize.md, fontWeight: FontWeight.bold },
  eyebrow: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.heavy,
    letterSpacing: 1,
    marginTop: Spacing.sm,
  },
  title: {
    fontSize: FontSize.display,
    fontWeight: FontWeight.black,
    lineHeight: FontSize.display * 1.15,
  },

  // Picker
  pickerBlock: { gap: Spacing.sm, marginTop: Spacing.sm },
  pickerLabel: { fontSize: FontSize.lg, fontWeight: FontWeight.heavy },
  pickerHelp: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  searchIcon: { fontSize: FontSize.md },
  searchInput: {
    flex: 1,
    fontSize: FontSize.md,
    paddingVertical: 2,
  },
  clear: { fontSize: FontSize.md, fontWeight: FontWeight.bold },

  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  chip: {
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: 2,
  },
  chipText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  chipCluster: { fontSize: FontSize.xs },

  selectedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  selectedPill: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  selectedText: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },
  change: { fontSize: FontSize.sm, fontWeight: FontWeight.bold },

  // Results
  results: { gap: Spacing.md, marginTop: Spacing.sm },
  banner: {
    flexDirection: "row",
    gap: Spacing.sm,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  bannerIcon: { fontSize: FontSize.lg },
  bannerText: {
    flex: 1,
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    fontWeight: FontWeight.medium,
  },

  // Intro
  introCard: { gap: Spacing.sm, alignItems: "flex-start", marginTop: Spacing.sm },
  introIcon: { fontSize: 26 },
  introTitle: { fontSize: FontSize.lg, fontWeight: FontWeight.black },
  introBody: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.6,
  },

  // Move card (reused from PivotResults)
  moveCard: { padding: Spacing.md, gap: Spacing.sm },
  moveHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  moveTitleWrap: { flex: 1, gap: 2 },
  moveName: { fontSize: FontSize.lg, fontWeight: FontWeight.heavy },
  moveCluster: { fontSize: FontSize.xs, fontWeight: FontWeight.medium },
  overlapRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  overlapBar: { flex: 1 },
  overlapPct: { fontSize: FontSize.xs, fontWeight: FontWeight.heavy },

  sharedWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: Spacing.xs,
  },
  sharedLabel: {
    fontSize: FontSize.xs,
    fontWeight: FontWeight.bold,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  sharedChip: {
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  sharedChipText: { fontSize: FontSize.xs, fontWeight: FontWeight.medium },
  sharedMore: { fontSize: FontSize.xs, fontWeight: FontWeight.medium },
});
