import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { Feather } from "@expo/vector-icons";

import { careerData, type SubjectCatalogItem } from "@/lib/careerData";
import {
  normalizeSubjectStream,
  orderSubjectCatalogItems,
} from "@/lib/subjectCatalogOrdering";
import { Brand, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { LiveStatus, SpacePressable, a11yState, webNoTabStop } from "./a11y";
import { SearchField } from "./primitives";

/** Quiet period before a changed search-result count is announced. */
export const RESULTS_ANNOUNCE_DELAY_MS = 600;

/** Maximum O-level subjects accepted by the early programme matcher. */
export const MAX_OLEVEL_SUBJECTS = 6;

/** Decorative glyph: the chip's own accessible name and state carry the meaning. */
function ChipGlyph({ name, color }: { name: "check" | "x"; color: string }) {
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.glyph}
    >
      <Feather name={name} size={16} color={color} />
    </View>
  );
}

/** Names the subjects a stream change took off the list. */
function removedByStream(before: string[], after: string[]): string {
  const gone = before.filter((subject) => !after.includes(subject));
  return `Removed because ${gone.length === 1 ? "it is" : "they are"} not in this stream: ${gone.join(", ")}. You can add ${gone.length === 1 ? "it" : "them"} again from the full subject list.`;
}

/**
 * Chip surface. A chosen chip is a light tint with a thicker accent border and a
 * check mark rather than a solid orange block, so a full grid stays calm and the
 * state survives forced-colors mode, where fills are dropped but borders and
 * glyphs are kept. The padding gives back the extra border pixel so choosing a
 * chip never moves its neighbours.
 */
function chipSurface(
  colors: ReturnType<typeof useTheme>["colors"],
  state: "idle" | "chosen" | "core",
) {
  const chosen = state === "chosen";
  return {
    backgroundColor:
      state === "core"
        ? colors.surface.subtle
        : chosen
          ? `${colors.accentRole.action}1F`
          : colors.surface.raised,
    borderColor: chosen ? colors.accentRole.action : colors.borderRole.control,
    borderWidth: chosen ? 2 : 1,
    paddingHorizontal: Spacing.md - (chosen ? 1 : 0),
    paddingVertical: 9 - (chosen ? 1 : 0),
  };
}

