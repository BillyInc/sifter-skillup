import React from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { careerData } from "@/lib/careerData";
import { Brand, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders, flushOnboardingDraft } from "@/lib/onboardingDraft";
import { listboxRole, LiveStatus, SpacePressable, a11yState, webNoTabStop } from "./a11y";
import { SearchField } from "./primitives";

export type AdmissionSuggestion = {
  id: string;
  name: string;
  schoolNames?: string[];
  schoolCount?: number;
  institutionType?: string;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  distinction?: string | null;
};

/**
 * One school option. Memoised on primitive props so moving the active option
 * with the arrow keys re-renders only the two rows whose `active` flag changed,
 * not every row of a long result list.
 */
const SchoolOptionRow = React.memo(function SchoolOptionRow({
  item,
  index,
  listId,
  active,
  onChoose,
  textColor,
  mutedColor,
  activeBackground,
  activeCue,
}: {
  item: AdmissionSuggestion;
  index: number;
  listId: string;
  active: boolean;
  onChoose: (item: AdmissionSuggestion) => void;
  textColor: string;
  mutedColor: string;
  activeBackground: string;
  activeCue: string;
}) {
  const address = [item.address, item.city, item.state, item.country].filter(Boolean).join(", ");
  return (
    <SpacePressable
      nativeID={`${listId}-option-${index}`}
      pressedOpacity={0.7}
      role="option"
      // Options are reached with the arrow keys (aria-activedescendant), not Tab.
      {...webNoTabStop()}
      accessibilityLabel={[item.name, address || "Address not listed"].join(", ")}
      {...a11yState({ selected: active })}
      onPress={() => onChoose(item)}
      style={[styles.suggestion, active ? { backgroundColor: activeBackground } : null]}
    >
      {active ? (
        // Non-text cue (WCAG 1.4.11): the row tint alone is about 1.1:1 on the white list.
        // It is a 4px left *border*, not a background fill: Windows High Contrast
        // (forced-colors) replaces background colours but still draws borders, so
        // the cue stays visible there. Same pixels as a filled bar otherwise.
        <View
          aria-hidden
          importantForAccessibility="no"
          style={[styles.activeCue, { borderLeftColor: activeCue }]}
        />
      ) : null}
      <Text style={[styles.suggestionText, { color: textColor }]}>{item.name}</Text>
      <Text style={[styles.suggestionMeta, { color: mutedColor }]}>{address || "Address not listed"}</Text>
    </SpacePressable>
  );
});

/** Shortest institution name /schools/register accepts. */
const MIN_REGISTER_NAME_LENGTH = 2;

function programmeSearchTerm(value: string): string {
  return value.trim().replace(/^(?:I\s+want\s+to\s+study|I\s+want\s+to\s+do|I\s+am\s+considering)\s+/i, "").trim();
}

/** Plain-language name for the kind of place a school search looks up. */
function institutionNoun(institutionType?: string): string {
  switch (institutionType) {
    case "secondary_school":
      return "school";
    case "tutorial_centre":
      return "tutorial centre";
    case "jamb_cafe":
      return "CBT centre";
    default:
      return "university";
  }
}

