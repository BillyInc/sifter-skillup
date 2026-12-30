/**
 * Where a member of staff goes back to when they reopen a student's guidance.
 *
 * The student's saved path decides: fields chosen, then a university, then a
 * programme. With none of these saved the programme search opens, and it
 * restores its own search from the same record.
 */
import { ADMIN_EXPLORE_BASE } from "./exploreNav";
import { guidanceContextQuery, type GuidanceRouteContext } from "./guidanceRouteContext";

type SavedPath = Record<string, unknown>;

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

const text = (value: unknown, keys: string[]): string | null => {
  const from = record(value);
  for (const key of keys) {
    const found = from?.[key];
    if (typeof found === "string" && found.trim()) return found.trim();
  }
  return null;
};

const names = (value: unknown, keys: string[]): string[] =>
  (Array.isArray(value) ? value : []).map((item) => text(item, keys)).filter((name): name is string => Boolean(name));

/** The saved choices in one line, or "" when there are none. */
export function savedGuidancePathLabel(path: SavedPath): string {
  const programme = text(path.programme, ["name", "programmeName", "jambName"]);
  const university = text(path.university, ["name", "universityName", "schoolName"]);
  const domains = names(path.domains, ["name", "domainName", "label"]);
  const subgroups = names(path.subgroups, ["name", "subgroupName", "label"]);
  const roles = names(path.roles, ["name", "roleName", "label"]);
  return [
    programme ? `Programme: ${programme}` : null,
    university ? `University: ${university}` : null,
    domains.length ? `Domains: ${domains.join(", ")}` : null,
    subgroups.length ? `Subgroups: ${subgroups.join(", ")}` : null,
    roles.length ? `Roles: ${roles.join(", ")}` : null,
  ].filter(Boolean).join(" → ");
}

export type SavedGuidancePlace =
  | { step: "search" }
  | { step: "programme"; programmeId: string; jambProgrammeId?: string }
  | { step: "university"; programmeId: string; jambProgrammeId?: string; schoolId: string }
  | { step: "fields"; programmeId: string; jambProgrammeId?: string; schoolId?: string };

export function savedGuidancePlace(path: SavedPath): SavedGuidancePlace {
  const jambProgrammeId = text(path.programme, ["jambProgrammeId", "jamb_programme_id"]) ?? undefined;
  const programmeId = text(path.programme, ["id", "programmeId"]) ?? jambProgrammeId;
  if (!programmeId) return { step: "search" };
  const schoolId = text(path.university, ["id", "schoolId", "universityId"]) ?? undefined;
  if (Array.isArray(path.domains) && path.domains.length) return { step: "fields", programmeId, jambProgrammeId, schoolId };
  if (schoolId) return { step: "university", programmeId, jambProgrammeId, schoolId };
  return { step: "programme", programmeId, jambProgrammeId };
}

/**
 * The address of a saved place, or null for the programme search. The fields
 * page reads a JAMB programme and a curriculum programme from different lists,
 * so there `jambProgrammeId` is passed only when it is known to be one.
 */
export function savedGuidanceHref(place: SavedGuidancePlace, context: GuidanceRouteContext): string | null {
  if (place.step === "search") return null;
  if (place.step === "fields") {
    const id = place.jambProgrammeId ?? place.programmeId;
    const query = guidanceContextQuery(
      { ...context, programmeId: id, jambProgrammeId: place.jambProgrammeId, schoolId: place.schoolId, resumeStage: "domains" },
      { includeProgrammeId: true },
    );
    return `${ADMIN_EXPLORE_BASE}/domain-guidance?${query}`;
  }
  const query = guidanceContextQuery({
    ...context,
    jambProgrammeId: place.jambProgrammeId,
    schoolId: place.step === "university" ? place.schoolId : undefined,
    resumeStage: place.step === "university" ? "university_context" : "programme_preview",
  });
  return `${ADMIN_EXPLORE_BASE}/programme/${encodeURIComponent(place.programmeId)}?${query}`;
}
