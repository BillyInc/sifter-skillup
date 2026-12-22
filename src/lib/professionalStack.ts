/**
 * Professional user type: the self-described stack (pure helpers, the
 * on-device store and the account-sync rules).
 *
 * A professional starts from their own account of their work: a current role
 * and the skills, tools and methods they use, in their own words. Nothing here
 * is inferred: the stack is context the person typed, never proof of
 * competence, and it is never matched to a catalogue value without the person
 * choosing to search for it.
 *
 * Where it is kept:
 *  - always on this device, under a key family that sign-out wipes;
 *  - in the person's account only after they press Continue while the "saved to
 *    your account" notice is on screen. A stack saved before that existed, or
 *    while the account could not be used, is never uploaded on its own.
 *
 *  - in a saved plan, as a copy of the details they chose, only when they press
 *    Save on that plan. Every notice about where the stack is says so.
 *
 * Conflict rule: a device copy that came from the account follows the account.
 * A device copy that is NOT in the account is never overwritten and never
 * uploaded: it stays in use on this device, labelled as such, until the person
 * saves again or picks the account version.
 * Across devices the last explicit save wins: nothing checks for a version saved
 * elsewhere after this device last read the account.
 *
 * Limits and the contact-detail rule are mirrored by
 * backend/services/professional_stack.py; keep them equal.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ProfessionalGoal, StartingPointProfile } from "../types/onboarding";
import { featureFlags } from "./featureFlags";
import { looksLikeContactDetail, withoutDeviceOnlyFields } from "./juniorSecondary";

export type { ProfessionalGoal };

export const PROFESSIONAL_GOALS: readonly ProfessionalGoal[] = ["grow_current_role", "explore_transition"];

export function isProfessionalGoal(value: unknown): value is ProfessionalGoal {
  return typeof value === "string" && (PROFESSIONAL_GOALS as readonly string[]).includes(value);
}

export const GOAL_COPY: Record<ProfessionalGoal, { label: string; description: string; homeTitle: string }> = {
  grow_current_role: {
    label: "Grow in my current role",
    description: "Look at the skills, tools and methods around the work you already do.",
    homeTitle: "Look at the work around your current role",
  },
  explore_transition: {
    label: "Explore a transition",
    description: "Look at other roles, fields or specialisations and what they involve.",
    homeTitle: "Look at roles and fields beyond your current one",
  },
};

export const MAX_ROLE_LENGTH = 60;
export const MAX_STACK_ITEMS = 12;
export const MAX_STACK_ITEM_LENGTH = 40;

/** The stack as typed. Both parts are optional, but not both empty. */
export interface ProfessionalStack {
  role?: string;
  items: string[];
}

/** Home, when the account could not be checked or this server cannot store the stack. It
 * must not claim the account is empty: an earlier version may still be there. */
export const STACK_DEVICE_NOTE =
  "This shows the stack and goal on this device only. If a version is already saved to your account, it is not changed. Signing out removes this device's copy. Searching sends only the title you search for.";

/** Setup form, when Continue will save to the account. */
export const STACK_ACCOUNT_NOTICE =
  "When you continue, your stack and goal are saved to your account, so they are there when you sign in on another device. They are not shown to schools or other users. This device keeps a copy, and signing out removes that copy. Choosing a different starting point later removes them from your account. Searching sends only the title you search for.";

/** Setup form, while it is not yet known whether the account can store them. */
export const STACK_CHECKING_NOTICE =
  "Checking whether your stack and goal can be saved to your account. If you continue before this finishes, this change will stay on this device only. If a version is already saved to your account, it is not changed. Signing out removes this device's copy. Searching sends only the title you search for.";

/** Setup form, when Continue will save on this device only. */
export const STACK_DEVICE_NOTICE =
  "This change will stay on this device only. If a version is already saved to your account, it is not changed. Signing out removes this device's copy. Searching sends only the title you search for.";

