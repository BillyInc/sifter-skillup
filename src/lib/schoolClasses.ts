/**
 * Class subjects, student side: what a JS student's own school says it teaches
 * in its Science, Art and Commercial classes, and what that list covers of a
 * programme's O-level subjects.
 *
 * The server decides whose list this is and does the comparing. Nothing here
 * picks a class for the student, and a list that could not be read is never
 * shown as "not confirmed". The two records kept here stay on this device.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DataState } from "../types/career";
import { request } from "./api";
import { CLASS_NAMES, type ClassKey, type ClassSubject } from "./classSubjects";
import { SessionChangedError, checkedWriteHeaders } from "./onboardingDraft";

export interface MyClass {
  classKey: ClassKey;
  state: "not_filled" | "listed" | "not_offered";
  listComplete: boolean;
  subjects: ClassSubject[];
  updatedAt: string | null;
}

export type MyClassesRead =
  | { kind: "ready"; schoolId: string; classes: MyClass[] }
  /** No linked, verified school with a list. The server does not say which. */
  | { kind: "not_confirmed" }
  | { kind: "session_changed" }
  | { kind: "failed" };

export type Missing =
  | { kind: "subject"; name: string }
  | { kind: "choose"; count: number; from: string[] }
  | { kind: "more"; count: number }
  | { kind: "all" };

export interface ComparedClass {
  classKey: ClassKey;
  result: "all_listed" | "some_missing" | "needs_checking";
  reason: string | null;
  missing: Missing[];
  namesDiffer: boolean;
}

export interface ComparedProgramme {
  jambProgrammeId: string;
  name: string | null;
  sourceLabel: string | null;
  recordedOn: string | null;
  /** Set when the programme could not be compared with any class. */
  reason: string | null;
  classes: ComparedClass[];
}

export type ComparisonRead =
  | { kind: "ready"; programmes: ComparedProgramme[] }
  | { kind: "not_confirmed" }
  | { kind: "session_changed" }
  | { kind: "failed" };

export const MAX_COMPARED = 5;
const PATH = "/api/student/class-subjects";
/** A longer choice than this is not spelled out: the programme page has it. */
const MAX_NAMED_CHOICES = 6;

export async function readMyClasses(userId: string): Promise<MyClassesRead> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const answer = await request<DataState<{ state: string; schoolId: string | null; classes: MyClass[] }>>(
      PATH, { cache: "no-store", ...(headers ? { headers } : {}) },
    );
    const data = answer.status === "real" ? answer.data : null;
    if (data?.state === "ready" && data.schoolId) return { kind: "ready", schoolId: data.schoolId, classes: data.classes };
    return data?.state === "not_confirmed" ? { kind: "not_confirmed" } : { kind: "failed" };
  } catch (error) {
    return { kind: error instanceof SessionChangedError ? "session_changed" : "failed" };
  }
}

export async function compareMyClasses(userId: string, programmeIds: readonly string[]): Promise<ComparisonRead> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const answer = await request<DataState<{ state: string; programmes: ComparedProgramme[] }>>(
      `${PATH}/compare?programmeIds=${programmeIds.map(encodeURIComponent).join(",")}`,
      { cache: "no-store", ...(headers ? { headers } : {}) },
    );
    const data = answer.status === "real" ? answer.data : null;
    if (data?.state === "ready") return { kind: "ready", programmes: data.programmes };
    return data?.state === "not_confirmed" ? { kind: "not_confirmed" } : { kind: "failed" };
  } catch (error) {
    return { kind: error instanceof SessionChangedError ? "session_changed" : "failed" };
  }
}

// ─── Words ───────────────────────────────────────────────────────

const day = (iso: string | null) => {
  const at = iso ? new Date(iso) : null;
  return at && !Number.isNaN(at.getTime())
    ? at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
    : null;
};

