/**
 * A curriculum programme and the names JAMB lists. They are two registers: a
 * curriculum programme can have no JAMB programme of the same name, several
 * that are close, or none at all. Another programme's name, subjects or
 * universities must never stand in for it.
 */
import { careerData, type JambProgrammeSuggestion } from "./careerData";
import type { DataState, Programme } from "@/types/career";

type Named = Pick<Programme, "name"> & Partial<Pick<Programme, "studentName" | "studentNames">>;

/** Some curriculum names end in the source's page codes ("… — P12, P13, P14"), which are not part of the name. */
const PAGE_CODES = /\s+[—–-]\s+P\d+(?:\s*,\s*P\d+)*\s*$/;

const same = (a?: string | null, b?: string | null) => Boolean(a) && a!.trim().toLowerCase() === (b ?? "").trim().toLowerCase();
const linkedNames = (programme: Named) => [programme.studentName, ...(programme.studentNames ?? [])].filter((name): name is string => Boolean(name));
const rowName = (row: JambProgrammeSuggestion) => row.studentName ?? row.jambName;

/** The programme's own name, in JAMB's spelling when JAMB has that very name. */
export function programmeOwnName(programme: Named): string {
  const name = programme.name.replace(PAGE_CODES, "").trim();
  const spellings = linkedNames(programme).filter((linked) => same(linked, name));
  // JAMB can list it in capitals as well, and which comes first is chance.
  return spellings.find((spelling) => spelling !== spelling.toUpperCase()) ?? spellings[0] ?? name;
}

export type JambLookup =
  | { status: "unread" }
  | { status: "exact"; row: JambProgrammeSuggestion }
  /**
   * Nothing to take without asking. Either several JAMB programmes have this very
   * name, or none was found under it and these are close; there may be none.
   */
  | { status: "close"; rows: JambProgrammeSuggestion[] };

/** The order to show rows in, whatever order the database gave: rows with one name have no order of their own there. */
const byName = (a: JambProgrammeSuggestion, b: JambProgrammeSuggestion) =>
  rowName(a).toLowerCase().localeCompare(rowName(b).toLowerCase())
  || (a.jambFaculty ?? "").localeCompare(b.jambFaculty ?? "")
  || a.jambProgrammeId.localeCompare(b.jambProgrammeId);

/** What tells programmes of one name apart: JAMB lists each under its own faculty and award. */
export function sameNameDistinction(row: JambProgrammeSuggestion, rows: JambProgrammeSuggestion[]): string | null {
  if (rows.filter((other) => same(other.jambName, row.jambName)).length < 2) return null;
  const faculty = row.jambFaculty?.trim();
  const award = row.degreeType?.trim();
  if (!faculty && !award) return null;
  return `JAMB lists this one ${[faculty && `under ${faculty}`, award && `as ${award}`].filter(Boolean).join(", ")}.`;
}

const answered = (state: DataState<JambProgrammeSuggestion[]>) => state.status === "real";

export async function findJambProgramme(programmeId: string, programme: Named): Promise<JambLookup> {
  const name = programmeOwnName(programme);
  const search = await careerData.searchJambProgrammes(name);
  if (!answered(search)) return { status: "unread" };
  let rows = search.data ?? [];
  // JAMB can list one name twice, each with its own subjects and universities.
  // The one recorded for this programme is meant, not the one that came first.
  const sameName = rows.filter((row) => same(rowName(row), name));
  const own = sameName.filter((row) => row.programmeId === programmeId);
  const meant = own.length ? own : sameName;
  if (meant.length === 1) return { status: "exact", row: meant[0] };
  if (meant.length) return { status: "close", rows: [...meant].sort(byName) };
  const linked = linkedNames(programme);
  if (!rows.length && linked.length) {
    // The programmes recorded for it can have names that do not contain its own.
    const reads = await Promise.all(linked.filter((one, index) => linked.indexOf(one) === index).map(async (one) => ({ one, state: await careerData.searchJambProgrammes(one) })));
    if (!reads.every(({ state }) => answered(state))) return { status: "unread" };
    rows = reads.flatMap(({ one, state }) => (state.data ?? []).filter((row) => same(rowName(row), one)));
  }
  const isLinked = (row: JambProgrammeSuggestion) => row.programmeId === programmeId || linked.some((one) => same(one, rowName(row)));
  return { status: "close", rows: [...rows].sort((a, b) => Number(isLinked(b)) - Number(isLinked(a)) || byName(a, b)) };
}
