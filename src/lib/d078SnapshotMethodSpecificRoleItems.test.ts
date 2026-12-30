import {
  d078GraphDataForTests,
  INITIAL_D078_SELECTION,
  projectD078Route,
  selectD078Area,
  selectD078Role,
  toggleD078AddedItem,
  toggleD078Method,
} from "@/lib/d078RouteProjection";
import { supportedD078Selection } from "@/lib/d078Snapshot";

describe("D078 snapshot method-specific role items", () => {
  it("keeps a method-routed area enrichment item selectable in a saved route", () => {
    const graph = d078GraphDataForTests();
    let chosen: { methodId: string; areaId: string; itemId: string; familyIds: string[] } | undefined;
    for (const methodId of graph.method_node_ids) {
      const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, methodId);
      for (const route of graph.method_area_routes.filter((entry) => entry.method_id === methodId)) {
        // Area learning items are recorded on the route's `area_item_ids`; items
        // linked to a work focus are offered once that focus is selected.
        const familyIds = projectD078Route(methodSelection).taskFamilyIdsByArea[route.area_id] ?? [];
        const focused = projectD078Route({ ...methodSelection, taskFamilyIdsByArea: { [route.area_id]: familyIds } });
        const itemId = [
          ...(route.area_item_ids ?? []),
          ...(route.task_linked_domain_item_ids ?? []),
          ...(route.available_item_ids ?? []),
          ...(route.domain_downstream_item_ids ?? []),
        ].find((id) => (id.startsWith("area_enrichment_item:") || id.startsWith("area_learning_item:"))
          && (focused.areaItemIdsByArea[route.area_id] ?? []).includes(id));
        if (itemId) {
          chosen = { methodId, areaId: route.area_id, itemId, familyIds };
          break;
        }
      }
      if (chosen) break;
    }
    expect(chosen).toBeTruthy();

    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, chosen!.methodId);
    const areaSelection = selectD078Area(
      { ...methodSelection, taskFamilyIdsByArea: { [chosen!.areaId]: chosen!.familyIds } },
      chosen!.areaId,
    );
    const added = toggleD078AddedItem(areaSelection, chosen!.itemId);
    expect(added.addedItemIds).toContain(chosen!.itemId);
    expect(supportedD078Selection(added).addedItemIds).toContain(chosen!.itemId);
  });

  it("preserves an explicitly selected method-role item only while its supported route remains", () => {
    const graph = d078GraphDataForTests();
    const methodId = "domain-item:d078-interviews";
    const areaId = "D078:sociology-social-anthropology";
    const methodSelection = toggleD078Method(INITIAL_D078_SELECTION, methodId);
    // Roles are revealed only once a work focus with reviewed role-task evidence
    // is selected, so select the focuses this method offers in the area.
    const familyIds = projectD078Route(methodSelection).taskFamilyIdsByArea[areaId] ?? [];
    const focusedSelection = { ...methodSelection, taskFamilyIdsByArea: { [areaId]: familyIds } };
    const routeRole = projectD078Route({ ...focusedSelection, areaId }).visibleRoles
      .find((role) => role.contextualRoleItemIds.length > 0);
    expect(routeRole).toBeTruthy();

    const route = graph.method_area_role_routes.find((entry) =>
      entry.method_id === methodId && entry.area_id === areaId && entry.role_id === routeRole!.roleId,
    );
    expect(route).toBeTruthy();
    // A method-specific role item is shown only when it is also attached to one
    // of the role's reviewed task contexts, so reuse a real contextual item
    // rather than a synthetic id.
    const originalIds = [...route!.method_specific_role_item_ids];
    const itemId = routeRole!.contextualRoleItemIds.find((id) => !originalIds.includes(id));
    expect(itemId).toBeTruthy();
    if (!itemId) return;
    route!.method_specific_role_item_ids.push(itemId);
    try {
      const selection = selectD078Role(selectD078Area(focusedSelection, areaId), routeRole!.roleId);
      const withItem = { ...selection, addedItemIds: [itemId] };
      expect(projectD078Route(withItem).methodSpecificRoleItemIds).toContain(itemId);
      expect(supportedD078Selection(withItem).addedItemIds).toContain(itemId);

      const withoutSupportingMethod = supportedD078Selection({
        ...withItem,
        methodIds: [],
      });
      expect(withoutSupportingMethod.addedItemIds).not.toContain(itemId);
    } finally {
      route!.method_specific_role_item_ids.splice(0, route!.method_specific_role_item_ids.length, ...originalIds);
    }
  });
});
