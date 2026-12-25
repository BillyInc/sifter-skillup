/** Links from a search result carry what the page they open needs. */
import { graduateUniversityRow, toSearchGroups } from "./searchResults";
import type { CareerSearchResult } from "../types/career";

const university = { id: "s 1", name: "Test University (Lagos) & College" };
const NAME = "school_name=Test%20University%20(Lagos)%20%26%20College";

it.each([["student"], ["graduate"], ["professional"], ["jamb"], [undefined]])("a university is opened with its name, for %s", (userType) => {
  const [group] = toSearchGroups({ universities: [university], userType } as unknown as CareerSearchResult);
  const href = group.items[0].href!;
  const query = new URLSearchParams(href.split("?")[1]);
  expect(href).toContain(NAME);
  expect([query.get("mode"), query.get("school_id"), query.get("school_name")]).toEqual(["school", university.id, university.name]);
  expect([query.get("user_type"), query.get("journey")]).toEqual(
    userType === "student" ? ["student", "undergraduate_programmes"] : userType === "graduate" ? ["graduate", null] : [null, null],
  );
});

it("a graduate's link stays in the part of the app it was opened from", () => {
  expect(graduateUniversityRow(university, "/(tabs)/map").href).toBe(`/(tabs)/map/admission?mode=school&school_id=s%201&${NAME}&user_type=graduate`);
});
