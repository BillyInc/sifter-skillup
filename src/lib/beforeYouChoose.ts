/**
 * Before You Choose — stage-aware JS1 / JS2 / JS3 discovery (step 1).
 *
 * Pure logic plus a small on-device resume record. Nothing here reads or writes
 * a server contract, and nothing invents catalogue facts: it only decides which
 * existing Explore destinations a stage is offered, what the honest copy is, and
 * what to say when the data a stage needs does not exist yet.
 *
 * Stage source. JS1, JS2 and JS3 are user types of their own (`userType`).
 * This module reads that value if and only if it is present, and never derives
 * a JS stage from an SS value or from anything else.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { StartingPointProfile } from "../types/onboarding";
import { checkedWriteHeaders } from "./onboardingDraft";
import { allClassCopy } from "./schoolClasses";

export type JsStage = "js1" | "js2" | "js3";
export type EntryRoute = "career_in_mind" | "field_i_like" | "discover" | "compare_streams";

const JS_STAGES: readonly JsStage[] = ["js1", "js2", "js3"];
const ENTRY_ROUTES: readonly EntryRoute[] = ["career_in_mind", "field_i_like", "discover", "compare_streams"];

/** Opens Explore with the stream comparison already chosen in Before You Choose. */
export const COMPARE_STREAMS_HREF = "/(tabs)/explore?before=compare_streams";

/**
 * The JS stage recorded on the profile, or null (never guessed). The stage is
 * the profile's own `userType` ("js1" | "js2" | "js3"). A legacy profile that
 * carries it as `ssClass` on a senior_secondary profile is still read so
 * behaviour that shipped before JS became a user type keeps working.
 */
export function resolveJsStage(profile: StartingPointProfile | null | undefined): JsStage | null {
  if (!profile) return null;
  const own = String(profile.userType ?? "");
  if ((JS_STAGES as readonly string[]).includes(own)) return own as JsStage;
  if (profile.userType !== "senior_secondary") return null;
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
    outlook: "Explore and ask questions",
    headline: "Look at fields, programmes and possible subject routes",
    body: "Look at how fields, programmes and subjects connect. Keep questions to talk through with a parent, guardian, teacher or school adviser.",
  },
  js3: {
    label: "JS3",
    outlook: "Prepare for a subject and stream decision",
    headline: "Get ready for your stream and subject decision",
    body: "Look up what a programme's requirements say, with the source and status recorded for it, and note what still needs to be confirmed with your school.",
  },
};

/**
 * One-line chooser-card wording per stage: what the stage does, no promise.
 * JS1 explores without pressure, JS2 compares options, JS3 checks
 * school-confirmed streams and verified programme requirements.
 */
