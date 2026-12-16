/**
 * Pure logic for the graduate Home.
 *
 * Graduates are their own user type: they start from a programme they have
 * completed or from the skills, tools and methods they have gained. Everything
 * here is derived from the saved starting point and the programme's existing
 * domain links; nothing is inferred, scored or invented. A programme that is
 * saved by name only (no national programme identity) has no stored links, so
 * the Home says so instead of guessing.
 */
import type { StartingPointProfile } from "../types/onboarding";

export type GraduateConnectionsStatus =
  /** No completed programme has been saved. */
  | "no_programme"
  /** A programme name is saved but without its programme identity. */
  | "no_identity"
  | "loading"
  /** The links could not be read; nothing is shown in their place. */
  | "unavailable"
  /** The identity resolved but no domain link is recorded for it. */
  | "none"
  | "ready";

export function isGraduate(p: StartingPointProfile | null | undefined): boolean {
  return p?.userType === "graduate";
}

/** University and programme only, exactly as the graduate saved them. */
export function graduateProgramme(p: StartingPointProfile | null | undefined): {
  university: string | null;
  programme: string | null;
} {
  const clean = (v?: string) => (v && v.trim() ? v.trim() : null);
  return {
    university: clean(p?.schoolName),
    programme: clean(p?.programmeName) ?? clean(p?.intendedProgramme),
  };
}

export function graduateConnectionsStatus(input: {
  programme: string | null;
  jambProgrammeId: string | null;
  fetch: "idle" | "loading" | "loaded" | "unavailable";
  groupCount: number;
}): GraduateConnectionsStatus {
  if (!input.programme) return "no_programme";
  if (!input.jambProgrammeId) return "no_identity";
  if (input.fetch === "unavailable") return "unavailable";
  if (input.fetch !== "loaded") return "loading";
  return input.groupCount > 0 ? "ready" : "none";
}

/** What each non-ready state tells the graduate. Never a guess or a placeholder list. */
export const GRADUATE_CONNECTION_NOTES: Record<
  Exclude<GraduateConnectionsStatus, "ready" | "loading">,
  string
> = {
  no_programme:
    "No completed programme is saved. Use Start over to add it and see the domains it connects to, or start from your skills instead.",
  no_identity:
    "This programme is saved by name only, so its recorded domain links cannot be shown. Use Start over and choose it from the programme list to connect it.",
  unavailable:
    "The domain links for this programme could not be loaded.",
  none: "No domain links are recorded for this programme yet.",
};

export const GRADUATE_RELATIONSHIP_NOTE =
  "These labels describe how the programme relates to a domain. They are not a ranking of pay, demand or suitability, and they do not promise a job.";

export const GRADUATE_SKILLS_NOTE =
  "Skills you want to learn are kept separate from skills you already use. Wanting to learn something is not treated as having it.";
