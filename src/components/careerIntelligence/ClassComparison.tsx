/**
 * ClassComparison: a JS2 or JS3 student reads what their own school teaches in
 * its Science, Art and Commercial classes. JS3 can also check those lists
 * against programmes they saved or opened.
 *
 * It never picks, ranks or scores a class. Anything that is not certain says
 * "Needs checking" and why, and a failed read says so instead of looking like
 * a school that has not answered.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { LiveStatus, SpacePressable, a11yState } from "@/components/onboarding/a11y";
import { streamComparisonView, type JsStage } from "@/lib/beforeYouChoose";
import { careerData } from "@/lib/careerData";
import { CLASS_NAMES, type ClassKey } from "@/lib/classSubjects";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import { neutralSavedName, useSavedItemNames } from "@/lib/savedItemNames";
import {
  CLASS_COPY,
  MAX_COMPARED,
  checkedAsText,
  compareMyClasses,
  identifyProgrammes,
  notFilledText,
  notOfferedText,
  onlyOneText,
  readConsidering,
  readMyClasses,
  readOpenedProgrammes,
  reasonText,
  resultText,
  setConsidering,
  sourceText,
  updatedText,
  type ComparedProgramme,
  type ConsideredClass,
  type IdentifiedProgramme,
  type MyClass,
  type MyClassesRead,
  type OpenedProgramme,
} from "@/lib/schoolClasses";
import { PlanAlert, PlanButton, PlanText, focusOn, planStyles } from "@/screens/myworld/planUi";
import { Radius, Spacing, useTheme } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import type { SavedItem } from "@/types/career";
import { SessionChangedAlert } from "./SessionChangedAlert";

/** Programmes shown before "Show all". */
const FIRST_PROGRAMMES = 8;

export interface ClassComparisonProps {
  stage: Exclude<JsStage, "js1">;
  userId: string;
  openProgramme: (programmeId: string) => void;
  findProgramme: () => void;
}

/** Remounted per student, so one student's answer is never shown to another. */
export function ClassComparison(props: ClassComparisonProps) {
  return <Classes key={props.userId} {...props} />;
}

function Classes({ stage, userId, openProgramme, findProgramme }: ClassComparisonProps) {
  const { colors } = useTheme();
  const [read, setRead] = useState<MyClassesRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setRead(null);
    void readMyClasses(userId).then((answer) => {
      if (active) setRead(answer);
    });
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  if (!read) {
    return (
      <View style={styles.row} accessibilityLiveRegion="polite">
        <ActivityIndicator />
        <PlanText>{CLASS_COPY.loading}</PlanText>
      </View>
    );
  }
  if (read.kind === "session_changed") return <SessionChangedAlert message={FINISH_ERROR_SESSION_CHANGED} />;
  if (read.kind === "failed") {
    return (
      <PlanAlert message={CLASS_COPY.failed}>
        <PlanButton label="Try again" onPress={() => setAttempt((value) => value + 1)} />
      </PlanAlert>
    );
  }
  if (read.kind === "not_confirmed") {
    const none = streamComparisonView(null) as { title: string; body: string };
    return (
      <View accessibilityRole="summary" style={[styles.card, { borderColor: colors.accentRole.warning, backgroundColor: colors.surface.subtle }]}>
        <PlanText strong>{none.title}</PlanText>
        <PlanText>{none.body}</PlanText>
      </View>
    );
  }
  const listed = read.classes.filter((row) => row.state === "listed");
  return (
    <View style={styles.stack}>
      <ClassLists userId={userId} schoolId={read.schoolId} classes={read.classes} />
      {stage === "js3" && listed.length ? (
        <CompareProgrammes
          userId={userId}
          listed={listed}
          openProgramme={openProgramme}
          findProgramme={findProgramme}
          onNotConfirmed={() => setRead({ kind: "not_confirmed" })}
        />
      ) : null}
    </View>
  );
}

