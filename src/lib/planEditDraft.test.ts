import { clearNewPlan, clearPlanEdit, keepNewPlan, keepPlanEdit, newPlanFor, planEditFor, type NewPlanDraft, type PlanEditDraft } from "./planEditDraft";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { endExpiredSessionOf } from "./expiredSession";
import { beginSignOut, prepareSignIn } from "./sessionLifecycle";

const draft = { userId: "u1", title: "Typed" } as PlanEditDraft;
const fresh = { userId: "u1", id: "plan-1" } as NewPlanDraft;
beforeEach(() => {
  keepPlanEdit(draft);
  keepNewPlan("a role", fresh);
});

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
  expect(newPlanFor("u1", "a role")).toBeNull();
});

it.each(["email", "guest"])("is dropped when the session expires (%s)", async (auth_provider) => {
  await endExpiredSessionOf({ id: "u1", auth_provider }, async () => undefined);
  expect(planEditFor("u1")).toBeNull();
  expect(newPlanFor("u1", "a role")).toBeNull();
});

it("is never written to storage", async () => {
  await AsyncStorage.clear();
  keepPlanEdit(draft);
  keepNewPlan("a role", fresh);
  await Promise.resolve();
  expect(await AsyncStorage.getAllKeys()).toEqual([]);
});

it("is dropped at sign-in", async () => {
  await prepareSignIn({ id: "u1", auth_provider: "email" });
  expect(planEditFor("u1")).toBeNull();
  expect(newPlanFor("u1", "a role")).toBeNull();
});

it("gives a new plan back to its own place and account only", () => {
  expect(newPlanFor("u1", "a role")).toBe(fresh);
  expect(newPlanFor("u1", "a field")).toBeNull();
  clearPlanEdit(); // an edit ending does not drop it
  expect(newPlanFor("u1", "a role")).toBe(fresh);
  clearNewPlan("a role");
  expect(newPlanFor("u1", "a role")).toBeNull();
  keepNewPlan("a role", fresh);
  expect(newPlanFor("u2", "a role")).toBeNull();
  expect(newPlanFor("u1", "a role")).toBeNull();
});
