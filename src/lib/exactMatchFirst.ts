import type { CareerSearchResult } from "../types/career";

const plain = (text: string | null | undefined) =>
  (text ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Puts the entries whose name is exactly what was typed first (capitals, spaces
 * and punctuation do not count) and keeps the received order for the rest.
 */
export function exactMatchFirst<T>(items: readonly T[], query: string, nameOf: (item: T) => string | null | undefined): T[] {
  const typed = plain(query);
  if (!typed) return [...items];
  const exact = items.filter((item) => plain(nameOf(item)) === typed);
  return exact.length ? [...exact, ...items.filter((item) => !exact.includes(item))] : [...items];
}

/** The same rule for every group of a career search. */
export function exactResultsFirst(result: CareerSearchResult, query: string): CareerSearchResult {
  const byName = <T extends { name: string }>(items: T[]) => exactMatchFirst(items, query, (item) => item.name);
  return {
    ...result,
    domains: byName(result.domains ?? []),
    roles: byName(result.roles ?? []),
    programmes: byName(result.programmes ?? []),
    ...(result.subgroups ? { subgroups: byName(result.subgroups) } : null),
    ...(result.universities ? { universities: byName(result.universities) } : null),
    ...(result.skills ? { skills: byName(result.skills) } : null),
    ...(result.tools ? { tools: byName(result.tools) } : null),
    ...(result.certifications ? { certifications: byName(result.certifications) } : null),
    ...(result.opportunities ? { opportunities: exactMatchFirst(result.opportunities, query, (item) => item.title) } : null),
  };
}
