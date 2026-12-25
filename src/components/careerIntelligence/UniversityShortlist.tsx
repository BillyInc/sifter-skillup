/**
 * The universities a JS3 student is considering for one programme.
 *
 * Ordinary saved items of the student, so they are in My World with everything
 * else that is saved. They are never the university in the guidance path.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";
import type { JambProgrammeSchool } from "@/lib/careerData";
import { SAVED_ON_DEVICE } from "@/lib/heldOnDevice";
import { consideredFor, consideringId, consideringLabel } from "@/lib/jsUniversityStep";
import { useListedSchoolIds } from "@/lib/listedSchoolId";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError, checkedWriteHeaders } from "@/lib/onboardingDraft";
import { isOnlyOnDevice } from "@/lib/personalRows";
import { askSavedItems, findSaved, removeSavedItem, saveItem, useSavedItems } from "@/lib/savedItems";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import type { SavedItem } from "@/types/career";
import { SpacePressable, a11yState } from "../onboarding/a11y";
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
  remove: (id: string, saved: SavedItem[]) => void;
  /** The id a saved university is listed under now. */
  listedAs: (schoolId: string) => string;
  reload: () => void;
}

const ShortlistContext = createContext<Shortlist | null>(null);

const programmeOf = (schools: JambProgrammeSchool[], programmeId?: string) =>
  schools.find((school) => school.jambProgrammeId)?.jambProgrammeId ?? programmeId;