export const STAGE_CARD_COPY: Record<JsStage, string> = {
  js1: "Explore fields and careers without pressure",
  js2: "Compare fields, programmes and possible subject routes",
  js3: "Check school-confirmed streams and verified programme requirements",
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
      title: stage === "js1" ? "What are streams?" : stage === "js2" ? "Subjects, streams and programmes" : "Streams and programme requirements",
      prompt: stage === "js1"
        ? "Read about streams as options to understand. You do not have to choose one now."
        : stage === "js2"
          ? "See which fields and programmes connect to subjects, and what to ask."
          : "See what your school has confirmed about streams, and look up programme requirements one at a time.",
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

/**
 * Mirrors programmeTrust.ts: "Verified" means the requirement record is marked
 * complete and carries no review flag. A source and a processing date are shown
 * only when the record has them; the date is when Sifter processed the record,
 * not when an institution confirmed it.
 */
export const STATUS_LEGEND: readonly { label: "Verified" | "Needs confirmation" | "Not available"; meaning: string }[] = [
  { label: "Verified", meaning: "The requirement record is marked complete and has no open review flag. Any source and date shown come from the record; the date is when Sifter processed it, not when the institution confirmed it. Still check with the institution." },
  { label: "Needs confirmation", meaning: "A record exists but is flagged for review or is incomplete. Confirm it with the institution or examination body." },
  { label: "Not available", meaning: "Sifter has no complete record. Confirm with the institution or examination body." },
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

/** Strings used by BeforeYouChoosePanel, kept here so the language guard covers exactly what is rendered. */
export const PANEL_COPY = {
  careerInMind: "Search for the role. Its page shows what the work is and links to the field it belongs to.",
  fieldILike: "Open a field to see the roles and areas of specialisation inside it.",
  discover: "Look at several fields before settling on any. This is not a test, and it will not give you a single answer.",
  js1Streams: "A stream is a group of subjects a school offers in senior secondary. You are in JS1, so there is nothing to choose now. Exploring fields first helps you see which subjects matter to the things you like.",
  js2Streams: "Subject choices can connect to programme requirements in different ways, and requirements differ between programmes and institutions. Browse programmes to see the subjects each one lists, then keep your questions for a parent, guardian, teacher or school adviser.",
  js2Browse: "Browse programmes and their listed subjects",
  js2BrowseHint: "Opens programme search. No grades are asked for. Requirements shown are an indication only: confirm them with the institution.",
  questionsPrivacy: "Saved on this device only. They are deleted if you sign out. If you stay away so long that you have to sign in again, they are deleted the next time Sifter opens online on this device. Do not write names or contact details.",
  js3Requirements: "Programme requirements are checked one programme at a time, using the source and date recorded on each programme page, where they exist. They are an indication only: confirm them with the institution.",
  saveFailed: "Could not save that. Try again.",
  removeFailed: "Could not update your saved questions. Try again.",
  resumeFailed: "Could not remember where you were. You can keep exploring.",
} as const;

// ─── Copy used by the language guard test ────────────────────────

export function allBeforeYouChooseCopy(): string[] {
  return [
    ...Object.values(STAGE_COPY).flatMap((c) => [c.outlook, c.headline, c.body]),
    ...Object.values(STAGE_CARD_COPY),
    ...JS_STAGES.flatMap((s) => entryRoutesFor(s).flatMap((r) => [r.title, r.prompt])),
    ...CONCEPTS.map((c) => c.meaning),
    STREAM_CAUTION,
    ...STATUS_LEGEND.map((s) => s.meaning),
    ...Object.values(PANEL_COPY),
    ...allClassCopy(),
    (streamComparisonView(null) as { title: string }).title,
    (streamComparisonView(null) as { body: string }).body,
  ];
}

// ─── On-device resume + questions (never sent to a server) ───────

/** Every key below starts with this prefix; localUserState wipes the family on sign-out. */
export const BYC_STORAGE_PREFIX = "@levelup_before_you_choose_";
export const RESUME_KEY = `${BYC_STORAGE_PREFIX}resume_v1`;
export const QUESTIONS_KEY = `${BYC_STORAGE_PREFIX}questions_v1`;
export const MAX_QUESTIONS = 5;

/** JS stage for the Explore panel: signed-in student audience only, after the profile resolved. */
export function exploreJsStage(input: {
  adminAudience?: unknown;
  isGuest: boolean;
  startingPointResolved: boolean;
  startingPoint: StartingPointProfile | null | undefined;
}): JsStage | null {
  if (input.adminAudience || input.isGuest || !input.startingPointResolved) return null;
  return resolveJsStage(input.startingPoint);
}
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

/**
 * Read the stored list. A storage failure THROWS (so a writer never mistakes
 * "could not read" for "nothing saved" and overwrites the list); a missing or
 * unparseable value is an empty list.
 */
async function loadQuestions(userId: string): Promise<string[]> {
  const raw = await AsyncStorage.getItem(keyFor(QUESTIONS_KEY, userId));
  let value: unknown = [];
  try {
    value = raw ? JSON.parse(raw) : [];
  } catch {
    value = [];
  }
  return Array.isArray(value)
    ? value.filter((q): q is string => typeof q === "string" && q.trim().length > 0).slice(0, MAX_QUESTIONS)
    : [];
}

/** For display: a read failure shows an empty list. Writers use loadQuestions. */
export async function readQuestions(userId: string | null | undefined): Promise<string[]> {
  if (!userId) return [];
  try {
    return await loadQuestions(userId);
  } catch {
    return [];
  }
}

export type QuestionResult =
  | { ok: true; questions: string[] }
  | { ok: false; reason: "empty" | "duplicate" | "full" | "read_failed"; questions: string[] };

export async function addQuestion(userId: string | null | undefined, text: string): Promise<QuestionResult> {
  let current: string[];
  try {
    current = userId ? await loadQuestions(userId) : [];
  } catch {
    // Writing now could replace a list we could not read.
    return { ok: false, reason: "read_failed", questions: [] };
  }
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
  if (!userId) return [];
  const current = await loadQuestions(userId); // throws on a read failure: nothing is written
  await checkedWriteHeaders(userId);
  const next = current.filter((q) => q !== text);
  await AsyncStorage.setItem(keyFor(QUESTIONS_KEY, userId), JSON.stringify(next));
  return next;
}

/** Drop this user's saved questions (they belong to JS2 only). Best effort. */
export async function clearQuestions(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(keyFor(QUESTIONS_KEY, userId));
  } catch {
    // Best effort.
  }
}

export function routeTitle(stage: JsStage, route: EntryRoute): string {
  return entryRoutesFor(stage).find((r) => r.key === route)?.title ?? "Before You Choose";
}
