import { currentRouteItems, currentRouteOpener, currentRouteRows, universityListOpener } from "./currentRoute";
import { exploreNav } from "./exploreNav";

const programme = { id: "p-cs", name: "Computer Science", jambProgrammeId: "j-cs" };
const university = { id: "u-1", name: "University of Lagos" };
const domains = [{ id: "D001", name: "Software" }];
const subgroups = [{ id: "a-1", name: "Web", domainId: "D001" }];
const roles = [{ id: "D001|dev", name: "Developer", domainId: "D001", subgroupId: "a-1" }];

const opened = (path: Record<string, unknown>) => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  const opener = currentRouteOpener(path as never, exploreNav);
  opener?.open(router as never);
  expect(router.replace).not.toHaveBeenCalled(); // Back returns to My World
  return { kind: opener?.kind, href: router.push.mock.calls[0]?.[0] as string | undefined };
};

it("lists only the stored choices, in the order they are made", () => {
  expect(currentRouteRows({ programme, university, domains, subgroups, roles } as never).map((row) => `${row.label}: ${row.value}`)).toEqual([
    "Programme: Computer Science", "University: University of Lagos", "Field: Software", "Specialisation: Web", "Job: Developer",
  ]);
  expect(currentRouteRows({ domains: [...domains, { id: "D002", name: "Data" }] } as never)).toEqual([{ label: "Fields", value: "Software, Data" }]);
  expect(currentRouteRows({} as never)).toEqual([]);
});

it("never lists the word for a kind as a name, and shows the name once it is found", () => {
  const path = { programme, domains: [{ id: "D001", name: "Field" }], subgroups: [{ id: "a-1", name: "Specialisation" }], roles: [{ id: "D001|dev", name: "Job" }, roles[0]] } as never;
  expect(currentRouteRows(path)).toEqual([{ label: "Programme", value: "Computer Science" }, { label: "Job", value: "Developer" }]);
  expect(currentRouteRows(path, (item) => (item.entityId === "D001" ? "Software" : `Bookmarked ${item.entityType}`))).toContainEqual({ label: "Field", value: "Software" });
  expect(currentRouteRows(path, () => "Bookmarked field")).not.toContainEqual(expect.objectContaining({ label: "Field" }));
  expect(currentRouteItems(path)).toHaveLength(4);
});

it("opens the last step with its programme and university", () => {
  const role = opened({ programme, university, domains, subgroups, roles });
  expect(role.kind).toBe("role");
  expect(role.href).toMatch(/^\/\(tabs\)\/explore\/role\/D001%7Cdev\?/);
  for (const part of ["programme_id=p-cs", "jamb_programme_id=j-cs", "school_id=u-1", "area_id=a-1", "domain_id=D001"]) expect(role.href).toContain(part);
  expect(opened({ programme, domains, subgroups })).toMatchObject({ kind: "area", href: expect.stringContaining("/domain/D001/subgroup/a-1?") });
  expect(opened({ programme, domains })).toMatchObject({ kind: "field", href: expect.stringContaining("/domain/D001?") });
  expect(opened({ programme })).toMatchObject({ kind: "programme", href: expect.stringContaining("/programme/p-cs?") });
});

it("opens the newest of several choices", () => {
  expect(opened({ roles: [...roles, { id: "D002|analyst", name: "Analyst", domainId: "D002" }] }).href).toContain("/role/D002%7Canalyst");
});

describe("the universities of the saved programme", () => {
  const list = (path: Record<string, unknown>, userType?: string | null) => {
    const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
    universityListOpener(path as never, userType, exploreNav)?.(router as never);
    expect(router.replace).not.toHaveBeenCalled(); // Back returns to My World
    return router.push.mock.calls[0]?.[0] as string | undefined;
  };
  it.each(["js1", "js2", "js3", "senior_secondary", "ss3_secondary", "jamb", "professional", null, undefined])("open for %s", (type) => {
    const href = list({ programme, roles }, type);
    expect(href).toMatch(/^\/\(tabs\)\/explore\/programme\/p-cs\?/);
    for (const part of ["resume=university_offerings", "jamb_programme_id=j-cs", "focus=guidance", "opened_from=my_world"]) expect(href).toContain(part);
    expect(href).not.toContain("school_id");
  });
  it.each(["student", "graduate"])("do not open for %s, whose page has no such list", (type) => {
    expect(list({ programme }, type)).toBeUndefined();
  });
  it("do not open once a university is chosen, or without a programme that can be opened", () => {
    expect([list({ programme, university }, "jamb"), list({ roles }, "jamb"), list({ programme: { name: "Law" } }, "jamb")]).toEqual([undefined, undefined, undefined]);
    expect(list({ programme: { jamb_programme_id: "j-1", name: "Law" } }, "jamb")).toContain("/programme/j-1?");
  });
});

it("opens nothing when nothing with an id is stored", () => {
  expect(opened({ programme: { name: "Law" }, roles: [{ name: "Judge" }] })).toEqual({ kind: undefined, href: undefined });
});
