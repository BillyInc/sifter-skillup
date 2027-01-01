/**
 * ProgrammeCompareScreen — side-by-side programme comparison.
 *
 * Students search, pick up to four programmes, and see a side-by-side
 * decision view: domain match counts, top linked domains and build paths.
 *
 * Phase 10 redesign: editorial header, responsive card grid, responsive
 * 2-column desktop layout, section nav, all legacy tokens migrated.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Feather } from "@expo/vector-icons";
import {
  DataStateView,
  DomainChip,
  ListRow,
  SearchBar,
  SectionLabel,
  NotesWidget,
} from "@/components/careerIntelligence";
import { careerData, couldNotBeRead } from "@/lib/careerData";
import { useExploreNav } from "@/lib/exploreNav";
import { displayAward } from "@/lib/programmeAward";
import { useResponsive } from "@/hooks/useResponsive";
import {
  error,
  pending,
  type DataState,
  type DomainMatchType,
  type Programme,
  type ProgrammeSearchResult,
} from "@/types/career";
import {
  CompassFonts,
  FontSize,
  Radius,
  Spacing,
  useTheme,
  type ColorPalette,
} from "@/theme";
import { focusOn } from "@/screens/myworld/planUi";
import CareerDisclaimer from "@/components/careerIntelligence/CareerDisclaimer";

const MAX_COMPARE = 4;
const MIN_QUERY = 2;
const NOT_READ = "We could not load this programme.";
const FIELDS_NOT_READ = "We could not load the fields of this programme.";

type ComparedProgramme = {
  id: string;
  programme: DataState<Programme>;
  /** Known also when the programme itself could not be read. */
  name?: string;
};

function readIds(raw: string | string[] | undefined): string[] {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return [];
  return value
    .split(",")
    .map((id) => decodeURIComponent(id.trim()))
    .filter(Boolean)
    .slice(0, MAX_COMPARE);
}

function matchCounts(programme?: Programme | null): Record<DomainMatchType, number> {
  const counts: Record<DomainMatchType, number> = {
    direct: 0,
    functional: 0,
    adjacent: 0,
  };
  for (const link of programme?.domains ?? []) counts[link.matchType] += 1;
  return counts;
}

/** An id is of the curriculum register, or of a programme that only JAMB lists. */
async function readProgramme(id: string): Promise<Omit<ComparedProgramme, "id">> {
  const own = await careerData.getProgrammeForStudent(id);
  if (own.status === "real" && own.data) return { programme: own };
  const jamb = await careerData.getJambProgramme(id);
  if (jamb.status !== "real" || !jamb.data) return { programme: couldNotBeRead(own) || couldNotBeRead(jamb) ? error(NOT_READ) : own };
  const { jambName, studentName, qualification, degreeType } = jamb.data;
  const name = studentName || jambName;
  const links = await careerData.getJambProgrammeDomains(id);
  if (links.status !== "real" || !links.data) return { name, programme: couldNotBeRead(links) ? error(FIELDS_NOT_READ) : { ...links, data: null } };
  return { name, programme: {
    status: "real",
    data: {
      id,
      name: jambName,
      displayName: name,
      discipline: "", // JAMB lists faculties, which students are not shown
      institutionType: "university",
      qualification: qualification || degreeType || undefined,
      domains: links.data.domains,
    },
    meta: jamb.meta,
  } };
}

