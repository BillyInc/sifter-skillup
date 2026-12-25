import { renderHook, waitFor } from "@testing-library/react-native";
import { listedSchoolId, useListedSchoolIds } from "./listedSchoolId";

const mockCourses = jest.fn();
jest.mock("@/lib/careerData", () => ({ careerData: { getSchoolProgrammes: (id: string) => mockCourses(id) } }));

const schools = [{ schoolId: "main" }, { schoolId: "other" }];
beforeEach(() => { mockCourses.mockReset().mockResolvedValue({ status: "real", data: [{ schoolId: "main" }] }); });

it("keeps an id that is in the list and asks nothing", async () => {
  expect(await listedSchoolId("other", schools)).toBe("other");
  expect(await listedSchoolId("old", [])).toBe("old");
  expect(mockCourses).not.toHaveBeenCalled();
});

it("finds the listed id of another record of the same university", async () => {
  expect(await listedSchoolId("old", schools)).toBe("main");
  expect(mockCourses).toHaveBeenCalledWith("old");
});

it("keeps the id when the university is not known or cannot be asked", async () => {
  mockCourses.mockResolvedValue({ status: "coming_soon", data: null });
  expect(await listedSchoolId("old", schools)).toBe("old");
  mockCourses.mockRejectedValue(new Error("offline"));
  expect(await listedSchoolId("old", schools)).toBe("old");
});

it("gives a list the same answer, and asks once", async () => {
  const { result, rerender } = renderHook(() => useListedSchoolIds(["old", "other"], [...schools]));
  expect(result.current("old")).toBe("old");
  await waitFor(() => expect(result.current("old")).toBe("main"));
  rerender({});
  expect(result.current("other")).toBe("other");
  expect(mockCourses).toHaveBeenCalledTimes(1);
});
