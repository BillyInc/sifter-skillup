/**
 * Suppresses a `qualification` that the programme's own name contradicts.
 *
 * `programmes.qualification` is a blanket default: 159 of 239 rows are
 * literally "B.Sc / 4 years", including rows whose NAME states a different
 * award in the same record —
 *
 *   "Bachelor of Medicine and Bachelor of Surgery (MBBS/MBChB)" → B.Sc, 4
 *   "Bachelor of Dental Surgery (BDS/BChD)"                     → B.Sc, 4
 *
 * Both are six-year programmes in Nigeria and neither is a B.Sc. This is
 * shown to students choosing what to apply for, so a wrong award is worse
 * than no award.
 *
 * This does NOT correct the data: the real fix is sourced NUC/BMAS values, and
 * guessing them would replace a wrong number with an unsourced one. It only
 * declines to repeat a claim the programme's own name refutes. The duration was
 * filled in by the same default, so it is left out together with the award.
 *
 * The JAMB name of the same programme ("Medicine and Surgery (Human Medicine)")
 * does not spell the award out. Those names are recognised too, and for them no
 * award is shown rather than one the name does not state.
 */

/** Awards that programme names state, and the other ways the column writes them. */
const NAME_DECLARED_AWARDS: { pattern: RegExp; award: string; alsoStored?: string[] }[] = [
  { pattern: /\bMBBS\b|\bMBChB\b|bachelor of medicine/i, award: "MBBS/MBChB" },
  { pattern: /\bBDS\b|\bBChB\b|\bBChD\b|bachelor of dental surgery/i, award: "BDS/BChD" },
  { pattern: /\bDVM\b|doctor of veterinary/i, award: "DVM" },
  { pattern: /\bLL\.?B\b/i, award: "LL.B" },
  { pattern: /doctor of pharmacy|\bPharm\.?D\b/i, award: "Pharm.D", alsoStored: ["doctorpharm"] },
];

/** JAMB names of clinical degrees that are never the default B.Sc. They state no award themselves. */
const NAMED_WITHOUT_AWARD = /\bmedicine and surgery\b|^dentistry\b|^veterinary medicine\b/i;

/** JAMB's own word for "it depends on the university": not an award. */
const NOT_AN_AWARD = /^various$/i;

const letters = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");

/** What the row may say about the award: what the name states, and whether the stored value can stand. */
function readAward(name: string | null | undefined, qualification: string | null | undefined) {
  const raw = (qualification ?? "").trim();
  const stored = NOT_AN_AWARD.test(raw) ? "" : raw;
  const programme = (name ?? "").trim();
  const declared = NAME_DECLARED_AWARDS.find((entry) => entry.pattern.test(programme));
  const key = letters(stored);
  const contradicted = Boolean(key) && (declared
    ? !letters(declared.award).includes(key) && !declared.alsoStored?.includes(key)
    : NAMED_WITHOUT_AWARD.test(programme) && key === "bsc");
  return { stored, declared: declared?.award ?? null, contradicted };
}

/**
 * The award to display: the stored value, the award the name states when the
 * two disagree or nothing is stored, and null when neither can be shown.
 */
export function displayAward(
  name: string | null | undefined,
  qualification: string | null | undefined,
): string | null {
  const { stored, declared, contradicted } = readAward(name, qualification);
  return (contradicted ? null : stored) || declared;
}

/**
 * The "B.Sc · 4 years" line. Empty when the name contradicts the stored award,
 * because the stored duration then comes from the same default.
 */
export function awardLine(
  name: string | null | undefined,
  qualification: string | null | undefined,
  durationYears: number | null | undefined,
): string {
  if (readAward(name, qualification).contradicted) return "";
  return [
    displayAward(name, qualification),
    durationYears ? `${durationYears} years` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");
}