/** Setup form, when the account holds something else than the form does. */
export const STACK_CHOICE_TITLE = "Your account has a different version";
export const STACK_CHOICE_NOTE = "Choose which one to keep. If you keep what you have here, Continue replaces the version in your account.";
export const STACK_CHOICE_ERROR = "Choose which version to keep before you continue.";

/** Leave dialog, when "Continue later" would leave words behind that the account does not have. */
export const STACK_LEAVE_NOTE =
  "Your latest work stack is on this device only, not in your account. Continue later signs you out but keeps it on this device so you can finish.";

/** Home, when the shown stack is in the account. */
export const STACK_ACCOUNT_NOTE =
  "Your stack and goal are saved to your account. They are not shown to schools or other users. Signing out removes the copy on this device. Searching sends only the title you search for.";

/** Home, when the account could store it but this version is not there. */
export const STACK_NOT_IN_ACCOUNT_NOTE =
  "This stack and goal are on this device only, not in your account. Signing out removes them. To save them to your account, choose Update my stack and continue.";

/** Home, after a save the account did not accept. */
export const STACK_SAVE_FAILED_NOTE =
  "We could not save your latest stack and goal to your account. They are on this device only, and signing out removes them. To try again, choose Update my stack and continue.";

export const STACK_DIFFERS_NOTE = "Your account has a different version.";

/** Shown beside the role-search button: the one thing that leaves the device. */
export const SEARCH_DISCLOSURE = "Searching sends this title to our search service.";

/** Shown at the starting-point chooser when a saved stack exists. */
export const STACK_REPLACE_NOTICE =
  "A professional stack is saved on this device. Choosing a different starting point removes it, along with any version in your account.";

export const STACK_REPLACE_ACCOUNT_NOTICE =
  "A professional stack is saved to your account. Choosing a different starting point removes it from your account and this device.";

/**
 * A saved plan holds its own copy of these details in the account. Without this,
 * "on this device only" and "removes it from your account" would be untrue for
 * anyone who has saved a plan. It is true with no plans too.
 */
export const STACK_PLAN_COPY_NOTE =
  "Saved plans are separate: each one keeps the details you saved in it, in your account, until you delete that plan.";

/** Any notice about where the stack is kept or removed from, as it must be shown. */
export const withPlanCopyNote = (notice: string) => (featureFlags.savedPlans ? `${notice} ${STACK_PLAN_COPY_NOTE}` : notice);

/** Hint beside Update my stack on Home. */
export const STACK_UPDATE_HINT = "You'll choose Professional again; your saved stack will be filled in.";

export const STACK_CONTEXT_NOTE =
  "Your stack is what you describe about your work. It is context for exploring, not a record of proven skill or a qualification.";

export const STACK_OUTCOME_NOTE =
  "These are possible directions to look at, not a promise of a job, promotion or pay.";

/**
 * Tools and frameworks whose own name looks like a web address. Only these
 * exact names are let through; any other "name.net" or "name.io" is still a
 * link. The same list is in backend/services/contact_details.py.
 */
export const DOTTED_TOOL_NAMES: readonly string[] = [
  "ado.net",
  "asp.net",
  "customer.io",
  "diagrams.net",
  "draw.io",
  "engine.io",
  "fly.io",
  "json.net",
  "make.com",
  "ml.net",
  "monday.com",
  "paint.net",
  "socket.io",
  "vb.net",
];

/**
 * The contact-detail rule for a professional's role and stack: the strict rule
 * used for JS students, except that a listed tool name standing as a word on
 * its own is not a link. Addresses built on one ("www.asp.net", "draw.io/ada",
 * "ada@socket.io") are still refused. JS students keep the strict rule.
 */
export function looksLikeProfessionalContactDetail(text: string): boolean {
  const withoutTools = text
    .split(/([ ,;()]+)/)
    .map((word) => (DOTTED_TOOL_NAMES.includes(word.toLowerCase().replace(/\.+$/, "")) ? "x" : word))
    .join("");
  return looksLikeContactDetail(withoutTools);
}

