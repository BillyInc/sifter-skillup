/**
 * Display guard for scraped admission-requirement text.
 *
 * Garbled source data (run-together words, mojibake, literal escape
 * sequences) must never reach the UI; callers should swap in the
 * matching `requirementFallbackText` placeholder instead. Text that is
 * merely HTML-entity-encoded is fine; it gets decoded before display.
 */

export type RequirementField =
  | "utme_subjects"
  | "olevel_requirement"
  | "direct_entry";

export interface SanitizedRequirementText {
  displayable: boolean;
  cleaned: string;
  issue?: "empty" | "garbled" | "not_a_rule";
}

/** Lowercase letter immediately followed by uppercase, or a 25+ letter run. */
const RUN_TOGETHER_PATTERN = /[a-z][A-Z]|[a-zA-Z]{25,}/;

/** Mojibake fragments and literal \u00 escape sequences from bad scrapes. */
const ENCODING_ARTIFACT_PATTERN = /\u00e2\u20ac|\u00c3\u00a2|\u00c3\u00a9|\\u00/;

/**
 * Stored text that is not a requirement at all: the opening of a brochure contents
 * page, or a column heading alone. It names the exact openings on record, so a real
 * rule is never hidden. backend/services/requirement_text.py holds the same pattern;
 * sanitizeRequirementText.seed.test.ts checks that both are the same.
 */
const NOT_A_RULE_PATTERN =
  /^(?:EDUCATION \d|AGRICULTURE\/VET\.MEDICINE |OF ARTS \(Hons\.\)\]|OFENGINEERING\/ENVIRONMENTAL\/|UTME SUBJECTS$)/;

export const isNotARule = (text?: string | null): boolean =>
  NOT_A_RULE_PATTERN.test((text ?? "").trim());

const HTML_ENTITY_REPLACEMENTS: Array<[RegExp, string]> = [
  [/&amp;/g, "&"],
  [/&rsquo;/g, "'"],
  [/&lsquo;/g, "'"],
  [/&#39;/g, "'"],
  [/&ldquo;/g, '"'],
  [/&rdquo;/g, '"'],
  [/&quot;/g, '"'],
  // Escapes, not literals, so this file stays ASCII-only, but they must
  // still decode to real dashes. Flattening these to "-" silently changes
  // displayed copy and breaks sanitizeRequirementText's own tests.
  [/&ndash;/g, "\u2013"],
  [/&mdash;/g, "\u2014"],
  [/&nbsp;/g, " "],
];

/** Numeric character references: &#8217; (decimal) and &#x2019; (hex). */
const NUMERIC_ENTITY_PATTERN = /&#([xX][0-9a-fA-F]+|\d+);/g;

function decodeNumericEntities(text: string): string {
  return text.replace(NUMERIC_ENTITY_PATTERN, (match, ref: string) => {
    const codePoint =
      ref[0] === "x" || ref[0] === "X"
        ? parseInt(ref.slice(1), 16)
        : parseInt(ref, 10);
    if (!Number.isFinite(codePoint) || codePoint > 0x10ffff) return match;
    try {
      return String.fromCodePoint(codePoint);
    } catch {
      return match;
    }
  });
}

export function decodeRequirementEntities(text: string): string {
  let cleaned = text;
  for (const [pattern, replacement] of HTML_ENTITY_REPLACEMENTS) {
    cleaned = cleaned.replace(pattern, replacement);
  }
  return decodeNumericEntities(cleaned);
}

const REQUIREMENT_FALLBACK_TEXT: Record<RequirementField, string> = {
  utme_subjects:
    "Check JAMB IBASS brochure for subject combinations for this programme.",
  olevel_requirement:
    "Check JAMB IBASS brochure for O'Level credit requirements for this programme.",
  direct_entry:
    "Check the university's current admission notice for any additional requirements.",
};

export function sanitizeRequirementText(
  text: string | null,
): SanitizedRequirementText {
  if (text === null || text.trim() === "") {
    return { displayable: false, cleaned: "", issue: "empty" };
  }

  if (isNotARule(text)) {
    return { displayable: false, cleaned: "", issue: "not_a_rule" };
  }

  if (ENCODING_ARTIFACT_PATTERN.test(text) || RUN_TOGETHER_PATTERN.test(text)) {
    return { displayable: false, cleaned: "", issue: "garbled" };
  }

  return { displayable: true, cleaned: decodeRequirementEntities(text).trim() };
}

export function requirementFallbackText(field: RequirementField): string {
  return REQUIREMENT_FALLBACK_TEXT[field];
}
