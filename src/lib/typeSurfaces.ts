/**
 * Per-user-type entry prompts for Opportunities.
 *
 * JS1, JS2, JS3, graduates and professionals are distinct user types. Their
 * Home and Explore already have their own starts; Opportunities used to show
 * one adult-leaning view to everyone. This module only decides which short
 * prompt a type sees there and which EXISTING destination it opens. It adds no
 * data, score, count or requirement, and never changes what the screen lists.
 * Copy promises no admission, selection, employment, promotion or pay.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { resolveJsStage } from "./beforeYouChoose";
import { isGraduate } from "./graduateHome";
import { isProfessional } from "./professionalHome";

export type SurfaceUserType = "js1" | "js2" | "js3" | "graduate" | "professional";
export type PromptActionKind = "explore" | "browse_fields";

export interface TypePrompt {
  eyebrow: string;
  title: string;
  body: string;
  action: { kind: PromptActionKind; label: string } | null;
}

/** The type that gets its own prompt, or null (SS, JAMB, undergraduate, guests, unknown: unchanged). */
export function resolveSurfaceType(p: StartingPointProfile | null | undefined): SurfaceUserType | null {
  const js = resolveJsStage(p);
  if (js) return js;
  if (isGraduate(p)) return "graduate";
  if (isProfessional(p)) return "professional";
  return null;
}

const JS_OPPORTUNITIES: Record<"js1" | "js2" | "js3", TypePrompt> = {
  js1: {
    eyebrow: "JS1 · LOOKING AROUND",
    title: "Just looking is fine",
    body: "These listings show the kinds of programmes and work that exist. There is nothing to apply for or decide now.",
    action: { kind: "explore", label: "Explore fields and careers" },
  },
  js2: {
    eyebrow: "JS2 · EXPLORE AND ASK",
    title: "Listings are information, not a to-do list",
    body: "Use them to find questions to talk through with a parent, guardian, teacher or school adviser. Comparing fields and subject routes happens in Explore.",
    action: { kind: "explore", label: "Compare options in Explore" },
  },
  js3: {
    eyebrow: "JS3 · BEFORE YOU CHOOSE",
    title: "Listings do not decide your stream",
    body: "To check a programme's requirements, with their source and status, and what your school has confirmed, use Explore.",
    action: { kind: "explore", label: "Open Explore" },
  },
};

const ADULT: Record<"graduate" | "professional", TypePrompt> = {
  graduate: {
    eyebrow: "GRADUATE",
    title: "Opportunities connected to your pathways",
    body: "Look at listings alongside the pathways you explore. A listing is information only: it does not mean you are eligible or have been shortlisted.",
    action: { kind: "explore", label: "Explore career pathways" },
  },
  professional: {
    eyebrow: "PROFESSIONAL",
    title: "Opportunities near your current or a possible role",
    body: "Look up your role or one you are curious about, then see listings connected to it where they exist. A listing is information, not a recommendation or a sign you meet its requirements.",
    action: { kind: "browse_fields", label: "Browse fields and roles" },
  },
};

export function typePrompt(type: SurfaceUserType): TypePrompt {
  if (type === "graduate" || type === "professional") return ADULT[type];
  return JS_OPPORTUNITIES[type];
}

/** Explore entry card wording for a professional (their own start: current work, not admission). */
export const PROFESSIONAL_EXPLORE_ENTRY = {
  eyebrow: "MY WORK",
  title: "Explore roles and fields",
  body: "Look at fields and the roles in them to see what other work involves. This is for looking around, not a recommendation or a promise of any outcome.",
  action: "Browse fields and roles",
} as const;

export function allTypeSurfaceCopy(): string[] {
  const types: SurfaceUserType[] = ["js1", "js2", "js3", "graduate", "professional"];
  const out: string[] = [PROFESSIONAL_EXPLORE_ENTRY.eyebrow, PROFESSIONAL_EXPLORE_ENTRY.title, PROFESSIONAL_EXPLORE_ENTRY.body, PROFESSIONAL_EXPLORE_ENTRY.action];
  for (const t of types) {
    const p = typePrompt(t);
    out.push(p.eyebrow, p.title, p.body, p.action?.label ?? "");
  }
  return out.filter(Boolean);
}