export default function ProgrammeCompareScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const resp = useResponsive();
  const params = useLocalSearchParams<{ ids?: string | string[] }>();
  const seeded = useMemo(() => readIds(params.ids), [params.ids]);
  const hydratedSeedRef = useRef(false);

  const [selectedIds, setSelectedIds] = useState<string[]>(seeded);
  const [query, setQuery] = useState("");
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [search, setSearch] = useState<DataState<ProgrammeSearchResult[]> | null>(null);
  /** The names that the search gave. */
  const foundNames = useRef(new Map<string, string>());
  const [items, setItems] = useState<ComparedProgramme[]>([]);

  useEffect(() => {
    if (hydratedSeedRef.current) return;
    hydratedSeedRef.current = true;
    setSelectedIds(seeded);
  }, [seeded]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < MIN_QUERY) {
      setSearch(null);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      const result = await careerData.searchProgrammes(q);
      if (active) setSearch(result);
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, searchAttempt]);

  useEffect(() => {
    let active = true;
    (async () => {
      const rows = await Promise.all(
        selectedIds.map(async (id) => ({ id, name: foundNames.current.get(id), ...await readProgramme(id) })),
      );
      if (active) setItems(rows);
    })();
    return () => { active = false; };
  }, [selectedIds]);

  const readOneAgain = async (id: string) => {
    const put = (read: Omit<ComparedProgramme, "id">) =>
      setItems((rows) => rows.map((row) => (row.id === id ? { ...row, ...read } : row)));
    put({ programme: pending("Loading programme details...") });
    put(await readProgramme(id));
  };

  const canAdd = selectedIds.length < MAX_COMPARE;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const addProgramme = ({ id, name }: ProgrammeSearchResult) => {
    if (!canAdd || selectedSet.has(id)) return;
    foundNames.current.set(id, name);
    setSelectedIds((ids) => [...ids, id].slice(0, MAX_COMPARE));
    setQuery("");
    setSearch(null);
  };

  const removeProgramme = (id: string) => {
    setSelectedIds((ids) => ids.filter((item) => item !== id));
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/explore" as any);
  };

  const isDesktop = resp.isDesktop && resp.isWeb;
  const isTablet = resp.isTablet;

  const cardWidth = isDesktop ? "23%" : isTablet ? "48%" : "100%";

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.surface.base }}
      contentContainerStyle={styles.scroll}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {/* ── Back link ────────────────────────────────────────── */}
      <TouchableOpacity onPress={goBack} hitSlop={10} style={styles.back}>
        <Text style={[styles.backText, { color: colors.textRole.secondary }, CompassFonts.bodySemibold]}>
          Explore / Compare
        </Text>
      </TouchableOpacity>

      {/* ── Editorial hero ───────────────────────────────────── */}
      <View style={styles.hero}>
        <Text style={[styles.eyebrow, { color: colors.textRole.muted }, CompassFonts.bodySemibold]}>
          COMPARE
        </Text>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.displaySemi, { color: colors.textRole.primary }]}>
          Compare programmes side by side
        </Text>
        <Text style={[styles.lede, { color: colors.textRole.secondary }]}>
           Pick two to four programmes and compare the fields and build paths they
           open. This is a decision view, not a database export.
        </Text>
      </View>

      {/* ── Search ───────────────────────────────────────────── */}
      <SearchBar
        value={query}
        onChangeText={setQuery}
        scope="Programmes"
        placeholder={canAdd ? "Search programme to add" : "Remove one to add another"}
        editable={canAdd}
      />

      {search ? (
        <DataStateView
          state={search}
          onRetry={() => setSearchAttempt((value) => value + 1)}
          empty={(rows) => rows.length === 0}
          emptyTitle="No programme matches"
          emptyBody="Try the standard programme name, like Nursing or Computer Science."
          compact
        >
          {(rows) => (
            <View style={styles.searchResults}>
              {rows.slice(0, 8).map((row) => {
                const added = selectedSet.has(row.id);
                return (
                  <ListRow
                    key={row.id}
                    title={row.name}
                    subtitle={row.discipline ?? row.institutionType}
                    meta={added ? "Added" : "Select to compare"}
                    icon="book-open"
                    selected={added}
                    locked={!canAdd && !added}
                    onPress={() => addProgramme(row)}
                  />
                );
              })}
            </View>
          )}
        </DataStateView>
      ) : null}

      {/* ── Empty state ────────────────────────────────────── */}
      {selectedIds.length < 2 ? (
        <View style={[styles.emptyCard, { borderColor: colors.borderRole.subtle }]}>
          <Feather name="columns" size={24} color={colors.textRole.muted} />
          <Text style={[styles.emptyTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]}>
            Add at least two programmes
          </Text>
          <Text style={[styles.emptyBody, { color: colors.textRole.secondary }]}>
            Search above to build a comparison. Guests can inspect the view, but
            saving comparisons belongs in an account.
          </Text>
        </View>
      ) : (
        /* ── Side-by-side comparison grid ───────────────────── */
        <View style={styles.compareWrap}>
          {items.filter((item) => selectedSet.has(item.id)).map((item) => (
            <View key={item.id} style={[styles.card, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle, width: cardWidth }]}>
              <ProgrammeCompareCard
                item={item}
                onRemove={() => removeProgramme(item.id)}
                onRetry={() => void readOneAgain(item.id)}
                colors={colors}
                router={router}
              />
            </View>
          ))}
        </View>
      )}
      <CareerDisclaimer variant="footer" />
    </ScrollView>
  );
}

