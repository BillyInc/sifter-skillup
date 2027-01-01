import {
  d078AreaLabel,
  d078CombinationLabel,
  d078Node,
  d078ApplicableLayerItems,
  projectD078Route,
  selectableD078ItemIds,
  type D078Selection,
} from "@/lib/d078RouteProjection";
import { DEFAULT_D078_STACK_ID, INITIAL_D078_SELECTION, nextD078RouteId, normalizeD078RouteStacks, serializeD078RouteStacks, type D078RouteStack, type D078RouteStackState } from "@/lib/d078RouteStacks";
import { isD078RouteKey, isD078Snapshot, isSplitD078Snapshot, NO_PROGRAMME } from "@/lib/d078SnapshotShape";
import { savedRouteTitle } from "@/lib/sociologyReader";

export { d078ProgrammeIdFromSnapshot, isD078Snapshot, selectSavedSnapshot, type D078Snapshot } from "@/lib/d078SnapshotShape";

/** Keep saved selections usable only while their route still supports them. */
export function supportedD078Selection(value: unknown): D078Selection {
  const raw = value && typeof value === "object" ? value as Partial<D078Selection> : {};
  const componentMethodIds = raw.componentMethodIds && typeof raw.componentMethodIds === "object"
    ? Object.fromEntries(Object.entries(raw.componentMethodIds).map(([key, ids]) => [
      key,
      Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [],
    ]))
    : {};
  const base: D078Selection = {
    methodIds: Array.isArray(raw.methodIds) ? raw.methodIds.filter((id): id is string => typeof id === "string") : [],
    combinationIds: Array.isArray(raw.combinationIds) ? raw.combinationIds.filter((id): id is string => typeof id === "string") : [],
    componentMethodIds,
    areaId: typeof raw.areaId === "string" ? raw.areaId : undefined,
    roleId: typeof raw.roleId === "string" ? raw.roleId : undefined,
    addedItemIds: Array.isArray(raw.addedItemIds) ? raw.addedItemIds.filter((id): id is string => typeof id === "string") : [],
    taskFamilyIdsByArea: raw.taskFamilyIdsByArea && typeof raw.taskFamilyIdsByArea === "object"
      ? Object.fromEntries(Object.entries(raw.taskFamilyIdsByArea).flatMap(([areaId, ids]) => [
        [areaId, Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : []],
      ]))
      : {},
  };
  const projection = projectD078Route(base);
  const areaId = projection.visibleAreas.some((area) => area.areaId === base.areaId) ? base.areaId : undefined;
  const roleId = areaId && projection.visibleRoles.some((role) => role.roleId === base.roleId && role.areaId === areaId)
    ? base.roleId
    : undefined;
  const requestedPlanArea = typeof raw.planAreaId === "string" ? raw.planAreaId : undefined;
  const planAreaId = requestedPlanArea && projection.visibleAreas.some((area) => area.areaId === requestedPlanArea)
    ? requestedPlanArea
    : undefined;
  const requestedPlanRole = typeof raw.planRoleId === "string" ? raw.planRoleId : undefined;
  const planRoleId = planAreaId && requestedPlanRole && projection.visibleRoles.some((role) => role.roleId === requestedPlanRole && role.areaId === planAreaId)
    ? requestedPlanRole
    : undefined;
  const supportedItems = new Set<string>();
  (areaId ? projection.domainItemIdsByArea[areaId] ?? [] : projection.domainItemIds).forEach((id) => supportedItems.add(id));
  (areaId ? projection.toolIdsByArea[areaId] ?? [] : projection.toolIds).forEach((id) => supportedItems.add(id));
  const visibleAreaIds = areaId ? [areaId] : projection.visibleAreas.map((area) => area.areaId);
  for (const visibleAreaId of visibleAreaIds) {
    projection.areaItemIdsByArea[visibleAreaId]?.forEach((id) => supportedItems.add(id));
  }
  if (roleId) {
    projection.roleItemIds.forEach((id) => supportedItems.add(id));
    projection.methodSpecificRoleItemIds.forEach((id) => supportedItems.add(id));
  }
  if (base.areaId && !areaId) supportedItems.clear();
  // Everything the area or role page offers for this route, such as a role's tools.
  else selectableD078ItemIds(projection, areaId, { ...base, areaId, roleId }).forEach((id) => supportedItems.add(id));
  if (!base.areaId || areaId) {
    d078ApplicableLayerItems(2, base).forEach((id) => supportedItems.add(id));
    d078ApplicableLayerItems(3, base).forEach((id) => supportedItems.add(id));
  }
  const taskFamilyIdsByArea = Object.fromEntries(Object.entries(base.taskFamilyIdsByArea ?? {}).flatMap(([familyAreaId, familyIds]) => {
    const eligible = new Set(projection.taskFamilyIdsByArea[familyAreaId] ?? []);
    const selected = familyIds.filter((id) => eligible.has(id));
    return selected.length ? [[familyAreaId, selected]] : [];
  }));
  const { taskFamilyIdsByArea: _unsanitizedFamilies, ...baseWithoutFamilies } = base;
  return {
    ...baseWithoutFamilies,
    methodIds: projection.methods.filter((method) => method.selected).map((method) => method.id),
    combinationIds: projection.combinations.filter((combination) => combination.selected).map((combination) => combination.id),
    componentMethodIds: Object.fromEntries(projection.combinations
      .filter((combination) => combination.selected && combination.selectedComponentMethodIds.length)
      .map((combination) => [combination.id, combination.selectedComponentMethodIds])),
    areaId,
    roleId,
    addedItemIds: [...new Set(base.addedItemIds)].filter((id) => supportedItems.has(id)),
    ...(raw.domainInPlan === true ? { domainInPlan: true } : {}),
    ...(planAreaId ? { planAreaId } : {}),
    ...(planRoleId ? { planRoleId } : {}),
    // Emit the key only when a family is actually selected, so selections and
    // saved snapshots that never used task families stay byte-identical across
    // a save/reopen round trip (no spurious "changed" detection).
    ...(Object.keys(taskFamilyIdsByArea).length ? { taskFamilyIdsByArea } : {}),
  };
}

