import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { AdminShell } from "./AdminShell";
import { InterestQuestions } from "@/components/admin/InterestQuestions";
import { Feather } from "@expo/vector-icons";
import { a11yState, a11yToggle } from "@/components/onboarding/a11y";
import { API } from "@/lib/api";
import { buildLearningInterestCsv } from "@/lib/learningAnalyticsCsv";
import { describedBy, MetricDefinitionButton, MetricDefinitionPanel, useMetricDefinition } from "@/components/admin/MetricDefinition";
import { countDisplay, LEARNER_INTEREST_DEFINITIONS, ratioDisplay, type MetricDefinitionText, type RatioDisplay } from "@/lib/kpiDenominators";
import { useAuth } from "@/hooks/useAuth";
import { AdminOrganizationContext, AdminOrganizationStatusContext } from "@/hooks/useAdminOrganization";
import { institutionTypeLabel } from "@/lib/adminAudience";
import { withPlainProgrammeNames } from "@/lib/programmeName";
import { ADMIN_NAV_LABELS, LEARNER_INTEREST_ROLES } from "@/lib/adminNav";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, webContainer } from "@/theme";
import type { LearningInterestAnalytics, LearningInterestFilterOption, LearningInterestSchoolOption, LearningInterestSelection } from "@/types/learningAnalytics";

// One interactive-control height for every control on this screen (chips, the
// export button, the filter inputs, clear/remove buttons).
const TARGET_MIN = 44;
const WINDOWS = [7, 30, 90, 365] as const;
const TYPES = [
  ["all", "All choices"], ["programme", "Programmes"], ["institution", "Institutions"],
  ["domain", "Fields"], ["area", "Specialisations"], ["role", "Jobs"],
  ["tool", "Tools"], ["method", "Methods"], ["method_item", "Method-linked items"],
  ["research_design", "Combined designs"], ["skill", "Skills"],
  ["competency", "Competencies"], ["knowledge", "Knowledge"], ["certification", "Certifications"],
  ["other_learning_item", "Other learning items"],
] as const;

function filterKey(option: LearningInterestFilterOption): string {
  const keys: Record<string, string> = {
    programme: "programme_id", institution: "institution_id", domain: "domain_id",
    area: "area_id", role: "role_id", method: "method_id",
    research_design: "design_id", learner_stage: "learner_stage", state: "state",
    affiliation_school: "affiliation_school_id",
  };
  return keys[option.filter_type] ?? `item:${option.filter_type}`;
}

