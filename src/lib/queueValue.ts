/**
 * What a queued write is worth to the user, shared by the two offline queues
 * (careerCache and offlineStorage). Data the user would lose if it were dropped
 * (saved items, notes, the guidance path, grades) is never discarded for lack
 * of an owner or a matching session, and is evicted last when a queue is full.
 */
export const USER_DATA_ENDPOINT_PREFIXES = [
  "/api/career/saved",
  "/api/career/notes",
  "/api/student/guidance-path",
  "/api/student/subject-grades",
];

export function isUserDataEndpoint(endpoint: string): boolean {
  const path = endpoint.split("?")[0];
  return USER_DATA_ENDPOINT_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Writes that must stay in order with each other: everything under one user-data
 * prefix is one family (add and remove of a saved item), any other endpoint is
 * its own family.
 */
export function endpointFamily(endpoint: string): string {
  const path = endpoint.split("?")[0];
  return USER_DATA_ENDPOINT_PREFIXES.find((prefix) => path === prefix || path.startsWith(`${prefix}/`)) ?? path;
}

/**
 * Remove `excess` items from an oldest-first list: non-valuable ones first
 * (oldest first), valuable ones only when nothing else is left. The remaining
 * items keep their order.
 */
export function evictOldestNonValuableFirst<T>(items: T[], excess: number, isValuable: (item: T) => boolean): T[] {
  if (excess <= 0) return items;
  const order = items.map((item, index) => ({ index, valuable: isValuable(item) }));
  order.sort((a, b) => Number(a.valuable) - Number(b.valuable) || a.index - b.index);
  const drop = new Set(order.slice(0, excess).map((entry) => entry.index));
  return items.filter((_, index) => !drop.has(index));
}
