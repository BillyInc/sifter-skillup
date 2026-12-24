/**
 * BeforeYouChoosePanel — the JS1 / JS2 / JS3 entry inside Explore.
 *
 * Stage-aware prompts over existing Explore destinations. It adds no tab and no
 * catalogue content: every action opens a screen that already exists, and where
 * a stage needs data the platform does not hold (a school that has not entered
 * its classes) it says so instead of showing a placeholder. The only writes are an on-device
 * resume marker and JS2 questions, each behind the stale-session check.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View, findNodeHandle } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";
import { JsDeviceOnlyNote } from "./JsDeviceOnlyNote";
import { SessionChangedAlert } from "./SessionChangedAlert";
import { ClassComparison } from "./ClassComparison";
import { CLASS_COPY } from "@/lib/schoolClasses";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import {
  CONCEPTS,
  MAX_QUESTIONS,
  MAX_QUESTION_LENGTH,
  PANEL_COPY,
  STAGE_COPY,
  STREAM_CAUTION,
  addQuestion,
  clearQuestions,
  entryRoutesFor,
  readQuestions,
  readResume,
  removeQuestion,
  routeTitle,
  streamComparisonView,
  writeResume,
  type ConfirmedStream,
  type EntryRoute,
  type JsStage,
  type ResumeRecord,
} from "@/lib/beforeYouChoose";
import { a11yToggle } from "@/components/onboarding/a11y";

export interface BeforeYouChooseActions {
  openRoles: () => void;
  openDomains: () => void;
  openSkillsMatcher: () => void;
  openProgrammeRequirements: () => void;
  openProgramme: (programmeId: string) => void;
}

export interface BeforeYouChoosePanelProps {
  stage: JsStage;
  userId: string | null | undefined;
  actions: BeforeYouChooseActions;
  /** Read the school's class lists. Off: no request, and the panel is as before. */
  schoolClasses?: boolean;
  /** School-confirmed streams passed in directly; unused while `schoolClasses` is on. */
  confirmedStreams?: readonly ConfirmedStream[] | null;
}

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

