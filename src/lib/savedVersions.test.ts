import { versionsWhenReplacing } from "./savedVersions";

const route = (snapshotId: string, method: string) => ({ snapshotId, stacks: [], d078SelectionsByRoute: { D078: { methodIds: [method] } } });
const notOwn = { isOwn: () => false, keepNext: false };

it("keeps a replaced route once: not again when a version already holds the same choices", () => {
  const stored = { learningPlanSnapshot: route("current", "a") } as never;
  expect(versionsWhenReplacing(stored, route("next", "b"), notOwn)).toMatchObject({ keptEarlier: true, fields: { learningPlanSnapshots: [{ snapshotId: "current", keptAutomatically: true }] } });
  const kept = { learningPlanSnapshot: route("current", "a"), learningPlanSnapshots: [route("saved", "a")] } as never;
  expect(versionsWhenReplacing(kept, route("next", "b"), notOwn)).toEqual({ fields: {}, keptEarlier: false });
});

it("keeps nothing when the stored route has no choices, is being edited, or is unchanged", () => {
  const nothing = { fields: {}, keptEarlier: false };
  expect(versionsWhenReplacing({} as never, route("next", "b"), notOwn)).toEqual(nothing);
  const stored = { learningPlanSnapshot: route("current", "a") } as never;
  expect(versionsWhenReplacing(stored, route("next", "b"), { ...notOwn, isOwn: (id) => id === "current" })).toEqual(nothing);
  expect(versionsWhenReplacing(stored, route("next", "a"), notOwn)).toEqual(nothing);
});
