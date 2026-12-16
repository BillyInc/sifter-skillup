/**
 * Student stage options for admin provisioning, per organisation type.
 *
 * JS1-JS3 are junior-secondary CLASS stages, not examination contexts. Only a
 * secondary school may see or use them; tutorial centres and JAMB cafes keep
 * O-level and UTME, and universities create no student accounts here. This is
 * a presentation guard: the server enforces the same rule on /drafts, /generate
 * and /roster (backend/routes/provisioning_routes.py), and rejects anything
 * the UI would never send.
 *
 * The organisation type comes from the saved educator profile, never from a
 * route parameter. An absent or unknown type gets no JS option.
 */
import type { ProvisioningStudentType } from "../types/institution";

export const JS_STAGE_VALUES = ["js1", "js2", "js3"] as const satisfies readonly ProvisioningStudentType[];
export type JsStage = (typeof JS_STAGE_VALUES)[number];

export interface StageOption {
  value: ProvisioningStudentType;
  label: string;
}

const JS_OPTIONS: StageOption[] = [
  { value: "js1", label: "JS1" },
  { value: "js2", label: "JS2" },
  { value: "js3", label: "JS3" },
];
const SS_OPTIONS: StageOption[] = [
  { value: "ss1", label: "SS1" },
  { value: "ss2", label: "SS2" },
  { value: "ss3", label: "SS3" },
];
// O-level is the existing "ss3" starting point; UTME is the existing "jamb" one.
const PROVIDER_OPTIONS: StageOption[] = [
  { value: "ss3", label: "O-level" },
  { value: "jamb", label: "UTME (JAMB)" },
];

export function isJsStage(value: string | null | undefined): value is JsStage {
  return JS_STAGE_VALUES.includes((value ?? "").trim().toLowerCase() as JsStage);
}

// Stage digit, then either a 2-digit range ("1-3", "7-9") or a section suffix:
// letters ("A", "Gold", "A2") or a 4+ digit year/session ("2024", "2025/2026").
// A bare extra digit ("JS 12") is neither, so it is not a JS label.
const JS_LABEL_RE =
  /^(?:jss|js|juniorsec(?:ondary)?(?:school)?|basic)(\d)(?:(?:to)?(\d)|(?:\p{L}+\d*)?|\d{4,})$/u;

/**
 * A free-text class label that names a JS stage. Mirrors the server's
 * normaliser: NFKC, case-folded, punctuation/spaces dropped, optional trailing
 * section letters/words. "JS1", "js 2", "JSS-3", "JSS1A", "JS 1A", "JS_1",
 * "J.S.1", "JSS 1 Gold", "Junior Secondary 1", "Basic 7" to "Basic 9", the
 * ranges "JS 1-3" / "Basic 7-9", and fullwidth digits.
 */
export function isJsClassLabel(value: string | null | undefined): boolean {
  const compact = (value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{Nd}]/gu, "");
  const match = JS_LABEL_RE.exec(compact);
  if (!match) return false;
  const prefix = compact.startsWith("basic");
  const [, n, n2] = match;
  if (n2) return prefix ? n === "7" && n2 === "9" : n === "1" && n2 === "3";
  return prefix ? ["7", "8", "9"].includes(n) : ["1", "2", "3"].includes(n);
}

/** True only for a secondary school. Everything else, including unknown, is false. */
export function organizationAllowsJsStages(organizationType: string | null | undefined): boolean {
  return organizationType === "secondary_school";
}

/**
 * The stages the add-students picker offers. A secondary school gets JS1-JS3
 * then SS1-SS3. `mode` is only the fallback when the organisation type is not
 * yet known, and never unlocks a JS option.
 */
export function provisioningStageOptions(
  organizationType: string | null | undefined,
  mode: "school" | "jamb",
): StageOption[] {
  if (organizationType === "secondary_school") return [...JS_OPTIONS, ...SS_OPTIONS];
  if (organizationType === "tutorial_centre" || organizationType === "jamb_cafe") return PROVIDER_OPTIONS;
  return mode === "jamb" ? PROVIDER_OPTIONS : SS_OPTIONS;
}

export function isStageAllowedForOrg(
  organizationType: string | null | undefined,
  stage: string | null | undefined,
): boolean {
  if (!stage) return false;
  return provisioningStageOptions(organizationType, "school").some((o) => o.value === stage);
}

/** A saved/restored stage the organisation may not hold falls back to `fallback`. */
export function stageAllowedOrFallback<T extends ProvisioningStudentType | null | undefined>(
  organizationType: string | null | undefined,
  stage: T,
  fallback: ProvisioningStudentType | null,
): ProvisioningStudentType | null {
  if (!stage) return fallback;
  if (isJsStage(stage) && !organizationAllowsJsStages(organizationType)) return fallback;
  return stage;
}

/** Streams belong to the SS stages; JS students carry none. */
export function stageNeedsStream(stage: string | null | undefined): boolean {
  return Boolean(stage) && !isJsStage(stage);
}

/** The class label stored for a stage: the stage itself, e.g. "JS2" or "SS3". */
export function classLabelForStage(stage: string): string {
  return stage.toUpperCase();
}

/** Roster rows a non-secondary organisation must never show (defence in depth). */
export function rosterRowsForOrganization<T extends { studentClass?: string | null; studentType?: string | null }>(
  rows: readonly T[],
  organizationType: string | null | undefined,
): T[] {
  if (organizationAllowsJsStages(organizationType)) return [...rows];
  return rows.filter((row) => !isJsStage(row.studentType) && !isJsClassLabel(row.studentClass));
}

/** Guidance (subjects, programmes, report) has no JS contract yet. */
export function canGuideStage(student: { studentClass?: string | null; studentType?: string | null }): boolean {
  return !isJsStage(student.studentType) && !isJsClassLabel(student.studentClass);
}

/**
 * A draft restored from the server or device storage may carry a JS stage from
 * another organisation (a different account on a shared device, or a changed
 * organisation). It is reset rather than shown or submitted.
 */
export function sanitizeDraftForOrg<
  T extends { studentType?: ProvisioningStudentType | null; studentClass?: string | null },
>(draft: T, organizationType: string | null | undefined, fallback: ProvisioningStudentType | null): T {
  if (organizationAllowsJsStages(organizationType)) return draft;
  const holdsJs = isJsStage(draft.studentType) || isJsClassLabel(draft.studentClass);
  if (!holdsJs) return draft;
  return { ...draft, studentType: fallback, studentClass: undefined };
}
