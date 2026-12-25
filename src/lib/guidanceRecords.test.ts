import { fitsChoices } from "./guidanceRecords";

const programme = { id: "soc", name: "Sociology" };
const one = { id: "one", name: "University one" };
const two = { id: "two", name: "University two" };
const field = { id: "f1", name: "Field" };
const route = (context: object, extra: object = {}) => ({ snapshotId: "v", reportPathContext: { programme, ...context }, ...extra });

it.each([
  ["the same choices", route({ university: one, domains: [field] }), { programme, university: one, domains: [field] }, true],
  ["another university", route({ university: two }), { programme, university: one }, false],
  ["a university against none", route({ university: null }), { programme, university: one }, false],
  ["other fields", route({ domains: [field] }), { programme, domains: [{ id: "f2" }] }, false],
  ["fields it did not record", route({}), { programme, domains: [field], university: one }, true],
  ["another programme", route({ programme: { id: "law", name: "Law" } }), { programme }, false],
  ["choices without a programme", route({ university: one }), {}, true],
  ["the field a Social Sciences route names itself", route({ domains: [{ id: "D078" }] }, { d078SelectionsByRoute: {} }), { programme }, true],
])("compares a saved route with %s", (_name, snapshot, path, fits) => {
  expect(fitsChoices(snapshot, path as never)).toBe(fits);
});
