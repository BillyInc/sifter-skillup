/**
 * JS user types stay out of the SS / admission paths and are labelled as
 * themselves; the feature flag is off by default.
 */
import fs from "fs";
import path from "path";

import { resolveHomeStage, subjectReadiness } from "./homeStage";
import { INTEREST_MESSAGE, JS_DATA_NOTICE } from "../components/onboarding/JuniorSecondarySetupForm";
import { PANEL_COPY, STAGE_CARD_COPY, STAGE_COPY, allBeforeYouChooseCopy } from "./beforeYouChoose";
import { JS_LABEL } from "./juniorSecondary";
import type { StartingPointProfile } from "../types/onboarding";

const sp = (userType: string, extra: Record<string, unknown> = {}) =>
  ({ userType, ...extra }) as unknown as StartingPointProfile;

describe("feature flag", () => {
  it("jsUserTypes is off unless EXPO_PUBLIC_JS_USER_TYPES is exactly 'true'", () => {
    const saved = process.env.EXPO_PUBLIC_JS_USER_TYPES;
    try {
      for (const [value, expected] of [[undefined, false], ["", false], ["1", false], ["TRUE", false], ["true", true]] as const) {
        jest.isolateModules(() => {
          if (value === undefined) delete process.env.EXPO_PUBLIC_JS_USER_TYPES;
          else process.env.EXPO_PUBLIC_JS_USER_TYPES = value;
          expect(require("./featureFlags").featureFlags.jsUserTypes).toBe(expected);
        });
      }
    } finally {
      if (saved === undefined) delete process.env.EXPO_PUBLIC_JS_USER_TYPES;
      else process.env.EXPO_PUBLIC_JS_USER_TYPES = saved;
    }
  });
});

describe("Home and subject gating", () => {
  it.each(["js1", "js2", "js3"])("%s has no SS home stage (Home shows Before You Choose instead)", (t) => {
    expect(resolveHomeStage(sp(t))).toBeNull();
  });
  it.each(["js1", "js2", "js3"])("%s is never asked for subjects", (t) => {
    expect(subjectReadiness(sp(t)).status).toBe("not_applicable");
  });
  it("SS and graduate users are unchanged", () => {
    expect(resolveHomeStage(sp("senior_secondary", { ssClass: "ss1" }))).toEqual({ key: "early_secondary", label: "SS1" });
    expect(resolveHomeStage(sp("ss3_secondary"))).toEqual({ key: "admission", label: "SS3" });
    expect(resolveHomeStage(sp("graduate"))).toBeNull();
    expect(subjectReadiness(sp("senior_secondary", { ssClass: "ss1" })).status).not.toBe("not_applicable");
  });
});

describe("labels", () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, "..", "screens", f), "utf8");
  it.each(["CareerHomeScreen.tsx", "CareerProfileScreen.tsx", "ProfileScreen.tsx"])(
    "%s labels js1, js2 and js3 and never as senior secondary",
    (file) => {
      const src = read(file);
      const map = src.slice(src.indexOf("const USER_TYPE_LABEL"), src.indexOf("};", src.indexOf("const USER_TYPE_LABEL")));
      for (const t of ["js1", "js2", "js3"]) {
        const line = map.split("\n").find((l) => l.trim().startsWith(`${t}:`));
        expect(line).toBeTruthy();
        expect(line).toMatch(/JS[123]|[Jj]unior/);
        expect(line).not.toMatch(/[Ss]enior/);
      }
    },
  );
  it("JS_LABEL names each stage", () => {
    expect(JS_LABEL).toEqual({ js1: "JS1 student", js2: "JS2 student", js3: "JS3 student" });
  });
});

describe("language guard for the new JS copy", () => {
  const banned = [
    /guarantee/i, /\bwill (get|become|be admitted|secure)\b/i, /ensures?\b/i, /closes?\b/i, /locks? you/i,
    /only way/i, /you must (choose|pick)/i, /best stream/i, /\bperfect\b/i, /determines? your (career|future)/i,
    /\bsalary\b/i, /\bemployment\b/i, /\bpromotion\b/i,
  ];
  const stages = ["js1", "js2", "js3"] as const;
  const rendered = [
    ...stages.flatMap((s) => [`${STAGE_COPY[s].label} Student`, STAGE_CARD_COPY[s], STAGE_COPY[s].outlook, STAGE_COPY[s].headline, STAGE_COPY[s].body]),
    JS_DATA_NOTICE,
    ...Object.values(INTEREST_MESSAGE),
  ];
  it.each(rendered)("%s makes no promise", (text) => {
    for (const p of banned) expect(p.test(text)).toBe(false);
  });
  it("the card wording follows the brief: JS2 compares, JS3 checks school-confirmed streams and verified requirements", () => {
    expect(STAGE_CARD_COPY.js1).toMatch(/without pressure/);
    expect(STAGE_CARD_COPY.js2).toMatch(/^Compare/);
    expect(STAGE_CARD_COPY.js3).toMatch(/school-confirmed streams and verified programme requirements/);
  });
  it("the Before You Choose language guard covers the card wording and the stage bodies the form renders", () => {
    const all = allBeforeYouChooseCopy();
    for (const s of stages) {
      expect(all).toContain(STAGE_CARD_COPY[s]);
      expect(all).toContain(STAGE_COPY[s].body);
    }
  });
  it("the JS notice says interests stay on the device and claims no admission or eligibility outcome", () => {
    expect(JS_DATA_NOTICE).toMatch(/interests stay on this device only/);
    expect(JS_DATA_NOTICE).toMatch(/class \(JS1 to JS3\) and school name are saved to your account, and your school can see them\. Until they are saved, they stay on this device only/);
    expect(JS_DATA_NOTICE).not.toMatch(/school code/i);
    expect(JS_DATA_NOTICE).toMatch(/not in the list, it may be added as a new school/);
    expect(JS_DATA_NOTICE).toMatch(/do not send them to your school or save them to your account/);
    expect(JS_DATA_NOTICE).toMatch(/Nothing you type here decides if you can get into a school or course/);
  });
  it("the JS notice says when interests are deleted, and that Continue later keeps them", () => {
    expect(JS_DATA_NOTICE).toMatch(/If you sign out, your interests are deleted\./);
    expect(JS_DATA_NOTICE).toMatch(/Continue later, they stay on this device until you come back or someone else signs in\./);
    expect(JS_DATA_NOTICE).toMatch(/deleted the next time Sifter opens online on this device\./);
    // Text is cleared when Sifter next opens, not at the moment a session ends.
    for (const text of [JS_DATA_NOTICE, PANEL_COPY.questionsPrivacy]) expect(text).not.toMatch(/(when|or) your session ends/);
  });
});
