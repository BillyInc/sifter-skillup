/**
 * The page above an area or a role, for Back when there is no page to return to
 * (after a reload). It keeps what this page's own address says: who is guided,
 * the programme and university, and the method choices made before the area.
 */
type Params = Record<string, string | string[] | undefined>;

const KEPT = [
  "programme_id", "jamb_programme_id", "school_id", "user_type", "class_name", "stream", "journey_mode",
  "guidance_target", "guidance_student_id", "guidance_entry", "focus", "resume", "d078_route_stacks", "snapshot_id",
];
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/** The Social Sciences choices without the ones that belong to the page being left. */
function choicesAbove(selection: string | undefined, left: string[]): string | undefined {
  try {
    const chosen = selection ? JSON.parse(selection) : null;
    if (!chosen || typeof chosen !== "object") return undefined;
    return JSON.stringify(Object.fromEntries(Object.entries(chosen).filter(([key]) => !left.includes(key))));
  } catch {
    return undefined;
  }
}

/** `areaId`: the area above a role. Without it, the field above either. */
export function parentPageAddress(base: string, domainId: string, params: Params, areaId?: string): string {
  const values: [string, string | undefined][] = [
    ...KEPT.map((key): [string, string | undefined] => [key, one(params[key])]),
    ["d078_selection", choicesAbove(one(params.d078_selection), areaId ? ["roleId"] : ["areaId", "roleId"])],
  ];
  const query = values.filter(([, value]) => value?.trim()).map(([key, value]) => `${key}=${encodeURIComponent(value!)}`).join("&");
  const path = `${base}/domain/${encodeURIComponent(domainId)}${areaId ? `/subgroup/${encodeURIComponent(areaId)}` : ""}`;
  return query ? `${path}?${query}` : path;
}