function filterLabel(type: string): string {
  if (type === "affiliation_school") return "Affiliated school";
  return type.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

// One column list drives the results table header AND every row, so a header can
// never sit over another column's values. Widths are defined once, here.
type SelectionMetricKey = "currently_selected_learners" | "current_contexts" | "learners" | "additions" | "removals" | "selected_contexts";
const SELECTION_METRICS: readonly { key: SelectionMetricKey; label: string }[] = [
  { key: "currently_selected_learners", label: "Selected now" },
  { key: "current_contexts", label: "Active contexts now" },
  { key: "learners", label: "Recent learners" },
  { key: "additions", label: "Adds" },
  { key: "removals", label: "Removes" },
  { key: "selected_contexts", label: "Recent route patterns" },
];
// Order of the stats on the narrow-layout cards (unchanged).
const CARD_METRIC_KEYS: readonly SelectionMetricKey[] = ["currently_selected_learners", "learners", "additions", "removals", "current_contexts", "selected_contexts"];
type ColumnKind = "choice" | "type" | "number" | "context";
const TABLE_COLUMNS: readonly { id: string; kind: ColumnKind; label: string; metric?: SelectionMetricKey }[] = [
  { id: "choice", kind: "choice", label: "Choice" },
  { id: "type", kind: "type", label: "Type" },
  ...SELECTION_METRICS.map((metric) => ({ id: metric.key, kind: "number" as const, label: metric.label, metric: metric.key })),
  { id: "context", kind: "context", label: "Route context" },
];
const NUMBER_COLUMN_WIDTH = 80;
const CHOICE_COLUMN_MIN = 180;
const CONTEXT_COLUMN_MIN = 160;
const COLUMN_BOX: Record<ColumnKind, object> = {
  choice: { flexGrow: 1, flexShrink: 0, flexBasis: CHOICE_COLUMN_MIN, minWidth: CHOICE_COLUMN_MIN, maxWidth: 360 },
  type: { width: 112, flexGrow: 0, flexShrink: 0 },
  number: { width: NUMBER_COLUMN_WIDTH, flexGrow: 0, flexShrink: 0 },
  context: { flexGrow: 1.4, flexShrink: 0, flexBasis: CONTEXT_COLUMN_MIN, minWidth: CONTEXT_COLUMN_MIN },
};
const TABLE_MIN_WIDTH = CHOICE_COLUMN_MIN + 112 + 6 * NUMBER_COLUMN_WIDTH + CONTEXT_COLUMN_MIN + (TABLE_COLUMNS.length - 1) * Spacing.sm;

// Table semantics are web-only: react-native-web renders them as role="table" etc.,
// and native keeps its plain views (these roles are not all in React Native's union).
const tableRole = (role: "table" | "row" | "columnheader" | "cell" | "rowheader"): object | null =>
  Platform.OS === "web" ? { role } : null;

// A horizontally scrolling area must be reachable and operable from the
// keyboard: on web it is a labelled region with a tab stop, so arrow keys scroll
// it. Native keeps its own scroll gestures (and must not receive tabIndex, which
// React Native maps onto `focusable`).
const scrollRegion = (label: string): object | null =>
  Platform.OS === "web" ? { role: "region", "aria-label": label, tabIndex: 0 } : null;

function SelectionsTable({ rows, colors }: { rows: LearningInterestSelection[]; colors: ReturnType<typeof useTheme>["colors"] }) {
  // The first column stays pinned while the rest scrolls under it. Its right edge is a
  // 1px border (a border, not a shadow, so forced-colors keeps it) that runs the full
  // height of the header and of each row: the cell stretches over the row's own
  // vertical padding with a matching negative margin, so the edge is one unbroken line.
  const pinned = { position: "sticky", left: 0, zIndex: 1, backgroundColor: colors.surface.raised, borderRightWidth: 1, borderRightColor: colors.borderRole.subtle, paddingRight: Spacing.sm, alignSelf: "stretch" };
  const stickyHead: object | null = Platform.OS === "web" ? { ...pinned, marginBottom: -Spacing.sm, paddingBottom: Spacing.sm } : null;
  const sticky: object | null = Platform.OS === "web" ? { ...pinned, marginVertical: -Spacing.md, paddingVertical: Spacing.md } : null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator accessibilityLabel="Scrollable learning choices table" {...scrollRegion("Scrollable learning choices table")} testID="learning-interest-selection-table" contentContainerStyle={styles.tableScroll}>
      <View style={styles.tableBox} {...tableRole("table")} accessibilityLabel="Learning choices selected now and recently">
        <View style={[styles.tableHeader, { borderBottomColor: colors.borderRole.subtle }]} {...tableRole("row")}>
          {TABLE_COLUMNS.map((column) => (
            <View key={column.id} testID={`learning-interest-th-${column.id}`} style={[COLUMN_BOX[column.kind], column.kind === "choice" ? stickyHead : null, column.kind === "number" ? styles.cellEnd : null]} {...tableRole("columnheader")}>
              <Text style={[styles.tableHead, { color: colors.textRole.secondary }, column.kind === "number" ? styles.cellTextEnd : null]}>{column.label}</Text>
            </View>
          ))}
        </View>
        {rows.map((row) => (
          <View key={`${row.entity_type}:${row.entity_id}`} testID="learning-interest-selection-row" style={[styles.tableRow, { borderBottomColor: colors.borderRole.subtle }]} {...tableRole("row")}>
            {TABLE_COLUMNS.map((column) => {
              const box = [COLUMN_BOX[column.kind], column.kind === "choice" ? sticky : null, column.kind === "number" ? styles.cellEnd : null];
              if (column.kind === "choice") return <View key={column.id} testID={`learning-interest-td-${column.id}`} style={box} {...tableRole("rowheader")}><Text style={[styles.rowText, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{row.entity_label}</Text></View>;
              if (column.kind === "type") return <View key={column.id} testID={`learning-interest-td-${column.id}`} style={box} {...tableRole("cell")}><Text style={[styles.tableText, styles.capitalize, { color: colors.textRole.secondary }]}>{filterLabel(row.entity_type)}</Text></View>;
              if (column.kind === "number") return <View key={column.id} testID={`learning-interest-td-${column.id}`} style={box} {...tableRole("cell")}><Text style={[styles.tableText, styles.cellTextEnd, { color: colors.textRole.primary }]}>{row[column.metric as SelectionMetricKey].toLocaleString()}</Text></View>;
              return <View key={column.id} testID={`learning-interest-td-${column.id}`} style={box} {...tableRole("cell")}><Text style={[styles.tableText, { color: colors.textRole.secondary }]}>{row.latest_context || "Multiple learning routes"}</Text></View>;
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function periodComparison(current: number | null, previous: number | null | undefined): string | null {
  if (current === null || current === undefined || previous === null || previous === undefined) return null;
  const difference = current - previous;
  if (difference === 0) return `No change vs previous period (${previous.toLocaleString()})`;
  const direction = difference > 0 ? "+" : "−";
  const magnitude = Math.abs(difference).toLocaleString();
  if (previous === 0) return `${direction}${magnitude} vs previous period; no activity then`;
  const percent = Math.round((difference / previous) * 100);
  return `${direction}${magnitude} (${percent > 0 ? "+" : ""}${percent}%) vs previous period`;
}

// "11/9" reads as 11 September or 9 November depending on the reader, so day
// labels spell the month: "9 Nov". Dates are the API's UTC calendar days.
const DAY_LABEL = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
function dayLabel(date: Date, fallback = ""): string {
  return Number.isNaN(date.getTime()) ? fallback : DAY_LABEL.format(date);
}

function chartBuckets(rows: LearningInterestAnalytics["daily_activity"], days: number) {
  if (days <= 7) return rows.map((row) => ({ key: row.day, label: dayLabel(new Date(`${row.day}T00:00:00Z`), row.day), additions: row.additions, removals: row.removals }));
  const monthly = days > 90;
  const buckets = new Map<string, { key: string; label: string; additions: number; removals: number }>();
  for (const row of rows) {
    const date = new Date(`${row.day}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) continue;
    let key: string;
    let label: string;
    if (monthly) {
      key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      label = new Intl.DateTimeFormat("en", { month: "short", year: "2-digit", timeZone: "UTC" }).format(date);
    } else {
      const mondayOffset = (date.getUTCDay() + 6) % 7;
      date.setUTCDate(date.getUTCDate() - mondayOffset);
      key = date.toISOString().slice(0, 10);
      label = dayLabel(date);
    }
    const bucket = buckets.get(key) ?? { key, label, additions: 0, removals: 0 };
    bucket.additions += row.additions ?? 0;
    bucket.removals += row.removals ?? 0;
    buckets.set(key, bucket);
  }
  return [...buckets.values()].sort((a, b) => a.key.localeCompare(b.key));
}

type CardExtras = { testPrefix?: string; definition?: MetricDefinitionText; display?: RatioDisplay; ratio?: RatioDisplay; unavailableNote?: string };

// One metric card. It owns its definition disclosure so each card opens and closes
// on its own, and it never prints a ratio over a zero or missing denominator:
// the caller passes a RatioDisplay (see kpiDenominators) and this only renders it.
function MetricCard({ title, value, detail, comparison, compact, colors, testPrefix = "learning-interest-metric", definition, display, ratio, unavailableNote }: CardExtras & {
  title: string; value: number | null; detail: string; comparison: string | null; compact: boolean; colors: ReturnType<typeof useTheme>["colors"];
}) {
  const def = useMetricDefinition();
  const numeral = display && display.kind !== "no_data" ? display.value : display ? "\u2014" : (value ?? 0).toLocaleString();
  // `display` replaces the numeral (cohort cards). `ratio` only adds a line under it, so a
  // real 0 stays "0" and the line says why there is nothing to compare it with.
  const line = display ?? ratio;
  const ratioLine = line ? ((line.kind === "unavailable" || line.kind === "no_total") && unavailableNote ? unavailableNote : line.detail) : "";
  // The label stays "<title>: <number>"; the "of N ..." line is its own text node right after it.
  const spoken = `${title}: ${numeral}`;
  return (
    <View testID={`${testPrefix}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} style={[styles.metric, compact ? styles.metricCompact : null, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
      <View style={styles.metricHead}>
        <Text style={[styles.metricTitle, styles.metricHeadText, CompassFonts.bodySemibold, { color: colors.textRole.secondary }]}>{title}</Text>
        {definition ? <MetricDefinitionButton title={title} open={def.open} toggle={def.toggle} close={def.close} panelId={def.panelId} /> : null}
      </View>
      <Text accessibilityLabel={spoken} {...(definition ? describedBy(def.panelId) : null)} style={[styles.metricValue, CompassFonts.displayBold, { color: colors.textRole.primary }]}>{numeral}</Text>
      {ratioLine ? <Text testID="learning-interest-denominator" style={[styles.comparison, CompassFonts.bodySemibold, { color: colors.textRole.secondary }]}>{ratioLine}</Text> : null}
      <Text style={[styles.help, CompassFonts.body, { color: colors.textRole.secondary }]}>{detail}</Text>
      {comparison ? <Text style={[styles.comparison, CompassFonts.bodySemibold, { color: colors.textRole.secondary }]}>{comparison}</Text> : null}
      {definition ? <MetricDefinitionPanel definition={definition} open={def.open} panelId={def.panelId} /> : null}
    </View>
  );
}

const REFUSED = "refused";
/** Someone whose seat does not open this page, verified or not. */
const SEAT_COPY = "Learner interest opens for the owner, administrators, deans, HODs and counsellors of a verified organisation. This account does not have that access. If it should, ask your organisation’s owner.";
/** The owner of an organisation still to be verified has nobody to ask, so say what opens it. */
const UNVERIFIED_OWNER_COPY = "Learner interest opens after your organisation is verified. Send or check your proof in Verification.";
const UNVERIFIED_MEMBER_COPY = "Learner interest opens after your organisation is verified. Its owner can check that in Verification.";
/** The role could not be read, so neither that it opens the page nor that it does not is claimed. */
const UNKNOWN_ROLE_COPY = "Learner interest opens after your organisation is verified, for its owner, administrators, deans, HODs and counsellors. We could not confirm your role. If you should have access, ask your organisation’s owner.";
const UNKNOWN_ROLE_VERIFIED_COPY = "Learner interest opens for the owner, administrators, deans, HODs and counsellors of a verified organisation. We could not confirm your role. If you should have access, ask your organisation’s owner.";
const NO_SEAT_COPY = "Learner interest opens after your organisation is verified, for its owner, administrators, deans, HODs and counsellors. Send or check your proof in Verification. If you had access before, your seat may be paused or removed: ask the organisation’s owner.";

export function LearningInterestScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const organizationStatus = useContext(AdminOrganizationStatusContext);
  const organization = useContext(AdminOrganizationContext);
  const refusedCopy = organizationStatus === "none" ? NO_SEAT_COPY
    : organization && !organization.role ? (organization.verificationStatus === "verified" ? UNKNOWN_ROLE_VERIFIED_COPY : UNKNOWN_ROLE_COPY)
      // Verification opens it only for a seat that may use it.
      : organization?.role && organization.verificationStatus !== "verified" && LEARNER_INTEREST_ROLES.includes(organization.role) ? (organization.role === "owner" ? UNVERIFIED_OWNER_COPY : UNVERIFIED_MEMBER_COPY)
        : SEAT_COPY;
  const { width } = useWindowDimensions();
  // The persistent admin rail consumes 264px on web. Header/content padding and
  // the page gutters leave roughly 935px for the nine-column table only above
  // a 1360px viewport; switch to cards before those columns are squeezed.
  const compactLayout = width < 1360;
  const [guideOpen, setGuideOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const platformScope = user?.is_internal_staff === true;
  const [days, setDays] = useState<number>(30);
  const [entityType, setEntityType] = useState("all");
  const [schoolOptions, setSchoolOptions] = useState<LearningInterestSchoolOption[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [schoolLoading, setSchoolLoading] = useState(!platformScope);
  const [schoolError, setSchoolError] = useState("");
  const [filterSearch, setFilterSearch] = useState("");
  const [filterOptions, setFilterOptions] = useState<LearningInterestFilterOption[]>([]);
  const [filterSearchLoading, setFilterSearchLoading] = useState(false);
  const [filterSearchError, setFilterSearchError] = useState("");
  const [selectedFilters, setSelectedFilters] = useState<LearningInterestFilterOption[]>([]);
  const [data, setData] = useState<LearningInterestAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const latestRequest = useRef(0);

  useEffect(() => {
    if (platformScope) return;
    let cancelled = false;
    setSchoolLoading(true);
    setSchoolError("");
    void API.getLearningInterestSchools()
      .then((result) => {
        if (cancelled) return;
        const options = result.schools ?? [];
        setSchoolOptions(options);
        setSchoolId((current) => current && options.some((option) => option.school_id === current)
          ? current
          : options.length === 1 ? options[0].school_id : "");
      })
      .catch((failure: { status?: number } | null) => {
        if (cancelled) return;
        setSchoolOptions([]);
        setSchoolId("");
        setSchoolError(failure?.status === 403
          ? REFUSED
          : "Could not load your verified institution access. Try refreshing the page.");
      })
      .finally(() => { if (!cancelled) setSchoolLoading(false); });
    return () => { cancelled = true; };
  }, [platformScope]);

  useEffect(() => {
    const query = filterSearch.trim();
    if (query.length < 2 || (!platformScope && !schoolId)) {
      setFilterOptions([]);
      setFilterSearchLoading(false);
      setFilterSearchError("");
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      setFilterSearchLoading(true);
      setFilterSearchError("");
      void API.getLearningInterestFilterOptions({ query, days, ...(!platformScope && schoolId ? { school_id: schoolId } : {}) })
        .then((result) => { if (!cancelled) setFilterOptions(withPlainProgrammeNames(result.options ?? [])); })
        .catch(() => { if (!cancelled) { setFilterOptions([]); setFilterSearchError("Could not load filter options. Try again in a moment."); } })
        .finally(() => { if (!cancelled) setFilterSearchLoading(false); });
    }, 250);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [filterSearch, days, platformScope, schoolId]);

  const contextFilters = useMemo(() => selectedFilters.reduce<Record<string, string>>((result, option) => {
    const key = filterKey(option);
    if (key.startsWith("item:")) {
      result.item_type = key.slice("item:".length);
      result.item_id = option.filter_id;
    } else {
      result[key] = option.filter_id;
    }
    return result;
  }, {}), [selectedFilters]);
  // With a verified school scope plus an affiliation-school facet, the cohort is the intersection.
  const affiliationFacetSet = !platformScope && Boolean(contextFilters.affiliation_school_id);

  const selectFilterOption = (option: LearningInterestFilterOption) => {
    const nextKey = filterKey(option);
    setSelectedFilters((current) => [
      ...current.filter((item) => {
        const currentKey = filterKey(item);
        return currentKey !== nextKey && !(nextKey.startsWith("item:") && currentKey.startsWith("item:"));
      }),
      option,
    ]);
    setFilterSearch("");
    setFilterOptions([]);
  };

  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    if (!moreOpen || (!platformScope && (schoolLoading || !schoolId))) {
      setData(null);
      setError("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const result = await API.getLearningInterestAnalytics({
        scope: platformScope ? "platform" : "school",
        days,
        ...(!platformScope && schoolId ? { school_id: schoolId } : {}),
        entity_type: entityType === "all" ? undefined : entityType,
        ...contextFilters,
      });
      if (requestId === latestRequest.current) setData(withPlainProgrammeNames(result));
    } catch (cause) {
      if (requestId === latestRequest.current) {
        setError(cause instanceof Error ? cause.message : "Could not load learner-interest analytics.");
      }
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [platformScope, days, entityType, contextFilters, moreOpen, schoolId, schoolLoading]);

  useEffect(() => {
    void load();
    return () => { latestRequest.current += 1; };
  }, [load]);

  const exportCsv = () => {
    if (Platform.OS !== "web" || !data) return;
    const schoolScopeLabel = schoolOptions.find((option) => option.school_id === schoolId)?.school_name;
    const appliedFilters = [
      ...selectedFilters.map((option) => `${filterLabel(option.filter_type)}: ${option.filter_label}`),
      ...(!platformScope && schoolScopeLabel ? [`Institution scope: ${schoolScopeLabel}`] : []),
    ];
    const csv = buildLearningInterestCsv(data, days, entityType === "all" ? "All choice types" : filterLabel(entityType), appliedFilters);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `levelup-learning-interest-${days}d-${data.updated_at.slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const activityBuckets = useMemo(() => chartBuckets(data?.daily_activity ?? [], days), [data, days]);
  const maxDaily = useMemo(() => Math.max(1, ...activityBuckets.flatMap((row) => [row.additions, row.removals])), [activityBuckets]);
  const subtitle = platformScope
    ? "Platform-wide, opt-in learning choices. Use this to prioritize routes, items and tools learners actually add."
    : "Aggregate choices from students affiliated with your institution who opted in to analytics. Individual student paths are not shown.";

  // Filter chip: a toggle button. Selected state is programmatic (aria-pressed on web,
  // accessibilityState on native) and visible without colour: a check glyph and a
  // thicker border, which survive forced-colors where fills are dropped.
  const chip = (label: string, selected: boolean, onPress: () => void) => (
    <TouchableOpacity key={label} onPress={onPress} accessibilityRole="button" {...a11yToggle(selected)}
      style={[styles.chip, selected ? styles.chipSelected : null, { minHeight: TARGET_MIN, borderColor: selected ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected ? colors.accentRole.action : colors.surface.raised }]}>
      <Text style={[styles.chipText, CompassFonts.bodySemibold, { color: selected ? colors.textRole.inverse : colors.textRole.primary }]}>{selected ? <Text accessible={false} aria-hidden>{"\u2713 "}</Text> : null}{label}</Text>
    </TouchableOpacity>
  );

  const optedInNote = platformScope ? "Opted-in total is not calculated in the platform-wide view. Filter by an affiliated school to see it." : "Opted-in total not available right now";
  const optedInRatio = (value: number | null, definition: MetricDefinitionText): CardExtras => ({
    definition,
    ratio: ratioDisplay(value, data?.opted_in_learners, { noun: "opted-in learners", noDataText: "No learners have opted in yet" }),
    unavailableNote: optedInNote,
  });
  const card = (title: string, value: number | null, detail: string, previous?: number | null, extras?: CardExtras) => (
    <MetricCard key={title} title={title} value={value} detail={detail} comparison={periodComparison(value, previous)} compact={compactLayout} colors={colors} {...extras} />
  );

  const guide = (
    <View style={{ gap: Spacing.xs }}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="How to read this" accessibilityState={{ expanded: guideOpen }} onPress={() => setGuideOpen((open) => !open)} style={styles.guideToggle}>
        <Text style={[CompassFonts.bodySemibold, { color: colors.accentRole.action, fontSize: FontSize.sm }]}>{guideOpen ? "▾" : "▸"} How to read this</Text>
      </TouchableOpacity>
      {guideOpen ? <View testID="learning-interest-guide" style={[styles.guideBody, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
        <Text style={[styles.guideHeading, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Current selections</Text>
        <Text style={[styles.guideText, CompassFonts.body, { color: colors.textRole.secondary }]}>Ranked first by the number of learners who currently have each choice active, then by recent activity. Current selections are not limited by the selected date window; adds and removals are. Current counts reflect active route-scoped selections by learners with current analytics consent; recent Add/Remove counts use the selected date window.</Text>
        <Text style={[styles.guideHeading, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Recent activity</Text>
        <Text style={[styles.guideText, CompassFonts.body, { color: colors.textRole.secondary }]}>These figures include only choices recorded while a learner had opted in to analytics. A zero means no matching opted-in choices were recorded; it does not prove that no learners are interested. The CSV retains daily rows; the chart groups them for readability, and these are selection edits, not course completion.</Text>
        <Text style={[styles.guideHeading, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Route patterns</Text>
        <Text style={[styles.guideText, CompassFonts.body, { color: colors.textRole.secondary }]}>Each labeled pattern groups matching programme, domain, area, role and method choices, and may represent multiple learners or separate route contexts. Active contexts count the distinct route scopes. These indicate learner interest, not a complete, saved or completed pathway. Showing up to 50 patterns.</Text>
        <Text style={[styles.guideText, CompassFonts.body, { color: colors.textRole.secondary }]}>A labeled route pattern groups matching learner stage, programme, institution, domain, area, role and selected methods/designs, even when different learners or separate route contexts created it. It shows the context for recent additions, not proof that a complete route was saved or completed.</Text>
        <Text style={[styles.guideHeading, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Privacy</Text>
        <Text style={[styles.guideText, CompassFonts.body, { color: colors.textRole.secondary }]}>Exact counts include small groups, so a choice may be inferable in a very small school cohort; use only for authorised planning. A saved path remains available to its owner independently of analytics consent. No names, emails, grades, or individual learner histories are available here.</Text>
      </View> : null}
    </View>
  );

  return <AdminShell title={ADMIN_NAV_LABELS.learnerInterest} eyebrow="Students who agreed to share">
    <ScrollView contentContainerStyle={[styles.page, webContainer]}>
      <View style={styles.headingRow}>
        <View style={styles.headingCopy}>
          <Text accessibilityRole="header" style={[styles.title, CompassFonts.displayBold, { color: colors.textRole.primary }]}>{ADMIN_NAV_LABELS.learnerInterest}</Text>
        </View>
      </View>

      {!platformScope ? <View style={styles.filterBlock}>
        {schoolOptions.length > 1 ? <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Which organisation?</Text> : null}
        {schoolLoading ? <View style={styles.inlineState}><ActivityIndicator color={colors.accentRole.action} /><Text style={[styles.help, { color: colors.textRole.secondary }]}>Loading your institution access…</Text></View>
          : schoolError ? <Text accessibilityRole="alert" style={[styles.help, { color: colors.textRole.secondary }]}>{schoolError === REFUSED ? refusedCopy : schoolError}</Text>
            : schoolOptions.length > 1 ? <View style={styles.chips}>{schoolOptions.map((school) => chip(`${school.school_name} · ${institutionTypeLabel(school.institution_type)}`, schoolId === school.school_id, () => {
              if (schoolId !== school.school_id) {
                setData(null);
                setError("");
                setLoading(true);
              }
              setSchoolId(school.school_id);
              setSelectedFilters([]);
              setFilterSearch("");
              setFilterOptions([]);
            }))}</View>
              : schoolOptions.length === 1 ? <Text style={[styles.schoolScope, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{schoolOptions[0].school_name} · {institutionTypeLabel(schoolOptions[0].institution_type)}</Text>
                : <Text style={[styles.help, { color: colors.textRole.secondary }]}>No verified institution analytics access is available for this account.</Text>}
      </View> : null}

      {platformScope || schoolId ? <InterestQuestions schoolId={platformScope ? undefined : schoolId} organizationName={platformScope ? undefined : schoolOptions.find((option) => option.school_id === schoolId)?.school_name} /> : null}

      {platformScope || schoolId ? <TouchableOpacity accessibilityRole="button" {...a11yState({ expanded: moreOpen })} onPress={() => setMoreOpen((open) => !open)} style={[styles.more, { borderTopColor: colors.borderRole.subtle }]}>
        <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>More figures and filters</Text>
        <Feather name={moreOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textRole.secondary} />
      </TouchableOpacity> : null}

      {moreOpen ? <>
      <Text style={[styles.subtitle, CompassFonts.body, { color: colors.textRole.secondary }]}>{subtitle}</Text>
        {data ? <Text style={[styles.help, { color: colors.textRole.secondary }]}>Updated {new Date(data.updated_at).toLocaleString()}</Text> : null}
        {Platform.OS === "web" ? <TouchableOpacity accessibilityRole="button" onPress={exportCsv} disabled={!data?.top_selections.length} style={[styles.export, { borderColor: colors.borderRole.subtle, opacity: data?.top_selections.length ? 1 : 0.5 }]}><Text style={[CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Download aggregate CSV</Text></TouchableOpacity> : null}
      <View style={styles.filterBlock}>
        <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Time window</Text>
        <View style={styles.chips}>{WINDOWS.map((window) => chip(`${window} days`, days === window, () => setDays(window)))}</View>
      </View>
      {loading && !data ? <View style={styles.state}><ActivityIndicator color={colors.accentRole.action} /><Text style={[styles.body, { color: colors.textRole.secondary }]}>Loading aggregate learning choices…</Text></View> : error && !data ? <View accessibilityRole="alert" style={[styles.notice, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.body, { color: colors.textRole.primary }]}>{error}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Try again" onPress={() => void load()}><Text style={[CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>Try again</Text></TouchableOpacity></View> : data ? <>
        {loading ? <View accessibilityLiveRegion="polite" style={styles.inlineState}><ActivityIndicator color={colors.accentRole.action} /><Text style={[styles.help, { color: colors.textRole.secondary }]}>Updating results; the dashboard still shows the previous result set until this finishes.</Text></View> : null}
        {error ? <View accessibilityRole="alert" style={[styles.notice, { borderColor: colors.borderRole.subtle }]}><Text style={[styles.help, { color: colors.textRole.primary }]}>Could not refresh analytics. Showing the last successfully loaded results. {error}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry analytics refresh" onPress={() => void load()}><Text style={[CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>Try again</Text></TouchableOpacity></View> : null}
        <View style={styles.filterBlock}>
          <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Learners in scope</Text>
          <Text style={[styles.help, { color: colors.textRole.secondary }]}>
            Counted today for {platformScope ? "the affiliated school you filter by" : "the whole institution"}{affiliationFacetSet ? ", narrowed to learners affiliated with both that school and the affiliation school you chose" : ""}. These totals do not change with the time window{selectedFilters.length || entityType !== "all" ? " or with the choice and filter selections below" : ""}, so the figures below can be read against them.
          </Text>
        </View>
        <View style={styles.metrics}>
          {card("Affiliated learners", null, "Student accounts linked to this institution", undefined, { testPrefix: "learning-interest-cohort", definition: LEARNER_INTEREST_DEFINITIONS.affiliated, display: countDisplay(data.affiliated_learners, "No learners are affiliated yet"), unavailableNote: platformScope ? "Not calculated in the platform-wide view. Filter by an affiliated school to see it." : "Not available right now" })}
          {card("Opted in to analytics", null, "Affiliated learners whose choices are included in the results", undefined, { testPrefix: "learning-interest-cohort", definition: LEARNER_INTEREST_DEFINITIONS.optedIn, display: ratioDisplay(data.opted_in_learners, data.affiliated_learners, { noun: "affiliated learners", noDataText: "No affiliated learners yet" }), unavailableNote: platformScope ? "Not calculated in the platform-wide view. Filter by an affiliated school to see it." : "Not available right now" })}
        </View>
        <View style={styles.metrics}>
          {card("Learners with choices selected now", data.currently_selected_learners, "Unique opted-in learners with at least one active selection; independent of the date window", undefined, optedInRatio(data.currently_selected_learners, LEARNER_INTEREST_DEFINITIONS.selectedNow))}
          {card("Learners who added a choice", data.learners_who_added, `Unique people who added at least one choice in the last ${days} days`, data.previous_period?.learners_who_added, optedInRatio(data.learners_who_added, LEARNER_INTEREST_DEFINITIONS.added))}
          {card("Learners who removed a choice", data.learners_who_removed, `Unique people who removed at least one choice in the last ${days} days`, data.previous_period?.learners_who_removed, optedInRatio(data.learners_who_removed, LEARNER_INTEREST_DEFINITIONS.removed))}
          {card("Add actions", data.selection_additions, `Explicit additions in the last ${days} days; not page views`, data.previous_period?.selection_additions)}
          {card("Remove actions", data.selection_removals, `Explicit removals in the last ${days} days`, data.previous_period?.selection_removals)}
          {card(
            "Active route contexts",
            data.currently_selected_contexts,
            `Distinct learner route scopes with at least one current choice; ${data.currently_selected_route_patterns.toLocaleString()} labeled route ${data.currently_selected_route_patterns === 1 ? "pattern is" : "patterns are"} represented.`,
          )}
        </View>
        {guide}
        <View style={styles.filterBlock}>
          <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Choice type</Text>
          <View style={styles.chips}>{TYPES.map(([id, label]) => chip(label, entityType === id, () => setEntityType(id)))}</View>
        </View>
      <View style={styles.filterBlock}>
        <Text style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Filter the results</Text>
        <Text style={[styles.help, { color: colors.textRole.secondary }]}>Combine programme, institution, domain, area, role, method/design, learner stage, affiliated school or state with one exact learning item or one named route pattern. “Institution” means the university or centre the learner explored; “Affiliated school” means where the learner was affiliated when the choice was recorded.</Text>
        <TextInput accessibilityLabel="Search learning-interest filters" value={filterSearch} onChangeText={(value) => {
          setFilterSearch(value);
          setFilterOptions([]);
          setFilterSearchError("");
        }} editable={platformScope || Boolean(schoolId)} placeholder="For example, Sociology, Social Sciences, Python, Lagos or school name" placeholderTextColor={colors.textRole.placeholder} style={[styles.input, { borderColor: colors.borderRole.subtle, color: colors.textRole.primary, opacity: !platformScope && !schoolId ? 0.55 : 1 }]} />
        {selectedFilters.length ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Clear all filters" style={{ minHeight: TARGET_MIN, justifyContent: "center", alignSelf: "flex-start" }} onPress={() => setSelectedFilters([])}><Text style={[CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>Clear all filters</Text></TouchableOpacity> : null}
        {selectedFilters.length ? <View style={styles.chips}>{selectedFilters.map((option) => <TouchableOpacity key={`${filterKey(option)}:${option.filter_id}`} accessibilityRole="button" accessibilityLabel={`Remove ${option.filter_label} filter`} onPress={() => setSelectedFilters((current) => current.filter((item) => !(filterKey(item) === filterKey(option) && item.filter_id === option.filter_id)))} style={[styles.selectedFilter, { minHeight: TARGET_MIN, justifyContent: "center", borderColor: colors.accentRole.action, backgroundColor: colors.surface.raised }]}><Text style={[styles.chipText, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{filterLabel(option.filter_type)}: {option.filter_label} ×</Text></TouchableOpacity>)}</View> : null}
        {filterSearchLoading ? <Text style={[styles.help, { color: colors.textRole.secondary }]}>Searching available filters…</Text> : filterSearch.trim().length >= 2 && !filterSearchError ? <View style={[styles.searchResults, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>{filterOptions.length ? filterOptions.map((option) => <TouchableOpacity key={`${option.filter_type}:${option.filter_id}`} accessibilityRole="button" accessibilityLabel={`Select ${filterLabel(option.filter_type)} filter: ${option.filter_label}`} onPress={() => selectFilterOption(option)} style={[styles.searchResult, { borderBottomColor: colors.borderRole.subtle }]}><View style={styles.searchResultCopy}><Text style={[styles.rowName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{option.filter_label}</Text><Text style={[styles.help, { color: colors.textRole.secondary }]}>{filterLabel(option.filter_type)} · {option.learners.toLocaleString()} {option.learners === 1 ? "learner" : "learners"} with current selection or recent activity</Text></View><Text style={[CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>Add filter</Text></TouchableOpacity>) : <Text style={[styles.empty, CompassFonts.body, { color: colors.textRole.secondary }]}>No matching current selections or recent activity found.</Text>}</View> : null}
        {filterSearchError ? <Text accessibilityRole="alert" style={[styles.help, { color: colors.textRole.secondary }]}>{filterSearchError}</Text> : null}
      </View>

          <View style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <View style={styles.panelHeading}><View style={styles.panelCopy}><Text accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Learning choices selected now and recently</Text><Text style={[styles.help, { color: colors.textRole.secondary }]}>Showing up to 100 choices. Search by name to inspect a specific choice, including one outside this ranked preview.</Text></View></View>
          {data.top_selections.length ? (compactLayout
            ? data.top_selections.map((row: LearningInterestSelection) => <View key={`${row.entity_type}:${row.entity_id}`} testID="learning-interest-selection-card" style={[styles.selectionCard, { borderColor: colors.borderRole.subtle }]}>
                <View style={styles.selectionCardHeader}><Text style={[styles.rowName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{row.entity_label}</Text><Text style={[styles.typeTag, { color: colors.textRole.secondary, borderColor: colors.borderRole.subtle }]}>{filterLabel(row.entity_type)}</Text></View>
                <View style={styles.selectionStats}>{CARD_METRIC_KEYS.map((key) => SELECTION_METRICS.find((metric) => metric.key === key)!).map((metric) => <View key={metric.key} style={styles.selectionStat}><Text style={[styles.help, { color: colors.textRole.secondary }]}>{metric.label}</Text><Text style={[styles.tableText, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{Number(row[metric.key]).toLocaleString()}</Text></View>)}</View>
                <Text style={[styles.help, { color: colors.textRole.secondary }]}>{row.latest_context || "Multiple learning routes"}</Text>
              </View>)
            : <SelectionsTable rows={data.top_selections} colors={colors} />)
            : <Text style={[styles.empty, CompassFonts.body, { color: colors.textRole.secondary }]}>No currently selected choices or recent activity match these filters.</Text>}
        </View>

        <View style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Current route patterns selected now</Text>
          <Text style={[styles.help, { color: colors.textRole.secondary }]}>Current route scopes. Showing up to 50 patterns. See “How to read this” for what a pattern does and does not show.</Text>
          {data.top_current_routes.length ? data.top_current_routes.map((route) => <View key={route.route_key} style={[styles.routeRow, { borderBottomColor: colors.borderRole.subtle }]}><Text style={[styles.rowName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{route.route_label}</Text><Text style={[styles.tableText, { color: colors.textRole.secondary }]}>{route.currently_selected_learners.toLocaleString()} learners selected now</Text><Text style={[styles.tableText, { color: colors.textRole.secondary }]}>{route.selection_contexts.toLocaleString()} active contexts</Text></View>) : <Text style={[styles.empty, CompassFonts.body, { color: colors.textRole.secondary }]}>No current selected route contexts match these filters.</Text>}
        </View>

        <View style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Recent route patterns attached to choices</Text>
          <Text style={[styles.help, { color: colors.textRole.secondary }]}>Context for recent additions in the selected window. See “How to read this”.</Text>
          {data.route_combinations_total ? <Text style={[styles.help, { color: colors.textRole.secondary }]}>{data.top_routes.length >= data.route_combinations_total ? `Showing all ${data.route_combinations_total.toLocaleString()} route ${data.route_combinations_total === 1 ? "pattern" : "patterns"} added in this time window.` : `Showing ${data.top_routes.length.toLocaleString()} of ${data.route_combinations_total.toLocaleString()} route patterns added in this time window.`}</Text> : null}
          {data.top_routes.length ? data.top_routes.map((route) => <View key={route.route_key} style={[styles.routeRow, { borderBottomColor: colors.borderRole.subtle }]}><Text style={[styles.rowName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{route.route_label}</Text><Text style={[styles.tableText, { color: colors.textRole.secondary }]}>{route.learners.toLocaleString()} learners</Text><Text style={[styles.tableText, { color: colors.textRole.secondary }]}>{route.additions.toLocaleString()} additions</Text></View>) : <Text style={[styles.empty, CompassFonts.body, { color: colors.textRole.secondary }]}>No selection contexts were attached to choices during this period with these filters.</Text>}
        </View>

        <View style={[styles.panel, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>Selection activity over time</Text>
          <Text style={[styles.help, { color: colors.textRole.secondary }]}>{days <= 7 ? "Daily" : days <= 90 ? "Weekly" : "Monthly"} additions and removals are grouped for readability.</Text>
          <View style={styles.chartLegend}>
            <View style={styles.legendRow}><View style={[styles.legendSwatch, { backgroundColor: colors.accentRole.action, borderColor: colors.accentRole.action }]} /><Text style={[styles.legendItem, CompassFonts.body, { color: colors.textRole.primary }]}>+ Added choices (filled bar, left)</Text></View>
            <View style={styles.legendRow}><View style={[styles.legendSwatch, { backgroundColor: "transparent", borderColor: colors.textRole.secondary }]} /><Text style={[styles.legendItem, CompassFonts.body, { color: colors.textRole.primary }]}>− Removed choices (outlined bar, right)</Text></View>
          </View>
          {activityBuckets.length ? <ScrollView horizontal accessibilityLabel="Scrollable selection activity chart" {...scrollRegion("Scrollable selection activity chart")} showsHorizontalScrollIndicator contentContainerStyle={[styles.chart, { minWidth: Math.max(320, activityBuckets.length * 52) }]} style={styles.chartScroll}>{activityBuckets.map((row) => <View key={row.key} accessible accessibilityRole="image" accessibilityLabel={`${row.label}: ${row.additions} additions and ${row.removals} removals`} style={styles.barColumn}><View style={styles.chartValues}><Text style={[styles.barValue, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>+{row.additions}</Text><Text style={[styles.barValue, CompassFonts.bodySemibold, { color: colors.textRole.secondary }]}>−{row.removals}</Text></View><View style={styles.barPair}><View style={[styles.bar, { height: row.additions ? Math.max(4, Math.round((row.additions / maxDaily) * 110)) : 0, backgroundColor: colors.accentRole.action }]} /><View style={[styles.bar, styles.barRemoved, { height: row.removals ? Math.max(4, Math.round((row.removals / maxDaily) * 110)) : 0, borderColor: colors.textRole.secondary }]} /></View><Text style={[styles.barDate, CompassFonts.body, { color: colors.textRole.secondary }]}>{row.label}</Text></View>)}</ScrollView> : <Text style={[styles.empty, CompassFonts.body, { color: colors.textRole.secondary }]}>No activity in this period.</Text>}
        </View>
      </> : null}
      </> : null}

    </ScrollView>
  </AdminShell>;
}

const styles = StyleSheet.create({
  page: { padding: Spacing.xl, gap: Spacing.lg, width: "100%", maxWidth: 1440, alignSelf: "center" },
  headingRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: Spacing.lg, flexWrap: "wrap" },
  headingCopy: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, gap: Spacing.xs },
  more: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  title: { fontSize: FontSize.xxl }, subtitle: { fontSize: FontSize.md, lineHeight: 23, maxWidth: 900 },
  export: { minHeight: TARGET_MIN, alignSelf: "flex-start", borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, justifyContent: "center" },
  filterBlock: { gap: Spacing.xs }, sectionTitle: { fontSize: FontSize.md }, chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs },
  inlineState: { flexDirection: "row", alignItems: "center", gap: Spacing.sm }, schoolScope: { fontSize: FontSize.sm },
  chip: { maxWidth: "100%", borderWidth: 1, borderRadius: Radius.full, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md, justifyContent: "center" }, chipSelected: { borderWidth: 3, paddingVertical: Spacing.xs - 2, paddingHorizontal: Spacing.md - 2 }, chipText: { fontSize: FontSize.sm },
  input: { minWidth: 220, flexGrow: 1, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, minHeight: TARGET_MIN, fontSize: FontSize.sm },
  selectedFilter: { borderWidth: 1, borderRadius: Radius.full, paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md }, searchResults: { borderWidth: 1, borderRadius: Radius.md, overflow: "hidden", maxHeight: 360 }, searchResult: { minHeight: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md, padding: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth }, searchResultCopy: { flex: 1, gap: 2 },
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md }, metric: { flexGrow: 1, flexBasis: 230, minWidth: 210, borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.xs }, metricCompact: { flexBasis: 180, minWidth: 170, padding: Spacing.md },
  metricHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.sm }, metricHeadText: { flex: 1 }, metricTitle: { fontSize: FontSize.sm }, metricValue: { fontSize: 32 }, help: { fontSize: FontSize.xs, lineHeight: 19 }, comparison: { fontSize: FontSize.xs, lineHeight: 19 }, body: { fontSize: FontSize.sm, lineHeight: 21 },
  panel: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.md }, panelHeading: { flexDirection: "row", justifyContent: "space-between", gap: Spacing.md, flexWrap: "wrap" }, panelCopy: { flexShrink: 1 },
  // The scroll content is never narrower than the table (so it scrolls instead of squeezing columns) and never narrower than the panel (so it fills a wide one).
  tableScroll: { minWidth: "100%", width: TABLE_MIN_WIDTH }, tableBox: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: TABLE_MIN_WIDTH }, cellEnd: { alignItems: "flex-end" }, cellTextEnd: { textAlign: "right" }, capitalize: { textTransform: "capitalize" }, rowText: { fontSize: FontSize.sm },
  tableHeader: { flexDirection: "row", alignItems: "flex-end", gap: Spacing.sm, paddingBottom: Spacing.sm, borderBottomWidth: 1 }, tableHead: { fontSize: FontSize.xs, fontWeight: "700" }, tableRow: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, paddingVertical: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth },
  selectionCard: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm }, selectionCardHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: Spacing.sm }, selectionStats: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm }, selectionStat: { flexGrow: 1, flexBasis: 64, gap: 2 }, typeTag: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: Spacing.sm, paddingVertical: 2, fontSize: FontSize.xs, textTransform: "capitalize" },
  rowName: { flex: 1, fontSize: FontSize.sm }, tableText: { fontSize: FontSize.sm }, routeRow: { flexDirection: "row", alignItems: "center", gap: Spacing.md, paddingVertical: Spacing.md, borderBottomWidth: StyleSheet.hairlineWidth }, empty: { fontSize: FontSize.sm, paddingVertical: Spacing.md },
  state: { minHeight: 150, justifyContent: "center", alignItems: "center", gap: Spacing.md }, notice: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.lg, gap: Spacing.sm },
  chartLegend: { flexDirection: "row", gap: Spacing.lg, flexWrap: "wrap" }, legendRow: { flexDirection: "row", alignItems: "center", gap: Spacing.xs }, legendSwatch: { width: 14, height: 14, borderWidth: 2, borderRadius: 3 }, barRemoved: { backgroundColor: "transparent", borderWidth: 2, borderBottomWidth: 0 }, guideToggle: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: Spacing.xs, alignSelf: "flex-start" }, guideBody: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.lg, gap: Spacing.sm }, guideHeading: { fontSize: FontSize.sm }, guideText: { fontSize: FontSize.sm, lineHeight: 21 }, legendItem: { fontSize: FontSize.xs }, chart: { height: 176, flexDirection: "row", alignItems: "flex-end", gap: 4, paddingHorizontal: Spacing.xs, flexGrow: 1 }, chartScroll: { width: "100%" }, barColumn: { minWidth: 48, flexGrow: 1, flexBasis: 48, maxWidth: 160, flexShrink: 0, height: "100%", justifyContent: "flex-end", alignItems: "center", gap: 4 }, chartValues: { flexDirection: "row", gap: 10 }, barPair: { height: 116, flexDirection: "row", alignItems: "flex-end", gap: 4 }, bar: { width: 16, minHeight: 4, borderTopLeftRadius: 3, borderTopRightRadius: 3 }, barDate: { fontSize: 13 }, barValue: { fontSize: FontSize.xs }, footnote: { fontSize: FontSize.xs, lineHeight: 19, maxWidth: 1100 },
});
