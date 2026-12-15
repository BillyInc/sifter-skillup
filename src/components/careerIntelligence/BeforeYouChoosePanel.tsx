/**
 * BeforeYouChoosePanel — the JS1 / JS2 / JS3 entry inside Explore.
 *
 * Stage-aware prompts over existing Explore destinations. It adds no tab and no
 * catalogue content: every action opens a screen that already exists, and where
 * a stage needs data the platform does not hold (JS3 school-confirmed streams)
 * it says so instead of showing a placeholder. The only writes are an on-device
 * resume marker and JS2 questions, each behind the stale-session check.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { CompassFonts, FontSize, Radius, Spacing, useTheme } from "@/theme";
import { useResponsive } from "@/hooks/useResponsive";
import { SessionChangedAlert } from "./SessionChangedAlert";
import { FINISH_ERROR_SESSION_CHANGED, SessionChangedError } from "@/lib/onboardingDraft";
import {
  CONCEPTS,
  MAX_QUESTIONS,
  MAX_QUESTION_LENGTH,
  STAGE_COPY,
  STATUS_LEGEND,
  STREAM_CAUTION,
  addQuestion,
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

export interface BeforeYouChooseActions {
  openRoles: () => void;
  openDomains: () => void;
  openSkillsMatcher: () => void;
  openSubjectRoutes: () => void;
  openProgrammeRequirements: () => void;
}

export interface BeforeYouChoosePanelProps {
  stage: JsStage;
  userId: string | null | undefined;
  actions: BeforeYouChooseActions;
  /** School-confirmed streams. No API supplies these today, so Explore passes null. */
  confirmedStreams?: readonly ConfirmedStream[] | null;
}

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
};