export function d078SelectionFromSnapshot(snapshot: unknown, programmeId?: string, stackId?: string): Record<string, unknown> | null {
  if (!isD078Snapshot(snapshot)) return null;
  const joined = joinedRouteStacks(snapshot, programmeId);
  if (joined) {
    const route = joined.stacks.find((stack) => stack.id === (stackId ?? joined.activeStackId));
    return route ? { ...route.selection } : null;
  }
  const selections = snapshot.d078SelectionsByRoute as Record<string, unknown>;
  const baseKey = `${programmeId || NO_PROGRAMME}::D078`;
  const selectedStackId = stackId ?? (typeof snapshot.d078ActiveStackId === "string" ? snapshot.d078ActiveStackId : undefined);
  const exactKey = selectedStackId && selectedStackId !== DEFAULT_D078_STACK_ID ? `${baseKey}::${selectedStackId}` : baseKey;
  const matches = Object.entries(selections).filter(([key, value]) => isD078RouteKey(key) && value && typeof value === "object");
  const selected = selections[exactKey] ?? (matches.length === 1 ? matches[0][1] : undefined);
  return selected && typeof selected === "object" ? supportedD078Selection(selected) : null;
}

/** The routes saved under one programme, or under none. */
function savedRoutes(selections: Record<string, unknown>, programmeId: string, ids: unknown): D078RouteStack[] {
  const baseKey = `${programmeId}::D078`;
  const explicitIds = Array.isArray(ids)
    ? (ids as unknown[]).filter((id): id is string => typeof id === "string" && Boolean(id.trim()))
    : [];
  const rows = explicitIds.flatMap((id) => {
    const key = id === DEFAULT_D078_STACK_ID ? baseKey : `${baseKey}::${id}`;
    const selection = selections[key];
    return selection && typeof selection === "object" ? [{ id, selection: supportedD078Selection(selection) }] : [];
  });
  if (!rows.length) {
    const legacy = selections[baseKey];
    if (legacy && typeof legacy === "object") rows.push({ id: DEFAULT_D078_STACK_ID, selection: supportedD078Selection(legacy) });
    for (const [key, selection] of Object.entries(selections)) {
      const prefix = `${baseKey}::`;
      if (key.startsWith(prefix) && selection && typeof selection === "object") {
        const id = key.slice(prefix.length);
        if (id && id !== DEFAULT_D078_STACK_ID && !rows.some((row) => row.id === id)) rows.push({ id, selection: supportedD078Selection(selection) });
      }
    }
  }
  return rows;
}

