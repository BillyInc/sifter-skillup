import type { CareerSearchResult } from "../types/career";
import { exactMatchFirst, exactResultsFirst } from "./exactMatchFirst";

const name = (item: { name: string }) => item.name;
const named = (...names: string[]) => names.map((value, id) => ({ id: String(id), name: value }));

it("puts the exact name first and keeps the received order for the rest", () => {
  const list = named("COMPUTER SCIENCE AND EDUCATION", "COMPUTER SCIENCE/MATHEMATICS", "Computer Science", "Computer Science (Hons)");
  expect(exactMatchFirst(list, " computer  science ", name).map(name)).toEqual([
    "Computer Science", "COMPUTER SCIENCE AND EDUCATION", "COMPUTER SCIENCE/MATHEMATICS", "Computer Science (Hons)",
  ]);
});

it("changes nothing when no name is exactly what was typed", () => {
  const list = named("Law", "Civil Law");
  expect(exactMatchFirst(list, "la", name)).toEqual(list);
  expect(exactMatchFirst(list, "", name)).toEqual(list);
  expect(exactMatchFirst(list, "?!", name)).toEqual(list);
});

it("orders every group of a career search and adds no group", () => {
  const result = {
    domains: named("Civil Law", "Law"), roles: [], programmes: named("Common Law", "Law"),
    opportunities: [{ id: "1", title: "Law clinic" }, { id: "2", title: "LAW" }],
  } as unknown as CareerSearchResult;
  const ordered = exactResultsFirst(result, "law");
  expect(ordered.domains.map(name)).toEqual(["Law", "Civil Law"]);
  expect(ordered.programmes.map(name)).toEqual(["Law", "Common Law"]);
  expect(ordered.opportunities!.map((item) => item.title)).toEqual(["LAW", "Law clinic"]);
  expect(ordered).not.toHaveProperty("skills");
});