export function LiveAdmissionSearchField({
  label,
  value,
  onSelect,
  placeholder,
  kind,
  institutionType,
  helperText,
  schoolId,
  selectedId,
  allowRegister = false,
  userId,
  registerAddress,
  registerAddressRequired = false,
}: {
  label: string;
  value: string;
  onSelect: (item: AdmissionSuggestion) => void;
  placeholder: string;
  kind: "programme" | "school";
  institutionType?: string;
  helperText?: string;
  schoolId?: string;
  selectedId?: string;
  allowRegister?: boolean;
  /** The signed-in user this form belongs to. Guards the register write against a stale tab; without it the write is unchanged. */
  userId?: string | null;
  registerAddress?: string;
  registerAddressRequired?: boolean;
}) {
  const { colors } = useTheme();
  const [query, setQuery] = React.useState(value);
  const [results, setResults] = React.useState<AdmissionSuggestion[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [searchStatus, setSearchStatus] = React.useState<"real" | "unavailable" | null>(null);
  const [registering, setRegistering] = React.useState(false);
  const [registerError, setRegisterError] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  // Bumped by "Try again" so the same query is searched again after a failure.
  const [retryCount, setRetryCount] = React.useState(0);
  const [retrying, setRetrying] = React.useState(false);
  // Set when the learner presses Try again, so focus can be put back once the
  // retry settles (web; see the effect below).
  // Only requested when the Try again button itself had keyboard focus: a touch
  // press leaves focus on the page, and focusing the input would raise the
  // soft keyboard unasked.
  const retryFocusRequest = React.useRef(false);
  const retryButtonRef = React.useRef<any>(null);
  const rootRef = React.useRef<any>(null);
  const listId = `admission-${React.useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  const programmeQueryBeforeSelection = React.useRef("");
  const searchTerm = kind === "programme" ? programmeSearchTerm(query) : query.trim();
  // A learner's own selection replaces the input with the "selected" view, which
  // would drop keyboard focus to the page. Remember the request and focus the
  // Change button once that view is mounted (web; see the effect below).
  const changeButtonRef = React.useRef<any>(null);
  const focusChangeRequest = React.useRef<number | null>(null);
  const onSelectRef = React.useRef(onSelect);
  const selected = Boolean(selectedId && value.trim());

  React.useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  React.useEffect(() => {
    setQuery(value);
  }, [value]);

  // A different query is a different search: a retry in flight for the old one
  // must not leave the new one looking busy.
  React.useEffect(() => {
    setRetrying(false);
    retryFocusRequest.current = false;
  }, [searchTerm]);

  React.useEffect(() => {
    const q = searchTerm;
    if (selected) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      return;
    }
    // Start querying as soon as the user begins typing. The picker is a
    // typeahead, so making users complete a long school name before showing
    // selectable results defeats the purpose of the field.
    if (q.length < 1) {
      setResults([]);
      setLoading(false);
      setSearchStatus(null);
      setRetrying(false);
      return;
    }
    let active = true;
    setLoading(true);
    const t = setTimeout(async () => {
      const state =
        kind === "programme"
            ? schoolId
            ? await careerData.getSchoolProgrammes(schoolId, q)
            : await careerData.searchJambProgrammes(q)
          : await careerData.searchAdmissionSchools(q, institutionType);
      if (!active) return;
      setLoading(false);
      setRetrying(false);
      setSearchStatus(state.status === "real" ? "real" : "unavailable");
      const nextResults: AdmissionSuggestion[] =
        state.status === "real" && Array.isArray(state.data)
          ? state.data.map((r: any) => ({
              id: r.id || r.jambProgrammeId || r.schoolId || "",
              name:
                typeof r.jambName === "string"
                  ? r.jambName
                  : typeof r.studentName === "string"
                    ? r.studentName
                    : r.name,
              institutionType: r.institutionType,
              schoolNames: Array.isArray(r.schoolNames) ? r.schoolNames : [],
              schoolCount: Number(r.schoolCount || 0),
              address: r.address ?? null,
              city: r.city ?? null,
              state: r.state ?? null,
              country: r.country ?? null,
              distinction: r.distinction ?? r.overview ?? r.requirementSummary ?? null,
            }))
          : [];
      // A single programme match is offered like any other result. Selecting it
      // for the learner would swap the input for the "selected" view while they
      // are still typing, dropping keyboard focus and locking in a programme
      // they did not choose.
      setResults(nextResults);
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [searchTerm, kind, institutionType, schoolId, selected, retryCount]);

  React.useEffect(() => {
    const requestedAt = focusChangeRequest.current;
    if (!selected || requestedAt === null) return;
    focusChangeRequest.current = null;
    // Ignore a request the parent never applied (stale after a second).
    if (Platform.OS !== "web" || Date.now() - requestedAt > 1000) return;
    changeButtonRef.current?.focus?.();
  }, [selected]);

  // A new result list invalidates the active option. This must not depend on
  // `open`: ArrowDown after Escape sets open and the first index together, and a
  // reset keyed on `open` would undo it.
  React.useEffect(() => {
    setActiveIndex(-1);
  }, [results]);

  // Keep the active option on screen for keyboard users (web only; no-op where
  // the DOM or scrollIntoView is unavailable, e.g. native and jsdom).
  React.useEffect(() => {
    if (Platform.OS !== "web" || activeIndex < 0 || typeof document === "undefined") return;
    document.getElementById(`${listId}-option-${activeIndex}`)?.scrollIntoView?.({ block: "nearest" });
  }, [activeIndex, listId]);

  const choose = (r: AdmissionSuggestion) => {
    focusChangeRequest.current = Date.now();
    setQuery(r.name);
    onSelect(r);
    setOpen(false);
    setResults([]);
  };
  // Stable identity for the memoised rows; always calls the latest `choose`.
  const chooseRef = React.useRef(choose);
  chooseRef.current = choose;
  const onChooseOption = React.useCallback((r: AdmissionSuggestion) => chooseRef.current(r), []);

  // Combobox keyboard model for the school typeahead (web). Focus stays in the
  // input; arrow keys move aria-activedescendant through the options.
  const onInputKeyPress = (event: any) => {
    if (kind !== "school") return;
    const key = event?.nativeEvent?.key;
    const listOpen = open && results.length > 0;
    if (key === "ArrowDown" || key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault?.();
      setOpen(true);
      setActiveIndex((current) => {
        if (key === "ArrowDown") return current + 1 >= results.length ? 0 : current + 1;
        return current <= 0 ? results.length - 1 : current - 1;
      });
    } else if (key === "Enter" && listOpen && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault?.();
      choose(results[activeIndex]);
    } else if (key === "Escape" && listOpen) {
      event.preventDefault?.();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const registerTypedInstitution = async () => {
    const name = query.trim();
    // The backend rejects names under 2 characters.
    if (name.length < MIN_REGISTER_NAME_LENGTH || !institutionType || registering) return;
    if (registerAddressRequired && (registerAddress ?? "").trim().length < 8) {
      setRegisterError("Enter the full organisation address before adding it.");
      return;
    }
    setRegistering(true);
    setRegisterError(null);
    // Check the stored token still belongs to this form's user and send exactly that token;
    // in a stale tab (another account signed in) nothing is sent.
    let headers: Record<string, string> | undefined;
    try {
      headers = await checkedWriteHeaders(userId);
    } catch (error) {
      setRegistering(false);
      if (error instanceof SessionChangedError) { setRegisterError(FINISH_ERROR_SESSION_CHANGED); return; }
      throw error;
    }
    const state = await (headers
      ? careerData.registerAdmissionSchool(name, institutionType, registerAddress, headers)
      : careerData.registerAdmissionSchool(name, institutionType, registerAddress));
    setRegistering(false);
    if (state.status === "real" && state.data) {
      const item = state.data as AdmissionSuggestion;
      focusChangeRequest.current = Date.now();
      setQuery(item.name);
      setResults([]);
      setOpen(false);
      onSelect(item);
      return;
    }
    setRegisterError(state.meta?.notice ?? "We could not add that institution right now.");
  };

  // Messages follow the same threshold as the search itself (1 character), so a
  // one-letter miss is explained instead of leaving a silent, empty field.
  const searched = searchTerm.length >= 1;
  const showResults = open && results.length > 0;
  const noResults = open && searched && results.length === 0;
  // While retrying, the error stays mounted so the Try again button (and the
  // keyboard focus on it) is not swapped for a spinner.
  const showError = noResults && searchStatus === "unavailable" && (retrying || !loading);
  const showEmpty = noResults && !loading && searchStatus === "real";
  const noun = institutionNoun(institutionType);
  const errorMessage =
    kind === "programme"
      ? "We could not load programmes right now."
      : `We could not search ${noun === "university" ? "universities" : `${noun}s`} right now.`;
  const emptyMessage =
    kind === "programme"
      ? schoolId
        ? "No programme with that name is listed for this university yet. Try another name."
        : "No JAMB programme matches that name. Try a shorter or different name."
      : allowRegister && query.trim().length >= MIN_REGISTER_NAME_LENGTH
        ? `We could not find this ${noun} yet. Add its name so other people can select it later.`
        : `We could not find this ${noun}. Check the spelling or try a shorter name.`;
  // One polite announcement for the results area: count, no results, or error
  // (silent while a search is in flight).
  const statusMessage = selected
    ? ""
    : retrying
      ? "Trying again."
      : loading
        ? ""
        : showResults
      ? `${results.length} ${results.length === 1 ? "result" : "results"} available`
      : showError
        ? `${errorMessage} Try again.`
        : showEmpty
          ? registerError ?? `No results. ${emptyMessage}`
          : "";
  const statusPanelId = `${listId}-status`;
  const needsAddress = registerAddressRequired && (registerAddress ?? "").trim().length < 8;
  // Universities come from the record only, so they are never added here.
  const addNoun = noun === "university" ? "school" : noun;
  const canRegister = kind === "school" && allowRegister && query.trim().length >= MIN_REGISTER_NAME_LENGTH;

  // The Try again button disappears when the retry succeeds, which would drop
  // keyboard focus to the page. Put it in the search input instead (web). When
  // the retry fails again the same button is still mounted and keeps focus.
  React.useEffect(() => {
    if (retrying || !retryFocusRequest.current) return;
    retryFocusRequest.current = false;
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (showError) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    rootRef.current?.querySelector?.("input")?.focus?.();
  }, [retrying, showError]);

  // Typing on a phone leaves the results below the fold, so the field seems to
  // do nothing. Bring what appeared into view (web only; "nearest" moves nothing
  // when it is already visible). It never moves focus.
  React.useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    if (!showResults && !showError && !showEmpty) return;
    const panel = document.getElementById(showResults ? listId : statusPanelId);
    // A long result list only needs its first row on screen; the short message
    // panels (with their Try again / Add this school button) are shown whole.
    const target = showResults ? ((panel?.firstElementChild as HTMLElement | null) ?? panel) : panel;
    target?.scrollIntoView?.({ block: "nearest" });
  }, [showResults, showError, showEmpty, results, listId, statusPanelId]);

  const isSchoolCombobox = kind === "school";

  return (
    <View ref={rootRef} style={{ gap: 6 }}>
      <LiveStatus message={statusMessage} />
      {selected ? (
        <View style={[styles.selectedField, { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle }]}>
          <View style={styles.selectedCopy}>
            <Text style={[styles.selectedLabel, { color: colors.textMuted }]}>{label}</Text>
            <Text style={[styles.selectedValue, { color: colors.text }]}>{value}</Text>
          </View>
          <TouchableOpacity
            ref={changeButtonRef}
            accessibilityRole="button"
            accessibilityLabel={`Change ${label.toLowerCase()}`}
            onPress={() => {
              const resumeQuery = kind === "programme" ? programmeQueryBeforeSelection.current : "";
              setQuery(resumeQuery);
              setOpen(Boolean(resumeQuery));
              setResults([]);
              onSelect({ id: "", name: resumeQuery });
            }}
            style={styles.changeButton}
          >
            <Text style={[styles.changeText, { color: Brand.primary }]}>Change</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <SearchField
          label={label}
          value={query}
          onChangeText={(v) => {
            setQuery(v);
            setOpen(true);
            setActiveIndex(-1);
            onSelect({ id: "", name: v });
          }}
          placeholder={placeholder}
          // Typing only writes the local draft; leaving the field sends it.
          onBlur={() => { void flushOnboardingDraft().catch(() => {}); }}
          onKeyPress={onInputKeyPress}
          combobox={
            isSchoolCombobox
              ? {
                  expanded: showResults,
                  listId,
                  activeId: showResults && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined,
                }
              : undefined
          }
        />
      )}
      {helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>
          {helperText}
        </Text>
      ) : null}
      {loading ? (
        <View style={styles.searching}>
          <ActivityIndicator size="small" color={Brand.primary} accessibilityLabel="Searching" />
          {/* Visible cue for sighted users; the indicator already carries the name. */}
          <Text aria-hidden importantForAccessibility="no" style={[styles.suggestionMeta, styles.searchingText, { color: colors.textMuted }]}>Searching…</Text>
        </View>
      ) : null}
      {showResults ? (
        <View
          nativeID={listId}
          role={isSchoolCombobox ? listboxRole() : "group"}
          accessibilityLabel={`${label} suggestions`}
          style={[
            styles.suggestions,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          {kind === "programme" && results.length > 1 ? (
            <View style={styles.variationIntro}>
              <Text style={[styles.variationTitle, { color: colors.text }]}>
                JAMB lists more than one programme under “{programmeSearchTerm(query)}”. Choose the one you mean. Each one has its own subjects and its own universities.
              </Text>
            </View>
          ) : null}
          {results.map((r, index) => kind === "programme" ? (
            <View key={r.id} style={styles.suggestion}>
              <Text style={[styles.suggestionText, { color: colors.text }]}>{r.name}</Text>
              <Text numberOfLines={2} style={[styles.suggestionMeta, { color: colors.textMuted }]}>
                {r.distinction?.trim() || "This is a separate JAMB programme. Its O-level subjects, UTME subjects, and universities are its own."}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Choose this programme: ${r.name}`}
                onPress={() => {
                  focusChangeRequest.current = Date.now();
                  programmeQueryBeforeSelection.current = query.trim();
                  setQuery(r.name);
                  onSelect(r);
                  setOpen(false);
                  setResults([]);
                }}
                style={styles.chooseButton}
              >
                <Text style={[styles.chooseText, { color: colors.accentRole.action }]}>Choose this programme</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <SchoolOptionRow
              key={r.id}
              item={r}
              index={index}
              listId={listId}
              active={index === activeIndex}
              onChoose={onChooseOption}
              textColor={colors.text}
              mutedColor={colors.textMuted}
              activeBackground={colors.surface.subtle}
              activeCue={colors.accentRole.action}
            />
          ))}
        </View>
      ) : null}
      {showError ? (
        <View
          nativeID={statusPanelId}
          style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Text style={[styles.suggestionMeta, { color: colors.textMuted }]}>
            {errorMessage}
          </Text>
          <TouchableOpacity
            activeOpacity={0.75}
            ref={retryButtonRef}
            accessibilityRole="button"
            accessibilityLabel={retrying ? "Trying again" : "Try again"}
            // Busy, not disabled: react-native-web turns disabled (and aria-disabled)
            // into a native `disabled` button, which drops keyboard focus to the
            // page. It stays focusable and ignores presses while busy.
            {...a11yState({ busy: retrying })}
            onPress={() => {
              if (retrying) return;
              retryFocusRequest.current =
                Platform.OS === "web" &&
                typeof document !== "undefined" &&
                !!retryButtonRef.current &&
                document.activeElement === retryButtonRef.current;
              setRetrying(true);
              setRetryCount((n) => n + 1);
            }}
            style={styles.retryButton}
          >
            <Text style={[styles.chooseText, { color: colors.accentRole.action }]}>{retrying ? "Trying again…" : "Try again"}</Text>
          </TouchableOpacity>
        </View>
      ) : null}
      {showEmpty ? (
        <View nativeID={statusPanelId} style={[styles.empty, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[styles.suggestionMeta, { color: colors.textMuted }]}>
            {emptyMessage}
          </Text>
          {canRegister ? (
            <TouchableOpacity
              activeOpacity={0.75}
              accessibilityRole="button"
              accessibilityLabel={registering ? `Adding ${addNoun}` : `Add this ${addNoun}`}
              {...a11yState({ disabled: registering || needsAddress, busy: registering })}
              disabled={registering || needsAddress}
              onPress={registerTypedInstitution}
              style={[styles.registerButton, { backgroundColor: Brand.primary, opacity: needsAddress ? 0.5 : 1 }]}
            >
              <Text style={styles.registerButtonText}>{registering ? "Adding..." : `Add this ${addNoun}`}</Text>
            </TouchableOpacity>
          ) : null}
          {canRegister && needsAddress ? <Text style={[styles.suggestionMeta, { color: colors.text }]}>Enter the full address below before you add it.</Text> : null}
          {registerError ? <Text style={[styles.suggestionMeta, { color: colors.danger }]}>{registerError}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  suggestions: {
    borderWidth: 1,
    borderRadius: Radius.md,
    overflow: "hidden",
  },
  suggestion: {
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  activeCue: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4, borderLeftWidth: 4, pointerEvents: "none" },
  suggestionText: { fontSize: 16, fontWeight: "700" },
  variationIntro: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#CBD5E1" },
  variationTitle: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45, fontWeight: "700" },
  chooseButton: { minHeight: TOUCH_TARGET_MIN, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 10, marginTop: Spacing.xs },
  retryButton: { minHeight: TOUCH_TARGET_MIN, alignSelf: "flex-start", justifyContent: "center", paddingHorizontal: 10 },
  searching: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  searchingText: { marginTop: 0 },
  chooseText: { fontSize: FontSize.md, fontWeight: "800" },
  suggestionMeta: { fontSize: 14, lineHeight: 19, marginTop: 2 },
  helper: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.4 },
  empty: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  registerButton: { alignSelf: "flex-start", minHeight: TOUCH_TARGET_MIN, justifyContent: "center", borderRadius: Radius.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
  // White on Brand.primary (#C2410C) is 5.18:1; the dark label it had was 3.45:1.
  registerButtonText: { color: Brand.onPrimary, fontSize: FontSize.md, fontWeight: "800" },
  selectedField: {
    minHeight: 58,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  selectedCopy: { flex: 1, gap: 2 },
  selectedLabel: { fontSize: FontSize.md, fontWeight: "700" },
  selectedValue: { fontSize: FontSize.md, fontWeight: "800" },
  changeButton: { minHeight: TOUCH_TARGET_MIN, minWidth: TOUCH_TARGET_MIN, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.sm },
  changeText: { fontSize: FontSize.md, fontWeight: "800" },
});

export default LiveAdmissionSearchField;
