/**
 * Before You Choose — stage-aware JS1 / JS2 / JS3 discovery (step 1).
 *
 * Pure logic plus a small on-device resume record. Nothing here reads or writes
 * a server contract, and nothing invents catalogue facts: it only decides which
 * existing Explore destinations a stage is offered, what the honest copy is, and
 * what to say when the data a stage needs does not exist yet.
 *
 * Stage source. The starting point already stores a class in `ssClass`, typed
 * "ss1" | "ss2" | "ss3" (the backend column is a free string). No onboarding
 * step or account flow produces "js1" | "js2" | "js3" today, so this module
 * reads those values if and only if they are present, and never derives a JS
 * stage from an SS value or from anything else.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile } from "../types/onboarding";
import { checkedWriteHeaders } from "./onboardingDraft";

export type JsStage = "js1" | "js2" | "js3";
export type EntryRoute = "career_in_mind" | "field_i_like" | "discover" | "compare_streams";

const JS_STAGES: readonly JsStage[] = ["js1", "js2", "js3"];
const ENTRY_ROUTES: readonly EntryRoute[] = ["career_in_mind", "field_i_like", "discover", "compare_streams"];

/** The JS stage recorded on the profile, or null (never guessed). */
export function resolveJsStage(profile: StartingPointProfile | null | undefined): JsStage | null {
  if (!profile || profile.userType !== "senior_secondary") return null;
  const raw = (profile as { ssClass?: unknown }).ssClass;
  if (typeof raw !== "string") return null;
  const value = raw.trim().toLowerCase();
  return (JS_STAGES as readonly string[]).includes(value) ? (value as JsStage) : null;
}

export interface StageCopy {
  label: string;
  outlook: string;
  headline: string;
  body: string;
}

export const STAGE_COPY: Record<JsStage, StageCopy> = {
  js1: {
    label: "JS1",
    outlook: "Explore without pressure",
    headline: "Explore what interests you",
    body: "Look at fields and the kinds of work in them. There is nothing to choose yet, and streams are simply options to learn about.",
  },
  js2: {
    label: "JS2",
    outlook: "Explore and compare",
    headline: "Compare fields, programmes and possible subject routes",
    body: "Look at how fields, programmes and subjects connect. Keep questions to talk through with a parent, guardian, teacher or school adviser.",
  },
  js3: {
    label: "JS3",
    outlook: "Prepare for a subject and stream decision",
    headline: "Get ready for your stream and subject decision",
    body: "Compare your school's confirmed streams with what programme requirements say, and see what still needs to be confirmed.",
  },
};

export interface EntryRouteCopy {
  key: EntryRoute;
  title: string;
  prompt: string;
}

export function entryRoutesFor(stage: JsStage): EntryRouteCopy[] {
  return [
    { key: "career_in_mind", title: "A career I have in mind", prompt: "Start from a job or profession you have heard about and see where it sits." },
    { key: "field_i_like", title: "A field I like", prompt: "Start from an area you enjoy and see the kinds of work in it." },
    { key: "discover", title: "Help me discover", prompt: "Not sure yet? Look at several fields and what people do in them." },
    {
      key: "compare_streams",
      title: stage === "js1" ? "What are streams?" : "Compare senior secondary streams",
      prompt: stage === "js1"
        ? "Read about streams as options to understand. You do not have to choose one now."
        : stage === "js2"
          ? "See how subject choices may connect to programmes, and what to ask."
          : "Compare your school's confirmed streams against programme requirements.",
    },
  ];
}

/** The four ideas the student should keep apart (definitions only, no examples presented as data). */
export const CONCEPTS: readonly { term: string; meaning: string }[] = [
  { term: "Domain", meaning: "A broad area of knowledge or work." },
  { term: "Programme", meaning: "A course of study offered by an institution." },
  { term: "Area of specialisation", meaning: "A focused area within a profession or discipline." },
  { term: "Role", meaning: "The work or professional title that a pathway can lead towards." },
];

export const STREAM_CAUTION =
  "A stream does not decide your career, and a requirement can differ between programmes and institutions. Check the source before you rely on it.";

export const STATUS_LEGEND: readonly { label: "Verified" | "Needs confirmation" | "Not available"; meaning: string }[] = [
  { label: "Verified", meaning: "A recorded requirement with a source and a date." },
  { label: "Needs confirmation", meaning: "A record exists but is incomplete or unchecked. Confirm it with the institution or examination body." },
  { label: "Not available", meaning: "Sifter has no verified record. Confirm with the institution or examination body." },
];

// ─── JS3 school-confirmed streams ────────────────────────────────

/**
 * What a school-confirmed stream would need to carry to be shown. No API returns
 * this today (see the audit), so callers pass null and the honest empty state is
 * rendered. The shape exists so an incomplete record is never shown as confirmed.
 */
export interface ConfirmedStream {
  name?: string | null;
  subjects?: readonly string[] | null;
  source?: string | null;
  confirmedOn?: string | null;
  verification?: "verified" | "needs_confirmation" | null;
}