function ClassLists({ userId, schoolId, classes }: { userId: string; schoolId: string; classes: MyClass[] }) {
  const { colors } = useTheme();
  const [considered, setConsidered] = useState<ConsideredClass[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  // One write at a time: each reads what is stored, then replaces it.
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    readConsidering(userId, schoolId).then(
      (kept) => {
        if (active) setConsidered(kept);
      },
      () => undefined, // The boxes show unticked; a press reads again before writing.
    );
    return () => {
      active = false;
    };
  }, [userId, schoolId]);

  const toggle = (row: MyClass, on: boolean) => {
    setProblem(null);
    queue.current = queue.current.then(async () => {
      try {
        setConsidered(await setConsidering(userId, schoolId, row, on));
      } catch (error) {
        setProblem(error instanceof SessionChangedError ? FINISH_ERROR_SESSION_CHANGED : CLASS_COPY.saveFailed);
      }
    });
  };

  return (
    <View style={styles.stack}>
      <PlanText strong>{CLASS_COPY.title}</PlanText>
      {classes.map((row) => {
        const kept = considered.find((entry) => entry.classKey === row.classKey);
        const name = CLASS_NAMES[row.classKey];
        return (
          <View key={row.classKey} role="group" accessibilityLabel={`${name} class`} style={[styles.card, { borderColor: colors.borderRole.subtle }]}>
            <PlanText strong>{name}</PlanText>
            {row.state === "listed" ? (
              <>
                <PlanText>{row.subjects.map((subject) => subject.name).join(", ")}</PlanText>
                {row.listComplete ? null : <PlanText>{CLASS_COPY.unfinished}</PlanText>}
                <PlanText muted>{updatedText(row.updatedAt)}</PlanText>
                <Tick label={CLASS_COPY.thinking} accessibilityLabel={`${CLASS_COPY.thinking}: ${name}`} checked={Boolean(kept)} onPress={() => toggle(row, !kept)} />
                {kept ? <PlanText muted>{CLASS_COPY.thinkingNote}</PlanText> : null}
                {kept && kept.listUpdatedAt !== row.updatedAt ? <PlanText>{CLASS_COPY.listChanged}</PlanText> : null}
              </>
            ) : (
              <PlanText>{row.state === "not_offered" ? notOfferedText(row.classKey) : notFilledText(row.classKey)}</PlanText>
            )}
          </View>
        );
      })}
      {problem ? <PlanAlert message={problem} /> : null}
      {classes.some((row) => row.state === "listed") ? <PlanText>{CLASS_COPY.together}</PlanText> : null}
    </View>
  );
}

/** One programme the student can tick. */
interface Option {
  /** Its JAMB id, or the id it was saved or opened with when there is not exactly one. */
  id: string;
  name: string;
  /** The JAMB name, when the student knows it by another one. */
  checkedAs: string | null;
  /** Why it cannot be compared. */
  reason: string | null;
}

/** Saved first, then opened. One JAMB programme is listed once, whichever ids it was saved and opened with. */
function programmeOptions(saved: SavedItem[], nameOf: (item: SavedItem) => string, opened: OpenedProgramme[], identified: IdentifiedProgramme[]): Option[] {
  const same = (name: string) => name.trim().toLowerCase();
  const who = new Map(identified.map((row) => [row.programmeId, row]));
  const out = new Map<string, Option>();
  const add = (programmeId: string, ownName: string | null, unknown: string) => {
    const row = who.get(programmeId);
    if (!row) return;
    const id = row.jambProgrammeId ?? programmeId;
    if (out.has(id)) return;
    const name = ownName ?? row.name ?? unknown;
    out.set(id, { id, name, reason: row.reason, checkedAs: row.jambProgrammeId && row.name && same(row.name) !== same(name) ? row.name : null });
  };
  for (const item of saved) {
    const [name, neutral] = [nameOf(item), neutralSavedName(item)];
    add(item.entityId, name === neutral ? null : name, neutral);
  }
  for (const item of opened) add(item.programmeId, item.name, item.name);
  // The exact programme, once found, replaces the one of the same name that could not be told apart.
  const exact = new Set([...out.values()].filter((option) => !option.reason).map((option) => same(option.name)));
  return [...out.values()].filter((option) => !option.reason || !exact.has(same(option.name)));
}

/** The programme could not be told apart, so there is nothing to ask the server. */
const notComparable = ({ id, reason }: Option): ComparedProgramme => ({ jambProgrammeId: id, name: null, sourceLabel: null, recordedOn: null, reason, classes: [] });

