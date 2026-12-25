const mockSearch = jest.fn();
jest.mock("./careerData", () => ({ careerData: { searchJambProgrammes: (q: string) => mockSearch(q) } }));
import { findJambProgramme, programmeOwnName, sameNameDistinction } from "./programmeIdentity";

const row = (jambName: string, programmeId: string | null = null) => ({ jambProgrammeId: `j-${jambName}`, jambName, programmeId });
const answers = (rows: Record<string, ReturnType<typeof row>[]>) =>
  mockSearch.mockImplementation(async (q: string) => ({ status: "real", data: rows[q] ?? [] }));
const names = (found: Awaited<ReturnType<typeof findJambProgramme>>) => (found.status === "close" ? found.rows.map((r) => r.jambName) : found.status);

beforeEach(() => mockSearch.mockReset());

it.each([
  [{ name: "Law", studentName: "Islamic Law/Sharia Law", studentNames: ["Islamic Law/Sharia Law", "Civil Law"] }, "Law"],
  [{ name: "MARINE ENGINEERING", studentNames: ["Marine Engineering"] }, "Marine Engineering"],
  [{ name: "MASS COMMUNICATION — P12, P13, P14", studentNames: [] }, "MASS COMMUNICATION"],
  [{ name: "Public Health" }, "Public Health"],
  [{ name: "Meteorology", studentNames: ["METEOROLOGY", "Meteorology"] }, "Meteorology"],
  [{ name: "Physics", studentNames: ["PHYSICS"] }, "PHYSICS"],
])("%j is called %s", (programme, name) => expect(programmeOwnName(programme)).toBe(name));

it("takes only the programme of the very same name, whatever comes first or is linked", async () => {
  answers({ Sociology: [row("Sociology and Anthropology", "p1"), row("sociology", "p1")] });
  expect(await findJambProgramme("p1", { name: "Sociology", studentName: "Sociology and Anthropology" })).toMatchObject({ status: "exact", row: { jambName: "sociology" } });
});

it("takes the only programme of the name also when it is recorded for another one", async () => {
  answers({ Geography: [row("Geography", "other")] });
  expect(await findJambProgramme("p1", { name: "Geography" })).toMatchObject({ status: "exact" });
});

it("puts the linked ones before the others, not in alphabetical order", async () => {
  answers({ Law: [row("Civil Law"), row("Sharia Law", "p1")] });
  expect(names(await findJambProgramme("p1", { name: "Law" }))).toEqual(["Sharia Law", "Civil Law"]);
});

describe("JAMB lists one name twice", () => {
  const arts = { ...row("Anthropology", "anthropology"), jambProgrammeId: "arts", jambFaculty: "Arts", degreeType: "B.A" };
  const science = { ...row("ANTHROPOLOGY", "biology"), jambProgrammeId: "science", jambFaculty: "Sciences", degreeType: "B.Sc" };
  const orders = [[arts, science], [science, arts]];
  const ids = (found: Awaited<ReturnType<typeof findJambProgramme>>) => (found.status === "close" ? found.rows.map((r) => r.jambProgrammeId) : found);

  it.each(orders)("takes the one recorded for this page, in either order", async (...rows) => {
    answers({ Anthropology: rows as never });
    expect(await findJambProgramme("anthropology", { name: "Anthropology" })).toMatchObject({ status: "exact", row: { jambProgrammeId: "arts" } });
    expect(await findJambProgramme("biology", { name: "Anthropology" })).toMatchObject({ status: "exact", row: { jambProgrammeId: "science" } });
  });

  it.each([["both", "p1"], ["neither", "other"], ["unknown", null]])("offers the choice, always in one order, when %s are recorded for it", async (_which, link) => {
    for (const rows of orders) {
      answers({ Anthropology: rows.map((r) => ({ ...r, programmeId: link })) as never });
      expect(ids(await findJambProgramme("p1", { name: "Anthropology" }))).toEqual(["arts", "science"]);
    }
  });

  it("offers only the ones recorded for it, and says what tells them apart", async () => {
    answers({ Anthropology: [science, { ...science, programmeId: "p1" }, { ...arts, programmeId: "p1" }] as never });
    expect(ids(await findJambProgramme("p1", { name: "Anthropology" }))).toEqual(["arts", "science"]);
    const rows = orders[0] as never[];
    expect(sameNameDistinction(arts as never, rows)).toBe("JAMB lists this one under Arts, as B.A.");
    expect(sameNameDistinction({ ...arts, degreeType: null } as never, rows)).toBe("JAMB lists this one under Arts.");
    expect(sameNameDistinction({ ...arts, jambFaculty: null, degreeType: " " } as never, rows)).toBeNull();
    expect(sameNameDistinction(arts as never, [arts] as never[])).toBeNull();
  });
});

it("offers several close ones, the linked ones first, and picks none", async () => {
  answers({ Law: [row("Criminology and Security Studies", "p9"), row("Civil Law", "p1"), row("Common Law")] });
  expect(names(await findJambProgramme("p1", { name: "Law", studentName: "Common Law" }))).toEqual(["Civil Law", "Common Law", "Criminology and Security Studies"]);
});

it("offers one inexact programme without taking it, even when it is the linked one", async () => {
  answers({ "Nursing Sciences": [row("Nursing/Nursing Science", "p1")] });
  expect(names(await findJambProgramme("p1", { name: "Nursing Sciences", studentName: "Nursing/Nursing Science" }))).toEqual(["Nursing/Nursing Science"]);
});

it("finds a linked programme whose name does not contain this one's", async () => {
  answers({ "Medicine and Surgery (Human Medicine)": [row("Medicine and Surgery (Human Medicine)", "p1"), row("Other")] });
  const programme = { name: "MBBS/MBChB", studentName: "Medicine and Surgery (Human Medicine)", studentNames: ["Medicine and Surgery (Human Medicine)"] };
  expect(names(await findJambProgramme("p1", programme))).toEqual(["Medicine and Surgery (Human Medicine)"]);
  expect(mockSearch).toHaveBeenCalledTimes(2);
});

it("says there is none only when the search answered", async () => {
  answers({});
  expect(names(await findJambProgramme("p1", { name: "Computer Engineering" }))).toEqual([]);
  mockSearch.mockImplementation(async () => ({ status: "error", data: null }));
  expect(await findJambProgramme("p1", { name: "Computer Engineering" })).toEqual({ status: "unread" });
  mockSearch.mockImplementation(async (q: string) => (q === "MBBS" ? { status: "real", data: [] } : { status: "error", data: null }));
  expect(await findJambProgramme("p1", { name: "MBBS", studentNames: ["Medicine and Surgery"] })).toEqual({ status: "unread" });
});
