/**
 * Class subjects, school side: what a secondary school teaches in its Science,
 * Art and Commercial classes, entered by the school.
 *
 * The server decides who may read or change them and which subjects exist. No
 * list is suggested, and nothing is kept on the device: a save is saved only
 * when the server returns the row, and a failed read is never an empty form.
 */
import { ApiError } from "./errors";
import { request } from "./api";
import { needsSecurityCode } from "./educatorProfile";
import { checkedWriteHeaders } from "./onboardingDraft";
import type { DataState } from "../types/career";

export type ClassKey = "science" | "art" | "commercial";

export const CLASS_NAMES: Readonly<Record<ClassKey, string>> = {
  science: "Science",
  art: "Art",
  commercial: "Commercial",
};

export interface ClassSubject {
  code: string;
  name: string;
}

export interface SchoolClass {
  classKey: ClassKey;
  /** not_filled: nothing saved, or saved as offered with no subjects yet. */
  state: "not_filled" | "listed" | "not_offered";
  listComplete: boolean;
  subjects: ClassSubject[];
  /** Saved subjects that have since left the subject list. */
  unavailableCount: number;
  confirmedByRole: string | null;
  confirmedAt: string | null;
  /** 0 until the school saves this class once. */
  version: number;
}

export interface ClassSubjects {
  schoolVerified: boolean;
  classes: SchoolClass[];
  catalogue: (ClassSubject & { id: string; aliases: string[] })[];
}

export interface ClassSubjectsInput {
  offered: boolean;
  subjectCodes: string[];
  listComplete: boolean;
  expectedVersion: number;
}

export type ClassSubjectsRead =
  | { kind: "ready"; data: ClassSubjects }
  | { kind: "unavailable" }
  /** The server says this seat may not use it, in its own words. */
  | { kind: "refused"; message: string }
  | { kind: "code" }
  | { kind: "failed" };

export type ClassSubjectsSave =
  | { kind: "saved"; row: SchoolClass }
  | { kind: "changed"; message: string }
  | { kind: "failed"; message: string };

const PATH = "/api/institutions/me/class-subjects";
const SAVE_UNCLEAR = "Could not confirm the save. Check your connection and try again.";

export async function readClassSubjects(userId: string): Promise<ClassSubjectsRead> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const answer = await request<DataState<ClassSubjects>>(PATH, { cache: "no-store", ...(headers ? { headers } : {}) });
    if (answer.status === "coming_soon") return { kind: "unavailable" };
    return answer.status === "real" && answer.data ? { kind: "ready", data: answer.data } : { kind: "failed" };
  } catch (error) {
    if (needsSecurityCode(error)) return { kind: "code" };
    if (error instanceof ApiError && (error.status === 403 || error.status === 409)) return { kind: "refused", message: error.message };
    return { kind: "failed" };
  }
}

export async function saveClassSubjects(userId: string, classKey: ClassKey, input: ClassSubjectsInput): Promise<ClassSubjectsSave> {
  try {
    const headers = await checkedWriteHeaders(userId);
    const answer = await request<DataState<SchoolClass>>(`${PATH}/${classKey}`, {
      method: "PUT",
      body: JSON.stringify(input),
      ...(headers ? { headers } : {}),
    });
    return answer.status === "real" && answer.data ? { kind: "saved", row: answer.data } : { kind: "failed", message: SAVE_UNCLEAR };
  } catch (error) {
    if (!(error instanceof ApiError)) return { kind: "failed", message: SAVE_UNCLEAR };
    if (error.status === 409) return { kind: "changed", message: error.message };
    if (needsSecurityCode(error)) return { kind: "failed", message: "Could not save. Enter your security code in Settings, then try again." };
    return { kind: "failed", message: error.message };
  }
}

const ROLE_WORDS: Readonly<Record<string, string>> = {
  owner: "an owner",
  institution_admin: "an administrator",
  admin: "an administrator",
  educator: "an educator",
  provisioning_manager: "a provisioning manager",
};

/** "Last updated 23 Dec 2026 by an owner", or null when it was never saved. */
export function lastUpdated(row: SchoolClass): string | null {
  const at = row.confirmedAt ? new Date(row.confirmedAt) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const day = at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  return `Last updated ${day} by ${ROLE_WORDS[row.confirmedByRole ?? ""] ?? "a member of staff"}`;
}

/** What the school has said about one class so far, and nothing it has not. */
export function classSummary(row: SchoolClass): string {
  if (row.state === "not_offered") return "Not offered at your school";
  if (row.state === "not_filled") return row.version > 0 ? "Offered. No subjects listed yet." : "Not filled in yet";
  const count = row.subjects.length;
  return `${count} ${count === 1 ? "subject" : "subjects"} · ${row.listComplete ? "full list" : "still adding"}`;
}

/** Subjects the school saved that can no longer be shown. */
export function unavailableNote(row: SchoolClass): string | null {
  const count = row.unavailableCount;
  if (!count) return null;
  return `${count} saved ${count === 1 ? "subject is" : "subjects are"} no longer in the subject list. Check this class and save it again.`;
}
