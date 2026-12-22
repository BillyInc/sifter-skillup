import { clearPlanEdit, keepPlanEdit, planEditFor, type PlanEditDraft } from "./planEditDraft";
import { beginSignOut, prepareSignIn } from "./sessionLifecycle";

const draft = { userId: "u1", title: "Typed" } as PlanEditDraft;
beforeEach(() => keepPlanEdit(draft));

it("gives an edit back to its own account only, and drops it for another", () => {
  expect(planEditFor("u1")).toBe(draft);
  expect(planEditFor("u2")).toBeNull();
  expect(planEditFor("u1")).toBeNull();
});

it("is dropped when cleared", () => {
  clearPlanEdit();
  expect(planEditFor("u1")).toBeNull();
});

it.each([false, true])("is dropped at sign-out (keep local data: %p)", async (preserveLocalUserState) => {
  await beginSignOut({ preserveLocalUserState });
  expect(planEditFor("u1")).toBeNull();
});

it("is dropped at sign-in", async () => {
  await prepareSignIn({ id: "u1", auth_provider: "email" });
  expect(planEditFor("u1")).toBeNull();
});