function ProgrammeCompareCard({
  item,
  onRemove,
  onRetry,
  colors,
  router,
}: {
  item: ComparedProgramme;
  onRemove: () => void;
  onRetry: () => void;
  colors: ColorPalette;
  router: ReturnType<typeof useRouter>;
}) {
  const exploreNav = useExploreNav();
  const programme = item.programme.status === "real" ? item.programme.data : null;
  const name = programme?.displayName ?? programme?.name ?? item.name;
  const topDomains = programme?.domains.slice(0, 5) ?? [];
  const counts = matchCounts(programme);
  const title = useRef<Text>(null);
  /** The button goes away while the programme is read, so the keyboard waits on this card's name. */
  const tryAgain = () => {
    focusOn(title.current);
    onRetry();
  };
  return (
    <View style={styles.cardContent}>
      {/* The name and the remove button are there whatever is known about the programme. */}
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text ref={title} style={[styles.cardTitle, { color: colors.textRole.primary }, CompassFonts.bodySemibold]} numberOfLines={2}>
            {name ?? "Name not available"}
          </Text>
          {programme ? (
            <Text style={[styles.cardMeta, { color: colors.textRole.muted }]} numberOfLines={1}>
              {/* displayAward, not the raw column — otherwise comparing
                  MBBS against Computer Science shows "B.Sc" here and
                  "MBBS/MBChB" on the programme page for the same row. */}
              {[
                displayAward(programme.name, programme.qualification),
                programme.discipline,
                programme.institutionType,
              ]
                .filter(Boolean)
                .join(" · ")}
            </Text>
          ) : null}
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`Remove ${name ?? "this programme"} from the comparison`}
          onPress={onRemove}
          style={styles.removeBtn}
        >
          <Feather name="x" size={14} color={colors.textRole.muted} />
        </TouchableOpacity>
      </View>
      <DataStateView state={item.programme} onRetry={tryAgain}>
        {(found) => (
          <>
            {topDomains.length ? (
              <>
                {/* Domain match metrics */}
                <View style={styles.metrics}>
                  <MiniMetric label="Directly connected" value={counts.direct} colors={colors} accent={colors.accentRole.action} />
                  <MiniMetric label="Related" value={counts.functional} colors={colors} accent={colors.demand} />
                  <MiniMetric label="Another direction" value={counts.adjacent} colors={colors} accent={colors.textRole.muted} />
                </View>

                {/* Top linked domains */}
                <View style={styles.domainSection}>
                  <SectionLabel>Top fields</SectionLabel>
                  <View style={styles.domainChips}>
                    {topDomains.map((domain) => (
                      <DomainChip
                        key={domain.domainId}
                        label={domain.domainName}
                        matchType={domain.matchType}
                        elite={domain.eliteFlag}
                        onPress={() => exploreNav.domain(router, domain.domainId)}
                      />
                    ))}
                  </View>
                </View>
              </>
            ) : (
              <Text style={[styles.noFields, { color: colors.textRole.secondary }]}>
                No fields are recorded for this programme yet, so there is nothing to compare here. You can still open its page.
              </Text>
            )}

            {/* Actions */}
            <View style={styles.actions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => exploreNav.programme(router, found.id)}
                style={[styles.actionBtn, { backgroundColor: colors.accentRole.action }]}
              >
                <Text style={styles.actionBtnText}>Open programme</Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => exploreNav.entrepreneurship(router)}
              >
                <Text style={[styles.actionLink, { color: colors.accentRole.action }, CompassFonts.bodySemibold]}>
                  Build path →
                </Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </DataStateView>
    </View>
  );
}

