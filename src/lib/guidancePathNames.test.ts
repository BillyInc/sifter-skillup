import { guidancePathNames } from "./guidancePathNames";

const mockLookup = jest.fn();
const mockSchools = jest.fn();
const mockCourses = jest.fn();
jest.mock("@/lib/savedItemNames", () => ({ lookupSavedName: (item: unknown) => mockLookup(item) }));
jest.mock("@/lib/careerData", () => ({ careerData: { getJambProgrammeSchools: (id: string) => mockSchools(id), getSchoolProgrammes: (id: string) => mockCourses(id) } }));

const ids = { programmeId: "p-1", jambProgrammeId: "j-1", schoolId: "s-1", domainId: "D078", subgroupId: "sg-1", roleId: "D001::r1" };

beforeEach(() => {
  mockLookup.mockReset().mockImplementation(({ entityId }) => Promise.resolve({ "j-1": "Sociology", D078: "Social Sciences", "sg-1": "Social research", "D001::r1": "Researcher" }[entityId as string] ?? null));
  mockCourses.mockReset().mockResolvedValue({ data: [] });
  mockSchools.mockReset().mockResolvedValue({ data: [{ schoolId: "s-1", schoolName: "Testville University" }] });
});

it("names each step once, in route order", async () => {
  expect(await guidancePathNames(ids)).toBe("Programme: Sociology → University: Testville University → Field: Social Sciences → Specialisation: Social research → Job: Researcher");
});

it("leaves out what it cannot name and never shows an id", async () => {
  mockLookup.mockResolvedValue(null);
  mockSchools.mockRejectedValue(new Error("offline"));
  expect(await guidancePathNames(ids)).toBe("");
  mockSchools.mockResolvedValue({ data: [{ schoolId: "other", schoolName: "Another University" }] });
  expect(await guidancePathNames({ ...ids, domainId: undefined })).toBe("");
});

it("names the university of a choice saved under another of its records", async () => {
  mockCourses.mockResolvedValue({ data: [{ schoolId: "s-1" }] });
  expect(await guidancePathNames({ jambProgrammeId: "j-1", schoolId: "s-old" })).toBe("Programme: Sociology → University: Testville University");
  expect(mockCourses).toHaveBeenCalledWith("s-old");
});
