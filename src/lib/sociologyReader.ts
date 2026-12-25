import { createContext, useContext } from "react";
import { graduateProgramme } from "./graduateHome";
import type { StartingPointProfile } from "../types/onboarding";

/**
 * Who reads the Social Sciences pages. The reviewed text was written for a
 * Sociology student ("Your Sociology programme …"). Only a person who studies
 * or completed Sociology is spoken to like that; everyone else gets the same
 * facts about Sociology, not about themselves.
 */

/** "Sociology", with or without its degree. "Sociology and Anthropology" is another programme. */
export function isSociologyProgramme(name?: string | null): boolean {
  return /^(?:b\.?\s*(?:sc|a)\.?\s*(?:\(?hons\.?\)?\s*)?(?:in\s+)?)?sociology$/i.test((name ?? "").trim());
}

/** From the saved starting point: the programme an undergraduate studies or a graduate completed. */
export function hasOwnSociologyProgramme(profile: StartingPointProfile | null | undefined): boolean {
  return (profile?.userType === "student" || profile?.userType === "graduate")
    && isSociologyProgramme(graduateProgramme(profile).programme);
}

const SociologyReaderContext = createContext(false);
/** Tells the cards on a page whether its reader's own programme is Sociology. */
export const SociologyReaderProvider = SociologyReaderContext.Provider;
export const useIsSociologyReader = () => useContext(SociologyReaderContext);

/** Reviewed text, as said to this reader. The facts, courses and limits in it stay. */
export function forReader(text: string, sociology: boolean): string {
  if (sociology) return text;
  return text
    .replace(/\bYour Sociology programme\b/g, "A Sociology programme")
    .replace(/\byour Sociology programme\b/g, "a Sociology programme")
    .replace(/\bYour Sociology courses\b/g, "Sociology courses")
    .replace(/\byour Sociology courses\b/g, "Sociology courses")
    .replace(/\bYour (?:Sociology )?curriculum\b/g, "The Sociology curriculum")
    .replace(/\byour (?:Sociology )?curriculum\b/g, "the Sociology curriculum")
    .replace(/\bproof that you have mastered them\b/g, "proof that a student has mastered them")
    .replace(/\bin your course\b/g, "in a course");
}

/** What a save calls the route it keeps. A version saved before this has no mark and keeps its old title. */
export type D078RouteTitle = "sociology" | "social_sciences";

/** The title a saved version has, also one from before titles were kept. */
export function titleOfSaved(snapshot: unknown): D078RouteTitle {
  const title = (snapshot as { d078RouteTitle?: unknown } | null | undefined)?.d078RouteTitle;
  return title === "social_sciences" ? "social_sciences" : "sociology";
}

/** What My World calls a saved version, by the title it was saved with. */
export function savedRouteTitle(snapshot: unknown, field = "Social Sciences"): string {
  return titleOfSaved(snapshot) === "social_sciences" ? field : `Sociology · ${field}`;
}

export function d078RouteTitle(sociologyReader: boolean, programmeName?: unknown): D078RouteTitle {
  const otherProgramme = typeof programmeName === "string" && programmeName.trim() && !isSociologyProgramme(programmeName);
  return sociologyReader && !otherProgramme ? "sociology" : "social_sciences";
}