/** Cut to `max`, without half of a split emoji or a trailing space, so cleaning twice changes nothing. */
const clean = (input: string, max: number) =>
  input.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/[\ud800-\udbff]$/, "").trim();

export const cleanRole = (input: string) => clean(input, MAX_ROLE_LENGTH);
export const cleanStackItem = (input: string) => clean(input, MAX_STACK_ITEM_LENGTH);

export type RoleResult =
  | { ok: true; role: string | undefined }
  | { ok: false; reason: "contact" };

/** An empty role clears it. Contact details are refused, never stored. */
export function validateRole(input: string): RoleResult {
  const role = cleanRole(input);
  if (!role) return { ok: true, role: undefined };
  if (looksLikeProfessionalContactDetail(role)) return { ok: false, reason: "contact" };
  return { ok: true, role };
}

export type StackItemResult =
  | { ok: true; items: string[] }
  | { ok: false; reason: "empty" | "contact" | "duplicate" | "full"; items: string[] };

export function addStackItem(current: readonly string[] | undefined, text: string): StackItemResult {
  const list = [...(current ?? [])];
  const item = cleanStackItem(text);
  if (!item) return { ok: false, reason: "empty", items: list };
  if (looksLikeProfessionalContactDetail(item)) return { ok: false, reason: "contact", items: list };
  if (list.some((i) => i.toLowerCase() === item.toLowerCase())) return { ok: false, reason: "duplicate", items: list };
  if (list.length >= MAX_STACK_ITEMS) return { ok: false, reason: "full", items: list };
  return { ok: true, items: [...list, item] };
}

export const STACK_MESSAGE = {
  contact: "Please do not add names, phone numbers, email addresses or links. Describe the skill, tool or method instead. What you typed is still in the box.",
  roleContact: "Please do not add names, phone numbers, email addresses or links. Type the role title only.",
  duplicate: "That is already in your stack.",
  full: `You can add up to ${MAX_STACK_ITEMS} items. Remove one to add another.`,
  empty: "Type something first.",
} as const;

/** The stack as it may be stored: cleaned, de-duplicated, contact-free, bounded. */
export function sanitiseStack(input: { role?: unknown; items?: unknown } | null | undefined): ProfessionalStack {
  const roleText = typeof input?.role === "string" ? cleanRole(input.role) : "";
  const role = roleText && !looksLikeProfessionalContactDetail(roleText) ? roleText : undefined;
  const seen = new Set<string>();
  const items = (Array.isArray(input?.items) ? input!.items : [])
    .map((i) => (typeof i === "string" ? cleanStackItem(i) : ""))
    .filter((i) => {
      const k = i.toLowerCase();
      if (!i || looksLikeProfessionalContactDetail(i) || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, MAX_STACK_ITEMS);
  return role ? { role, items } : { items };
}

export const stackIsEmpty = (s: ProfessionalStack | null | undefined) => !s || (!s.role && s.items.length === 0);

/** Plain-language list of what Continue still needs; empty means it is enabled. */
export function professionalMissing(value: {
  professionalStack?: ProfessionalStack;
  professionalGoal?: ProfessionalGoal;
}): string[] {
  const missing: string[] = [];
  if (stackIsEmpty(value.professionalStack)) missing.push("your current role or at least one skill, tool or method");
  if (!isProfessionalGoal(value.professionalGoal)) missing.push("your goal");
  return missing;
}

// ─── On-device store ───────────────────────────────────────────

/** Key family. Listed in DEVICE_USER_DATA_PREFIXES so sign-out wipes it. */
export const PROFESSIONAL_STACK_PREFIX = "@levelup_professional_stack_";
export const PROFESSIONAL_STACK_KEY = `${PROFESSIONAL_STACK_PREFIX}v1`;
const keyFor = (userId: string) => `${PROFESSIONAL_STACK_KEY}:${userId}`;

export interface StoredProfessional {
  stack: ProfessionalStack;
  goal?: ProfessionalGoal;
  /** "account": this exact version is in the account. "failed": the account did
   * not accept it. Absent: it was never sent. */
  sync?: "account" | "failed";
}

export async function writeProfessional(
  userId: string | null | undefined,
  value: { professionalStack?: ProfessionalStack; professionalGoal?: ProfessionalGoal },
  sync?: StoredProfessional["sync"],
): Promise<void> {
  if (!userId) return;
  const stack = sanitiseStack(value.professionalStack);
  const goal = isProfessionalGoal(value.professionalGoal) ? value.professionalGoal : undefined;
  if (stackIsEmpty(stack) && !goal) {
    await AsyncStorage.removeItem(keyFor(userId));
    return;
  }
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify({ stack, ...(goal ? { goal } : {}), ...(sync ? { sync } : {}) }));
}

export async function readProfessional(userId: string | null | undefined): Promise<StoredProfessional | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { stack?: unknown; goal?: unknown; sync?: unknown } | null;
    if (!parsed || typeof parsed !== "object") return null;
    const stack = sanitiseStack(parsed.stack as { role?: unknown; items?: unknown });
    const goal = isProfessionalGoal(parsed.goal) ? parsed.goal : undefined;
    if (stackIsEmpty(stack) && !goal) return null;
    const sync = parsed.sync === "account" || parsed.sync === "failed" ? parsed.sync : undefined;
    return { stack, ...(goal ? { goal } : {}), ...(sync ? { sync } : {}) };
  } catch {
    return null;
  }
}