export type StreamComparisonView =
  | { status: "school_not_confirmed"; title: string; body: string }
  | { status: "ready"; streams: ConfirmedStream[]; incomplete: number };

export function streamComparisonView(confirmed: readonly ConfirmedStream[] | null | undefined): StreamComparisonView {
  const complete = (confirmed ?? []).filter(
    (s) => Boolean(s.name?.trim()) && Boolean(s.subjects?.length) && Boolean(s.source?.trim()) &&
      Boolean(s.confirmedOn?.trim()) && s.verification === "verified",
  );
  if (!complete.length) {
    return {
      status: "school_not_confirmed",
      title: "Your school has not confirmed its streams here yet",
      body: "Sifter does not hold your school's stream names or the subjects in each stream, so it cannot compare them. Ask your school adviser or teacher which streams and subject combinations your school offers, then check each programme's requirements.",
    };
  }
  return { status: "ready", streams: complete, incomplete: (confirmed ?? []).length - complete.length };
}

// ─── Copy used by the language guard test ────────────────────────

export function allBeforeYouChooseCopy(): string[] {
  return [
    ...Object.values(STAGE_COPY).flatMap((c) => [c.outlook, c.headline, c.body]),
    ...JS_STAGES.flatMap((s) => entryRoutesFor(s).flatMap((r) => [r.title, r.prompt])),
    ...CONCEPTS.map((c) => c.meaning),
    STREAM_CAUTION,
    ...STATUS_LEGEND.map((s) => s.meaning),
    (streamComparisonView(null) as { title: string }).title,
    (streamComparisonView(null) as { body: string }).body,
  ];
}

// ─── On-device resume + questions (never sent to a server) ───────

const RESUME_KEY = "@levelup_before_you_choose_resume_v1";
const QUESTIONS_KEY = "@levelup_before_you_choose_questions_v1";
export const MAX_QUESTIONS = 5;
export const MAX_QUESTION_LENGTH = 200;

export interface ResumeRecord {
  route: EntryRoute;
  stage: JsStage;
  openedAt: string;
}

const keyFor = (base: string, userId: string) => `${base}:${userId}`;

export async function readResume(userId: string | null | undefined): Promise<ResumeRecord | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(keyFor(RESUME_KEY, userId));
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<ResumeRecord>;
    if (
      !value || !(ENTRY_ROUTES as readonly string[]).includes(String(value.route)) ||
      !(JS_STAGES as readonly string[]).includes(String(value.stage)) ||
      typeof value.openedAt !== "string" || Number.isNaN(Date.parse(value.openedAt))
    ) return null;
    return value as ResumeRecord;
  } catch {
    return null;
  }
}

/**
 * Remember where the student was. Evaluates the stale-session check itself:
 * throws SessionChangedError (and writes nothing) when the stored token belongs
 * to another account, e.g. a different tab signed in as someone else.
 */
export async function writeResume(userId: string | null | undefined, stage: JsStage, route: EntryRoute, now: Date = new Date()): Promise<void> {
  if (!userId) return;
  await checkedWriteHeaders(userId);
  const record: ResumeRecord = { route, stage, openedAt: now.toISOString() };
  await AsyncStorage.setItem(keyFor(RESUME_KEY, userId), JSON.stringify(record));
}

export function cleanQuestion(input: string): string {
  return input.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION_LENGTH);
}

export async function readQuestions(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(keyFor(QUESTIONS_KEY, userId));
    const value = raw ? JSON.parse(raw) : [];
    return Array.isArray(value)
      ? value.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, MAX_QUESTIONS)
      : [];
  } catch {
    return [];
  }
}

export type QuestionResult = { ok: true; questions: string[] } | { ok: false; reason: "empty" | "duplicate" | "full"; questions: string[] };

export async function addQuestion(userId: string | null | undefined, text: string): Promise<QuestionResult> {
  const current = await readQuestions(userId);
  const clean = cleanQuestion(text);
  if (!userId || !clean) return { ok: false, reason: "empty", questions: current };
  if (current.some((q) => q.toLowerCase() === clean.toLowerCase())) return { ok: false, reason: "duplicate", questions: current };
  if (current.length >= MAX_QUESTIONS) return { ok: false, reason: "full", questions: current };
  await checkedWriteHeaders(userId);
  const next = [...current, clean];
  await AsyncStorage.setItem(keyFor(QUESTIONS_KEY, userId), JSON.stringify(next));
  return { ok: true, questions: next };
}

export async function removeQuestion(userId: string | null | undefined, text: string): Promise<string[]> {
  const current = await readQuestions(userId);
  if (!userId) return current;
  await checkedWriteHeaders(userId);
  const next = current.filter((q) => q !== text);
  await AsyncStorage.setItem(keyFor(QUESTIONS_KEY, userId), JSON.stringify(next));
  return next;
}

export function routeTitle(stage: JsStage, route: EntryRoute): string {
  return entryRoutesFor(stage).find((r) => r.key === route)?.title ?? "Before You Choose";
}
