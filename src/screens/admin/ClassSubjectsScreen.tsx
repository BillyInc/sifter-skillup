/**
 * ClassSubjectsScreen: a secondary school says which subjects it teaches in
 * its Science, Art and Commercial classes.
 *
 * One class is edited and saved at a time, so a failed save never touches the
 * others. Nothing is ticked or suggested for the school, and "saved" is said
 * only after the server returns the row.
 */
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useRouter } from "expo-router";
import { OrganizationProblem } from "@/components/admin/AdminOrganizationGate";
import { LiveSubjectMultiSelect } from "@/components/onboarding/LiveSubjectMultiSelect";
import { LiveStatus, SpacePressable, a11yState, onboardingFocusScope, radioGroupKeys, webNoTabStop } from "@/components/onboarding/a11y";
import { AdminOrganizationContext } from "@/hooks/useAdminOrganization";
import { useAuth } from "@/hooks/useAuth";
import { ADMIN_NAV_LABELS } from "@/lib/adminNav";
import {
  CLASS_NAMES,
  classSummary,
  lastUpdated,
  readClassSubjects,
  saveClassSubjects,
  unavailableNote,
  type ClassKey,
  type ClassSubjects,
  type ClassSubjectsRead,
  type SchoolClass,
} from "@/lib/classSubjects";
import { featureFlags } from "@/lib/featureFlags";
import { canSeeJsStageCounts } from "@/lib/jsStageIntelligence";
import { PlanAlert, PlanButton, PlanDialog, PlanText, focusAfterDialogs, focusOn, headingLevel, planStyles } from "@/screens/myworld/planUi";
import { useAskBeforeUnload } from "@/screens/myworld/planForm";
import { CompassFonts, FontSize, Radius, Spacing, useTheme, webContainer } from "@/theme";
import { TOUCH_TARGET_MIN } from "@/theme/touchTarget";
import { AdminShell } from "./AdminShell";

export const NOT_FOR_THIS_ACCOUNT = "Class subjects are for secondary school accounts that manage students.";

const STUDENTS_CAN_SEE = "Your JS2 and JS3 students can see each list you save here once your school is verified.";
const STUDENTS_CANNOT_SEE =
  "Students cannot see these lists yet. When class lists open for students, your JS2 and JS3 students will see yours if your school is verified.";

export function ClassSubjectsScreen() {
  const { user } = useAuth();
  const profile = useContext(AdminOrganizationContext);
  // The server decides; this only avoids asking for a page that will be refused.
  const allowed = Boolean(user?.id) && canSeeJsStageCounts(profile) && profile?.providerSessionOnly !== true;
  return (
    <AdminShell title={ADMIN_NAV_LABELS.classSubjects} eyebrow="Senior secondary">
      <ScrollView style={{ flex: 1 }} contentContainerStyle={[styles.scroll, webContainer as object]} keyboardShouldPersistTaps="handled">
        {allowed ? <ClassSubjectsPage key={`${user!.id}:${profile!.organizationId}`} userId={user!.id} owner={`${user!.id}:${profile!.organizationId}`} /> : <PlanText>{NOT_FOR_THIS_ACCOUNT}</PlanText>}
      </ScrollView>
    </AdminShell>
  );
}

interface Draft {
  /** null until the school answers; no answer is assumed for it. */
  offered: boolean | null;
  names: string[];
  complete: boolean;
}

const draftOf = (row: SchoolClass): Draft => ({
  offered: row.version > 0 ? row.state !== "not_offered" : null,
  names: row.subjects.map((subject) => subject.name),
  complete: row.listComplete,
});

const sameDraft = (a: Draft, b: Draft) =>
  a.offered === b.offered && a.complete === b.complete && a.names.length === b.names.length && a.names.every((name) => b.names.includes(name));

/**
 * Unsaved picks while the app is open. The browser's Back button closes the
 * page without asking (the router reports it too late to hold), so the picks
 * are put back when the same person returns to the same, unchanged class. If
 * the class was saved in between, the saved list stands and the page says so.
 * Memory only: a reload asks first and then drops them.
 */
let kept: { owner: string; classKey: ClassKey; version: number; draft: Draft } | null = null;