/** Everything the class comparison can say, so the language guard covers it. */
export const CLASS_COPY = {
  js1: "In senior secondary, schools put subjects into classes. They are often called Science, Art and Commercial. Your school may use other names or not have all three. You do not choose one now. Look at fields you like first.",
  loading: "Loading your school's classes…",
  failed: "Could not load your school's classes. Try again.",
  title: "Classes at your school",
  unfinished: "Your school is still adding subjects to this list.",
  together: "Ask your school which of these subjects you can take together.",
  thinking: "I am thinking about this class",
  thinkingNote: "Saved on this device only. This is not a final choice, and your school cannot see it.",
  listChanged: "Your school has updated this list since you saved it.",
  saveFailed: "Could not save that. Try again.",
  compareTitle: "Compare classes with programmes",
  pickClasses: "Classes to compare",
  pickTwo: "Pick at least two classes to compare.",
  pickProgrammes: "Programmes you saved or opened",
  pickLimit: "You can check five programmes at a time.",
  noProgrammes: "Save or open a programme first, then come back.",
  savedFailed: "Could not load your saved programmes. Try again.",
  check: "Check these programmes",
  checking: "Checking…",
  checkFailed: "Could not check these programmes. Try again.",
  allListed: "the subjects this programme asks for are on your school's list.",
  noneListed: "none of the subjects this programme asks for are on your school's list.",
  needsChecking: "Needs checking",
  noSource: "No source page is recorded for this programme.",
  scope: "This covers O-level subjects only. It does not check grades or JAMB subjects, and some universities ask for something different. A class does not decide your career. Check with your school and the university.",
} as const;

const REASONS: Readonly<Record<string, string>> = {
  no_record: "Sifter has no checked record for this programme.",
  not_verified: "Sifter has a record for this programme, but it still has to be confirmed.",
  no_usable_rule: "Sifter could not read this programme's subjects clearly enough to compare them.",
  list_not_finished: "Your school has not finished this list.",
  names_differ: "Two subject names look alike but are not the same. Ask your school which one it teaches.",
};

/** Why something needs checking. An unknown reason gets the plainest one. */
export const reasonText = (reason: string | null) => REASONS[reason ?? ""] ?? REASONS.no_record;

export const updatedText = (iso: string | null) => (day(iso) ? `Your school, last updated ${day(iso)}` : "Your school");
export const notOfferedText = (key: ClassKey) => `Your school says it does not have ${key === "art" ? "an" : "a"} ${CLASS_NAMES[key]} class.`;
export const notFilledText = (key: ClassKey) => `Your school has not listed subjects for ${CLASS_NAMES[key]} yet.`;
export const onlyOneText = (key: ClassKey) => `Only ${CLASS_NAMES[key]} has been listed so far, so there is nothing to compare it with yet. You can still check it against programmes.`;

const COUNT = ["", "one", "two", "three", "four", "five"];
const countWord = (n: number) => COUNT[n] ?? String(n);

function missingText(item: Missing): string {
  if (item.kind === "subject") return item.name;
  if (item.kind === "more") return `${countWord(item.count)} more O-level ${item.count === 1 ? "subject" : "subjects"}`;
  if (item.kind === "all") return "";
  if (item.from.length > MAX_NAMED_CHOICES) {
    return `${countWord(item.count)} ${item.count === 1 ? "subject" : "subjects"} from a longer list (open the programme to see it)`;
  }
  return `${countWord(item.count)} of ${item.from.join(", ")}`;
}

/** One class against one programme, in words. Never a score or a verdict. */
export function resultText(row: ComparedClass): string {
  const name = CLASS_NAMES[row.classKey];
  if (row.result === "all_listed") return `${name}: ${CLASS_COPY.allListed}`;
  if (row.result !== "some_missing" || !row.missing.length) return `${name}: ${CLASS_COPY.needsChecking}. ${reasonText(row.reason)}`;
  if (row.missing.some((item) => item.kind === "all")) return `${name}: ${CLASS_COPY.noneListed}`;
  const close = row.namesDiffer ? ` ${REASONS.names_differ}` : "";
  return `${name}: not on your school's list: ${row.missing.map(missingText).join("; ")}.${close}`;
}