/** Everything in `less` is also in `more`. */
function includes(more: unknown, less: unknown): boolean {
  if (Array.isArray(less)) return less.every((entry) => Array.isArray(more) && more.includes(entry));
  if (less && typeof less === "object") return Object.entries(less).every(([key, value]) => includes((more as Record<string, unknown> | undefined)?.[key], value));
  return less === undefined || less === more;
}

/**
 * A split version read as one list (see isSplitD078Snapshot). Reading only: it is
 * stored that way by the learner's next save. The list without a programme is the
 * newer one, so its route takes the place of one it holds every choice of. Any
 * other route is added beside the programme's own.
 */
function joinedRouteStacks(snapshot: Record<string, unknown>, programmeId?: string): D078RouteStackState | null {
  if (!programmeId || programmeId === NO_PROGRAMME || !isSplitD078Snapshot(snapshot)) return null;
  const selections = snapshot.d078SelectionsByRoute as Record<string, unknown>;
  const stacks = savedRoutes(selections, programmeId, undefined);
  if (!stacks.length) return null;
  const replaced = new Set<string>();
  let activeId: string | undefined;
  for (const route of savedRoutes(selections, NO_PROGRAMME, snapshot.d078RouteStackIds)) {
    const older = stacks.filter((stack) => !replaced.has(stack.id) && includes(route.selection, stack.selection));
    const same = older.find((stack) => stack.id === route.id) ?? older[0];
    const id = same?.id ?? (stacks.some((stack) => stack.id === route.id) ? nextD078RouteId({ stacks, activeStackId: "" }) : route.id);
    if (same) same.selection = route.selection;
    // A route with nothing chosen adds nothing.
    else if (!includes(INITIAL_D078_SELECTION, route.selection)) stacks.push({ id, selection: route.selection });
    replaced.add(id);
    if (route.id === snapshot.d078ActiveStackId) activeId = id;
  }
  return normalizeD078RouteStacks(stacks, stacks[0].selection, activeId);
}

export function d078RouteStacksFromSnapshot(snapshot: unknown, programmeId?: string): D078RouteStackState | null {
  if (!isD078Snapshot(snapshot)) return null;
  const joined = joinedRouteStacks(snapshot, programmeId);
  if (joined) return joined;
  const rows = savedRoutes(snapshot.d078SelectionsByRoute as Record<string, unknown>, programmeId || NO_PROGRAMME, snapshot.d078RouteStackIds);
  if (!rows.length) return null;
  const activeId = typeof snapshot.d078ActiveStackId === "string" ? snapshot.d078ActiveStackId : undefined;
  return normalizeD078RouteStacks(rows, rows[0].selection, activeId);
}

/** Build a student Explore URL that resumes the selected D078 archive route. */
export function d078SavedRouteHref(snapshot: unknown, options: {
  snapshotProgrammeId?: string;
  programmeId?: string;
  jambProgrammeId?: string;
  schoolId?: string;
  snapshotId?: string;
} = {}): string | null {
  const routeStacks = d078RouteStacksFromSnapshot(snapshot, options.snapshotProgrammeId ?? options.programmeId ?? options.jambProgrammeId);
  if (!routeStacks) return null;
  const activeStack = routeStacks.stacks.find((stack) => stack.id === routeStacks.activeStackId);
  if (!activeStack) return null;
  const selection = supportedD078Selection(activeStack.selection);
  const roleNode = selection.roleId ? d078Node(selection.roleId) : undefined;
  const roleSlug = roleNode?.kind === "role" && selection.roleId
    ? selection.roleId.split(":").at(-1)
    : undefined;
  // D078 roles are area-owned. A stale/invalid role without a supported area
  // must not reopen as a direct role route.
  const roleKey = selection.areaId && roleSlug ? `D078|${roleSlug}` : undefined;
  const base = "/(tabs)/explore";
  const destination = roleKey
    ? `${base}/role/${encodeURIComponent(roleKey)}`
    : selection.areaId
      ? `${base}/domain/D078/subgroup/${encodeURIComponent(selection.areaId)}`
      : `${base}/domain/D078`;
  // The page saves under the programme in its address, so it gets the one this version was saved under.
  const savedUnder = options.snapshotProgrammeId === NO_PROGRAMME ? undefined : options.snapshotProgrammeId;
  const query: Array<[string, string | undefined]> = [
    ["programme_id", savedUnder ?? options.programmeId],
    ["jamb_programme_id", options.jambProgrammeId],
    ["school_id", options.schoolId],
    ["user_type", "student"],
    ["journey_mode", "undergraduate_career"],
    ["focus", "guidance"],
    ["snapshot_id", options.snapshotId],
    ["domain_id", "D078"],
    ["area_id", selection.areaId],
    ["d078_selection", JSON.stringify(selection)],
    ["d078_route_stacks", serializeD078RouteStacks(routeStacks)],
    ["d078_role_id", roleKey ? selection.roleId : undefined],
    ["d078_from_field", !roleKey && selection.areaId ? "1" : undefined],
    ["d078_from_area", roleKey ? "1" : undefined],
  ];
  const encoded = query.filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].length > 0)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join("&");
  return `${destination}?${encoded}`;
}