/** Mount only for a signed-in student, with `key={userId}`: a different account starts from nothing. */
export function UniversityShortlistProvider({ userId, programmeId, schools, children }: {
  userId: string;
  programmeId?: string;
  schools: JambProgrammeSchool[];
  children: ReactNode;
}) {
  const list = useSavedItems();
  const items = useMemo(() => (list?.status === "real" ? (list.data ?? []).filter((item) => item.entityType === "school") : undefined), [list]);
  // Read once for the page: every university on it has a box to tick.
  const jambId = programmeOf(schools, programmeId);
  const listedAs = useListedSchoolIds(jambId && items ? consideredFor(items, jambId).map((row) => row.schoolId) : [], schools);
  const [notTheirs, setNotTheirs] = useState(false);
  const failed = notTheirs || Boolean(list && !items);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{ id: string; text: string; added?: boolean } | null>(null);
  // What was added is said as it is now: it may have been sent, or removed elsewhere, since.
  const message = useMemo(() => {
    if (!last?.added) return last;
    const item = findSaved(list, { entityType: "school", entityId: last.id });
    return item ? { ...last, text: isOnlyOnDevice(item) ? SAVED_ON_DEVICE : last.text } : null;
  }, [last, list]);
  const live = useRef(true);
  // A ref, not state: a second press can arrive before the next render.
  const working = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const reload = useCallback(() => {
    void (async () => {
      try {
        // In a tab left open, the stored sign-in can be someone else's.
        await checkedWriteHeaders(userId);
        if (live.current) setNotTheirs(false);
        await askSavedItems();
      } catch {
        if (live.current) setNotTheirs(true);
      }
    })();
  }, [userId]);
  // Also when the student comes back from another page, where the list can have changed.
  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const change = useCallback(async (id: string, run: () => Promise<{ status: string; meta?: { notice?: string } }>, done: string, adds = false) => {
    if (working.current) return;
    working.current = true;
    setBusy(id);
    setLast(null);
    let added = false;
    let text = "That was not saved. Try again.";
    try {
      await checkedWriteHeaders(userId);
      const result = await run();
      if (result.status === "real" || result.status === "pending") {
        added = adds;
        text = result.status === "pending" && !adds ? result.meta?.notice ?? done : done;
      } else text = result.meta?.notice ?? text;
    } catch (error) {
      if (error instanceof SessionChangedError) text = FINISH_ERROR_SESSION_CHANGED;
    } finally {
      working.current = false;
      if (live.current) {
        setBusy(null);
        setLast({ id, text, added });
      }
    }
  }, [userId]);

  const add = useCallback((id: string, label: string) => {
    void change(id, () => saveItem("school", id, label), "Added to the universities you are considering. It is in My World too.", true);
  }, [change]);
  const remove = useCallback((id: string, saved: SavedItem[]) => {
    void change(id, async () => {
      let result: Awaited<ReturnType<typeof removeSavedItem>> | undefined;
      for (const item of saved) {
        result = await removeSavedItem(item);
        if (result.status !== "real" && result.status !== "pending") break;
      }
      return result ?? { status: "error" };
    }, "Removed from the universities you are considering.");
  }, [change]);

  const value = useMemo(() => ({ items, failed, busy, message, add, remove, listedAs, reload }), [items, failed, busy, message, add, remove, listedAs, reload]);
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
  // A choice saved earlier can hold the id of another record of the same university.
  const matching = consideredFor(list.items, jambId).filter((row) => list.listedAs(row.schoolId) === school.schoolId).map((row) => row.item);
  const saved = matching.length > 0;
  const tone = saved ? colors.accentRole.success : colors.textRole.primary;
  return (
    <View style={styles.toggle}>
      <SpacePressable
        accessibilityRole="checkbox"
        accessibilityLabel={`Considering this university: ${name}`}
        {...a11yState({ checked: saved, busy: list.busy === id, disabled: list.busy !== null })}
        disabled={list.busy !== null}
        onPress={() => (saved ? list.remove(id, matching) : list.add(id, consideringLabel(school, programmeName)))}
        style={[styles.check, { borderColor: saved ? colors.accentRole.success : colors.borderRole.control }]}
      >
        <Feather name={saved ? "check-square" : "square"} size={16} color={tone} />
        <Text style={[styles.checkText, { color: tone }]}>{list.busy === id ? "Updating..." : "Considering this university"}</Text>
      </SpacePressable>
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
  const jambId = programmeOf(schools, programmeId);
  const rows = jambId && list?.items ? consideredFor(list.items, jambId) : [];
  if (!list || !jambId) return null;
  if (list.items === undefined) {
    return list.failed ? (
      <View style={styles.block}>
        <Text style={[styles.body, { color: colors.textRole.secondary }]}>The universities you are considering could not be loaded.</Text>
        <RouteButton label="Try again" accessibilityLabel="Try loading the universities you are considering again" onPress={list.reload} style={styles.start} />
      </View>
    ) : null;
  }
  const note = list.message?.id.startsWith(consideringId(jambId, "")) ? list.message.text : null;
  if (!rows.length) return note ? <Text accessibilityLiveRegion="polite" style={[styles.meta, { color: colors.textRole.secondary }]}>{note}</Text> : null;
  return (
    <View style={styles.block}>
      <SectionLabel>{`Universities I am considering (${rows.length})`}</SectionLabel>
      <Text style={[styles.body, { color: colors.textRole.secondary }]}>This is not a final choice. Keep as many as you like, or remove them all.</Text>
      {rows.map(({ item, schoolId }) => {
        const school = schools.find((entry) => entry.schoolId === list.listedAs(schoolId));
        const name = school ? nameOf(school) : item.label || "A university";
        return (
          <View key={item.id} style={[styles.row, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
            <Text style={[styles.name, { color: colors.textRole.primary }]}>{name}</Text>
            {school ? null : <Text style={[styles.meta, { color: colors.textRole.muted }]}>This university is not in the record for this programme now.</Text>}
            <View style={styles.actions}>
              {school ? <RouteButton label="Open" accessibilityLabel={`Open ${name}`} onPress={() => onOpen(school)} /> : null}
              <RouteButton label={list.busy === item.entityId ? "Removing..." : "Remove"} accessibilityLabel={`Remove ${name}`} variant="quiet" disabled={list.busy !== null} onPress={() => list.remove(item.entityId, [item])} />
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
