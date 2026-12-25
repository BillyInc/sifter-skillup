/**
 * With saved plans on, no notice may say or imply that the device, or removing
 * the stack, covers the copy inside a plan. With them off nothing changes.
 */
import { featureFlags } from "./featureFlags";
import { STACK_DEVICE_NOTE, STACK_PLAN_COPY_NOTE, STACK_REPLACE_NOTICE, stackReplaceNotice, stackStorage, withPlanCopyNote, type StoredProfessional } from "./professionalStack";
import { professionalDataNotice } from "../components/onboarding/ProfessionalSetupForm";

jest.mock("./featureFlags", () => ({ featureFlags: { savedPlans: true } }));
const flags = featureFlags as { savedPlans: boolean };
const stored = (sync?: StoredProfessional["sync"]): StoredProfessional => ({ stack: { role: "Accountant", items: [] }, ...(sync ? { sync } : {}) });

const notices = () => [
  ...([undefined, "account", "failed"] as const).flatMap((sync) => [stackStorage("u1", stored(sync)).note!, stackReplaceNotice("u1", stored(sync))!]),
  ...(["checking", "account", "device"] as const).map(professionalDataNotice),
];

it("every notice about where the stack is, or its removal, says that plans keep a copy", () => {
  flags.savedPlans = true;
  expect(notices()).toHaveLength(9);
  for (const notice of notices()) expect(notice).toContain(STACK_PLAN_COPY_NOTE);
  expect(STACK_PLAN_COPY_NOTE).toBe("Saved plans are separate: each one keeps the details you saved in it, in your account, until you delete that plan.");
});

it("says nothing about plans while they are off", () => {
  flags.savedPlans = false;
  for (const notice of notices()) expect(notice).not.toMatch(/plan/i);
  expect(withPlanCopyNote(STACK_DEVICE_NOTE)).toBe(STACK_DEVICE_NOTE);
  expect(stackReplaceNotice("u1", stored())).toBe(STACK_REPLACE_NOTICE);
});
