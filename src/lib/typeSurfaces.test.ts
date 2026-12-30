import { allTypeSurfaceCopy, resolveSurfaceType, typePrompt, type SurfaceUserType } from "./typeSurfaces";
import type { StartingPointProfile } from "../types/onboarding";

const sp = (userType: string, extra: Record<string, unknown> = {}) => ({ userType, ...extra }) as unknown as StartingPointProfile;

describe("resolveSurfaceType", () => {
  it.each(["js1", "js2", "js3", "graduate", "professional"])("%s resolves to itself", (t) => {
    expect(resolveSurfaceType(sp(t))).toBe(t);
  });
  it("reads a legacy JS ssClass but never derives JS from SS values", () => {
    expect(resolveSurfaceType(sp("senior_secondary", { ssClass: "js2" }))).toBe("js2");
    for (const ssClass of ["ss1", "ss2", "ss3"]) expect(resolveSurfaceType(sp("senior_secondary", { ssClass }))).toBeNull();
  });
  it.each(["ss3_secondary", "jamb", "student", "skilled_worker"])("%s, null and undefined keep the existing screens", (t) => {
    expect(resolveSurfaceType(sp(t))).toBeNull();
    expect(resolveSurfaceType(null)).toBeNull();
    expect(resolveSurfaceType(undefined)).toBeNull();
  });
});

describe("typePrompt", () => {
  const types: SurfaceUserType[] = ["js1", "js2", "js3", "graduate", "professional"];
  it("gives every type a distinct prompt on each surface", () => {
    for (const surface of ["opportunities", "build"] as const) {
      const titles = types.map((t) => typePrompt(t, surface).title);
      expect(new Set(titles).size).toBe(types.length);
    }
  });
  it("keeps JS1 pressure-free and without an action that implies a decision", () => {
    expect(typePrompt("js1", "opportunities").body).toMatch(/nothing to apply for or decide now/);
    expect(typePrompt("js1", "build").action).toBeNull();
  });
  it("never sends a JS student to admission or application flows", () => {
    for (const t of ["js1", "js2", "js3"] as const) for (const s of ["opportunities", "build"] as const) {
      const a = typePrompt(t, s).action;
      expect(a === null || a.kind === "explore").toBe(true);
    }
  });
  it("points graduates and professionals at existing destinations only", () => {
    expect(typePrompt("graduate", "opportunities").action?.kind).toBe("explore");
    expect(typePrompt("graduate", "build").action?.kind).toBe("skills_matcher");
    expect(typePrompt("professional", "opportunities").action?.kind).toBe("browse_fields");
    expect(typePrompt("professional", "build").action?.kind).toBe("skills_matcher");
  });
});

describe("language guard", () => {
  const banned = [
    /guarantee/i, /\bwill (get|become|be admitted|be selected|secure|land)\b/i, /ensures?\b/i, /closes?\b/i, /locks? you/i,
    /only way/i, /you must/i, /best (stream|role|fit)/i, /\bperfect\b/i, /determines? your/i, /\bsalary\b/i, /\bemployment\b/i,
    /\bpromotion\b/i, /\bhired?\b/i, /\bpay\b/i, /\bincome\b/i, /\d+\s?%/, /\bcut-?off\b/i, /\beligible for\b/i,
  ];
  it("contains no promise, pressure or invented figure", () => {
    const copy = allTypeSurfaceCopy();
    expect(copy.length).toBeGreaterThan(20);
    for (const text of copy) for (const re of banned) expect(text).not.toMatch(re);
  });
  it("keeps JS copy free of admission and application pressure", () => {
    for (const t of ["js1", "js2", "js3"] as const) for (const s of ["opportunities", "build"] as const) {
      const p = typePrompt(t, s);
      expect(`${p.title} ${p.body} ${p.action?.label ?? ""}`).not.toMatch(/\b(apply now|deadline|admission|apply)\b(?! for or decide)/i);
    }
  });
});
