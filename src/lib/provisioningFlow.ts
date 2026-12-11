export type ProvisioningMode = "school" | "jamb";
export type StudentsTab = "add" | "roster";

/** The only values `/admin/students` honours for ?tab and ?mode. */
export const STUDENTS_TABS: readonly StudentsTab[] = ["add", "roster"];
export const STUDENTS_MODES: readonly ProvisioningMode[] = ["school", "jamb"];

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Route-local, allow-listed read of the students route params. Anything else
 * (unknown values, repeated params beyond the first, other keys) is ignored
 * and falls back to the default, so no arbitrary param reaches the screen.
 */
export function parseStudentsRouteParams(params: { tab?: string | string[]; mode?: string | string[] }): {
  tab: StudentsTab;
  mode: ProvisioningMode;
  hasMode: boolean;
} {
  const tab = single(params.tab);
  const mode = single(params.mode);
  const validMode = STUDENTS_MODES.find((m) => m === mode);
  return {
    tab: STUDENTS_TABS.find((t) => t === tab) ?? "add",
    mode: validMode ?? "school",
    hasMode: validMode !== undefined,
  };
}

/** The saved organisation type is authoritative; route hints are only fallback. */
export function provisioningModeFor(
  organizationType: string | null | undefined,
  routeMode: ProvisioningMode,
): ProvisioningMode {
  if (organizationType === "secondary_school") return "school";
  if (organizationType === "tutorial_centre" || organizationType === "jamb_cafe") return "jamb";
  return routeMode;
}

/** One named student is an implicit choice; multiple students require ticks. */
export function selectedProvisioningDraftIds<T extends { id: string; fullName?: string | null }>(
  drafts: T[],
  selected: Record<string, boolean>,
): string[] {
  const hasExplicitSelection = Object.values(selected).some(Boolean);
  const singleNamedDraft = drafts.length === 1 && Boolean(drafts[0].fullName?.trim());
  return drafts
    .filter((draft) => selected[draft.id] || (singleNamedDraft && !hasExplicitSelection))
    .map((draft) => draft.id);
}

export function provisioningDraftsNeedTicks(drafts: unknown[]) {
  return drafts.length > 1;
}
