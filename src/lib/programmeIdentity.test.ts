const mockSearch = jest.fn();
jest.mock("./careerData", () => ({ careerData: { searchJambProgrammes: (q: string) => mockSearch(q) } }));
import { findJambProgramme, programmeOwnName } from "./programmeIdentity";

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
])("%j is called %s", (programme, name) => expect(programmeOwnName(programme)).toBe(name));

it("takes only the programme of the very same name, whatever comes first or is linked", async () => {
  answers({ Sociology: [row("Sociology and Anthropology", "p1"), row("sociology", "p1")] });
  expect(await findJambProgramme("p1", { name: "Sociology", studentName: "Sociology and Anthropology" })).toMatchObject({ status: "exact", row: { jambName: "sociology" } });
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