export function sourceText(row: ComparedProgramme): string {
  const recorded = day(row.recordedOn);
  return `${row.sourceLabel ? `Source: ${row.sourceLabel}.` : CLASS_COPY.noSource}${recorded ? ` Sifter recorded it on ${recorded}.` : ""}`;
}

export function allClassCopy(): string[] {
  const keys = Object.keys(CLASS_NAMES) as ClassKey[];
  const row = { classKey: "art" as const, reason: null, namesDiffer: true };
  return [
    ...Object.values(CLASS_COPY),
    ...Object.values(REASONS),
    updatedText(null),
    ...keys.flatMap((key) => [notOfferedText(key), notFilledText(key), onlyOneText(key)]),
    resultText({ ...row, result: "some_missing", missing: [{ kind: "more", count: 2 }, { kind: "choose", count: 1, from: Array(9).fill("x") }] }),
  ];
}

// ─── Kept on this device ─────────────────────────────────────────
// Both keys start with BYC_STORAGE_PREFIX, so sign-out removes them.

export const CONSIDERING_KEY = "@levelup_before_you_choose_considering_v1";
export const OPENED_KEY = "@levelup_before_you_choose_opened_v1";

export interface ConsideredClass {
  classKey: ClassKey;
  /** The school's date on the list the student was looking at. */
  listUpdatedAt: string | null;
  savedAt: string;
}

export interface OpenedProgramme {
  jambProgrammeId: string;
  name: string;
}

/** Parsed JSON, or null when nothing (or nonsense) is stored. Throws when storage cannot be read. */
async function readRecord(key: string): Promise<unknown> {
  const raw = await AsyncStorage.getItem(key);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** The classes this student marked, for this school only. Throws when storage cannot be read. */
export async function readConsidering(userId: string, schoolId: string): Promise<ConsideredClass[]> {
  const value = (await readRecord(`${CONSIDERING_KEY}:${userId}`)) as { schoolId?: unknown; classes?: unknown } | null;
  if (value?.schoolId !== schoolId || !Array.isArray(value.classes)) return [];
  return value.classes.filter((c): c is ConsideredClass => typeof c?.classKey === "string" && c.classKey in CLASS_NAMES);
}

/** Mark or unmark one class. Throws, writing nothing, when the session changed or storage failed. */
export async function setConsidering(userId: string, schoolId: string, row: MyClass, on: boolean): Promise<ConsideredClass[]> {
  const kept = (await readConsidering(userId, schoolId)).filter((c) => c.classKey !== row.classKey);
  const next = on ? [...kept, { classKey: row.classKey, listUpdatedAt: row.updatedAt, savedAt: new Date().toISOString() }] : kept;
  await checkedWriteHeaders(userId);
  await AsyncStorage.setItem(`${CONSIDERING_KEY}:${userId}`, JSON.stringify({ schoolId, classes: next }));
  return next;
}

export async function readOpenedProgrammes(userId: string): Promise<OpenedProgramme[]> {
  const value = await readRecord(`${OPENED_KEY}:${userId}`);
  return Array.isArray(value)
    ? value.filter((p): p is OpenedProgramme => typeof p?.jambProgrammeId === "string" && typeof p?.name === "string").slice(0, MAX_COMPARED)
    : [];
}

/** Remember the last five programmes opened, newest first. */
export async function recordOpenedProgramme(userId: string, programme: OpenedProgramme): Promise<void> {
  const kept = (await readOpenedProgrammes(userId)).filter((p) => p.jambProgrammeId !== programme.jambProgrammeId);
  await checkedWriteHeaders(userId);
  await AsyncStorage.setItem(`${OPENED_KEY}:${userId}`, JSON.stringify([programme, ...kept].slice(0, MAX_COMPARED)));
}