export function BeforeYouChoosePanel({ stage, userId, actions, schoolClasses = false, confirmedStreams = null }: BeforeYouChoosePanelProps) {
  const { colors } = useTheme();
  const { isMobile } = useResponsive();
  const copy = STAGE_COPY[stage];
  const routes = entryRoutesFor(stage);
  const [active, setActive] = useState<EntryRoute | null>(null);
  const [resume, setResume] = useState<ResumeRecord | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [questionNote, setQuestionNote] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const owner = useRef(userId);
  owner.current = userId;
  const stageRef = useRef(stage);
  stageRef.current = stage;
  // Set once the student picks a route, so a slow resume read cannot overwrite it.
  const chosen = useRef(false);
  // Writes run one at a time so rapid add/remove cannot interleave.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const serial = <T,>(task: () => Promise<T>): Promise<T> => {
    const run = queue.current.then(task, task);
    queue.current = run.catch(() => undefined);
    return run;
  };
  const detailRef = useRef<Text>(null);
  // Bumped only by a student's own route choice; a restored resume never moves focus.
  const [focusTick, setFocusTick] = useState(0);
  // Set when a link chose the route: the page then opens at the top, above the detail.
  const fromLink = useRef(false);
  const submitting = useRef(false);
  const [saving, setSaving] = useState(false);

  // Load this user's resume marker and questions; ignore a result that arrives
  // after the signed-in user changed.
  useEffect(() => {
    let live = true;
    chosen.current = false;
    setActive(null);
    setResume(null);
    setQuestions([]);
    setNotice(null);
    setFailure(null);
    setDraft("");
    setQuestionNote(null);
    void readResume(userId).then((r) => {
      if (live && !chosen.current && r && r.stage === stage) { setResume(r); setActive((a) => a ?? r.route); }
    });
    if (stage === "js2") {
      void readQuestions(userId).then((q) => { if (live) setQuestions(q); });
    } else {
      // Questions belong to JS2 only; a student at another stage keeps none on the device.
      void clearQuestions(userId);
    }
    return () => { live = false; };
  }, [stage, userId]);

  const guarded = useCallback(async (write: () => Promise<void>, failMessage: string) => {
    try {
      await write();
      return true;
    } catch (error) {
      if (error instanceof SessionChangedError) setNotice(FINISH_ERROR_SESSION_CHANGED);
      else setFailure(failMessage);
      return false;
    }
  }, []);

  // Move focus to the revealed detail so keyboard and screen-reader users land on it.
  useEffect(() => {
    if (!focusTick || !active) return;
    const node = detailRef.current as unknown as { focus?: (o?: { preventScroll?: boolean }) => void; scrollIntoView?: () => void } | null;
    const bringIntoView = fromLink.current;
    fromLink.current = false;
    if (Platform.OS === "web") {
      node?.focus?.({ preventScroll: true });
      if (bringIntoView) node?.scrollIntoView?.();
      return;
    }
    try {
      const handle = findNodeHandle(detailRef.current);
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    } catch {
      // Focus is a progressive enhancement; never break the panel for it.
    }
  }, [focusTick, active]);

  const choose = (route: EntryRoute) => {
    chosen.current = true;
    setFocusTick((t) => t + 1);
    setActive(route);
    setNotice(null);
    setFailure(null);
    const forUser = userId;
    const forStage = stage;
    void serial(() => guarded(async () => {
      await writeResume(forUser, forStage, route);
      if (owner.current === forUser && stageRef.current === forStage) setResume({ route, stage: forStage, openedAt: new Date().toISOString() });
    }, PANEL_COPY.resumeFailed));
  };

  // A link can name the stream comparison (COMPARE_STREAMS_HREF). It is taken out
  // of the address once used, so the next route chosen here is not overruled by it
  // and the same link works again. Runs after the reset above, on purpose.
  const router = useRouter();
  const asked = useLocalSearchParams<{ before?: string | string[] }>().before;
  const wantsStreams = (Array.isArray(asked) ? asked[0] : asked) === "compare_streams";
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    if (!wantsStreams) return;
    fromLink.current = true;
    chooseRef.current("compare_streams");
    router.setParams({ before: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the router is not a reason to choose again
  }, [wantsStreams]);

  const submitQuestion = async () => {
    if (submitting.current) return;
    submitting.current = true;
    setSaving(true);
    try {
      await runSubmit();
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const runSubmit = async () => {
    setQuestionNote(null);
    setNotice(null);
    setFailure(null);
    const forUser = userId;
    const forStage = stage;
    const text = draft;
    let result: Awaited<ReturnType<typeof addQuestion>> | null = null;
    const ok = await serial(() => guarded(async () => { result = await addQuestion(forUser, text); }, PANEL_COPY.saveFailed));
    if (!ok || !result || owner.current !== forUser || stageRef.current !== forStage) return;
    const r = result as Awaited<ReturnType<typeof addQuestion>>;
    if (!r.ok && r.reason === "read_failed") { setFailure(PANEL_COPY.saveFailed); return; }
    setQuestions(r.questions);
    // Clear the box only if the student has not typed something new meanwhile.
    if (r.ok) { setDraft((d) => (d === text ? "" : d)); setQuestionNote("Saved on this device."); }
    else setQuestionNote(r.reason === "full" ? `You can keep up to ${MAX_QUESTIONS} questions. Remove one to add another.` : r.reason === "duplicate" ? "That question is already saved." : "Write a question first.");
  };

  const dropQuestion = async (text: string) => {
    setNotice(null);
    setFailure(null);
    const forUser = userId;
    const forStage = stage;
    let next: string[] | null = null;
    const ok = await serial(() => guarded(async () => { next = await removeQuestion(forUser, text); }, PANEL_COPY.removeFailed));
    if (ok && next && owner.current === forUser && stageRef.current === forStage) setQuestions(next);
  };

  const card = [styles.box, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }];
  const muted = { color: colors.textRole.muted };
  const body = { color: colors.textRole.secondary };
  const link = (label: string, onPress: () => void, hint?: string) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={[styles.action, { borderColor: colors.accentRole.action }]}
    >
      <Text style={[styles.actionText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>{label}</Text>
    </TouchableOpacity>
  );

  const stream = streamComparisonView(confirmedStreams);
  const classes = schoolClasses && userId && stage !== "js1" ? (
    <ClassComparison stage={stage} userId={userId} openProgramme={actions.openProgramme} findProgramme={actions.openProgrammeRequirements} />
  ) : null;

  return (
    <View style={styles.wrap} role="region" aria-label="Before You Choose">
      <View style={card}>
        <Text style={[styles.eyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>BEFORE YOU CHOOSE · {copy.label}</Text>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{copy.headline}</Text>
        <Text style={[styles.text, body]}>{copy.body}</Text>
        <Text style={[styles.small, muted]}>{copy.outlook}</Text>
        <JsDeviceOnlyNote userId={userId} />
        <SessionChangedAlert message={notice} />
        {failure ? <Text accessibilityRole="alert" style={[styles.small, { color: colors.accentRole.warning }]}>{failure}</Text> : null}
        {resume ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`Continue: ${routeTitle(stage, resume.route)}. Last opened ${formatDate(resume.openedAt)}`}
            onPress={() => choose(resume.route)}
            style={[styles.resume, { borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.subtle }]}
          >
            <Text style={[styles.text, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
              Continue: {routeTitle(stage, resume.route)}
            </Text>
            <Text style={[styles.small, muted]}>Last opened {formatDate(resume.openedAt)}</Text>
          </TouchableOpacity>
        ) : null}
        <View style={styles.grid}>
          {routes.map((r) => {
            const selected = active === r.key;
            return (
              <TouchableOpacity
                key={r.key}
                accessibilityRole="button"
                {...a11yToggle(selected)}
                accessibilityLabel={`${r.title}. ${r.prompt}`}
                onPress={() => choose(r.key)}
                style={[
                  styles.entry,
                  { flexBasis: isMobile ? "100%" : "48%", borderColor: selected ? colors.accentRole.action : colors.borderRole.subtle, backgroundColor: selected ? colors.surface.subtle : colors.surface.raised },
                ]}
              >
                <Text style={[styles.entryTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{r.title}</Text>
                <Text style={[styles.small, body]}>{r.prompt}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {active ? (
        <View style={card}>
          <Text ref={detailRef} {...({ tabIndex: -1 } as object)} accessible accessibilityRole="header" style={[styles.subtitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{routeTitle(stage, active)}</Text>

          {active === "career_in_mind" ? (
            <>
              <Text style={[styles.text, body]}>{PANEL_COPY.careerInMind}</Text>
              {link("Search roles", actions.openRoles, "Opens Search filtered to roles")}
            </>
          ) : null}

          {active === "field_i_like" ? (
            <>
              <Text style={[styles.text, body]}>{PANEL_COPY.fieldILike}</Text>
              {link("Browse fields", actions.openDomains)}
            </>
          ) : null}

          {active === "discover" ? (
            <>
              <Text style={[styles.text, body]}>{PANEL_COPY.discover}</Text>
              {link("Browse fields", actions.openDomains)}
              {link("Start from what you can do", actions.openSkillsMatcher)}
            </>
          ) : null}

          {active === "compare_streams" && stage === "js1" ? (
            <>
              <Text style={[styles.text, body]}>{schoolClasses ? CLASS_COPY.js1 : PANEL_COPY.js1Streams}</Text>
              {link("Browse fields", actions.openDomains)}
            </>
          ) : null}

          {active === "compare_streams" && stage === "js2" ? (
            <>
              <Text style={[styles.text, body]}>{PANEL_COPY.js2Streams}</Text>
              {classes}
              {link(PANEL_COPY.js2Browse, actions.openProgrammeRequirements, PANEL_COPY.js2BrowseHint)}
              <Text accessibilityRole="header" style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Questions to ask a trusted adult</Text>
              <Text style={[styles.small, muted]}>{PANEL_COPY.questionsPrivacy} Up to {MAX_QUESTIONS} questions.</Text>
              {questions.map((q) => (
                <View key={q} style={styles.qRow}>
                  <Text style={[styles.text, body, { flex: 1 }]}>{q}</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Remove question: ${q}`} onPress={() => void dropQuestion(q)} style={styles.remove}>
                    <Text style={[styles.small, { color: colors.accentRole.action }]}>Remove</Text>
                  </TouchableOpacity>
                </View>
              ))}
              <TextInput
                accessibilityLabel="Write a question to ask a trusted adult"
                value={draft}
                onChangeText={setDraft}
                maxLength={MAX_QUESTION_LENGTH}
                placeholder="For example: which subjects does this programme ask for?"
                placeholderTextColor={colors.textRole.muted}
                returnKeyType="done"
                onSubmitEditing={() => void submitQuestion()}
                style={[styles.input, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle, backgroundColor: colors.surface.base }]}
              />
              <Text style={[styles.small, muted]}>{draft.length}/{MAX_QUESTION_LENGTH}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ disabled: !draft.trim() || saving }}
                disabled={!draft.trim() || saving}
                onPress={() => void submitQuestion()}
                style={[styles.action, { borderColor: colors.accentRole.action, opacity: draft.trim() ? 1 : 0.5 }]}
              >
                <Text style={[styles.actionText, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>Save question</Text>
              </TouchableOpacity>
              {questionNote ? <Text accessibilityLiveRegion="polite" style={[styles.small, muted]}>{questionNote}</Text> : null}
            </>
          ) : null}

          {active === "compare_streams" && stage === "js3" ? (
            <>
              {classes ?? (stream.status === "school_not_confirmed" ? (
                <View accessibilityRole="summary" style={[styles.empty, { borderColor: colors.accentRole.warning, backgroundColor: colors.surface.subtle }]}>
                  <Text style={[styles.text, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{stream.title}</Text>
                  <Text style={[styles.small, body]}>{stream.body}</Text>
                </View>
              ) : (
                stream.streams.map((s, i) => (
                  <View key={`${i}:${s.name}`} style={[styles.empty, { borderColor: colors.borderRole.subtle }]}>
                    <Text style={[styles.text, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{s.name}</Text>
                    <Text style={[styles.small, body]}>{(s.subjects ?? []).join(", ")}</Text>
                    <Text style={[styles.small, muted]}>{[s.source?.trim() ? `Source: ${s.source.trim()}` : null, s.confirmedOn?.trim() ? `Confirmed ${s.confirmedOn.trim()}` : null].filter(Boolean).join(" · ")}</Text>
                  </View>
                ))
              ))}
              <Text style={[styles.text, body]}>{PANEL_COPY.js3Requirements}</Text>
              {link("Check a programme's requirements", actions.openProgrammeRequirements)}
            </>
          ) : null}

          {active !== "compare_streams" ? (
            <View style={styles.concepts}>
              <Text accessibilityRole="header" style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Different things, connected</Text>
              {CONCEPTS.map((c) => (
                <Text key={c.term} style={[styles.small, body]}><Text style={CompassFonts.bodySemibold}>{c.term}</Text>: {c.meaning}</Text>
              ))}
            </View>
          ) : null}

          <Text style={[styles.small, muted]}>{STREAM_CAUTION}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.md, marginBottom: Spacing.lg },
  box: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.lg, gap: Spacing.sm },
  eyebrow: { fontSize: FontSize.md, letterSpacing: 0.8 },
  title: { fontSize: FontSize.lg, lineHeight: FontSize.lg * 1.3 },
  subtitle: { fontSize: FontSize.lg },
  label: { fontSize: FontSize.md, marginTop: Spacing.xs },
  text: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  small: { fontSize: FontSize.md, lineHeight: FontSize.md * 1.5 },
  resume: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, minHeight: 44, justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  entry: { flexGrow: 1, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, minHeight: 44, gap: 2 },
  entryTitle: { fontSize: FontSize.md },
  action: { borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  actionText: { fontSize: FontSize.md },
  qRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  remove: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center" },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 44, fontSize: FontSize.md },
  empty: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  concepts: { gap: 2 },
});