export function BeforeYouChoosePanel({ stage, userId, actions, confirmedStreams = null }: BeforeYouChoosePanelProps) {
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
  const owner = useRef(userId);
  owner.current = userId;

  // Load this user's resume marker and questions; ignore a result that arrives
  // after the signed-in user changed.
  useEffect(() => {
    let live = true;
    setActive(null);
    setResume(null);
    setQuestions([]);
    setNotice(null);
    void readResume(userId).then((r) => { if (live && r && r.stage === stage) { setResume(r); setActive((a) => a ?? r.route); } });
    void readQuestions(userId).then((q) => { if (live) setQuestions(q); });
    return () => { live = false; };
  }, [stage, userId]);

  const guarded = useCallback(async (write: () => Promise<void>) => {
    try {
      await write();
      return true;
    } catch (error) {
      if (error instanceof SessionChangedError) setNotice(FINISH_ERROR_SESSION_CHANGED);
      return false;
    }
  }, []);

  const choose = (route: EntryRoute) => {
    setActive(route);
    setNotice(null);
    const forUser = userId;
    void guarded(async () => {
      await writeResume(forUser, stage, route);
      if (owner.current === forUser) setResume({ route, stage, openedAt: new Date().toISOString() });
    });
  };

  const submitQuestion = async () => {
    setQuestionNote(null);
    const forUser = userId;
    let result: Awaited<ReturnType<typeof addQuestion>> | null = null;
    const ok = await guarded(async () => { result = await addQuestion(forUser, draft); });
    if (!ok || !result || owner.current !== forUser) return;
    const r = result as Awaited<ReturnType<typeof addQuestion>>;
    setQuestions(r.questions);
    if (r.ok) { setDraft(""); setQuestionNote("Saved on this device."); }
    else setQuestionNote(r.reason === "full" ? `You can keep up to ${MAX_QUESTIONS} questions. Remove one to add another.` : r.reason === "duplicate" ? "That question is already saved." : "Write a question first.");
  };

  const dropQuestion = async (text: string) => {
    const forUser = userId;
    let next: string[] | null = null;
    const ok = await guarded(async () => { next = await removeQuestion(forUser, text); });
    if (ok && next && owner.current === forUser) setQuestions(next);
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

  return (
    <View style={styles.wrap} accessibilityLabel="Before You Choose">
      <View style={card}>
        <Text style={[styles.eyebrow, CompassFonts.bodyBold, { color: colors.accentRole.action }]}>BEFORE YOU CHOOSE · {copy.label}</Text>
        <Text accessibilityRole="header" style={[styles.title, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{copy.headline}</Text>
        <Text style={[styles.text, body]}>{copy.body}</Text>
        <Text style={[styles.small, muted]}>{copy.outlook}</Text>
        <SessionChangedAlert message={notice} />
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
                accessibilityState={{ selected }}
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
        <View style={card} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={[styles.subtitle, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>{routeTitle(stage, active)}</Text>

          {active === "career_in_mind" ? (
            <>
              <Text style={[styles.text, body]}>Search for the role. Its page shows the field it belongs to and the programmes connected to it.</Text>
              {link("Search roles", actions.openRoles, "Opens Search filtered to roles")}
            </>
          ) : null}

          {active === "field_i_like" ? (
            <>
              <Text style={[styles.text, body]}>Open a field to see the roles and areas of specialisation inside it, and the programmes connected to it.</Text>
              {link("Browse fields", actions.openDomains)}
            </>
          ) : null}

          {active === "discover" ? (
            <>
              <Text style={[styles.text, body]}>Look at several fields before settling on any. This is not a test, and it will not give you a single answer.</Text>
              {link("Browse fields", actions.openDomains)}
              {link("Start from what you can do", actions.openSkillsMatcher)}
            </>
          ) : null}

          {active === "compare_streams" && stage === "js1" ? (
            <>
              <Text style={[styles.text, body]}>A stream is a group of subjects a school offers in senior secondary. You are in JS1, so there is nothing to choose now. Exploring fields first helps you see which subjects matter to the things you like.</Text>
              {link("Browse fields", actions.openDomains)}
            </>
          ) : null}

          {active === "compare_streams" && stage === "js2" ? (
            <>
              <Text style={[styles.text, body]}>Subject choices can connect to programme requirements in different ways, and requirements differ between programmes and institutions. Look at the connections, then keep your questions for a parent, guardian, teacher or school adviser.</Text>
              {link("See how subjects connect to programmes", actions.openSubjectRoutes, "Opens the subject and programme matcher, which gives an indication only")}
              <Text accessibilityRole="header" style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>Questions to ask a trusted adult</Text>
              <Text style={[styles.small, muted]}>Saved on this device only. Up to {MAX_QUESTIONS} questions. Do not write names or contact details.</Text>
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
                accessibilityState={{ disabled: !draft.trim() }}
                disabled={!draft.trim()}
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
              {stream.status === "school_not_confirmed" ? (
                <View accessibilityRole="summary" style={[styles.empty, { borderColor: colors.accentRole.warning, backgroundColor: colors.surface.subtle }]}>
                  <Text style={[styles.text, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{stream.title}</Text>
                  <Text style={[styles.small, body]}>{stream.body}</Text>
                </View>
              ) : (
                stream.streams.map((s) => (
                  <View key={s.name} style={[styles.empty, { borderColor: colors.borderRole.subtle }]}>
                    <Text style={[styles.text, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{s.name}</Text>
                    <Text style={[styles.small, body]}>{(s.subjects ?? []).join(", ")}</Text>
                    <Text style={[styles.small, muted]}>Source: {s.source} · Confirmed {s.confirmedOn} · {s.verification === "verified" ? "Verified" : "Needs confirmation"}</Text>
                  </View>
                ))
              )}
              <Text style={[styles.text, body]}>Programme requirements are checked one programme at a time, using the source and date recorded on each programme page.</Text>
              {link("Check a programme's requirements", actions.openProgrammeRequirements)}
              <Text accessibilityRole="header" style={[styles.label, CompassFonts.bodyBold, { color: colors.textRole.primary }]}>What the status labels mean</Text>
              {STATUS_LEGEND.map((s) => (
                <Text key={s.label} style={[styles.small, body]}><Text style={CompassFonts.bodySemibold}>{s.label}</Text>: {s.meaning}</Text>
              ))}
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
  eyebrow: { fontSize: FontSize.xs, letterSpacing: 0.8 },
  title: { fontSize: FontSize.lg, lineHeight: FontSize.lg * 1.3 },
  subtitle: { fontSize: FontSize.md },
  label: { fontSize: FontSize.sm, marginTop: Spacing.xs },
  text: { fontSize: FontSize.sm, lineHeight: FontSize.sm * 1.5 },
  small: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.5 },
  resume: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, minHeight: 44, justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  entry: { flexGrow: 1, borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, minHeight: 44, gap: 2 },
  entryTitle: { fontSize: FontSize.sm },
  action: { borderWidth: 1, borderRadius: Radius.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, minHeight: 44, justifyContent: "center", alignSelf: "flex-start" },
  actionText: { fontSize: FontSize.sm },
  qRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  remove: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "center" },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 44, fontSize: FontSize.sm },
  empty: { borderWidth: 1, borderRadius: Radius.md, padding: Spacing.md, gap: Spacing.xs },
  concepts: { gap: 2 },
});
