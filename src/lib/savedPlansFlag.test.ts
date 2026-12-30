/** Saved plans stay off unless the build sets EXPO_PUBLIC_SAVED_PLANS to exactly "true". */
import fs from "fs";
import path from "path";

const read = (file: string) => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

function flagWith(value: string | undefined): boolean {
  const before = process.env.EXPO_PUBLIC_SAVED_PLANS;
  if (value === undefined) delete process.env.EXPO_PUBLIC_SAVED_PLANS;
  else process.env.EXPO_PUBLIC_SAVED_PLANS = value;
  let on = false;
  jest.isolateModules(() => {
    on = (require("./featureFlags") as typeof import("./featureFlags")).featureFlags.savedPlans;
  });
  if (before === undefined) delete process.env.EXPO_PUBLIC_SAVED_PLANS;
  else process.env.EXPO_PUBLIC_SAVED_PLANS = before;
  return on;
}

it.each([undefined, "", "false", "1", "TRUE", "yes", " true"])("is off for %p", (value) => {
  expect(flagWith(value)).toBe(false);
});

it('is on for "true"', () => {
  expect(flagWith("true")).toBe(true);
});

it("reads the variable directly, so the web build can inline it", () => {
  expect(read("lib/featureFlags.ts")).toContain('process.env.EXPO_PUBLIC_SAVED_PLANS === "true"');
});
