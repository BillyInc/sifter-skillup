import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type DimensionValue,
  type LayoutRectangle,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextInputKeyPressEventData,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  CompassFonts,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  useTheme,
  hScroll,
} from "../../theme";
import { TEXT_MIN, controlMinHeight } from "../../theme/touchTarget";
import { useEscapeToClose } from "../../hooks/useEscapeToClose";
import { useResponsive } from "../../hooks/useResponsive";
import { useVisibleWindow } from "../../hooks/useVisibleWindow";
import { a11yToggle } from "../onboarding/a11y";
import { SearchBar } from "./RedesignPrimitives";
import { SaveButton } from "./SaveButton";
import { savedEntityTypeForResult } from "../../lib/searchResultSave";
import type { SearchIntent, SearchResult, SearchResultType, SearchScope } from "../../types/career";

// ── ScopeChip ─────────────────────────────────────────────────
// Horizontal filter chip for scope filtering (All / Programmes / Domains / Roles).

export function ScopeChip({
  label,
  active,
  onPress,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const target = controlMinHeight(30, useResponsive());
  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      {...a11yToggle(!!active)}
      style={[
        styles.scopeChip,
        {
          minHeight: target,
          minWidth: target,
          backgroundColor: active ? colors.accentRole.action : "transparent",
          borderColor: active ? colors.accentRole.action : colors.borderRole.subtle,
        },
        style,
      ]}
    >
      <Text
        style={[
          styles.scopeChipText,
          { color: active ? colors.textRole.inverse : colors.textRole.secondary },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

// ── TermHighlight ─────────────────────────────────────────────
// Subtle matched-term highlighting in titles/descriptions.
// Wraps each occurrence of `query` in a semi-transparent accent wash.

export function TermHighlight({
  text,
  query,
  style,
}: {
  text: string;
  query: string;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  const segments = useMemo(() => {
    if (!query || query.length < 2) return [{ text, highlight: false }];
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escaped})`, "gi");
    const parts = text.split(regex);
    return parts.map((part) => ({
      text: part,
      highlight: regex.test(part),
    }));
  }, [text, query]);

  return (
    <Text style={style}>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <Text
            key={i}
            style={{
              color: colors.accentRole.action,
              backgroundColor: colors.accentRole.action + "12",
              borderRadius: 3,
              paddingHorizontal: 1,
            }}
          >
            {seg.text}
          </Text>
        ) : (
          <Text key={i}>{seg.text}</Text>
        ),
      )}
    </Text>
  );
}

// ── SearchResultRow ───────────────────────────────────────────
// Icon/thumbnail, title, one-line explanation, mono metadata, source/freshness, chevron.

export function SearchResultRow({
  result,
  query,
  onPress,
  style,
  showSave = false,
}: {
  result: SearchResult;
  query?: string;
  onPress?: (result: SearchResult) => void;
  style?: StyleProp<ViewStyle>;
  /** Quick-save from the row, for result types the saved_items API supports. */
  showSave?: boolean;
}) {
  const { colors } = useTheme();
  const saveType = showSave && !result.locked && !result.disabled ? savedEntityTypeForResult(result.type) : null;
  const disabled = result.disabled || result.locked || !onPress;
  const iconName = (result.icon ?? defaultIcon(result.type)) as keyof typeof Feather.glyphMap;

  return (
    <View
      style={[
        styles.resultRow,
        {
          backgroundColor: colors.surface.raised,
          borderColor: colors.borderRole.subtle,
          opacity: result.locked ? 0.62 : 1,
        },
        saveType ? styles.resultRowSave : null,
        style,
      ]}
    >
      {/* Save stands beside the button, never inside it; the arrow is part of the button. */}
      <TouchableOpacity
        activeOpacity={0.75}
        accessibilityRole="button"
        onPress={() => onPress?.(result)}
        disabled={disabled}
        style={[styles.resultPress, saveType ? null : styles.resultPressWide]}
      >
      <View
        style={[
          styles.resultIcon,
          { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle },
        ]}
      >
        <Feather
          name={result.locked ? "lock" : iconName}
          size={16}
          color={result.locked ? colors.state.locked : colors.textRole.secondary}
        />
      </View>
      <View style={styles.resultMain}>
        <Text
          style={[styles.resultTitle, { color: colors.textRole.primary }]}
          numberOfLines={1}
        >
          {query ? <TermHighlight text={result.title} query={query} /> : result.title}
        </Text>
        {result.subtitle ? (
          <Text
            style={[styles.resultSubtitle, { color: colors.textRole.secondary }]}
            numberOfLines={1}
          >
            {result.subtitle}
          </Text>
        ) : null}
        {result.contextHint ? (
          <Text
            style={[styles.resultContext, { color: colors.textRole.secondary }]}
            numberOfLines={1}
          >
            {result.contextHint}
          </Text>
        ) : null}
        <View style={styles.resultMetaRow}>
          {result.meta ? (
            <Text
              style={[CompassFonts.data, styles.resultMeta, { color: colors.textRole.muted }]}
              numberOfLines={1}
            >
              {result.meta}
            </Text>
          ) : null}
          {result.source ? (
            <Text
              style={[CompassFonts.data, styles.resultSource, { color: colors.textRole.placeholder }]}
              numberOfLines={1}
            >
              {result.source}
            </Text>
          ) : null}
          {result.actionLabel ? (
            <Text
              style={[styles.resultAction, { color: colors.accentRole.action }]}
              numberOfLines={1}
            >
              {result.actionLabel}
            </Text>
          ) : null}
        </View>
      </View>
      {result.locked ? (
        <Feather name="lock" size={14} color={colors.state.locked} />
      ) : onPress ? (
        <Feather name="chevron-right" size={16} color={colors.textRole.muted} />
      ) : null}
      </TouchableOpacity>
      {saveType ? (
        <SaveButton entityType={saveType} entityId={result.id} label={result.title} compact />
      ) : null}
    </View>
  );
}

function defaultIcon(type: SearchResultType): string {
  switch (type) {
    case "programme": return "book-open";
    case "domain": return "grid";
    case "subgroup": return "layers";
    case "role": return "briefcase";
    case "skill": return "check-circle";
    case "tool": return "tool";
    case "certification": return "award";
    case "university": return "home";
    case "scholarship": return "award";
    case "opportunity": return "star";
    case "admin": return "shield";
  }
}

// ── SearchResultsGroup ────────────────────────────────────────
// Grouped section with label (Programmes / Domains / Roles / etc.).

export function SearchResultsGroup({
  label,
  results,
  query,
  onResultPress,
  onMorePress,
  maxRows,
  style,
  showSave,
}: {
  label: string;
  results: SearchResult[];
  showSave?: boolean;
  query?: string;
  onResultPress?: (result: SearchResult) => void;
  onOpenExplore?: (query: string, scope: SearchScope) => void;
  onMorePress?: () => void;
  maxRows?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const moreHeight = controlMinHeight(40, useResponsive());
  const visible = maxRows ? results.slice(0, maxRows) : results;
  const remaining = maxRows ? results.length - maxRows : 0;

  if (results.length === 0) return null;

  return (
    <View style={[styles.resultsGroup, style]}>
      <View style={[styles.groupHeader, { borderBottomColor: colors.borderRole.subtle }]}>
        <Text style={[styles.groupLabel, { color: colors.textRole.muted }]}>
          {label}
        </Text>
        <Text style={[styles.groupCount, CompassFonts.data, { color: colors.textRole.placeholder }]}>
          {results.length}
        </Text>
      </View>
      {visible.map((result) => (
        <SearchResultRow
          key={result.id}
          result={result}
          query={query}
          onPress={onResultPress}
          showSave={showSave}
        />
      ))}
      {remaining > 0 ? (
        onMorePress ? (
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={onMorePress}
            accessibilityRole="button"
            style={[styles.groupMoreButton, { minHeight: moreHeight }]}
          >
            <Text style={[styles.groupMore, { color: colors.accentRole.action }]}>See all {results.length} {label.toLowerCase()}</Text>
          </TouchableOpacity>
        ) : (
          <Text style={[styles.groupMore, { color: colors.textRole.muted }]}>+{remaining} more</Text>
        )
      ) : null}
    </View>
  );
}

// ── SearchLoadingSkeleton ─────────────────────────────────────
// Skeleton shimmer for search results.

export function SearchLoadingSkeleton({
  rows = 5,
  style,
}: {
  rows?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.skeletonGroup, style]}>
      <View style={[styles.skeletonHeader, { backgroundColor: colors.shimmer }]} />
      {Array.from({ length: rows }).map((_, i) => (
        <View
          key={i}
          style={[
            styles.skeletonRow,
            {
              backgroundColor: colors.surface.raised,
              borderColor: colors.borderRole.subtle,
            },
          ]}
        >
          <View style={[styles.skeletonIcon, { backgroundColor: colors.shimmer }]} />
          <View style={styles.skeletonContent}>
            <View style={[styles.skeletonTitle, { backgroundColor: colors.shimmer }]} />
            <View style={[styles.skeletonSubtitle, { backgroundColor: colors.shimmerHighlight }]} />
            <View style={[styles.skeletonMeta, { backgroundColor: colors.shimmerHighlight }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

// ── SearchEmptyState ──────────────────────────────────────────
// Illustrated empty state with route-line motif and CTA.

export function SearchEmptyState({
  query,
  scope,
  isGuest,
  onSignIn,
  universitiesHidden = false,
  studyHidden = false,
  style,
}: {
  query?: string;
  scope?: SearchScope;
  isGuest?: boolean;
  onSignIn?: () => void;
  universitiesHidden?: boolean;
  /** The reader is not offered programmes or universities (a professional). */
  studyHidden?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const responsive = useResponsive();
  const icon = query ? "search" : "compass";
  const title = query
    ? `No results for "${query}"`
    : "Search Sifter LevelUp";
  const message = query
    ? "Try a different search term or broaden your scope."
    : `Explore ${studyHidden ? "" : `programmes, ${universitiesHidden ? "" : "universities, "}`}domains, roles, skills, and opportunities.`;

  return (
    <View style={[styles.emptyState, style]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.surface.subtle }]}>
        <Feather name={icon} size={24} color={colors.textRole.muted} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.textRole.primary }]}>{title}</Text>
      <Text style={[styles.emptyMessage, { color: colors.textRole.secondary }]}>{message}</Text>
      {isGuest && onSignIn ? (
        <TouchableOpacity
          activeOpacity={0.78}
          accessibilityRole="button"
          onPress={onSignIn}
          style={[styles.emptyCta, { minHeight: controlMinHeight(30, responsive), backgroundColor: colors.accentRole.action }]}
        >
          <Text style={[styles.emptyCtaText, { color: colors.textRole.inverse }]}>
            Create an account for the full catalogue
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// ── SearchOverlay ─────────────────────────────────────────────
// Command-palette quality full-screen overlay.
// Mobile: full sheet with sticky input + grouped results.
// Web: centered modal (1440+ uses centered 640px panel).

interface SearchOverlayProps {
  visible: boolean;
  onClose: () => void;
  value: string;
  onChangeText: (v: string) => void;
  scope?: SearchScope;
  onScopeChange?: (scope: SearchScope) => void;
  intent?: SearchIntent | null;
  onIntentChange?: (intent: SearchIntent | null) => void;
  /** Starting-point persona used to explain what a result will do. */
  userType?: string | null;
  /** The reader does not search by university (JS1 to JS3), so nothing here offers it. */
  universitiesHidden?: boolean;
  /** Server-provided explanation for the selected task, when available. */
  searchContext?: { label: string; guidance: string };
  loading?: boolean;
  /** The last search got no answer, which is not the same as no results. */
  error?: boolean;
  onRetry?: () => void;
  results?: { label: string; items: SearchResult[] }[];
  onResultPress?: (result: SearchResult) => void;
  recentSearches?: string[];
  onRecentPress?: (term: string) => void;
  suggestions?: string[];
  onSuggestionPress?: (term: string) => void;
  onOpenExplore?: (query: string, scope: SearchScope) => void;
  isGuest?: boolean;
  onSignIn?: () => void;
}

const SCOPE_OPTIONS: { value: SearchScope; label: string }[] = [
  { value: "all", label: "All" },
  { value: "programmes", label: "Programmes" },
  { value: "universities", label: "Universities" },
  { value: "domains", label: "Domains" },
  { value: "subgroups", label: "Areas of specialisation" },
  { value: "roles", label: "Roles" },
  { value: "skills", label: "Skills" },
  { value: "tools", label: "Tools" },
  { value: "certifications", label: "Credentials" },
  { value: "opportunities", label: "Opportunities" },
];

const INTENT_OPTIONS: { value: SearchIntent; label: string; description: string }[] = [
  { value: "programme_guidance", label: "Find a programme", description: "Preview what it teaches, then choose a university." },
  { value: "university_requirements", label: "Check a university", description: "See programmes and admission requirements." },
  { value: "career_exploration", label: "Understand a domain or role", description: "Follow the field from domain to role." },
  { value: "skills_and_tools", label: "Find skills or tools", description: "See what each item does in its career context." },
  { value: "opportunities", label: "Find opportunities", description: "See relevant opportunities and eligibility." },
];

/** A professional starts from current work, so search does not offer study entries as a choice. */
const STUDY_CHOICES: readonly string[] = ["programmes", "universities", "programme_guidance", "university_requirements"];

/**
 * Swiped sideways on phones; wrapped with a mouse, where a cut-off chip cannot be
 * reached. When swiped, the chosen chip (`active`, its place in the row) is kept in view.
 */
function ChipRow({ wrap, active = -1, children }: { wrap: boolean; active?: number; children: React.ReactNode }) {
  const row = useRef<ScrollView>(null);
  const at = useRef<Record<number, LayoutRectangle>>({});
  const seen = useRef({ x: 0, width: 0 });
  const showActive = useCallback(() => {
    const chip = at.current[active];
    const { x, width } = seen.current;
    if (!chip || !width) return;
    const hiddenRight = chip.x + chip.width - (x + width);
    if (chip.x < x) row.current?.scrollTo({ x: Math.max(0, chip.x - Spacing.lg), animated: false });
    else if (hiddenRight > 0) row.current?.scrollTo({ x: Math.min(chip.x, x + hiddenRight + Spacing.lg), animated: false });
  }, [active]);
  useEffect(() => showActive(), [showActive]);
  if (wrap) return <View style={[styles.overlayScopes, styles.overlayScopesWrap]}>{children}</View>;
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={hScroll}
      contentContainerStyle={styles.overlayScopes}
      scrollEventThrottle={16}
      onScroll={(event) => { seen.current.x = event.nativeEvent.contentOffset.x; }}
      onLayout={(event) => { seen.current.width = event.nativeEvent.layout.width; showActive(); }}
    >
      {React.Children.map(children, (child, index) => (
        <View onLayout={(event) => { at.current[index] = event.nativeEvent.layout; if (index === active) showActive(); }}>{child}</View>
      ))}
    </ScrollView>
  );
}

/**
 * react-native-web stops key events inside a text field from leaving it, so
 * Escape and Tab in the search field would never reach useEscapeToClose, which
 * listens on the document. Hand it a copy.
 */
function passKeyToDocument(event: NativeSyntheticEvent<TextInputKeyPressEventData>) {
  const { key, shiftKey, isComposing } = event.nativeEvent as unknown as KeyboardEvent;
  if (isComposing || (key !== "Escape" && key !== "Tab")) return;
  const copy = new KeyboardEvent("keydown", { key, shiftKey, cancelable: true });
  document.dispatchEvent(copy);
  if (copy.defaultPrevented) event.preventDefault();
}

export function SearchOverlay({
  visible,
  onClose,
  value,
  onChangeText,
  scope = "all",
  onScopeChange,
  intent = null,
  onIntentChange,
  userType,
  universitiesHidden = false,
  searchContext,
  loading,
  error,
  onRetry,
  results = [],
  onResultPress,
  onOpenExplore,
  recentSearches = [],
  onRecentPress,
  suggestions = [],
  onSuggestionPress,
  isGuest,
  onSignIn,
}: SearchOverlayProps) {
  const { colors } = useTheme();
  const responsive = useResponsive();
  // Desktop web keeps its dense controls; phones, tablets and native get 44px.
  const target = (dense: number) => controlMinHeight(dense, responsive);
  const isDesktopWeb = responsive.isWeb && responsive.isDesktop;
  // Any browser below the desktop width, tablets too. A keyboard leaves little
  // of the page there, so the choices scroll with the results.
  const isSmallWeb = responsive.isWeb && !responsive.isDesktop;
  // "Esc" names a key a phone does not have.
  const closeLabel = isDesktopWeb ? "Esc" : responsive.isWeb ? "Close" : "Cancel";
  const inputRef = useRef<TextInput>(null);
  const panelRef = useRef<View>(null);
  const returnFocus = useRef(false);

  const hasQuery = value.length >= 2;
  const hasResults = results.some((g) => g.items.length > 0);
  const showSkeleton = loading && hasQuery;
  const showFailed = Boolean(error) && hasQuery && !loading;
  const showEmpty = hasQuery && !loading && !hasResults && !showFailed;
  const showIdle = !hasQuery && !loading;
  const isUndergraduate = userType === "student";
  const isGraduate = userType === "graduate";
  const studyHidden = userType === "professional";
  const offered = (value: SearchScope | SearchIntent) =>
    !(universitiesHidden && (value === "universities" || value === "university_requirements")) &&
    !(studyHidden && STUDY_CHOICES.includes(value));
  const scopes = SCOPE_OPTIONS.filter((opt) => offered(opt.value));
  const selectedIntent = INTENT_OPTIONS.find((item) => item.value === intent);
  // A graduate's programme is background, not an admission step, so the
  // generic "choose a university" / "admission requirements" lines are replaced
  // (the backend search context is not changed).
  const graduateIntentDescription = isGraduate && intent === "programme_guidance"
    ? "Open the programme you completed to see the domains, roles and skills it connects to."
    : isGraduate && intent === "university_requirements"
      ? "See the programmes a university lists. Your completed programme is background, not an admission step."
      : undefined;
  // A JS student does not need a university.
  const jsIntentDescription = universitiesHidden && intent === "programme_guidance"
    ? "See what a programme covers, the fields it can lead to and the subjects it asks for."
    : undefined;
  const selectedIntentDescription = graduateIntentDescription ?? jsIntentDescription ?? searchContext?.guidance ?? (
    isUndergraduate && intent === "programme_guidance"
      ? "Open your programme to see what it teaches, then follow it into domains, subgroups, roles, and what to learn next."
      : isUndergraduate && intent === "university_requirements"
        ? "Explore the programmes connected to your university and open one to follow its career guidance."
        : selectedIntent?.description
  );

  const handleClose = useCallback(() => {
    returnFocus.current = true;
    onChangeText("");
    onClose();
  }, [onClose, onChangeText]);

  // Web: focus moves into the overlay, and back to what opened it when the
  // learner closes it. Opening a result does not send it back: the new page
  // takes focus then (WebRouteFocus). The field takes focus at every width, so
  // the learner can type at once; the choices sit above a phone's keyboard.
  const openOnWeb = visible && Platform.OS === "web";
  useEffect(() => {
    if (!openOnWeb) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    returnFocus.current = false;
    inputRef.current?.focus();
    return () => { if (returnFocus.current) opener?.focus?.(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on opening, not when the window is resized
  }, [openOnWeb]);
  useEscapeToClose(openOnWeb, handleClose, () => panelRef.current as unknown as HTMLElement | null);

  // An on-screen keyboard covers the lower part of the page: stay above it.
  const aboveKeyboard = useVisibleWindow(openOnWeb && isSmallWeb);

  // A browser also reports a scroll when the results get shorter under the
  // reader, as they do while a search is typed. Only a scroll the reader made
  // since last using the field may close the keyboard; native does this itself.
  const readerScrolls = useRef(false);
  const fieldInUse = () => { readerScrolls.current = false; };
  const resultsInUse = () => { readerScrolls.current = true; };
  const closeKeyboardOnScroll = Platform.OS === "web"
    ? {
        onPointerDown: resultsInUse,
        onWheel: resultsInUse,
        onScroll: () => { if (readerScrolls.current) Keyboard.dismiss(); },
        scrollEventThrottle: 16,
      }
    : { keyboardDismissMode: "on-drag" as const };

  if (!visible) return null;

  const choices = (
    <>
      {hasQuery && onOpenExplore ? (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => onOpenExplore(value, scope)}
          style={[styles.openExploreAction, { minHeight: target(36) }]}
        >
          <Feather name="arrow-up-right" size={15} color={colors.accentRole.action} />
          <Text style={[styles.openExploreText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>See all results in Explore</Text>
        </TouchableOpacity>
      ) : null}
      {/* Choose the task first. Result groups then follow that task instead of
          making the user interpret unrelated programme/domain/role hits. */}
      <View style={styles.intentHeader}>
        <Text style={[styles.intentPrompt, { color: colors.textRole.secondary }]}>What are you trying to do?</Text>
        {intent ? (
          <View style={styles.selectedIntentRow}>
            <ScopeChip
              label={isUndergraduate && intent === "university_requirements"
                ? "Explore my university"
                : isGraduate && intent === "university_requirements"
                  ? "View university programmes"
                  : selectedIntent?.label ?? "Search task"}
              active
              onPress={() => onIntentChange?.(null)}
            />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change search task" onPress={() => onIntentChange?.(null)} hitSlop={8} style={[styles.changeIntentButton, { minHeight: target(24), minWidth: target(24) }]}>
              <Text style={[styles.changeIntent, { color: colors.accentRole.action }]}>Change</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ChipRow wrap={isDesktopWeb}>
            {INTENT_OPTIONS.filter((opt) => offered(opt.value)).map((opt) => (
              <ScopeChip key={opt.value} label={opt.label} onPress={() => onIntentChange?.(opt.value)} />
            ))}
          </ChipRow>
        )}
      </View>
      {!intent ? (
        <ChipRow wrap={isDesktopWeb} active={scopes.findIndex((opt) => opt.value === scope)}>
          {scopes.map((opt) => (
            <ScopeChip key={opt.value} label={opt.label} active={scope === opt.value} onPress={() => onScopeChange?.(opt.value)} />
          ))}
        </ChipRow>
      ) : null}
    </>
  );

  // Mobile: full-screen sheet
  const content = (
    <View style={[styles.overlay, { backgroundColor: colors.surface.base }]}>
      {/* Sticky search header */}
      <View style={[styles.overlayHeader, { borderBottomColor: colors.borderRole.subtle }]}>
        <View style={styles.overlaySearchRow}>
          <SearchBar
            ref={inputRef}
            value={value}
            onChangeText={(text) => { fieldInUse(); onChangeText(text); }}
            onFocus={fieldInUse}
            onKeyPress={openOnWeb ? passKeyToDocument : undefined}
            placeholder={`Search ${studyHidden ? "" : `programmes, ${universitiesHidden ? "" : "universities, "}`}domains, roles or skills…`}
            loading={loading}
            error={showFailed}
            style={styles.overlaySearchBar}
            inputStyle={isSmallWeb ? styles.overlayPhoneField : undefined}
          />
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={handleClose}
            accessibilityRole="button"
            accessibilityLabel={`${closeLabel}, close search`}
            style={[styles.overlayClose, { minHeight: target(30), minWidth: target(30), backgroundColor: colors.surface.subtle }]}
          >
            <Text style={[styles.overlayCloseText, { color: colors.textRole.secondary }]}>
              {closeLabel}
            </Text>
          </TouchableOpacity>
        </View>
        {isSmallWeb ? null : choices}
      </View>

      {/* Results area */}
      <ScrollView
        style={styles.overlayBody}
        keyboardShouldPersistTaps="handled"
        {...closeKeyboardOnScroll}
      >
        {/* Above an on-screen keyboard there is no room for both. */}
        {isSmallWeb ? choices : null}
        <View style={styles.overlayBodyContent}>
        {showIdle && (
          <>
            {intent ? (
              <View style={styles.intentExplanation}>
                <Text style={[styles.idleLabel, { color: colors.textRole.muted }]}>Search guidance</Text>
                <Text style={[styles.intentExplanationText, { color: colors.textRole.secondary }]}>
                  {selectedIntentDescription}
                </Text>
              </View>
            ) : null}
            {recentSearches.length > 0 && (
              <View style={styles.idleSection}>
                <Text style={[styles.idleLabel, { color: colors.textRole.muted }]}>
                  Recent
                </Text>
                {recentSearches.map((term, i) => (
                  <TouchableOpacity
                    key={i}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Search again for ${term}`}
                    onPress={() => onRecentPress?.(term)}
                    style={[styles.idleRow, { minHeight: target(28) }]}
                  >
                    <Feather name="clock" size={14} color={colors.textRole.placeholder} />
                    <Text style={[styles.idleTerm, { color: colors.textRole.secondary }]}>
                      {term}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {suggestions.length > 0 && (
              <View style={styles.idleSection}>
                <Text style={[styles.idleLabel, { color: colors.textRole.muted }]}>
                  Suggested
                </Text>
                {suggestions.map((term, i) => (
                  <TouchableOpacity
                    key={i}
                    activeOpacity={0.75}
                    accessibilityRole="button"
                    accessibilityLabel={`Search for ${term}`}
                    onPress={() => onSuggestionPress?.(term)}
                    style={[styles.idleRow, { minHeight: target(28) }]}
                  >
                    <Feather name="arrow-up-left" size={14} color={colors.textRole.placeholder} />
                    <Text style={[styles.idleTerm, { color: colors.textRole.secondary }]}>
                      {term}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {recentSearches.length === 0 && suggestions.length === 0 && (
              <SearchEmptyState universitiesHidden={universitiesHidden} studyHidden={studyHidden} />
            )}
          </>
        )}

        {showSkeleton && <SearchLoadingSkeleton />}

        {showFailed && (
          <View style={styles.emptyState}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.surface.subtle }]}>
              <Feather name="alert-triangle" size={24} color={colors.textRole.muted} />
            </View>
            <View accessibilityRole="alert" style={styles.failedCopy}>
              <Text style={[styles.emptyTitle, { color: colors.textRole.primary }]}>Search did not work</Text>
              <Text style={[styles.emptyMessage, { color: colors.textRole.secondary }]}>We could not get the results. Check your connection, then try again.</Text>
            </View>
            {onRetry ? (
              <TouchableOpacity
                activeOpacity={0.78}
                accessibilityRole="button"
                // The button goes while the search runs, so the field takes the focus.
                onPress={() => { inputRef.current?.focus(); onRetry(); }}
                style={[styles.emptyCta, styles.retry, { minHeight: target(36), borderColor: colors.accentRole.action }]}
              >
                <Text style={[styles.emptyCtaText, { color: colors.accentRole.action }]}>Try again</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        )}

        {showEmpty && <SearchEmptyState query={value} scope={scope} isGuest={isGuest} onSignIn={onSignIn} />}

        {!showIdle && !showSkeleton && !showFailed && !showEmpty && (
          <>
            {results.map((group) =>
              group.items.length > 0 ? (
                <SearchResultsGroup
                  key={group.label}
                  label={group.label}
                  results={group.items}
                  query={value}
                  onResultPress={onResultPress}
                  onMorePress={isGuest ? onSignIn : undefined}
                  maxRows={isGuest ? 2 : 5}
                  showSave={!isGuest}
                />
              ) : null,
            )}
            {isGuest && hasResults && (
              <View style={[styles.guestCta, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
                <Feather name="lock" size={16} color={colors.accentRole.action} />
                <View style={styles.guestCtaContent}>
                  <Text style={[styles.guestCtaTitle, { color: colors.textRole.primary }]}>
                    Sign in for full results
                  </Text>
                  <Text style={[styles.guestCtaMessage, { color: colors.textRole.secondary }]}>
                    Guests see a short public preview. Create an account to see all matches and save your direction.
                  </Text>
                </View>
                {onSignIn ? (
                  <TouchableOpacity
                    activeOpacity={0.78}
                    accessibilityRole="button"
                    onPress={onSignIn}
                    style={[styles.guestCtaButton, { minHeight: target(26), backgroundColor: colors.accentRole.action }]}
                  >
                    <Text style={[styles.guestCtaButtonText, { color: colors.textRole.inverse }]}>
                      Sign in
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          </>
        )}
        </View>
      </ScrollView>
    </View>
  );

  // On web, wrap in a centered modal-like container
  if (Platform.OS === "web") {
    return (
      <View style={[styles.webOverlay, !isDesktopWeb && styles.webOverlayPhone, { backgroundColor: colors.overlay }, aboveKeyboard]}>
        <Pressable style={styles.webBackdrop} onPress={handleClose} />
        <View
          ref={panelRef}
          role="dialog"
          aria-modal
          aria-label="Search"
          tabIndex={-1}
          style={[
            styles.webPanel,
            !isDesktopWeb && styles.webPanelPhone,
            {
              backgroundColor: colors.surface.base,
              borderColor: colors.borderRole.subtle,
            },
          ]}
        >
          {content}
        </View>
      </View>
    );
  }

  return content;
}

// ── Styles ────────────────────────────────────────────────────

const styles = StyleSheet.create({
  // ScopeChip
  scopeChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  scopeChipText: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
  },
  // SearchResultRow
  resultRow: {
    minHeight: 56,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  resultRowSave: { paddingRight: Spacing.md },
  /** Without Save the button reaches the row's edge. */
  resultPressWide: { paddingRight: Spacing.md },
  resultPress: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    paddingLeft: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  resultIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  resultMain: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  resultTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  resultSubtitle: {
    fontSize: TEXT_MIN,
    lineHeight: TEXT_MIN * 1.4,
  },
  resultContext: {
    fontSize: TEXT_MIN,
    lineHeight: 16,
  },
  resultMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: 2,
  },
  resultMeta: {
    fontSize: TEXT_MIN,
    letterSpacing: 0,
  },
  resultSource: {
    fontSize: TEXT_MIN,
    letterSpacing: 0,
  },
  resultAction: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
    marginLeft: "auto",
  },
  // SearchResultsGroup
  resultsGroup: {
    marginBottom: Spacing.lg,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: Spacing.sm,
  },
  groupLabel: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  groupCount: {
    fontSize: TEXT_MIN,
  },
  groupMore: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.medium,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  groupMoreButton: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: Spacing.xs,
  },
  // SearchLoadingSkeleton
  skeletonGroup: {
    gap: Spacing.sm,
  },
  skeletonHeader: {
    width: 80,
    height: 10,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  skeletonIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
  },
  skeletonContent: {
    flex: 1,
    gap: 6,
  },
  skeletonTitle: {
    width: "60%",
    height: 12,
    borderRadius: Radius.sm,
  },
  skeletonSubtitle: {
    width: "40%",
    height: 9,
    borderRadius: Radius.sm,
  },
  skeletonMeta: {
    width: "30%",
    height: 8,
    borderRadius: Radius.sm,
  },
  failedCopy: { gap: Spacing.md },
  retry: { borderWidth: 1, justifyContent: "center" },
  // SearchEmptyState
  emptyState: {
    alignItems: "center",
    paddingVertical: Spacing.huge,
    gap: Spacing.md,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    textAlign: "center",
  },
  emptyMessage: {
    fontSize: FontSize.md,
    textAlign: "center",
    lineHeight: FontSize.md * 1.5,
    maxWidth: 280,
  },
  emptyCta: {
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    justifyContent: "center",
  },
  emptyCtaText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.bold,
  },
  // SearchOverlay
  overlay: {
    flex: 1,
  },
  overlayHeader: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  overlaySearchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
  },
  overlaySearchBar: {
    flex: 1,
  },
  /** Safari on iPhone zooms in on a field with smaller text, and Close leaves the screen. */
  overlayPhoneField: { fontSize: 16 },
  openExploreAction: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  openExploreText: { fontSize: FontSize.md },
  overlayClose: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayCloseText: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.medium,
  },
  overlayScopes: {
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  overlayScopesWrap: { flexDirection: "row", flexWrap: "wrap" },
  intentHeader: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  intentPrompt: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
  },
  selectedIntentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  changeIntentButton: {
    justifyContent: "center",
    paddingHorizontal: Spacing.sm,
  },
  changeIntent: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
  },
  intentExplanation: {
    marginBottom: Spacing.lg,
    gap: Spacing.xs,
  },
  intentExplanationText: {
    fontSize: FontSize.md,
    lineHeight: FontSize.md * 1.5,
  },
  overlayBody: {
    flex: 1,
  },
  overlayBodyContent: {
    padding: Spacing.md,
  },
  // Idle state
  idleSection: {
    marginBottom: Spacing.lg,
  },
  idleLabel: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.semibold,
    letterSpacing: 0.9,
    textTransform: "uppercase",
    marginBottom: Spacing.sm,
  },
  idleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
  },
  idleTerm: {
    fontSize: FontSize.md,
  },
  // Guest CTA
  guestCta: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  guestCtaContent: {
    flex: 1,
    gap: 2,
  },
  guestCtaTitle: {
    fontSize: FontSize.md,
    fontWeight: FontWeight.semibold,
  },
  guestCtaMessage: {
    fontSize: TEXT_MIN,
  },
  guestCtaButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    justifyContent: "center",
  },
  guestCtaButtonText: {
    fontSize: TEXT_MIN,
    fontWeight: FontWeight.bold,
  },
  // Web overlay
  webOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 1000,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 80,
  },
  // On a phone the taller controls need the height the desktop offset leaves empty.
  webOverlayPhone: { paddingTop: Spacing.md },
  webPanelPhone: { maxHeight: "calc(100% - 20px)" as DimensionValue },
  webBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  webPanel: {
    width: 760,
    maxWidth: "calc(100% - 32px)" as DimensionValue,
    maxHeight: 680,
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: "hidden",
    ...Platform.select({
      web: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.12,
        shadowRadius: 24,
      },
      default: { elevation: 8 },
    }),
  },
});
