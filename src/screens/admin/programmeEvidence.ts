import type { ProgrammeResourceEvidence, ProgrammeSkillCoverage } from "@/types/institution";

const EXPECTATION_KINDS = new Set(["skill", "competency", "tool", "certification"]);
const CONFIRMED_DATA_STATES = new Set(["source_backed", "verified", "approved"]);

function hasRetainedLocator(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasRetainedLocator);
  if (value && typeof value === "object") return Object.values(value).some(hasRetainedLocator);
  return false;
}

/** Fail closed: taxonomy reach or a generic link is not enough to call an item an expectation. */
export function hasItemSpecificExpectationEvidence(resource: ProgrammeResourceEvidence): boolean {
  return resource.marketState === "market_practice_evidence"
    && (resource.evidenceState === "verified" || resource.evidenceState === "approved")
    && CONFIRMED_DATA_STATES.has((resource.dataState ?? "").toLocaleLowerCase())
    && (
      hasRetainedLocator(resource.sourceLocator)
      || hasRetainedLocator(resource.sourceLocators)
      || hasRetainedLocator(resource.sourceReferences)
    );
}

export function isConfirmedExpectationGap(resource: ProgrammeResourceEvidence): boolean {
  return resource.state === "bridge"
    && EXPECTATION_KINDS.has(resource.kind)
    && hasItemSpecificExpectationEvidence(resource);
}

/** Direct connections come first, then functional and adjacent ones. */
export const connectionOrder = (matchType: string | undefined) => {
  const at = ["direct", "functional", "adjacent"].indexOf(matchType ?? "");
  return at < 0 ? 3 : at;
};

export interface ProgrammeRecord {
  resource: ProgrammeResourceEvidence;
  /** The fields or roles it is recorded for, in words. */
  places: string[];
}

export interface ProgrammeRecords {
  abilities: ProgrammeRecord[];
  domain: ProgrammeRecord[];
  subgroup: ProgrammeRecord[];
  role: ProgrammeRecord[];
  /** Records the Sifter team is still checking. */
  pending: number;
}

/** Set aside for good, or a note that no link between two items is known: neither listed nor awaited. */
const SETTLED_STATES = new Set(["audit_only", "not_established", "unavailable"]);

/**
 * Source-backed, as the server means it (_admin_evidence_state in institutions_routes.py):
 * `verified` has its source, its own place and a link; `no_link` has no link to
 * open, which says nothing against its source. `dataState` holds the source.
 */
function isSourceBacked(resource: ProgrammeResourceEvidence): boolean {
  return ["verified", "approved", "no_link"].includes(resource.evidenceState ?? "")
    && resource.dataState === "source_backed"
    && (resource.guidanceOwner ?? resource.source) === resource.source;
}

/** "D039|dentistry lecturer" is a role of field D039. An area, "D039|sg:22", has no name here, so its field is given. */
function placeOf(resource: ProgrammeResourceEvidence, fields: Map<string, string>): string | null {
  const [fieldId, ...rest] = (resource.contextKey ?? "").split("|");
  const field = fields.get(fieldId);
  if (resource.source === "role") return rest.join("|").trim() || (field ? `A role in ${field}` : null);
  return field ?? null;
}

/** What a university, school or centre reads of the records kept with a programme and its fields. */
export function programmeRecords(report: ProgrammeSkillCoverage): ProgrammeRecords {
  const fields = new Map(report.domains.map((domain) => [domain.domainId, domain.domainName]));
  const connection = new Map(report.domains.map((domain) => [domain.domainId, connectionOrder(domain.matchType)]));
  const none = () => new Map<string, ProgrammeRecord>();
  const listed = { programme: none(), domain: none(), subgroup: none(), role: none() };
  let pending = 0;
  // The server sends the abilities twice, and in the second list those of one name only once.
  const rows = [...(report.programmeAbilities ?? []), ...(report.programmeEvidence ?? []).filter((row) => row.source !== "programme")];
  // The closest field that a record is kept for decides its place, and is named first.
  const closeness = (row: ProgrammeResourceEvidence) => connection.get((row.contextKey ?? "").split("|")[0]) ?? 3;
  rows.sort((a, b) => closeness(a) - closeness(b));
  for (const resource of rows) {
    if (SETTLED_STATES.has(resource.evidenceState ?? "") || resource.dataState === "excluded") continue;
    if (!isSourceBacked(resource)) {
      pending += 1;
      continue;
    }
    // How two items relate is not an item of its own.
    if (resource.kind === "relationship") continue;
    const key = `${resource.kind}|${resource.name.toLocaleLowerCase()}|${resource.kind === "ability" ? resource.description : ""}`;
    const known = listed[resource.source].get(key) ?? { resource, places: [] };
    if (!known.resource.url) known.resource = resource; // any place may hold the link
    const place = placeOf(resource, fields);
    if (place && !known.places.includes(place)) known.places.push(place);
    listed[resource.source].set(key, known);
  }
  return {
    abilities: [...listed.programme.values()], domain: [...listed.domain.values()],
    subgroup: [...listed.subgroup.values()], role: [...listed.role.values()], pending,
  };
}
