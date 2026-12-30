/**
 * Some curriculum names end in the page codes of their source ("MASS
 * COMMUNICATION — P12, P13, P14"). The codes are not part of the name. The
 * stored records keep them; only what a person reads leaves them out.
 */
const PAGE_CODES = /\s+[—–-]\s+P\d+(?:\s*,\s*P\d+)*(?![\w-])/g;
/** Fields where a page code belongs: a reference to a source, or the learner's own note. */
const KEPT_FIELD = /^body$|url|locator|reference|source|(?:^|[a-z])ids?$/i;

export const withoutPageCodes = (text: string): string => text.replace(PAGE_CODES, "").trim();

/** An API answer as people read it: every programme name in it without page codes. The same object when there are none. */
export function withPlainProgrammeNames<T>(value: T): T {
  if (typeof value === "string") return (/ P\d/.test(value) ? withoutPageCodes(value) : value) as T;
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    const next = value.map(withPlainProgrammeNames);
    return (next.some((entry, index) => entry !== value[index]) ? next : value) as T;
  }
  let next: Record<string, unknown> | null = null;
  for (const [key, entry] of Object.entries(value)) {
    if (KEPT_FIELD.test(key)) continue;
    const plain = withPlainProgrammeNames(entry);
    if (plain !== entry) (next ??= { ...(value as Record<string, unknown>) })[key] = plain;
  }
  return (next ?? value) as T;
}