export function d078ShareInputFromSnapshot(snapshot: unknown, programmeId?: string) {
  const selection = d078SelectionFromSnapshot(snapshot, programmeId) as D078Selection | null;
  if (!selection) return null;
  const methods = selection.methodIds.map((id) => d078Node(id)?.label ?? id);
  const combinations = selection.combinationIds.map((id) => d078CombinationLabel(id) ?? id);
  const components = Object.values(selection.componentMethodIds).flat().map((id) => d078Node(id)?.label ?? id);
  const choices = [...methods, ...combinations, ...components];
  const area = d078AreaLabel(selection.areaId);
  const roleLabel = selection.roleId ? d078Node(selection.roleId)?.label ?? selection.roleId : undefined;
  const role = roleLabel?.replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
  const stopPoint = role ? `Stop point: ${role}` : area ? `Stop point: ${area}` : "Stop point: Field only";
  const added = selection.addedItemIds.map((id) => d078Node(id)?.label ?? id);
  return {
    routeLabel: savedRouteTitle(snapshot, "Social Sciences & Behavioural Research"),
    focusNames: [...choices, ...added].slice(0, 3),
    routeDetails: [
      choices.length ? `Methods and designs: ${choices.join(", ")}` : "No method or design selected yet",
      area ? `Specialisation: ${area}` : "",
      role ? `Job: ${role}` : "",
      added.length ? `Items added: ${added.join(", ")}` : "",
      stopPoint,
    ],
  };
}

export function d078ShareInputForAllRoutesFromSnapshot(snapshot: unknown, programmeId?: string) {
  const routeStacks = d078RouteStacksFromSnapshot(snapshot, programmeId);
  if (!routeStacks) return null;
  const routes = routeStacks.stacks.map((stack, index) => {
    const selection = stack.selection;
    const choices = [
      ...selection.methodIds.map((id) => d078Node(id)?.label ?? id),
      ...selection.combinationIds.map((id) => d078CombinationLabel(id) ?? id),
      ...Object.values(selection.componentMethodIds).flat().map((id) => d078Node(id)?.label ?? id),
    ];
    const area = d078AreaLabel(selection.areaId);
    const roleName = selection.roleId ? d078Node(selection.roleId)?.label ?? selection.roleId : "";
    const role = roleName.replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
    const stopPoint = role ? `Stop point: ${role}` : area ? `Stop point: ${area}` : "Stop point: Field only";
    const added = selection.addedItemIds.map((id) => d078Node(id)?.label ?? id);
    const details = [
      choices.length ? `Methods and designs: ${choices.join(", ")}` : "No method or design selected yet",
      area ? `Specialisation: ${area}` : "",
      role ? `Job: ${role}` : "",
      added.length ? `Items added: ${added.join(", ")}` : "",
      stopPoint,
    ].filter(Boolean);
    return { number: index + 1, choices, added, details };
  });
  return {
    routeLabel: `${savedRouteTitle(snapshot, "Social Sciences & Behavioural Research")}${routes.length > 1 ? ` · ${routes.length} separate routes` : ""}`,
    focusNames: routes.flatMap((route) => [...route.choices, ...route.added]).slice(0, 3),
    routeDetails: routes.length === 1
      ? routes[0].details
      : routes.flatMap((route) => route.details.map((detail, index) => index === 0 ? `Route ${route.number} — ${detail}` : `Route ${route.number}: ${detail}`)),
  };
}
