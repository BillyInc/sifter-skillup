/** Saves a guidance path the way the API does: the kept versions are merged by id, newest 20, and removed ones stay removed. */
type Path = Record<string, any>;

export function mergeSavedPath(existing: Path, sent: Path): Path {
  const incoming = JSON.parse(JSON.stringify(sent)) as Path;
  const deleted: string[] = [...new Set([...(existing.deletedLearningPlanSnapshotIds ?? []), ...(incoming.deletedLearningPlanSnapshotIds ?? [])])];
  const versions = new Map<string, Path>();
  for (const entry of [...(existing.learningPlanSnapshots ?? []), ...(incoming.learningPlanSnapshots ?? [])]) {
    if (Array.isArray(entry.stacks) && !versions.has(entry.snapshotId) && !deleted.includes(entry.snapshotId)) versions.set(entry.snapshotId, entry);
  }
  const { learningPlanSnapshots: _sent, ...rest } = incoming;
  return {
    ...rest,
    ...(deleted.length ? { deletedLearningPlanSnapshotIds: deleted } : {}),
    ...(versions.size ? { learningPlanSnapshots: [...versions.values()].slice(-20) } : {}),
  };
}
