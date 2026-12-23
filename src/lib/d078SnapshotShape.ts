/**
 * Snapshot checks that need no D078 route data, so a screen can tell whether a
 * saved plan is a D078 plan before the web app downloads that data.
 */
export type D078Snapshot = Record<string, unknown>;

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

/** The programme part of the routes this version was saved with ("programme-not-selected" when none). */
function d078RouteProgrammeId(snapshot: Record<string, unknown>, contextId: string | undefined): string | undefined {
  const selections = snapshot.d078SelectionsByRoute && typeof snapshot.d078SelectionsByRoute === "object"
    ? snapshot.d078SelectionsByRoute as Record<string, unknown> : {};
  const keys = Object.keys(selections).filter(isD078RouteKey);
  const programmes = [...new Set(keys.map((key) => key.slice(0, key.lastIndexOf("::D078"))))];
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
