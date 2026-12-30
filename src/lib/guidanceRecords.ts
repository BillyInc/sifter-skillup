/**
 * The records My World can state and print. Each one is read from one place:
 * the current choices from the path itself, a saved version or a copy from what
 * was saved with it. The server's side is `own_context` in
 * backend/services/guidance_path.py.
 */
import type { GuidancePath } from "./guidanceSave";
import { sameProgramme } from "./guidanceSave";

type Entry = Record<string, unknown>;

const asEntry = (value: unknown): Entry | undefined => (value && typeof value === "object" && !Array.isArray(value) ? value as Entry : undefined);
const asEntries = (value: unknown): Entry[] => (Array.isArray(value) ? value.filter((entry): entry is Entry => Boolean(asEntry(entry))) : []);
const isNamed = (value: unknown) => Boolean(asEntry(value)?.id || asEntry(value)?.name);
const contextOf = (snapshot?: Entry | null): Entry => asEntry(snapshot?.reportPathContext) ?? {};

/** What a sentence, a label or a link about one record may use. */
export interface GuidanceRecord {
  snapshot: Entry | null;
  programme?: Entry;
  university?: Entry;
  academicContext: Entry;
  domains: Entry[];
  subgroups: Entry[];
  roles: Entry[];
}

const readFrom = (source: Entry, snapshot: Entry | null): GuidanceRecord => ({
  snapshot,
  programme: asEntry(source.programme),
  university: asEntry(source.university),
  academicContext: asEntry(source.academicContext) ?? {},
  domains: asEntries(source.domains),
  subgroups: asEntries(source.subgroups),
  roles: asEntries(source.roles),
});

/** The current choices, with their own learning plan if they have one. */
export const currentRecord = (path: GuidancePath, route: Entry | null) => readFrom(path as Entry, route);

/** A saved version or a copy as it was saved. What it does not say stays unknown. */
export const savedRecord = (snapshot: Entry) => readFrom(contextOf(snapshot), snapshot);

/** The programme of a saved route when it is not the one chosen now, else null. */
export function otherProgramme(snapshot: Entry, path?: GuidancePath | null): Entry | null {
  const named = asEntry(contextOf(snapshot).programme);
  return named?.name && isNamed(path?.programme) && !sameProgramme(named, path?.programme) ? named : null;
}

/** Nothing this saved route records differs from the current choices. */
export function fitsChoices(snapshot: Entry, path: GuidancePath): boolean {
  if (otherProgramme(snapshot, path)) return false;
  if (!isNamed(path.programme)) return true; // the path names no programme of its own
  const context = contextOf(snapshot);
  if ("university" in context) {
    const [saved, chosen] = [context.university, path.university];
    if (isNamed(saved) !== isNamed(chosen) || (isNamed(saved) && !sameProgramme(saved, chosen))) return false;
  }
  // A Social Sciences route names its own field, which is not always in the path.
  const implied = snapshot.d078SelectionsByRoute ? "D078" : null;
  const ids = (value: unknown) => [...new Set(asEntries(value).map((entry) => String(entry.id)))].filter((id) => id !== implied).sort().join("\n");
  return (["domains", "subgroups", "roles"] as const).every((key) => !(key in context) || ids(context[key]) === ids(path[key]));
}
