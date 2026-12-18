/**
 * Professional user type: the self-described stack (pure helpers + a small
 * on-device store).
 *
 * A professional starts from their own account of their work: a current role
 * and the skills, tools and methods they use, in their own words. Nothing here
 * reads or writes a server contract, and nothing is inferred: the stack is
 * context the person typed, never proof of competence, and it is never matched
 * to a catalogue value without the person choosing to search for it.
 *
 * Device-only. The starting-point contract does not declare these fields (the
 * server drops them), and free text is the person's own words, so they are kept
 * on this device under a key family that sign-out wipes. `userType:
 * "professional"` itself is stored with the starting point (the DB check and
 * the contract already allow it).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ProfessionalGoal } from "../types/onboarding";
import { looksLikeContactDetail } from "./juniorSecondary";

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

export const STACK_DEVICE_NOTE =
  "Your stack and goal stay on this device only. They are not saved to your account or shared with anyone, and signing out removes them. Searching sends only the title you search for.";

/** Shown beside the role-search button: the one thing that leaves the device. */
export const SEARCH_DISCLOSURE = "Searching sends this title to our search service.";

/** Shown at the starting-point chooser when a saved stack exists. */
export const STACK_REPLACE_NOTICE =
  "A professional stack is saved on this device. Choosing a different starting point removes it.";

/** Hint beside Update my stack on Home. */
export const STACK_UPDATE_HINT = "You'll choose Professional again; your saved stack will be filled in.";

export const STACK_CONTEXT_NOTE =
  "Your stack is what you describe about your work. It is context for exploring, not a record of proven skill or a qualification.";

export const STACK_OUTCOME_NOTE =
  "These are possible directions to look at, not a promise of a job, promotion or pay.";

const clean = (input: string, max: number) =>
  input.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export const cleanRole = (input: string) => clean(input, MAX_ROLE_LENGTH);
export const cleanStackItem = (input: string) => clean(input, MAX_STACK_ITEM_LENGTH);

export type RoleResult =
  | { ok: true; role: string | undefined }
  | { ok: false; reason: "contact" };

/** An empty role clears it. Contact details are refused, never stored. */
export function validateRole(input: string): RoleResult {
  const role = cleanRole(input);
  if (!role) return { ok: true, role: undefined };
  if (looksLikeContactDetail(role)) return { ok: false, reason: "contact" };
  return { ok: true, role };
}

export type StackItemResult =
  | { ok: true; items: string[] }
  | { ok: false; reason: "empty" | "contact" | "duplicate" | "full"; items: string[] };

export function addStackItem(current: readonly string[] | undefined, text: string): StackItemResult {
  const list = [...(current ?? [])];
  const item = cleanStackItem(text);
  if (!item) return { ok: false, reason: "empty", items: list };
  if (looksLikeContactDetail(item)) return { ok: false, reason: "contact", items: list };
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
  const role = roleText && !looksLikeContactDetail(roleText) ? roleText : undefined;
  const seen = new Set<string>();
  const items = (Array.isArray(input?.items) ? input!.items : [])
    .map((i) => (typeof i === "string" ? cleanStackItem(i) : ""))
    .filter((i) => {
      const k = i.toLowerCase();
      if (!i || looksLikeContactDetail(i) || seen.has(k)) return false;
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

// ─── Device-only store ───────────────────────────────────────────

/** Key family. Listed in DEVICE_USER_DATA_PREFIXES so sign-out wipes it. */
export const PROFESSIONAL_STACK_PREFIX = "@levelup_professional_stack_";
export const PROFESSIONAL_STACK_KEY = `${PROFESSIONAL_STACK_PREFIX}v1`;
const keyFor = (userId: string) => `${PROFESSIONAL_STACK_KEY}:${userId}`;

export interface StoredProfessional {
  stack: ProfessionalStack;
  goal?: ProfessionalGoal;
}

export async function writeProfessional(
  userId: string | null | undefined,
  value: { professionalStack?: ProfessionalStack; professionalGoal?: ProfessionalGoal },
): Promise<void> {
  if (!userId) return;
  const stack = sanitiseStack(value.professionalStack);
  const goal = isProfessionalGoal(value.professionalGoal) ? value.professionalGoal : undefined;
  if (stackIsEmpty(stack) && !goal) {
    await AsyncStorage.removeItem(keyFor(userId));
    return;
  }
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify({ stack, ...(goal ? { goal } : {}) }));
}

export async function readProfessional(userId: string | null | undefined): Promise<StoredProfessional | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(keyFor(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { stack?: unknown; goal?: unknown } | null;
    if (!parsed || typeof parsed !== "object") return null;
    const stack = sanitiseStack(parsed.stack as { role?: unknown; items?: unknown });
    const goal = isProfessionalGoal(parsed.goal) ? parsed.goal : undefined;
    if (stackIsEmpty(stack) && !goal) return null;
    return { stack, ...(goal ? { goal } : {}) };
  } catch {
    return null;
  }
}

export async function clearProfessional(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(keyFor(userId));
  } catch {
    // Best effort.
  }
}
