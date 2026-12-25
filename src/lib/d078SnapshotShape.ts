/**
 * Snapshot checks that need no D078 route data, so a screen can tell whether a
 * saved plan is a D078 plan before the web app downloads that data.
 */
export type D078Snapshot = Record<string, unknown>;

/**
 * Every key of a snapshot that belongs to its Social Sciences part. Whatever
 * builds or copies a snapshot takes them from here, so add a new one here only.
 * True: the learner's choice. False: a mark of the save, which a change of
 * choices is never told by (the server's list is _NOT_CHOICES in guidance_path.py).
 */
const D078_PART = {
  d078SelectionsByRoute: true,
  d078RouteStackIds: true,
  d078ActiveStackId: true,
  d078RouteKey: true,
  d078RouteTitle: false,
};
export type D078Part = Record<keyof typeof D078_PART, unknown>;
export const D078_PART_KEYS = Object.keys(D078_PART) as (keyof D078Part)[];
export const D078_CHOICE_KEYS = D078_PART_KEYS.filter((key) => D078_PART[key]);
export const D078_MARK_KEYS = D078_PART_KEYS.filter((key) => !D078_PART[key]);

/** A snapshot in two: its Social Sciences part, with only the keys it has, and everything else. */
export function splitD078Part(snapshot: object | null | undefined): { d078: Partial<D078Part>; others: Record<string, unknown> } {
  const entries = Object.entries(snapshot ?? {}).filter(([, value]) => value !== undefined);
  const inPart = ([key]: [string, unknown]) => key in D078_PART;
  return { d078: Object.fromEntries(entries.filter(inPart)), others: Object.fromEntries(entries.filter((entry) => !inPart(entry))) };
}

export function isD078Snapshot(snapshot: unknown): snapshot is D078Snapshot {
  if (!snapshot || typeof snapshot !== "object") return false;
  const value = snapshot as D078Snapshot;
  const selections = value.d078SelectionsByRoute;
  return value.dataVersion === "guided-experience-d078-v1"
    && Boolean(selections && typeof selections === "object"
      && Object.entries(selections as Record<string, unknown>).some(([key, selection]) => isD078RouteKey(key) && selection && typeof selection === "object"));
}

export function isD078RouteKey(key: string): boolean {
  return /::D078(?:$|::[^:]+$)/.test(key);
}

/** The programme part of a route key for a route saved without a programme. */
export const NO_PROGRAMME = "programme-not-selected";

/**
 * The learner's routes are in two lists: one under a programme, and one under
 * none. My World used to open a route without its programme, so the changes made
 * there went into the second list. Once the programme's list was saved last, it is
 * the learner's route: a page that had both lists saves them together there, and
 * the second list only stays behind in the stored version.
 */
export function isSplitD078Snapshot(snapshot: unknown): boolean {
  if (!isD078Snapshot(snapshot) || (typeof snapshot.d078RouteKey === "string" && snapshot.d078RouteKey !== `${NO_PROGRAMME}::D078`)) return false;
  const programmes = routeProgrammes(snapshot);
  return programmes.length === 2 && programmes.includes(NO_PROGRAMME);
}

function routeProgrammes(snapshot: Record<string, unknown>): string[] {
  const selections = snapshot.d078SelectionsByRoute && typeof snapshot.d078SelectionsByRoute === "object" ? snapshot.d078SelectionsByRoute : {};
  return [...new Set(Object.keys(selections).filter(isD078RouteKey).map((key) => key.slice(0, key.lastIndexOf("::D078"))))];
}

/** The programme part of the routes this version was saved with ("programme-not-selected" when none). */
function d078RouteProgrammeId(snapshot: Record<string, unknown>, contextId: string | undefined): string | undefined {
  const selections = snapshot.d078SelectionsByRoute && typeof snapshot.d078SelectionsByRoute === "object"
    ? snapshot.d078SelectionsByRoute as Record<string, unknown> : {};
  const keys = Object.keys(selections).filter(isD078RouteKey);
  const programmes = routeProgrammes(snapshot);
  if (isSplitD078Snapshot(snapshot)) return programmes.find((id) => id !== NO_PROGRAMME);
  const savedKey = typeof snapshot.d078RouteKey === "string" ? snapshot.d078RouteKey.replace(/::D078$/, "") : undefined;
  if (savedKey && programmes.includes(savedKey)) return savedKey;
  if (!keys.length || (contextId && programmes.includes(contextId))) return undefined;
  // Older versions could lose their programme. Their own route ids still say
  // which programme they belong to, unless two programmes fit equally well.
  const ids = Array.isArray(snapshot.d078RouteStackIds) && snapshot.d078RouteStackIds.length ? snapshot.d078RouteStackIds : [];
  const complete = programmes.filter((id) => ids.every((stack) => keys.includes(stack === "d078-route-1" ? `${id}::D078` : `${id}::D078::${stack}`)));
  return complete.length === 1 ? complete[0] : undefined;
}

/** Resolve the programme key saved with this archive version before consulting the current path. */
export function d078ProgrammeIdFromSnapshot(snapshot: unknown): string | undefined {
  if (!snapshot || typeof snapshot !== "object") return undefined;
  const contextId = programmeIdFromContext(snapshot);
  return d078RouteProgrammeId(snapshot as Record<string, unknown>, contextId) ?? contextId;
}

function programmeIdFromContext(snapshot: object): string | undefined {
  const context = (snapshot as Record<string, unknown>).reportPathContext;
  if (!context || typeof context !== "object") return undefined;
  const programme = (context as Record<string, unknown>).programme;
  if (!programme || typeof programme !== "object") return undefined;
  const value = programme as Record<string, unknown>;
  for (const key of ["jambProgrammeId", "jamb_programme_id", "id"]) {
    if (typeof value[key] === "string" && value[key]) return value[key] as string;
  }
  return undefined;
}

export function selectSavedSnapshot(path: Record<string, unknown>, snapshotId?: string | null): Record<string, unknown> | null {
  const history = Array.isArray(path.learningPlanSnapshots) ? path.learningPlanSnapshots : [];
  const selected = snapshotId ? history.find((entry) => entry && typeof entry === "object" && (entry as Record<string, unknown>).snapshotId === snapshotId) : undefined;
  if (selected && typeof selected === "object") return selected as Record<string, unknown>;
  // An explicit archive choice must never silently preview/export the current
  // version if that archived id has been removed or is no longer available.
  if (snapshotId) return null;
  const current = path.learningPlanSnapshot;
  return current && typeof current === "object" ? current as Record<string, unknown> : null;
}
