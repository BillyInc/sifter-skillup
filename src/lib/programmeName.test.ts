import { withoutPageCodes, withPlainProgrammeNames } from "./programmeName";

it("drops the page codes of a course name and nothing else", () => {
  expect(withoutPageCodes("MASS COMMUNICATION — P12, P13, P14")).toBe("MASS COMMUNICATION");
  expect(withoutPageCodes("Law - P3")).toBe("Law");
  for (const name of ["Education - Primary", "P12 Studies", "Science — Physics", "Film — P2P Media"]) expect(withoutPageCodes(name)).toBe(name);
});

it("does so everywhere in an answer, but keeps ids, sources and a learner's own notes", () => {
  const plain = { name: "Law", domains: [{ name: "Justice" }] };
  const answer = { rows: [{ programmeName: "Law — P3", id: "Law — P3", sourceLocator: "Guide — P3", body: "read chapter - P3" }], plain, total: 2, none: null };
  const shown = withPlainProgrammeNames(answer);
  expect(shown).toEqual({ rows: [{ programmeName: "Law", id: "Law — P3", sourceLocator: "Guide — P3", body: "read chapter - P3" }], plain, total: 2, none: null });
  expect(shown.plain).toBe(plain);
  expect(withPlainProgrammeNames(plain)).toBe(plain);
});
