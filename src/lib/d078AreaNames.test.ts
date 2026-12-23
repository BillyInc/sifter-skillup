import fs from "fs";
import path from "path";
import { D078_AREA_NAMES } from "./d078AreaNames";

it("names every Social Sciences area as the route data does", () => {
  const data = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/d078MethodAwareUiData.json"), "utf8"));
  const areas = (Object.values(data.nodes_by_id) as Record<string, string>[]).filter((node) => node.kind === "area_of_specialization");
  expect(areas).toHaveLength(7);
  expect(Object.fromEntries(D078_AREA_NAMES)).toEqual(Object.fromEntries(areas.map((area) => [area.area_id, area.label])));
});
