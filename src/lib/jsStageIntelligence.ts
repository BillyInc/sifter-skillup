/**
 * JS1-JS3 in Institution Intelligence (school owners only).
 *
 * JS1-JS3 are junior-secondary CLASS stages. Only a write-role seat in a
 * secondary school may see them on the admin side; tutorial centres, JAMB
 * cafes and universities never do, and neither does a read-only seat. The
 * server is the authority (it drops the JS buckets from the stage rollup); this
 * is the matching presentation guard, so a JS row that reaches a screen it
 * should not (a stale cache, an older server) is dropped instead of shown.
 *
 * Counts only. Nothing here reads or returns an individual student.
 */
import type { StudentIntelligenceStage } from "../types/institution";
import { JS_STAGE_VALUES, isJsStage, organizationAllowsJsStages, type JsStage } from "./provisioningStages";

/** Mirrors backend PROVISIONING_WRITE_ROLES (provisioning_routes.py). */
export const JS_WRITE_ROLES: readonly string[] = [
  "owner",
  "institution_admin",
  "admin",
  "educator",
  "provisioning_manager",
];

export interface JsStageViewer {
  organizationType?: string | null;
  role?: string | null;
}

/** True only for a write-role seat in an explicit secondary school. */
export function canSeeJsStageCounts(viewer: JsStageViewer | null | undefined): boolean {
  if (!viewer) return false;
  return organizationAllowsJsStages(viewer.organizationType) && JS_WRITE_ROLES.includes((viewer.role ?? "").trim());
}

/** The rollup rows with JS buckets removed (non-JS rows are untouched). */
export function withoutJsStageRows(rows: readonly StudentIntelligenceStage[]): StudentIntelligenceStage[] {
  return rows.filter((row) => !isJsStage(row.stage));
}

export interface JsStageCount {
  stage: JsStage;
  total: number;
  selfSignedUp: number;
  provisionedByYou: number;
}

/**
 * JS1, JS2 and JS3 in fixed order. A stage with no row is a real zero ONLY
 * because the rollup was returned for this school; callers must not use this
 * when `stageCounts` is absent (an older server cannot assert a zero).
 */
export function jsStageCounts(rows: readonly StudentIntelligenceStage[]): JsStageCount[] {
  return JS_STAGE_VALUES.map((stage) => {
    const row = rows.find((r) => (r.stage ?? "").trim().toLowerCase() === stage);
    return {
      stage,
      total: row?.total ?? 0,
      selfSignedUp: row?.selfSignedUp ?? 0,
      provisionedByYou: row?.provisionedByYou ?? 0,
    };
  });
}