function ClassSubjectsPage({ userId, owner }: { userId: string; owner: string }) {
  const router = useRouter();
  const [read, setRead] = useState<ClassSubjectsRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setRead(null);
    void readClassSubjects(userId).then((answer) => {
      if (active) setRead(answer);
    });
    return () => {
      active = false;
    };
  }, [userId, attempt]);

  const again = () => setAttempt((value) => value + 1);
  if (!read) {
    return (
      <View style={styles.loading} accessibilityLiveRegion="polite">
        <ActivityIndicator />
        <PlanText>Loading your class subjects…</PlanText>
      </View>
    );
  }
  if (read.kind === "code") return <OrganizationProblem needsCode onRetry={again} />;
  if (read.kind === "refused") return <PlanAlert message={read.message} />;
  if (read.kind === "unavailable") {
    return (
      <View style={planStyles.stack}>
        <PlanText strong>Class subjects are not available yet.</PlanText>
        <PlanText>Sifter still has to switch this on. There is nothing for you to do.</PlanText>
      </View>
    );
  }
  if (read.kind === "failed") {
    return (
      <PlanAlert message="Could not load your class subjects.">
        <PlanButton label="Try again" onPress={again} />
      </PlanAlert>
    );
  }
  return (
    <ClassSubjectsForm
      userId={userId}
      owner={owner}
      data={read.data}
      onData={(data) => setRead({ kind: "ready", data })}
      onOpenVerification={() => router.push("/(admin)/verify" as never)}
    />
  );
}

