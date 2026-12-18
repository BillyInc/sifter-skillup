/**
 * Per-user-type entry prompts for Opportunities and Build.
 *
 * JS1, JS2, JS3, graduates and professionals are distinct user types. Their
 * Home and Explore already have their own starts; Opportunities and Build used
 * to show one adult-leaning view to everyone. This module only decides which
 * short prompt a type sees there and which EXISTING destination it opens. It
 * adds no data, score, count or requirement, and never changes what the screen
 * lists. Copy promises no admission, selection, employment, promotion or pay.
 */
import type { StartingPointProfile } from "../types/onboarding";
import { resolveJsStage } from "./beforeYouChoose";
import { isGraduate } from "./graduateHome";
import { isProfessional } from "./professionalHome";

export type SurfaceUserType = "js1" | "js2" | "js3" | "graduate" | "professional";
export type PromptSurface = "opportunities" | "build";
export type PromptActionKind = "explore" | "skills_matcher" | "browse_fields";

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

const JS_BUILD: Record<"js1" | "js2" | "js3", TypePrompt> = {
  js1: {
    eyebrow: "JS1 · TRY THINGS",
    title: "Ideas to be curious about",
    body: "Open a domain to see things people make or offer in that field. This is for curiosity; there is nothing to choose.",
    action: null,
  },
  js2: {
    eyebrow: "JS2 · TRY THINGS",
    title: "See what a field's work can involve",
    body: "Open a domain to see projects and services in it. Note anything you would like to ask a trusted adult or school adviser about.",
    action: { kind: "explore", label: "Compare fields in Explore" },
  },
  js3: {
    eyebrow: "JS3 · TRY THINGS",
    title: "Projects are separate from your stream decision",
    body: "Open a domain to see what people build in that field. Checking programme requirements is done in Explore.",
    action: { kind: "explore", label: "Open Explore" },
  },
};

const ADULT: Record<"graduate" | "professional", Record<PromptSurface, TypePrompt>> = {
  graduate: {
    opportunities: {
      eyebrow: "GRADUATE",
      title: "Opportunities connected to your pathways",
      body: "Where a listing connects to a pathway you explore, it is shown here. A listing is information only: it does not mean you are eligible or have been shortlisted.",
      action: { kind: "explore", label: "Explore career pathways" },
    },
    build: {
      eyebrow: "GRADUATE",
      title: "Use what you have learned",
      body: "Open a domain to see projects, services and portfolio ideas in that field. Skills you want to learn stay separate from skills you already use.",
      action: { kind: "skills_matcher", label: "Add skills and see where they fit" },
    },
  },
  professional: {
    opportunities: {
      eyebrow: "PROFESSIONAL",
      title: "Opportunities near your current or a possible role",
      body: "Look up your role or one you are curious about, then see listings connected to it where they exist. A listing is information, not a recommendation or a sign you meet its requirements.",
      action: { kind: "browse_fields", label: "Browse fields and roles" },
    },
    build: {
      eyebrow: "PROFESSIONAL",
      title: "Put your capabilities to use",
      body: "Open a domain to see work projects and portfolio ideas in that field. Your stack is what you describe; it is not proof of competence.",
      action: { kind: "skills_matcher", label: "Open the Skills Matcher" },
    },
  },
};

export function typePrompt(type: SurfaceUserType, surface: PromptSurface): TypePrompt {
  if (type === "graduate" || type === "professional") return ADULT[type][surface];
  return (surface === "opportunities" ? JS_OPPORTUNITIES : JS_BUILD)[type];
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
  for (const t of types) for (const s of ["opportunities", "build"] as const) {
    const p = typePrompt(t, s);
    out.push(p.eyebrow, p.title, p.body, p.action?.label ?? "");
  }
  return out.filter(Boolean);
}