function CompareProgrammes({ userId, listed, openProgramme, findProgramme, onNotConfirmed }: {
  userId: string;
  listed: MyClass[];
  openProgramme: (programmeId: string) => void;
  findProgramme: () => void;
  onNotConfirmed: () => void;
}) {
  const { colors } = useTheme();
  const [keys, setKeys] = useState<ClassKey[]>(listed.map((row) => row.classKey));
  const [saved, setSaved] = useState<SavedItem[] | null>(null);
  const [savedFailed, setSavedFailed] = useState(false);
  const [opened, setOpened] = useState<OpenedProgramme[]>([]);
  const [identified, setIdentified] = useState<IdentifiedProgramme[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, ComparedProgramme>>({});
  const nameOf = useSavedItemNames(saved ?? []);
  // The button that was pressed goes away, so the results take the focus.
  const results = useRef<View>(null);
  useEffect(() => {
    if (Object.keys(answers).length) focusOn(results.current);
  }, [answers]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(() => {
    let active = true;
    void (async () => {
      const [state, recent] = await Promise.all([careerData.getSavedItems(), readOpenedProgrammes(userId).catch(() => [])]);
      const items = state.data?.filter((item) => item.entityType === "programme");
      const ids = [...(items ?? []).map((item) => item.entityId), ...recent.map((item) => item.programmeId)];
      const rows = await identifyProgrammes(userId, ids).catch(() => null);
      if (!active) return;
      setSavedFailed(!items || !rows);
      setSaved((before) => (rows && items) || before || []);
      if (!rows) return;
      setOpened(recent);
      // A saved list that could not be read again keeps what was known about it.
      setIdentified((before) => (items ? rows : [...before, ...rows]));
    })();
    return () => {
      active = false;
    };
  }, [userId]);
  // Explore stays mounted under a programme page, so read again on the way back.
  useFocusEffect(load);

  const options = programmeOptions(saved ?? [], nameOf, opened, identified);
  const ticked = picked.filter((id) => options.some((option) => option.id === id));
  const several = listed.length > 1;
  const enoughClasses = !several || keys.length > 1;
  const checked = ticked.length > 0 && ticked.every((id) => answers[id]);

  const check = async () => {
    setBusy(true);
    setProblem(null);
    const chosen = options.filter((option) => ticked.includes(option.id));
    const ids = chosen.filter((option) => !option.reason).map((option) => option.id);
    const answer = ids.length ? await compareMyClasses(userId, ids) : { kind: "ready" as const, programmes: [] };
    if (!mounted.current) return;
    setBusy(false);
    if (answer.kind === "not_confirmed") onNotConfirmed();
    else if (answer.kind === "ready") {
      const rows = [...answer.programmes, ...chosen.filter((option) => option.reason).map(notComparable)];
      setAnswers(Object.fromEntries(rows.map((row) => [row.jambProgrammeId, row])));
    } else setProblem(answer.kind === "session_changed" ? FINISH_ERROR_SESSION_CHANGED : CLASS_COPY.checkFailed);
  };

  return (
    <View style={styles.stack}>
      <PlanText strong>{CLASS_COPY.compareTitle}</PlanText>
      {several ? (
        <View role="group" accessibilityLabel={CLASS_COPY.pickClasses}>
          <PlanText>{CLASS_COPY.pickClasses}</PlanText>
          <View style={styles.ticks}>
            {listed.map(({ classKey }) => (
              <Tick
                key={classKey}
                label={CLASS_NAMES[classKey]}
                checked={keys.includes(classKey)}
                onPress={() => setKeys((now) => (now.includes(classKey) ? now.filter((key) => key !== classKey) : [...now, classKey]))}
              />
            ))}
          </View>
          {enoughClasses ? null : <PlanText>{CLASS_COPY.pickTwo}</PlanText>}
        </View>
      ) : (
        <PlanText>{onlyOneText(listed[0].classKey)}</PlanText>
      )}

      {savedFailed ? (
        <PlanAlert message={CLASS_COPY.savedFailed}>
          <PlanButton label="Try again" accessibilityLabel="Try again to load your saved programmes" onPress={load} />
        </PlanAlert>
      ) : null}
      {saved === null ? <ActivityIndicator /> : null}
      {saved !== null && !options.length && !savedFailed ? (
        <>
          <PlanText>{CLASS_COPY.noProgrammes}</PlanText>
          <PlanButton label="Find a programme" onPress={findProgramme} />
        </>
      ) : null}
      {options.length ? (
        <View role="group" accessibilityLabel={CLASS_COPY.pickProgrammes}>
          <PlanText>{CLASS_COPY.pickProgrammes}</PlanText>
          {(showAll ? options : options.slice(0, FIRST_PROGRAMMES)).map(({ id, name }) => {
            const on = ticked.includes(id);
            return (
              <Tick
                key={id}
                label={name}
                checked={on}
                disabled={!on && ticked.length >= MAX_COMPARED}
                onPress={() => setPicked(on ? ticked.filter((other) => other !== id) : [...ticked, id])}
              />
            );
          })}
          {options.length > FIRST_PROGRAMMES && !showAll ? (
            <PlanButton tone="link" label={`Show all ${options.length} programmes`} onPress={() => setShowAll(true)} />
          ) : null}
          {options.length > MAX_COMPARED ? <PlanText muted>{CLASS_COPY.pickLimit}</PlanText> : null}
        </View>
      ) : null}
      {ticked.length && enoughClasses && (!checked || busy) ? (
        <View style={planStyles.actions}>
          <PlanButton label={busy ? CLASS_COPY.checking : CLASS_COPY.check} tone="primary" busy={busy} onPress={() => void check()} />
        </View>
      ) : null}
      {problem ? <PlanAlert message={problem} /> : null}
      <LiveStatus message={busy ? CLASS_COPY.checking : ""} />

      {enoughClasses && ticked.some((id) => answers[id]) ? (
        <View ref={results} role="group" accessibilityLabel="Results" style={styles.stack}>
          {options.filter((option) => ticked.includes(option.id) && answers[option.id]).map(({ id, name, checkedAs, reason }) => {
            const row = answers[id];
            const shown = row.classes.filter((entry) => keys.includes(entry.classKey) || !several);
            return (
              <View key={id} role="group" accessibilityLabel={name} style={[styles.card, { borderColor: colors.borderRole.subtle }]}>
                <PlanText strong>{name}</PlanText>
                {checkedAs ? <PlanText muted>{checkedAsText(checkedAs)}</PlanText> : null}
                {row.reason ? <PlanText>{`${CLASS_COPY.needsChecking}. ${reasonText(row.reason)}`}</PlanText> : null}
                {shown.map((entry) => <PlanText key={entry.classKey}>{resultText(entry)}</PlanText>)}
                {row.reason ? null : <PlanText muted>{sourceText(row)}</PlanText>}
                <PlanButton tone="link" label="Open programme" accessibilityLabel={`Open programme: ${name}`} onPress={() => openProgramme(id)} />
                {reason ? <PlanButton tone="link" label="Find a programme" accessibilityLabel={`Find a programme instead of ${name}`} onPress={findProgramme} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <PlanText muted>{CLASS_COPY.scope}</PlanText>
    </View>
  );
}

function Tick({ label, accessibilityLabel, checked, disabled = false, onPress }: {
  label: string;
  accessibilityLabel?: string;
  checked: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <SpacePressable
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      {...a11yState({ checked, disabled })}
      disabled={disabled}
      onPress={onPress}
      style={[styles.tick, disabled ? styles.off : null]}
    >
      <View aria-hidden style={[styles.box, { borderColor: checked ? colors.accentRole.action : colors.borderRole.control }]}>
        {checked ? <View style={[styles.boxOn, { backgroundColor: colors.accentRole.action }]} /> : null}
      </View>
      <View style={styles.tickLabel}>
        <PlanText>{label}</PlanText>
      </View>
    </SpacePressable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  ticks: { flexDirection: "row", flexWrap: "wrap", columnGap: Spacing.lg },
  tick: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: TOUCH_TARGET_MIN, minWidth: 88 },
  tickLabel: { flexShrink: 1 },
  off: { opacity: 0.5 },
  box: { width: 20, height: 20, borderWidth: 2, borderRadius: 4, alignItems: "center", justifyContent: "center" },
  boxOn: { width: 10, height: 10, borderRadius: 2 },
});
