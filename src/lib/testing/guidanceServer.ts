/** Saves a guidance path the way the API does (backend/services/guidance_path.py), closely enough for a page's tests. */
import { D078_MARK_KEYS } from "../d078SnapshotShape";

type Path = Record<string, any>;
interface Save { continuesSnapshotIds?: string[]; expectedUpdatedAt?: string | null }

const NOT_CHOICES = ["snapshotId", "createdAt", "updatedAt", "keptAs", "share", ...D078_MARK_KEYS] as string[];
const kind = (version: Path): string => (version.keptAs?.snapshotId === version.snapshotId ? version.keptAs.kind : "unknown");
const marked = (version: Path, as: string): Path => ({ ...version, keptAs: { snapshotId: version.snapshotId, kind: as } });
const choices = (version: Path): string => JSON.stringify(Object.keys(version).filter((key) => !NOT_CHOICES.includes(key)).sort().map((key) => [key, version[key]]));
const sameChoices = (first: Path, second?: Path | null) => Boolean(second) && choices(first) === choices(second!);

/** 20 of the student's own (unmarked ones go first) and 10 kept automatically. */
function limit(versions: Path[]): [Path[], string[]] {
  const automatic = versions.filter((version) => kind(version) === "automatic");
  const own = versions.filter((version) => kind(version) !== "automatic");
  const leavingOrder = [...own.filter((version) => kind(version) === "unknown"), ...own.filter((version) => kind(version) === "deliberate")];
  const dropped = [
    ...automatic.slice(0, Math.max(0, automatic.length - 10)),
    ...leavingOrder.slice(0, Math.max(0, own.length - 20)),
  ].map((version) => version.snapshotId);
  return [[...automatic, ...own].filter((version) => !dropped.includes(version.snapshotId)), dropped];
}

/** The stored path after `sent` is saved over `existing`, which is what an earlier call returned. */
export function mergeSavedPath(existing: Path, sent: Path, save: Save = {}): Path {
  const incoming = JSON.parse(JSON.stringify(sent)) as Path;
  const { learningPlanSnapshots: _versions, learningPlanSnapshot: _route, automaticLearningPlanSnapshots: _view, ...result } = incoming;
  const gone: string[] = [...(existing.deletedLearningPlanSnapshotIds ?? []), ...(existing.evictedLearningPlanSnapshotIds ?? [])];
  const versions = new Map<string, Path>((existing.learningPlanSnapshots ?? []).map((version: Path) => [version.snapshotId, version]));
  for (const version of (incoming.learningPlanSnapshots ?? []) as Path[]) {
    const stored = versions.get(version.snapshotId);
    const deliberate = kind(version) === "deliberate";
    if (stored) {
      if (deliberate && kind(stored) !== "deliberate" && sameChoices(stored, version)) {
        versions.delete(version.snapshotId);
        versions.set(version.snapshotId, marked(stored, "deliberate"));
      }
    } else if (Array.isArray(version.stacks) && !gone.includes(version.snapshotId)) {
      const { keptAs: _mark, ...plain } = version;
      versions.set(version.snapshotId, deliberate ? marked(plain, "deliberate") : plain);
    }
  }
  const current: Path | undefined = existing.learningPlanSnapshot;
  const following: Path | null | undefined = "learningPlanSnapshot" in incoming ? incoming.learningPlanSnapshot : current;
  let [kept, dropped] = limit([...versions.values()]);
  if (current && following !== current && current.snapshotId !== following?.snapshotId
    && !(save.continuesSnapshotIds ?? []).includes(current.snapshotId)
    && !kept.some((version) => version.snapshotId === current.snapshotId) && !sameChoices(current, following)) {
    const [withCopy, more] = limit([...kept, marked({ stacks: [], ...current }, "automatic")]);
    kept = withCopy;
    dropped = [...dropped, ...more];
  }
  return {
    ...result,
    ...(following ? { learningPlanSnapshot: following } : {}),
    ...(kept.length || existing.learningPlanSnapshots ? { learningPlanSnapshots: kept } : {}),
    ...(existing.deletedLearningPlanSnapshotIds ? { deletedLearningPlanSnapshotIds: existing.deletedLearningPlanSnapshotIds } : {}),
    ...(dropped.length || existing.evictedLearningPlanSnapshotIds
      ? { evictedLearningPlanSnapshotIds: [...(existing.evictedLearningPlanSnapshotIds ?? []), ...dropped] } : {}),
  };
}

/** A stored path as the API returns it: the routes kept automatically are listed apart. */
export function pathForClient(stored: Path): Path {
  const { evictedLearningPlanSnapshotIds: _internal, ...path } = stored;
  const versions: Path[] | undefined = path.learningPlanSnapshots;
  if (!versions) return path;
  const automatic = versions.filter((version) => kind(version) === "automatic");
  return {
    ...path,
    learningPlanSnapshots: versions.filter((version) => kind(version) !== "automatic"),
    ...(automatic.length ? { automaticLearningPlanSnapshots: automatic } : {}),
  };
}

/** One student's row: read it, and save onto the version that was read. */
export function guidanceRow(path: Path = {}) {
  let writes = 0;
  const row = {
    stored: path,
    updatedAt: Object.keys(path).length ? "2026-12-01T10:00:00.000100+00:00" : null as string | null,
    get writes() { return writes; },
    read: () => ({ path: pathForClient(JSON.parse(JSON.stringify(row.stored))), updatedAt: row.updatedAt }),
    /** False (nothing written) when the row is not the one the page read. */
    save(sent: Path, save: Save = {}): boolean {
      if (save.expectedUpdatedAt && save.expectedUpdatedAt !== row.updatedAt) return false;
      writes += 1;
      row.stored = mergeSavedPath(row.stored, sent, save);
      row.updatedAt = `2026-12-01T10:00:00.${String(100 + writes).padStart(6, "0")}+00:00`;
      return true;
    },
  };
  return row;
}