export async function clearProfessional(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  accounts.delete(userId);
  noteProfessionalSave(userId); // a read already under way must not put it back
  try {
    await AsyncStorage.removeItem(keyFor(userId));
  } catch {
    // Best effort.
  }
}

// ─── Account sync ────────────────────────────────────────────────

/** What the last answer from the server said. Memory only. */
interface AccountState {
  /** The server lists these fields as stored; an older one does not. */
  supported: boolean;
  value: StoredProfessional | null;
}
const accounts = new Map<string, AccountState>();
/** Counts saves, so a read that started before a save cannot undo it. */
const saves = new Map<string, number>();
export const professionalSaveCount = (userId?: string | null) => (userId ? (saves.get(userId) ?? 0) : 0);
export const noteProfessionalSave = (userId: string) => void saves.set(userId, professionalSaveCount(userId) + 1);

/** The part of a starting-point answer this module reads. */
export interface StartingPointAnswer {
  status?: string;
  data?: unknown;
  meta?: unknown;
}

const accountSupports = (answer: StartingPointAnswer) => {
  const fields = (answer.meta as { accountFields?: unknown } | null | undefined)?.accountFields;
  return Array.isArray(fields) && fields.includes("professionalStack") && fields.includes("professionalGoal");
};

const normalise = (stack: unknown, goal: unknown): StoredProfessional | null => {
  const clean = sanitiseStack(stack as { role?: unknown; items?: unknown } | null);
  const g = isProfessionalGoal(goal) ? goal : undefined;
  return stackIsEmpty(clean) && !g ? null : { stack: clean, ...(g ? { goal: g } : {}) };
};

export const sameVersion = (a: StoredProfessional | null, b: StoredProfessional | null) =>
  JSON.stringify(a && [a.stack.role ?? null, a.stack.items, a.goal ?? null]) ===
  JSON.stringify(b && [b.stack.role ?? null, b.stack.items, b.goal ?? null]);

const asProfile = (v: StoredProfessional) => ({ professionalStack: v.stack, professionalGoal: v.goal });

/** The request body: the stack and goal only for a professional's explicit save to the account. */
export function startingPointBody<T extends Partial<StartingPointProfile>>(profile: T): T {
  const body = withoutDeviceOnlyFields(profile);
  if (profile.userType !== "professional" || profile.professionalSaveToAccount !== true) return body;
  const value = normalise(profile.professionalStack, profile.professionalGoal);
  return { ...body, professionalStack: value?.stack ?? null, professionalGoal: value?.goal ?? null } as T;
}