function MiniMetric({
  label,
  value,
  colors,
  accent,
}: {
  label: string;
  value: number;
  colors: ColorPalette;
  accent: string;
}) {
  return (
    <View style={[styles.metric, { backgroundColor: colors.surface.subtle }]}>
      <Text style={[styles.metricValue, CompassFonts.data, { color: accent }]}>{value}</Text>
      <Text style={[styles.metricLabel, { color: colors.textRole.muted }, CompassFonts.bodyMedium]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
    flexGrow: 1,
  },
  back: { paddingVertical: 4 },
  backText: { fontSize: FontSize.xs },

  // ── Hero ──────────────────────────────────────────────────
  hero: { gap: 4, marginBottom: Spacing.sm },
  eyebrow: {
    fontSize: FontSize.xs,
    letterSpacing: 0.9,
  },
  title: {
    fontSize: FontSize.xxl,
    lineHeight: FontSize.xxl * 1.16,
  },
  lede: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    marginTop: 4,
  },

  // ── Search ────────────────────────────────────────────────
  searchResults: { gap: Spacing.sm },

  // ── Empty ─────────────────────────────────────────────────
  emptyCard: {
    alignItems: "center",
    gap: Spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.xxl,
    marginTop: Spacing.md,
  },
  emptyTitle: { fontSize: FontSize.lg, textAlign: "center" },
  emptyBody: {
    fontSize: FontSize.sm,
    lineHeight: FontSize.sm * 1.5,
    textAlign: "center",
    maxWidth: 400,
  },

  // ── Comparison grid ───────────────────────────────────────
  compareWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
    alignItems: "stretch",
    marginTop: Spacing.md,
  },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    flexGrow: 1,
    minWidth: 240,
  },
  cardContent: { gap: Spacing.md },
  cardTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  cardTitle: { fontSize: FontSize.md },
  cardMeta: { fontSize: FontSize.xs, marginTop: 2 },
  removeBtn: {
    width: 44,
    height: 44,
    marginTop: -Spacing.sm,
    marginRight: -Spacing.sm,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Metrics ───────────────────────────────────────────────
  metrics: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  metric: {
    flex: 1,
    borderRadius: Radius.sm,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    alignItems: "center",
    gap: 2,
  },
  metricValue: { fontSize: FontSize.lg },
  metricLabel: { fontSize: FontSize.xs },

  noFields: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },

  // ── Domains ───────────────────────────────────────────────
  domainSection: { gap: Spacing.xs },
  domainChips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },

  // ── Admission ─────────────────────────────────────────────
  admissionLine: {
    borderRadius: Radius.sm,
    padding: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
  },
  admissionText: { fontSize: FontSize.xs, flex: 1, lineHeight: FontSize.xs * 1.4 },

  // ── Actions ───────────────────────────────────────────────
  actions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: Spacing.md,
  },
  actionBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.sm,
    alignItems: "center",
  },
  actionBtnText: {
    color: "#fff",
    fontSize: FontSize.sm,
    fontFamily: "Inter_600SemiBold",
  },
  actionLink: { fontSize: FontSize.sm },
});
