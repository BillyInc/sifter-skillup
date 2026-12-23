/**
 * The universities a JS3 student is considering for one programme.
 *
 * Ordinary saved items of the student, so they are in My World with everything
 * else that is saved. They are never the university in the guidance path.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import { careerData, type JambProgrammeSchool } from "@/lib/careerData";
import { consideredFor, consideringId, consideringLabel } from "@/lib/jsUniversityStep";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders } from "@/lib/onboardingDraft";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import type { DataState, SavedItem } from "@/types/career";
import { a11yState } from "../onboarding/a11y";
import { RouteButton } from "./RouteButton";
import { SectionLabel } from "./RedesignPrimitives";

interface Shortlist {
  /** undefined until the saved items were read. */
  items?: SavedItem[];
  failed: boolean;
  busy: string | null;
  /** What the last change did. `id` is the entry it was about. */
  message: { id: string; text: string } | null;
  add: (id: string, label: string) => void;
  remove: (item: SavedItem) => void;
  reload: () => void;
}

const ShortlistContext = createContext<Shortlist | null>(null);

/** Mount only for a signed-in student, with `key={userId}`: a different account starts from nothing. */
export function UniversityShortlistProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [items, setItems] = useState<SavedItem[]>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Shortlist["message"]>(null);
  const live = useRef(true);
  // A ref, not state: a second press can arrive before the next render.
  const working = useRef(false);
  const changes = useRef(0);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const reload = useCallback(() => {
    // A list read before a change began can be older than what is shown now.
    const at = changes.current;
    const show = (saved: DataState<SavedItem[]>) => {
      if (!live.current || working.current || at !== changes.current) return;
      const read = saved.status === "real";
      setFailed(!read);
      if (read) setItems((saved.data ?? []).filter((item) => item.entityType === "school"));
    };
    void (async () => {
      try {
        // In a tab left open, the stored sign-in can be someone else's.
        await checkedWriteHeaders(userId);
        show(await careerData.getSavedItems({ onLate: show }));
      } catch {
        if (live.current) setFailed(true);
      }
    })();
  }, [userId]);
  // Also when the student comes back from another page, where the list can have changed.
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const change = useCallback(async (id: string, run: () => Promise<{ status: string; meta?: { notice?: string } }>, apply: (now: SavedItem[]) => SavedItem[], done: string) => {
    if (working.current) return;
    working.current = true;
    changes.current += 1;
    setBusy(id);
    setMessage(null);
    let text = "That was not saved. Try again.";
    try {
      await checkedWriteHeaders(userId);
      const result = await run();
      if (result.status === "real" || result.status === "pending") {
        if (live.current) setItems((now) => apply(now ?? []));
        text = result.status === "pending" ? result.meta?.notice ?? done : done;
      } else text = result.meta?.notice ?? text;
    } catch (error) {
      if (error instanceof SessionChangedError) text = FINISH_ERROR_SESSION_CHANGED;
    } finally {
      working.current = false;
      if (live.current) {
        setBusy(null);
        setMessage({ id, text });
      }
    }
  }, [userId]);

  const add = useCallback((id: string, label: string) => {
    let saved: SavedItem = { id: `local_school_${id}`, entityType: "school", entityId: id, label, createdAt: new Date().toISOString() };
    void change(id, async () => {
      const result = await careerData.saveItem("school", id, label);
      if (result.data?.id) saved = result.data;
      return result;
    }, (now) => [...now.filter((item) => item.entityId !== id), saved], "Added to the universities you are considering. It is in My World too.");
  }, [change]);
  const remove = useCallback((item: SavedItem) => {
    void change(item.entityId, () => careerData.removeSavedItem(item.id), (now) => now.filter((entry) => entry.id !== item.id), "Removed from the universities you are considering.");
  }, [change]);

  const value = useMemo(() => ({ items, failed, busy, message, add, remove, reload }), [items, failed, busy, message, add, remove, reload]);
  return <ShortlistContext.Provider value={value}>{children}</ShortlistContext.Provider>;
}

