/** Student-facing labels for source taxonomy names. Keep the raw value in the
 * API for staff evidence, but make display names readable in cards and routes.
 */
const DISPLAY_ACRONYMS: Record<string, string> = {
  ai: "AI",
  api: "API",
  gis: "GIS",
  hr: "HR",
  ict: "ICT",
  pr: "PR",
  sql: "SQL",
  spss: "SPSS",
  stem: "STEM",
  ui: "UI",
  ux: "UX",
};

export function formatCareerLabel(value: string | null | undefined): string {
  const raw = String(value ?? "").trim().replace(/[\u005f-]+/g, " ").replace(/\s+/g, " ");
  if (!raw) return "";
  const trailingSchool = /\b(secondary school|primary school|tertiary institution)$/i.exec(raw);
  const base = trailingSchool ? raw.slice(0, trailingSchool.index).trim() : raw;
  const formatted = base
    .split(" ")
    .map((word) => {
      const lower = word.toLowerCase();
      if (["and", "of", "the", "in", "for"].includes(lower)) return lower;
      if (DISPLAY_ACRONYMS[lower]) return DISPLAY_ACRONYMS[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
  return trailingSchool ? `${formatted} (${trailingSchool[1].replace(/\b\w/g, (letter) => letter.toUpperCase())})` : formatted;
}

export type StudentSummaryInput = {
  shortIntro?: string | null;
  short_intro?: string | null;
  whatPeopleDo?: string | null;
  what_people_do?: string | null;
  whatItStudies?: string | null;
  what_it_studies?: string | null;
  description?: string | null;
  fallback: string;
};

/**
 * Entry-card copy is deliberately short and data-derived. It may clarify a
 * technical title, but it never changes the canonical ID or invents a richer
 * explanation when the API has not supplied one.
 */
export function studentSummary(input: StudentSummaryInput, maxLength = 190): string {
  const candidate = [input.shortIntro, input.short_intro, input.whatPeopleDo, input.what_people_do, input.what_it_studies, input.whatItStudies, input.description]
    .map((value) => String(value ?? "").replace(/\s+/g, " ").trim())
    .find(Boolean);
  if (!candidate) return input.fallback;
  if (candidate.length <= maxLength) return candidate;
  const sentence = candidate.slice(0, maxLength).replace(/\s+\S*$/, "").trim();
  return `${sentence || candidate.slice(0, maxLength).trim()}…`;
}

/** Imported role descriptions were cut at 300 characters. Shorter texts were not, so they are left alone. */
const CUT_TEXT_MIN = 280;
/** The end of a sentence, or of the text. */
const SENTENCE_END = /[.!?]["')\]”’]*(?=\s+["'(“‘]?[\p{Lu}\p{N}]|$)/gu;
/** These dots do not end a sentence. */
const ABBREVIATION = /(^|[^\p{L}])(e\.g|i\.e|vs|Dr|Mr|Mrs|Ms|St)$/u;

/** The first sentences of a text, for a short answer whose full text is one press away. */
export function firstSentences(text: string | null | undefined, count = 2): string {
  const copy = text?.replace(/\s+/g, " ").trim() ?? "";
  const ends = [...copy.matchAll(SENTENCE_END)].filter((end) => !ABBREVIATION.test(copy.slice(0, end.index)));
  const last = ends[count - 1];
  return last ? copy.slice(0, last.index + last[0].length) : copy;
}

/** One sentence for a card, without the explanations of terms in brackets. The full text has to be one press away. */
export function inOneSentence(text: string | null | undefined): string {
  return firstSentences(text?.replace(/\s*\([^()]*\)/g, ""), 1);
}

/** For display only: a long text that stops in mid-sentence ends at its last full sentence. */
export function endAtSentence(text: string | null | undefined): string | undefined {
  const copy = text?.trim();
  if (!copy || copy.length < CUT_TEXT_MIN || copy.endsWith("…")) return copy || undefined;
  const last = [...copy.matchAll(SENTENCE_END)].filter((end) => !ABBREVIATION.test(copy.slice(0, end.index))).pop();
  return last ? copy.slice(0, last.index + last[0].length) : `${copy}…`;
}