/**
 * Apply the conflict rule to a server answer. A row that belongs to someone
 * else (another tab signed in) is ignored entirely.
 */
export async function reconcileProfessional(
  userId: string | null | undefined,
  answer: StartingPointAnswer,
  savesBefore: number = professionalSaveCount(userId),
): Promise<void> {
  if (!userId || answer.status !== "real" || professionalSaveCount(userId) !== savesBefore) return;
  const supported = accountSupports(answer);
  const row = (answer.data ?? null) as Partial<StartingPointProfile & { userId: string }> | null;
  if (row && supported && row.userId !== userId) return;
  const value = supported && row?.userType === "professional" ? normalise(row.professionalStack, row.professionalGoal) : null;
  accounts.set(userId, { supported, value });
  if (!supported || !row) return;
  const device = await readProfessional(userId);
  if (professionalSaveCount(userId) !== savesBefore) return;
  if (value) {
    if (!device || device.sync === "account" || sameVersion(device, value)) await writeProfessional(userId, asProfile(value), "account");
  } else if (device?.sync === "account") {
    // Removed from the account elsewhere (for example by changing user type).
    await AsyncStorage.removeItem(keyFor(userId));
  }
}

/** After a save: keep the device copy and record whether the account has this exact version. */
export async function recordProfessionalSave(
  userId: string,
  profile: StartingPointProfile,
  sent: boolean,
  answer: StartingPointAnswer | undefined,
): Promise<void> {
  const mine = normalise(profile.professionalStack, profile.professionalGoal);
  const row = answer?.status === "real" ? (answer.data as Partial<StartingPointProfile & { userId: string }> | null) : null;
  const known = Boolean(row && row.userId === userId && accountSupports(answer!));
  const value = known ? normalise(row!.professionalStack, row!.professionalGoal) : null;
  if (known) accounts.set(userId, { supported: true, value });
  const stored = known && sameVersion(mine, value);
  await writeProfessional(userId, profile, stored ? "account" : sent ? "failed" : undefined);
}

/** The person chose the account's version over this device's. */
export async function chooseAccountVersion(userId: string | null | undefined): Promise<StoredProfessional | null> {
  const value = userId ? accounts.get(userId)?.value : null;
  if (value) await writeProfessional(userId, asProfile(value), "account");
  return readProfessional(userId);
}

/** The account's version as last read from the server; null when none or unknown. */
export const accountVersion = (userId?: string | null) => (userId ? (accounts.get(userId)?.value ?? null) : null);

export const accountStoresProfessional = (userId?: string | null) => Boolean(userId && accounts.get(userId)?.supported);

/** Plain words for where the shown stack is (null: nothing to say), and whether the account differs. */
export function stackStorage(userId: string | null | undefined, stored: StoredProfessional | null): { note: string | null; differs: boolean } {
  const account = userId ? accounts.get(userId) : undefined;
  if (!stored) return { note: null, differs: false };
  if (stored?.sync === "account") return { note: withPlanCopyNote(STACK_ACCOUNT_NOTE), differs: false };
  const differs = Boolean(stored && account?.value);
  const note = stored?.sync === "failed" ? STACK_SAVE_FAILED_NOTE : account?.supported ? STACK_NOT_IN_ACCOUNT_NOTE : STACK_DEVICE_NOTE;
  return { note: withPlanCopyNote(differs ? `${STACK_DIFFERS_NOTE} ${note}` : note), differs };
}

/** What choosing another starting point would remove; null when nothing is saved. */
export function stackReplaceNotice(userId: string | null | undefined, stored: StoredProfessional | null): string | null {
  if (stored?.sync === "account" || (userId && accounts.get(userId)?.value)) return withPlanCopyNote(STACK_REPLACE_ACCOUNT_NOTICE);
  return stored ? withPlanCopyNote(STACK_REPLACE_NOTICE) : null;
}