/** Nothing outside the provider, so only a JS3 student sees it. */
export function ConsideringToggle({ school, programmeId, programmeName, name }: { school: JambProgrammeSchool; programmeId?: string; programmeName: string; name: string }) {
  const { colors } = useTheme();
  const list = useContext(ShortlistContext);
  const jambId = school.jambProgrammeId ?? programmeId;
  if (!list || !jambId) return null;
  const id = consideringId(jambId, school.schoolId);
  if (list.items === undefined) {
    return list.failed
      ? <RouteButton label="Show the ones I am considering" variant="quiet" labelStyle={styles.small} onPress={list.reload} />
      : null;
  }
  const saved = list.items.find((item) => item.entityId === id);
  const tone = saved ? colors.accentRole.success : colors.textRole.primary;
  return (
    <View style={styles.toggle}>
      <TouchableOpacity
        accessibilityRole="checkbox"
        accessibilityLabel={`Considering this university: ${name}`}
        {...a11yState({ checked: Boolean(saved), busy: list.busy === id, disabled: list.busy !== null })}
        disabled={list.busy !== null}
        onPress={() => (saved ? list.remove(saved) : list.add(id, consideringLabel(school, programmeName)))}
        style={[styles.check, { borderColor: saved ? colors.accentRole.success : colors.borderRole.control }]}
      >
        <Feather name={saved ? "check-square" : "square"} size={16} color={tone} />
        <Text style={[styles.checkText, { color: tone }]}>{list.busy === id ? "Updating..." : "Considering this university"}</Text>
      </TouchableOpacity>
      {list.message?.id === id ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: colors.textRole.secondary }]}>{list.message.text}</Text> : null}
    </View>
  );
}

/** The list on the programme page. Nothing is shown while it is empty: an empty list is not a task. */
export function ConsideringList({ programmeId, schools, nameOf, onOpen }: {
  programmeId?: string;
  schools: JambProgrammeSchool[];
  nameOf: (school: JambProgrammeSchool) => string;
  onOpen: (school: JambProgrammeSchool) => void;
}) {
  const { colors } = useTheme();
  const list = useContext(ShortlistContext);
  const jambId = schools.find((school) => school.jambProgrammeId)?.jambProgrammeId ?? programmeId;
  if (!list || !jambId) return null;
  if (list.items === undefined) {
    return list.failed ? (
      <View style={styles.block}>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>The universities you are considering could not be loaded.</Text>
        <RouteButton label="Try again" accessibilityLabel="Try loading the universities you are considering again" onPress={list.reload} style={styles.start} />
      </View>
    ) : null;
  }
  const rows = consideredFor(list.items, jambId);
  const note = list.message?.id.startsWith(consideringId(jambId, "")) ? list.message.text : null;
  if (!rows.length) return note ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: colors.textRole.secondary }]}>{note}</Text> : null;
  return (
    <View style={styles.block}>
      <SectionLabel>{`Universities I am considering (${rows.length})`}</SectionLabel>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>This is not a final choice. Keep as many as you like, or remove them all.</Text>
      {rows.map(({ item, schoolId }) => {
        const school = schools.find((entry) => entry.schoolId === schoolId);
        const name = school ? nameOf(school) : item.label || "A saved university";
        return (
          <View key={item.id} style={[styles.row, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
            <Text style={[styles.name, { color: colors.textRole.primary }]}>{name}</Text>
            {school ? null : <Text style={[styles.meta, { color: colors.textRole.muted }]}>This university is not in the record for this programme now.</Text>}
            <View style={styles.actions}>
              {school ? <RouteButton label="Open" accessibilityLabel={`Open ${name}`} onPress={() => onOpen(school)} /> : null}
              <RouteButton label={list.busy === item.entityId ? "Removing..." : "Remove"} accessibilityLabel={`Remove ${name}`} variant="quiet" disabled={list.busy !== null} onPress={() => list.remove(item)} />
            </View>
          </View>
        );
      })}
      {note ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: colors.textRole.secondary }]}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.sm },
  start: { alignSelf: "flex-start" },
  body: { fontSize: 16, lineHeight: 24 },
  meta: { fontSize: FontSize.sm, lineHeight: 20 },
  small: { fontSize: FontSize.sm },
  toggle: { gap: Spacing.xs, alignSelf: "stretch" },
  check: { minHeight: 44, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: Spacing.xs, borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: Spacing.sm },
  checkText: { fontSize: FontSize.sm, ...CompassFonts.bodySemibold },
  row: { borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.sm },
  name: { fontSize: 16, lineHeight: 23, ...CompassFonts.bodySemibold },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
});
