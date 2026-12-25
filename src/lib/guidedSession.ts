/**
 * The guidance session the staff banner is showing: whom the member of staff is
 * guiding, or that it is a session in which nothing is saved.
 *
 * AdminShell sets it from the same address the banner is made from, so whatever
 * page is open agrees with what the banner says. Links use it to stay in the
 * session, and the places that write to an account ask it first: while it is
 * set, a choice is never written to the staff member's own record.
 */
import type { Router } from "expo-router";

export interface GuidedSession {
  /** Without a student nothing in the session is saved. */
  studentId?: string;
  /** The part of the address that says who is guided and at which stage. */
  params: Readonly<Record<string, string>>;
}

export const NOTHING_SAVED_IN_SESSION = "Nothing is saved in this guidance session.";
export const NOT_THIS_STUDENTS_PAGE =
  "Not saved. You are guiding a student, but this page was not opened for them. Go back to their guidance and choose it there.";
const NOT_THE_STUDENTS_LIST = "Saved items belong to your own account, not to the student you are guiding.";
export const ITEM_NOT_SAVED = `Not saved. ${NOT_THE_STUDENTS_LIST}`;
export const ITEM_NOT_REMOVED = `Not removed. ${NOT_THE_STUDENTS_LIST}`;

const ADMIN_PAGES = "/(admin)/workspace-explore";
const WHO = ["guidance_student_id", "guidance_target"] as const;
const CARRIED = [...WHO, "guidance_entry", "admin_type", "student_type", "user_type", "class_name", "stream"] as const;

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

let current: GuidedSession | null = null;
let shells = 0;

/** The session an address is in, or null for a page the staff member uses for themselves. */
export function guidedSessionOf(focused: boolean, address: Record<string, string | string[] | undefined>, adminType?: string): GuidedSession | null {
  if (!focused || !WHO.some((key) => one(address[key]))) return null;
  const params: Record<string, string> = {};
  for (const key of CARRIED) {
    const value = one(address[key]) ?? (key === "admin_type" ? adminType : undefined);
    if (value) params[key] = value;
  }
  return { studentId: params.guidance_student_id, params };
}

/** A staff page frame is open. Returns what to call when it closes. */
export function openGuidedSessions(): () => void {
  shells += 1;
  return () => {
    shells -= 1;
    if (!shells) current = null;
  };
}

export function setGuidedSession(session: GuidedSession | null): void {
  current = session;
}

export const guidedSession = (): GuidedSession | null => current;

/** Why a choice may not go to the signed-in person's own record now, or null when it may. */
export function notForOwnRecord(): string | null {
  if (!current) return null;
  return current.studentId ? NOT_THIS_STUDENTS_PAGE : NOTHING_SAVED_IN_SESSION;
}

/** The same for saved items, which no page can keep for a student: it says why, not where else to go. */
export function savedItemsNotNow(change: "save" | "remove"): string | null {
  if (!current) return null;
  if (!current.studentId) return NOTHING_SAVED_IN_SESSION;
  return change === "save" ? ITEM_NOT_SAVED : ITEM_NOT_REMOVED;
}

/** A staff Explore address, kept in the session. What the address already says is left as it is. */
export function inGuidedSession(href: string): string {
  if (!current || !href.startsWith(ADMIN_PAGES)) return href;
  const query = href.split("?")[1] ?? "";
  const said = new Set(query.split("&").map((pair) => pair.split("=")[0]));
  // An address that names someone keeps its own names: they are never mixed.
  const named = WHO.some((key) => said.has(key));
  const added = Object.entries(current.params)
    .filter(([key]) => !said.has(key) && !(named && (WHO as readonly string[]).includes(key)))
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  if (!said.has("focus")) added.push("focus=guidance");
  return added.length ? `${href}${href.includes("?") ? "&" : "?"}${added.join("&")}` : href;
}

type Go = Pick<Router, "push" | "replace" | "back">;

/** The same router, whose staff Explore links stay in the session. */
export function guidedRouter<T extends Go>(router: T): T {
  const keep = (href: unknown) => (typeof href === "string" ? inGuidedSession(href) : href) as never;
  return { ...router, push: (href: unknown) => router.push(keep(href)), replace: (href: unknown) => router.replace(keep(href)) } as T;
}
