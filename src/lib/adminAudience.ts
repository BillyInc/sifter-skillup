import type { EducatorProfile, OrganizationType } from "../types/institution";

/**
 * Two audiences with genuinely different jobs:
 *
 *  - "university" — PORTFOLIO work. Which domains does our programme mix
 *    reach, where do we rank, where are the gaps. Institution-scoped, and the
 *    answer changes on the scale of a curriculum review.
 *  - "school" — ADVISORY work. Secondary schools, tutorial centres and JAMB
 *    cafés sit with a student and answer "which programme, which university,
 *    and which requirements". National-scoped, and the answer changes per conversation.
 *
 * That split is why they do not share a landing page — see adminHomeForProfile.
 */
export type AdminAudience = "university" | "school";

/** The three product-facing educator workspaces. Keep this more precise type
 * for screens whose copy and actions differ between a secondary school and a
 * tutorial/JAMB provider, while AdminAudience remains for navigation grouping.
 */
export type AdminWorkspaceAudience =
  | "university"
  | "secondary_school"
  | "tutorial_centre";

export function adminAudienceForOrg(
  organizationType?: OrganizationType | null,
): AdminAudience {
  // Positive test on "university", NOT a blocklist of the school types. The
  // blocklist form resolved an ABSENT organizationType to "university", which
  // handed an unverified or untyped account the university-only surfaces (peer
  // benchmarks §0.6, domain reach audit §5.1) — and disagreed with
  // adminNav.audienceFor, which defaulted the same profile to "school". The
  // sidebar and the shell could therefore describe the same account
  // differently. One definition, and the default is the lower-privilege one.
  return organizationType === "university" ? "university" : "school";
}

export function adminAudienceForProfile(
  profile?: EducatorProfile | null,
): AdminAudience {
  return adminAudienceForOrg(profile?.organizationType);
}

export function adminWorkspaceAudienceForProfile(
  profile?: EducatorProfile | null,
): AdminWorkspaceAudience {
  switch (profile?.organizationType) {
    case "university":
      return "university";
    case "tutorial_centre":
    case "jamb_cafe":
      return "tutorial_centre";
    case "secondary_school":
    default:
      return "secondary_school";
  }
}

/**
 * The landing route, per audience.
 *
 * Universities land on the General Dashboard (§5.0): a summary of their
 * institutional position, each block handing off to the real view.
 *
 * Advisory organisations land on Guidance. Explore remains a national catalogue
 * they intentionally open from the guidance workspace.
 */
export function adminHomeForProfile(profile?: EducatorProfile | null): string {
  return adminAudienceForProfile(profile) === "university"
    ? "/(admin)/dashboard"
    : "/(admin)/guidance";
}

/**
 * True only on the audience's own home page, where Back has nowhere to go.
 *
 * Advisory audiences land on Guidance (adminHomeForProfile), not Explore, so
 * Guidance is their home. A student's guidance workspace also ends in
 * `/guidance` (`/students/<id>/guidance`) but is a child page, so a path under
 * `students` is never home. Matches on trailing segments so
 * it holds for both the native path (`/guidance`) and the web path
 * (`/admin/guidance`).
 */
export function isAdminHomePath(
  pathname: string | null | undefined,
  audience: AdminAudience,
): boolean {
  const segments = (pathname ?? "").split("/").filter(Boolean);
  const last = segments[segments.length - 1];
  const homeSegment = audience === "university" ? "dashboard" : "guidance";
  return last === homeSegment && !segments.includes("students");
}

/**
 * Staff-facing name for an institution type. Raw enum values such as
 * `secondary_school` are record keys, not copy. Names match the organisation
 * choices in EducatorOnboarding. An unrecognised value is spelled out rather
 * than shown with underscores.
 */
const INSTITUTION_TYPE_LABELS: Record<string, string> = {
  secondary_school: "Secondary school",
  university: "University",
  tutorial_centre: "Tutorial centre",
  jamb_cafe: "JAMB café",
};

export function institutionTypeLabel(type: string | null | undefined): string {
  const key = (type ?? "").trim();
  if (!key) return "";
  if (INSTITUTION_TYPE_LABELS[key]) return INSTITUTION_TYPE_LABELS[key];
  const spaced = key.replace(/_/g, " ").toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function adminAudienceLabel(audience: AdminAudience): string {
  return audience === "university" ? "University admin" : "School guidance";
}
