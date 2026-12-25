/** What the record says a programme, or one university, asks for. Reads the payload only: a missing rule is said to be missing. */
import type { JambProgrammeRequirements, JambProgrammeSchool, RequirementSourceEvidence } from "./careerData";
import { sanitizeRequirementText, type RequirementField } from "./sanitizeRequirementText";

export function displayRequirement(field: RequirementField, value?: string | null): string {
  const result = sanitizeRequirementText(value ?? null);
  if (result.displayable) return result.cleaned;
  if (result.issue === "not_a_rule") {
    return `The ${field === "utme_subjects" ? "UTME" : "O-Level"} subjects for this programme are not clearly recorded yet. Check the current JAMB brochure or ask the university.`;
  }
  if (field === "utme_subjects") return "No verified subject requirement for the Unified Tertiary Matriculation Examination (UTME) is recorded for this programme yet.";
  if (field === "olevel_requirement") return "No verified O-Level requirement is recorded for this programme yet.";
  return "No verified Direct Entry requirement is recorded for this programme yet.";
}

/**
 * The brochure rows that can be shown as the source of the general subjects.
 *
 * Without a general text, the rows are only the places where the brochure search
 * found the programme's name. They disagree, some are rules of other programmes
 * ("Building" as an option of Technical Education), and nothing in them says
 * which is which. So they are left out, and the page says that no general
 * requirement is recorded. A university's own rules are not among these rows.
 */
export function generalSourceRows(requirements?: JambProgrammeRequirements | null): RequirementSourceEvidence[] {
  // As on the page: text that is not shown, garbled text too, is not recorded.
  const recorded = (text?: string | null) => sanitizeRequirementText(text ?? null).displayable;
  return (requirements?.sourceEvidence ?? []).filter((row) => row.layer !== "direct_entry"
    && (row as { parseStatus?: string }).parseStatus !== "needs_review"
    && recorded(row.layer === "utme" ? requirements?.utmeSubjects : requirements?.olevelRequirement));
}

/** The university's own rule, or null when none is recorded. */
export function ownRequirementText(school: JambProgrammeSchool, field: RequirementField): string | null {
  const direct = field === "utme_subjects"
    ? school.universityUtmeSubjects
    : school.universityOlevelRequirement;
  if (direct) return displayRequirement(field, direct);
  const examType = field === "utme_subjects" ? "utme" : "olevel";
  const structured = (school.universityStructuredSubjectRules ?? [])
    .filter((rule) => rule.examType === examType)
    .map((rule) => rule.text || rule.conditionText || (rule.minimumRequired ? "At least " + rule.minimumRequired + " subject option(s)." : null))
    .filter((text): text is string => Boolean(text));
  if (structured.length) return structured.join(" ");
  const exceptions = (school.universityRequirementExceptions ?? [])
    .filter((row) => {
      if (!row.text) return false;
      if (row.examType === examType) return true;
      if (row.examType !== "general") return false;
      const text = row.text.toUpperCase();
      return examType === "utme"
        ? text.includes("UTME")
        : text.includes("O LEVEL") || text.includes("O'LEVEL") || text.includes("SSCE");
    })
    .map((row) => row.text as string);
  return exceptions.length ? exceptions.join(" ") : null;
}

export function universityRequirementText(school: JambProgrammeSchool, field: RequirementField): string {
  return ownRequirementText(school, field) ?? "No additional university-specific requirement is recorded.";
}
