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
  return linkedNames(programme).find((linked) => same(linked, name)) ?? name;
}

export type JambLookup =
  | { status: "unread" }
  | { status: "exact"; row: JambProgrammeSuggestion }
  /** No JAMB programme has this name. These are close, the ones linked to it first; there may be none. */
  | { status: "close"; rows: JambProgrammeSuggestion[] };

const answered = (state: DataState<JambProgrammeSuggestion[]>) => state.status === "real";

export async function findJambProgramme(programmeId: string, programme: Named): Promise<JambLookup> {
  const name = programmeOwnName(programme);
  const search = await careerData.searchJambProgrammes(name);
  if (!answered(search)) return { status: "unread" };
  let rows = search.data ?? [];
  const exact = rows.find((row) => same(rowName(row), name));
  if (exact) return { status: "exact", row: exact };
  const linked = linkedNames(programme);
  if (!rows.length && linked.length) {
    // The programmes recorded for it can have names that do not contain its own.
    const reads = await Promise.all(linked.filter((one, index) => linked.indexOf(one) === index).map(async (one) => ({ one, state: await careerData.searchJambProgrammes(one) })));
    if (!reads.every(({ state }) => answered(state))) return { status: "unread" };
    rows = reads.flatMap(({ one, state }) => (state.data ?? []).filter((row) => same(rowName(row), one)));
  }
  const isLinked = (row: JambProgrammeSuggestion) => row.programmeId === programmeId || linked.some((one) => same(one, rowName(row)));
  return { status: "close", rows: [...rows.filter(isLinked), ...rows.filter((row) => !isLinked(row))] };
}