function ClassSubjectsForm({ userId, owner, data, onData, onOpenVerification }: {
  userId: string;
  /** The account and organisation the page is open for. */
  owner: string;
  data: ClassSubjects;
  onData: (data: ClassSubjects) => void;
  onOpenVerification: () => void;
}) {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const [mine] = useState(() => (kept?.owner === owner ? kept : null));
  const [back] = useState(() => (mine && data.classes.some((row) => row.classKey === mine.classKey && row.version === mine.version) ? mine : null));
  const [editing, setEditing] = useState<ClassKey | null>(back?.classKey ?? null);
  const [draft, setDraft] = useState<Draft | null>(back?.draft ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; changed: boolean } | null>(null);
  const [status, setStatus] = useState(() => {
    // A save whose answer never arrived may have gone through: nothing was lost.
    if (!mine || (!back && data.classes.some((row) => row.classKey === mine.classKey && sameDraft(mine.draft, draftOf(row))))) return "";
    const name = CLASS_NAMES[mine.classKey];
    return back
      ? `Your unsaved ${name} changes are still here.`
      : `${name} was saved again while you were away, so your unsaved changes to it were dropped. This is the saved list.`;
  });
  /** What to do once the person agrees to drop their changes. */
  const [leaving, setLeaving] = useState<{ go: () => void } | null>(null);
  const sending = useRef(false);
  const mounted = useRef(true);
  const heading = useRef<Text>(null);
  const stay = useRef<View>(null);
  const editButtons = useRef<Partial<Record<ClassKey, View | null>>>({});

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // No stream tags: the picker must not order or hint subjects by class.
  const catalogue = useMemo(() => data.catalogue.map((subject) => ({ ...subject, streamTags: [] })), [data.catalogue]);
  const rowOf = (key: ClassKey) => data.classes.find((row) => row.classKey === key)!;
  const dirty = Boolean(editing && draft && !sameDraft(draft, draftOf(rowOf(editing))));
  useAskBeforeUnload(dirty);
  const version = editing ? rowOf(editing).version : 0;
  useEffect(() => {
    kept = dirty && editing && draft ? { owner, classKey: editing, version, draft } : null;
  }, [dirty, draft, editing, owner, version]);

  // Leaving for a page that replaces this one. A page opened on top keeps it.
  useEffect(() => {
    if (!dirty) return undefined;
    return navigation.addListener("beforeRemove", (event) => {
      event.preventDefault();
      setLeaving({ go: () => navigation.dispatch(event.data.action) });
    });
  }, [dirty, navigation]);

  // The editor opens below the cards, so take the person to it.
  useEffect(() => {
    if (editing) focusOn(heading.current);
  }, [editing]);

  const open = (key: ClassKey) => {
    setStatus("");
    setProblem(null);
    setEditing(key);
    setDraft(draftOf(rowOf(key)));
  };
  const close = (key: ClassKey) => {
    setProblem(null);
    setEditing(null);
    setDraft(null);
    focusAfterDialogs(() => editButtons.current[key]);
  };
  const orAsk = (go: () => void) => (dirty ? setLeaving({ go }) : go());
  const change = (part: Partial<Draft>) => {
    setStatus("");
    setDraft((now) => (now ? { ...now, ...part } : now));
  };

  const save = async (key: ClassKey, values: Draft) => {
    if (sending.current || values.offered === null) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const picked = new Set(values.offered ? values.names.map((name) => name.toLowerCase()) : []);
    const answer = await saveClassSubjects(userId, key, {
      offered: values.offered,
      subjectCodes: data.catalogue.filter((subject) => picked.has(subject.name.toLowerCase())).map((subject) => subject.code),
      listComplete: values.complete && picked.size > 0,
      expectedVersion: rowOf(key).version,
    });
    sending.current = false;
    if (!mounted.current) return;
    setBusy(false);
    if (answer.kind !== "saved") {
      setProblem({ message: answer.message, changed: answer.kind === "changed" });
      return;
    }
    onData({ ...data, classes: data.classes.map((row) => (row.classKey === key ? answer.row : row)) });
    setStatus(`${CLASS_NAMES[key]} saved.`);
    close(key);
  };

  // The picks go only once the newer list is really here.
  const loadLatest = async (key: ClassKey) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    const answer = await readClassSubjects(userId);
    sending.current = false;
    if (!mounted.current) return;
    setBusy(false);
    if (answer.kind !== "ready") {
      setProblem({ message: "Could not load the latest list. Your picks are still here. Try again.", changed: true });
      return;
    }
    onData(answer.data);
    setProblem(null);
    setDraft(draftOf(answer.data.classes.find((row) => row.classKey === key)!));
    setStatus(`Showing the latest ${CLASS_NAMES[key]} list.`);
    focusOn(heading.current);
  };

  return (
    <View style={styles.page}>
      <View style={planStyles.stack}>
        <PlanText>Pick the subjects your school teaches in each senior secondary class.</PlanText>
        <PlanText>
          {/* The student pages have the same switch, so this is what students really get. */}
          {featureFlags.jsUserTypes ? STUDENTS_CAN_SEE : STUDENTS_CANNOT_SEE} A list shows what a class covers. It does not decide a student&apos;s career.
        </PlanText>
      </View>

      {data.schoolVerified ? null : (
        <View style={[styles.box, { borderColor: colors.borderRole.control, backgroundColor: colors.surface.raised }]}>
          <PlanText strong>Your school is not verified yet.</PlanText>
          <PlanText>You can fill these in now. Students will not see them until your school is verified.</PlanText>
          <PlanButton label="Open Verification" tone="link" role="link" onPress={onOpenVerification} />
        </View>
      )}

      <LiveStatus message={status} />
      {status ? <View aria-hidden><PlanText strong>{status}</PlanText></View> : null}

      <View style={styles.cards}>
        {data.classes.map((row) => {
          const name = CLASS_NAMES[row.classKey];
          const updated = lastUpdated(row);
          const unavailable = unavailableNote(row);
          const isOpen = editing === row.classKey;
          return (
            <View key={row.classKey} style={[styles.box, styles.card, { borderColor: isOpen ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
              <Text accessibilityRole="header" {...headingLevel(2)} style={[styles.cardTitle, CompassFonts.displayBold, { color: colors.textRole.primary }]}>{name}</Text>
              <PlanText strong>{classSummary(row)}</PlanText>
              {unavailable ? <PlanText>{unavailable}</PlanText> : null}
              {row.subjects.length ? <PlanText>{row.subjects.map((subject) => subject.name).join(", ")}</PlanText> : null}
              {updated ? <PlanText muted>{updated}</PlanText> : null}
              <View style={planStyles.actions}>
                <PlanButton
                  label={isOpen ? "Editing" : "Edit"}
                  accessibilityLabel={isOpen ? `Editing ${name}` : `Edit ${name}`}
                  busy={isOpen || busy}
                  buttonRef={(node) => {
                    editButtons.current[row.classKey] = node;
                  }}
                  onPress={() => orAsk(() => open(row.classKey))}
                />
              </View>
            </View>
          );
        })}
      </View>

      {editing && draft ? (
        <View role="group" accessibilityLabel={`${CLASS_NAMES[editing]} class`} {...onboardingFocusScope()} style={[styles.box, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.raised }]}>
          <Text ref={heading} accessibilityRole="header" {...headingLevel(2)} style={[styles.cardTitle, CompassFonts.displayBold, { color: colors.textRole.primary }]}>
            {`Edit ${CLASS_NAMES[editing]}`}
          </Text>
          <PlanText strong>{offerQuestion(editing)}</PlanText>
          <View role="radiogroup" accessibilityLabel={offerQuestion(editing)} style={planStyles.actions} {...radioGroupKeys()}>
            <Choice label="Yes" checked={draft.offered === true} tabStop={draft.offered !== false} onPress={() => change({ offered: true })} />
            <Choice label="No" checked={draft.offered === false} tabStop={draft.offered === false} onPress={() => change({ offered: false })} />
          </View>

          {draft.offered ? (
            <>
              <LiveSubjectMultiSelect
                label={`${CLASS_NAMES[editing]} subjects`}
                value={draft.names}
                onChange={(names) => change({ names, ...(names.length ? {} : { complete: false }) })}
                catalogue={catalogue}
                countOnly
                minSelected={0}
                maxSelected={data.catalogue.length}
                helperText="Pick only what your school teaches. You can save now and add more later. Can't find a subject? Leave it out and tell us in Feedback."
              />
              {draft.names.length ? (
                <SpacePressable
                  accessibilityRole="checkbox"
                  accessibilityLabel={`This is our full list for ${CLASS_NAMES[editing]}`}
                  {...a11yState({ checked: draft.complete })}
                  onPress={() => change({ complete: !draft.complete })}
                  style={styles.choice}
                >
                  <Mark on={draft.complete} round={false} />
                  <PlanText>{`This is our full list for ${CLASS_NAMES[editing]}`}</PlanText>
                </SpacePressable>
              ) : null}
            </>
          ) : null}
          {draft.offered === false && draft.names.length ? (
            <PlanText>{`Saving this removes the ${draft.names.length} ${draft.names.length === 1 ? "subject" : "subjects"} on this list.`}</PlanText>
          ) : null}

          {problem ? (
            <PlanAlert message={problem.changed ? problem.message : `${problem.message} Your picks are still here.`}>
              {problem.changed ? <PlanButton label="Load the latest and drop my picks" busy={busy} onPress={() => void loadLatest(editing)} /> : null}
            </PlanAlert>
          ) : null}
          {draft.offered === null ? <PlanText>Answer Yes or No first.</PlanText> : null}
          <View style={planStyles.actions}>
            {draft.offered === null ? null : (
              <PlanButton label={busy ? "Saving…" : `Save ${CLASS_NAMES[editing]}`} tone="primary" busy={busy} onPress={() => void save(editing, draft)} />
            )}
            <PlanButton label="Cancel" busy={busy} onPress={() => orAsk(() => close(editing))} />
          </View>
        </View>
      ) : null}

      <PlanDialog visible={leaving !== null} title="Leave without saving?" onClose={() => setLeaving(null)} initialFocus={stay}>
        <PlanText>{editing ? `Your changes to ${CLASS_NAMES[editing]} are not saved.` : "Your changes are not saved."}</PlanText>
        <View style={planStyles.actions}>
          <PlanButton label="Keep editing" tone="primary" buttonRef={stay} onPress={() => setLeaving(null)} />
          <PlanButton
            label="Leave without saving"
            tone="danger"
            onPress={() => {
              const go = leaving?.go;
              setLeaving(null);
              kept = null;
              go?.();
            }}
          />
        </View>
      </PlanDialog>
    </View>
  );
}

const offerQuestion = (key: ClassKey) => `Does your school offer ${key === "art" ? "an" : "a"} ${CLASS_NAMES[key]} class?`;

function Mark({ on, round }: { on: boolean; round: boolean }) {
  const { colors } = useTheme();
  return (
    <View aria-hidden style={[styles.mark, { borderColor: on ? colors.accentRole.action : colors.borderRole.control, borderRadius: round ? Radius.full : 4 }]}>
      {on ? <View style={[styles.markOn, { backgroundColor: colors.accentRole.action, borderRadius: round ? Radius.full : 2 }]} /> : null}
    </View>
  );
}

function Choice({ label, checked, tabStop, onPress }: { label: string; checked: boolean; tabStop: boolean; onPress: () => void }) {
  return (
    <SpacePressable accessibilityRole="radio" accessibilityLabel={label} {...a11yState({ checked })} {...(tabStop ? null : webNoTabStop())} onPress={onPress} style={styles.choice}>
      <Mark on={checked} round />
      <PlanText>{label}</PlanText>
    </SpacePressable>
  );
}

export default ClassSubjectsScreen;

const styles = StyleSheet.create({
  scroll: { paddingVertical: Spacing.lg, paddingHorizontal: Spacing.lg, flexGrow: 1 },
  page: { gap: Spacing.lg },
  loading: { gap: Spacing.sm, alignItems: "center", padding: Spacing.xl },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.md },
  box: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  card: { flexGrow: 1, flexShrink: 1, flexBasis: 240, minWidth: 0 },
  cardTitle: { fontSize: FontSize.lg },
  choice: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, minHeight: TOUCH_TARGET_MIN, minWidth: 88 },
  mark: { width: 20, height: 20, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  markOn: { width: 10, height: 10 },
});