export function LiveSubjectMultiSelect({
  label,
  value,
  onChange,
  stream,
  minSelected,
  maxSelected,
  helperText,
  examType,
  showSearch = true,
  fixedSubjects = [],
  streamScoped = false,
  catalogue,
  countOnly = false,
}: {
  label: string;
  value: string[] | undefined;
  onChange: (subjects: string[]) => void;
  stream?: string;
  examType?: "utme" | "olevel";
  minSelected: number;
  maxSelected: number;
  helperText?: string;
  showSearch?: boolean;
  fixedSubjects?: string[];
  /** Show only stream-tagged subjects until the learner opts into the full catalogue. */
  streamScoped?: boolean;
  /** Subjects already read by the caller. Given these, nothing is fetched here. */
  catalogue?: SubjectCatalogItem[];
  /** Say how many are picked, for a list that has no target number. */
  countOnly?: boolean;
}) {
  const { colors } = useTheme();
  const selected = useMemo(() => {
    const out: string[] = [];
    [...fixedSubjects, ...(value ?? [])].forEach((subject) => {
      if (!out.some((s) => s.toLowerCase() === subject.toLowerCase())) {
        out.push(subject);
      }
    });
    return out;
  }, [fixedSubjects, value]);
  const [query, setQuery] = useState("");
  const [subjects, setSubjects] = useState<SubjectCatalogItem[]>([]);
  const [catalogueLoaded, setCatalogueLoaded] = useState(false);
  // An answer of any kind has arrived, so a subject missing from the list really is not in it.
  const [answered, setAnswered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);
  const [showOutsideStream, setShowOutsideStream] = useState(false);
  const chipRefs = useRef<Record<string, any>>({});
  const chipGroupRef = useRef<any>(null);
  const optionsGroupRef = useRef<any>(null);
  const pendingFocus = useRef<{ order: string[]; removed: string; at: number } | null>(null);
  const streamTagsByName = React.useRef<Record<string, string[]>>({});
  const previousStream = React.useRef(stream);
  const pendingStreamValidation = React.useRef<string | undefined>(undefined);
  const fixedSet = useMemo(
    () => new Set(fixedSubjects.map((s) => s.toLowerCase())),
    [fixedSubjects],
  );
  const filteredSubjects = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return subjects;
    return subjects.filter((subject) => [subject.name, subject.code, ...(subject.aliases ?? [])]
      .some((value) => value?.toLocaleLowerCase().includes(normalizedQuery)));
  }, [query, subjects]);
  const inStreamSubjects = useMemo(
    () => {
      const fixedRows = filteredSubjects.filter((subject) => fixedSet.has(subject.name.toLocaleLowerCase()));
      const orderedRows = orderSubjectCatalogItems(filteredSubjects, stream, fixedSubjects);
      return [
        ...fixedRows,
        ...orderedRows.filter((subject) => !fixedSet.has(subject.name.toLocaleLowerCase())),
      ];
    },
    [filteredSubjects, fixedSet, fixedSubjects, stream],
  );
  const outsideStreamSubjects = useMemo(() => {
    if (!streamScoped || !stream || !showOutsideStream) return [];
    const visibleNames = new Set(inStreamSubjects.map((subject) => subject.name.toLocaleLowerCase()));
    return filteredSubjects
      .filter((subject) => !fixedSet.has(subject.name.toLocaleLowerCase()) && !visibleNames.has(subject.name.toLocaleLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filteredSubjects, fixedSet, inStreamSubjects, showOutsideStream, stream, streamScoped]);
  const visibleSubjects = streamScoped && stream && showOutsideStream
    ? [...inStreamSubjects, ...outsideStreamSubjects]
    : streamScoped && stream
      ? inStreamSubjects
      : orderSubjectCatalogItems(filteredSubjects, stream, fixedSubjects);
  const requestQuery = streamScoped ? "" : showSearch ? query.trim() : "";
  const requestStream = streamScoped ? undefined : stream;
  const countLabel = countOnly ? `${selected.length} picked` : `${selected.length}/${maxSelected}`;

  const overLimit = selected.length > maxSelected;
  const shownSubjects = streamScoped && stream ? inStreamSubjects : visibleSubjects;
  // The option grid already shows which subjects are chosen. The full removable
  // row is kept only where it adds information: search can hide a chosen subject
  // from the grid, and core / outside-stream subjects carry labels. Without it,
  // a chosen subject the list does not offer (one from another stream) still
  // counts towards the limit, so it is shown here to be seen and removed.
  const allChips = showSearch || fixedSet.size > 0 || Boolean(streamScoped && stream);
  const chipSubjects = allChips
    ? selected
    : answered
      ? selected.filter((name) => !shownSubjects.some((subject) => subject.name.toLowerCase() === name.toLowerCase()))
      : [];
  const trimmedQuery = query.trim();
  // Polite announcements. A limit notice replaces the running count so the
  // learner hears why the last choice did not register.
  const selectionStatus =
    selectionNotice ??
    (countOnly
      ? `${selected.length} ${selected.length === 1 ? "subject" : "subjects"} picked`
      : `${selected.length} of ${maxSelected} subjects selected`);
  // The query text is deliberately not part of the message: the field already
  // holds it, and echoing it made every keystroke a new announcement. With only
  // the count in the text, an unchanged count leaves the region untouched.
  const resultsStatus =
    showSearch && trimmedQuery.length > 0
      ? shownSubjects.length === 0
        ? "No subjects match"
        : `${shownSubjects.length} ${shownSubjects.length === 1 ? "subject matches" : "subjects match"}`
      : "";
  // Debounced, and held (not blanked) while a search is in flight, so typing
  // quickly neither clears and re-fills the region nor announces each step.
  const [announcedResults, setAnnouncedResults] = useState("");
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => setAnnouncedResults(resultsStatus), RESULTS_ANNOUNCE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [loading, resultsStatus]);

  useEffect(() => {
    if (!fixedSubjects.length) return;
    const current = value ?? [];
    const missing = fixedSubjects.filter(
      (fixed) => !current.some((s) => s.toLowerCase() === fixed.toLowerCase()),
    );
    if (missing.length) {
      onChange([...fixedSubjects, ...current]);
    }
  }, [fixedSubjects, onChange, value]);

  useEffect(() => {
    if (!streamScoped || previousStream.current === stream) return;
    setShowOutsideStream(false);
    const nextTag = normalizeSubjectStream(stream);
    if (nextTag) {
      const nextSelection = selected.filter((subject) => {
        if (fixedSet.has(subject.toLocaleLowerCase())) return true;
        const tags = streamTagsByName.current[subject.toLocaleLowerCase()] ?? [];
        return tags.length
          ? tags.some((tag) => normalizeSubjectStream(tag) === nextTag)
          : !catalogueLoaded;
      });
      if (nextSelection.length !== selected.length) {
        setSelectionNotice(removedByStream(selected, nextSelection));
        onChange(nextSelection);
      }
      pendingStreamValidation.current = !catalogueLoaded && selected.some((subject) =>
        !fixedSet.has(subject.toLocaleLowerCase())
        && streamTagsByName.current[subject.toLocaleLowerCase()] === undefined,
      ) ? stream : undefined;
    }
    previousStream.current = stream;
  }, [catalogueLoaded, fixedSet, onChange, selected, stream, streamScoped]);

  useEffect(() => {
    if (!streamScoped || !stream || !catalogueLoaded || pendingStreamValidation.current !== stream) return;
    const nextTag = normalizeSubjectStream(stream);
    const nextSelection = selected.filter((subject) => {
      if (fixedSet.has(subject.toLocaleLowerCase())) return true;
      const tags = streamTagsByName.current[subject.toLocaleLowerCase()] ?? [];
      return Boolean(nextTag && tags.some((tag) => normalizeSubjectStream(tag) === nextTag));
    });
    pendingStreamValidation.current = undefined;
    if (nextSelection.length !== selected.length) {
      setSelectionNotice(removedByStream(selected, nextSelection));
      onChange(nextSelection);
    }
  }, [catalogueLoaded, fixedSet, onChange, selected, stream, streamScoped, subjects]);

  useEffect(() => {
    if (catalogue) {
      setSubjects(catalogue);
      setCatalogueLoaded(true);
      setAnswered(true);
      return undefined;
    }
    let active = true;
    setLoading(true);
    const timer = setTimeout(async () => {
      const state = await careerData.getSubjects(
        requestQuery,
        requestStream,
        examType,
      );
      if (!active) return;
      setLoading(false);
      setAnswered(true);
      const nextSubjects = state.data ?? [];
      if (state.status === "real" || state.status === "fallback") setCatalogueLoaded(true);
      nextSubjects.forEach((subject) => {
        streamTagsByName.current[subject.name.toLocaleLowerCase()] = subject.streamTags ?? [];
      });
      setSubjects(nextSubjects);
      setNotice(state.meta?.notice ?? null);
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [catalogue, examType, requestQuery, requestStream]);

  // After a chip is removed it unmounts and keyboard focus would fall to the
  // page. Move it to the next removable chip, else the previous one, else the
  // chips group, else the options group.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    // Ignore a request the parent never acted on (stale after a second).
    if (Platform.OS !== "web" || Date.now() - pending.at > 1000) return;
    const at = pending.order.indexOf(pending.removed);
    const candidates = [...pending.order.slice(at + 1), ...pending.order.slice(0, at).reverse()].filter(
      (name) => chipRefs.current[name] && !fixedSet.has(name.toLowerCase()),
    );
    const target =
      (candidates[0] && chipRefs.current[candidates[0]]) || chipGroupRef.current || optionsGroupRef.current;
    target?.focus?.();
  }, [selected, fixedSet]);

  const removeChip = (subjectName: string) => {
    pendingFocus.current = { order: selected, removed: subjectName, at: Date.now() };
    toggle(subjectName);
  };

  const toggle = (subjectName: string) => {
    if (fixedSet.has(subjectName.toLowerCase())) return;
    const exists = selected.some(
      (s) => s.toLowerCase() === subjectName.toLowerCase(),
    );
    if (exists) {
      // Drop the limit notice so the live region goes back to the running count
      // (announcing the removal) and the visible warning no longer applies.
      setSelectionNotice(null);
      onChange(selected.filter((s) => s.toLowerCase() !== subjectName.toLowerCase()));
      return;
    }
    if (selected.length >= maxSelected) {
      setSelectionNotice(`You can choose up to ${maxSelected} subjects here. Remove one before adding another.`);
      return;
    }
    setSelectionNotice(null);
    onChange([...selected, subjectName]);
  };

  const isOutsideCurrentStream = (subjectName: string) => {
    if (!streamScoped || !stream) return false;
    const tags = streamTagsByName.current[subjectName.toLocaleLowerCase()];
    const selectedTag = normalizeSubjectStream(stream);
    return Boolean(tags && selectedTag && !tags.some((tag) => normalizeSubjectStream(tag) === selectedTag));
  };

  return (
    <View style={{ gap: Spacing.sm }}>
      <LiveStatus message={selectionStatus} />
      <LiveStatus message={announcedResults} />
      {showSearch ? (
        <SearchField
          label={`${label} (${countLabel})`}
          value={query}
          onChangeText={setQuery}
          placeholder="Search WAEC / JAMB subjects"
        />
      ) : (
        <Text style={[styles.label, { color: colors.text }]}>
          {label} ({countLabel})
        </Text>
      )}
      <Text style={[styles.helper, { color: colors.textMuted }]}>
        {helperText ??
          `Select at least ${minSelected}. These choices guide programme matching; they do not guarantee admission.`}
      </Text>
      {selectionNotice ? (
        <Text style={[styles.warning, { color: colors.accentRole.warning }]}>{selectionNotice}</Text>
      ) : null}
      {overLimit ? (
        <Text style={[styles.warning, { color: colors.accentRole.warning }]}>Too many subjects selected. Remove {selected.length - maxSelected} before continuing.</Text>
      ) : null}
      {notice ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{notice}</Text>
      ) : null}

      {streamScoped && stream ? (
        <TouchableOpacity
          accessibilityRole="button"
          {...a11yState({ expanded: showOutsideStream })}
          onPress={() => setShowOutsideStream((current) => !current)}
          style={[styles.outsideToggle, { borderColor: colors.borderRole.subtle }]}
        >
          <Text style={[styles.outsideToggleText, { color: colors.accentRole.action }]}>
            {showOutsideStream ? "Hide subjects outside my stream" : "Show subjects outside my stream"}
          </Text>
        </TouchableOpacity>
      ) : null}

      {chipSubjects.length && !allChips ? (
        <Text style={[styles.listHeading, { color: colors.textRole.secondary }]}>Also chosen, but not in the list below</Text>
      ) : null}
      {chipSubjects.length ? (
        <View
          ref={chipGroupRef}
          role="group"
          accessibilityLabel={allChips ? "Selected subjects" : "Also chosen, but not in the list below"}
          {...webNoTabStop()}
          style={styles.wrap}
        >
          {chipSubjects.map((subject) => (
            <SpacePressable
              key={subject}
              ref={(node: any) => {
                if (node) chipRefs.current[subject] = node;
                else delete chipRefs.current[subject];
              }}
              pressedOpacity={0.75}
              onPress={() => removeChip(subject)}
              disabled={fixedSet.has(subject.toLowerCase())}
              accessibilityRole="button"
              accessibilityLabel={
                fixedSet.has(subject.toLowerCase())
                  ? `${subject}, core subject`
                  : `Remove ${subject}`
              }
              style={[
                styles.chip,
                chipSurface(colors, fixedSet.has(subject.toLowerCase()) ? "core" : "chosen"),
              ]}
            >
              <View style={styles.chipText}>
                <Text style={[styles.selectedText, { color: colors.textRole.primary }]}>
                  {subject}
                  {fixedSet.has(subject.toLowerCase()) ? " (core)" : ""}
                </Text>
                {streamScoped && stream && !fixedSet.has(subject.toLowerCase()) && isOutsideCurrentStream(subject) ? (
                  <Text style={[styles.outsideLabel, { color: colors.textRole.secondary }]}>Outside your stream</Text>
                ) : null}
              </View>
              {fixedSet.has(subject.toLowerCase()) ? null : (
                <ChipGlyph name="x" color={colors.accentRole.action} />
              )}
            </SpacePressable>
          ))}
        </View>
      ) : null}

      {loading ? <ActivityIndicator size="small" color={colors.accentRole.action} /> : null}

      {streamScoped && stream ? <Text style={[styles.listHeading, { color: colors.textRole.secondary }]}>Subjects in {streamLabel(stream)}</Text> : null}
      <View
        ref={optionsGroupRef}
        role="group"
        accessibilityLabel={streamScoped && stream ? `Subjects in ${streamLabel(stream)}` : `${label} options`}
        {...webNoTabStop()}
        style={styles.wrap}
      >
        {shownSubjects.map((subject) => {
          const active = selected.some(
            (s) => s.toLowerCase() === subject.name.toLowerCase(),
          );
          return (
            <SpacePressable
              key={subject.id}
              onPress={() => toggle(subject.name)}
              // `disabled` goes to the Pressable itself: react-native-web derives
              // aria-disabled from it and would overwrite one passed alongside.
              disabled={fixedSet.has(subject.name.toLowerCase())}
              accessibilityRole="checkbox"
              accessibilityLabel={
                fixedSet.has(subject.name.toLowerCase())
                  ? `${subject.name}, core subject`
                  : subject.name
              }
              {...a11yState({
                checked: active,
                disabled: fixedSet.has(subject.name.toLowerCase()) || undefined,
              })}
              style={[styles.chip, chipSurface(colors, fixedSet.has(subject.name.toLowerCase()) ? "core" : active ? "chosen" : "idle")]}
            >
              {active ? <ChipGlyph name="check" color={colors.accentRole.action} /> : null}
              <View style={styles.chipText}>
                <Text style={[styles.optionText, { color: colors.textRole.primary }]}>{subject.name}</Text>
              </View>
            </SpacePressable>
          );
        })}
        {!loading && showSearch && query.trim().length >= 2 && filteredSubjects.length === 0 ? (
          <Text style={[styles.helper, { color: colors.textMuted }]}>
            We could not find that subject. Try another name.
          </Text>
        ) : null}
      </View>

      {streamScoped && stream && showOutsideStream ? (
        <>
          <Text style={[styles.listHeading, { color: colors.textRole.secondary }]}>Outside your stream</Text>
          <View role="group" accessibilityLabel="Subjects outside your stream" style={styles.wrap}>
            {outsideStreamSubjects.map((subject) => {
              const active = selected.some((s) => s.toLowerCase() === subject.name.toLowerCase());
              return <SpacePressable
                key={subject.id}
                onPress={() => toggle(subject.name)}
                accessibilityRole="checkbox"
                accessibilityLabel={`${subject.name}, outside your stream`}
                {...a11yState({ checked: active })}
                style={[styles.chip, chipSurface(colors, active ? "chosen" : "idle")]}
              >
                {active ? <ChipGlyph name="check" color={colors.accentRole.action} /> : null}
                <View style={styles.chipText}>
                  <Text style={[styles.optionText, { color: colors.textRole.primary }]}>{subject.name}</Text>
                </View>
              </SpacePressable>;
            })}
          </View>
        </>
      ) : null}

      {selected.length > 0 && selected.length < minSelected ? (
        <Text style={[styles.warning, { color: colors.accentRole.warning }]}>
          Add {minSelected - selected.length} more subject
          {minSelected - selected.length === 1 ? "" : "s"} before matching.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: FontSize.md, fontWeight: "800" },
  helper: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.45 },
  warning: { fontSize: FontSize.md, fontWeight: "700" },
  listHeading: { fontSize: FontSize.md, fontWeight: "800", marginTop: Spacing.xs },
  outsideToggle: { minHeight: TOUCH_TARGET_MIN, alignSelf: "flex-start", justifyContent: "center", borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.md },
  outsideToggleText: { fontSize: FontSize.md, fontWeight: "800" },
  outsideLabel: { fontSize: FontSize.md, fontWeight: "600", marginTop: 2 },
  wrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  // One chip shape for every subject chip. It never grows past its container
  // (maxWidth) and its label wraps instead of clipping; the surface colour and
  // border width come from `chipSurface`.
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    maxWidth: "100%",
    minHeight: TOUCH_TARGET_MIN,
    borderRadius: Radius.full,
  },
  chipText: { flexShrink: 1, minWidth: 0 },
  glyph: { alignItems: "center", justifyContent: "center" },
  optionText: { fontSize: FontSize.md, fontWeight: "700" },
  selectedText: { fontSize: FontSize.md, fontWeight: "800" },
});

export default LiveSubjectMultiSelect;

function streamLabel(stream: string): string {
  if (stream === "art" || stream === "arts") return "Arts";
  if (stream === "technical" || stream === "technical/vocational") return "Technical / vocational";
  return stream[0].toUpperCase() + stream.slice(1);
}
