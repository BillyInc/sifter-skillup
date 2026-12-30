import routeData from "@/data/d078MethodAwareUiData.json";
import "./d078RouteProjection"; // hands the records over
import { placeInResource, resourceTitle } from "./resourceTitle";

const named = (targetName: string) => resourceTitle({ targetName, provider: "Provider" });
type Node = { label?: string; resources?: { targetName?: string; sourceProvenance?: { locator?: string } }[] };
const nodes = Object.values(routeData.nodes_by_id) as Node[];

it.each([
  ["Interviews: OpenStax Introduction to Sociology 3e: Research Methods", "OpenStax Introduction to Sociology 3e: Research Methods"],
  ["Interviews: Probing and prompting — UvA Qualitative Methods 4.5", "Probing and prompting — UvA Qualitative Methods 4.5"],
  ["Gather situated evidence through fieldwork: NOUN CSS 132 lesson video: Ethnography", "NOUN CSS 132 lesson video: Ethnography"],
  ["legal studies: JIL111 Legal Methods I: Introductory Lesson Videos", "JIL111 Legal Methods I: Introductory Lesson Videos"],
])("shows %s by its own title", (name, own) => expect(named(name)).toBe(own));

it("shows any other name as it is", () => {
  expect(named("Python: a first course")).toBe("Python: a first course");
  expect(named("")).toBe("Provider");
});

it("takes the item a Social Sciences link is for off every title, and no more", () => {
  const wrong = nodes.flatMap(({ label, resources }) => (Array.isArray(resources) ? resources : []).filter(({ targetName }) =>
    targetName && label && targetName.toLowerCase().startsWith(`${label.toLowerCase()}: `) && named(targetName) !== targetName.slice(label.length + 2)));
  expect(wrong.map(({ targetName }) => targetName)).toEqual([]);
});

it("keeps the place in the resource and drops the note about its target", () => {
  expect(placeInResource("Chapter 2, pages 10-14. Target: Gather evidence.")).toBe("Chapter 2, pages 10-14.");
  expect(placeInResource("Target: Gather evidence.")).toBeNull();
  expect(placeInResource("Chapter 2")).toBe("Chapter 2");
  expect(placeInResource(undefined)).toBeNull();
  const locators = nodes.flatMap(({ resources }) => (Array.isArray(resources) ? resources : []).map((entry) => entry.sourceProvenance?.locator ?? ""));
  expect(locators.some((text) => text.includes("Target: "))).toBe(true);
  expect(locators.filter((text) => placeInResource(text)?.includes("Target:"))).toEqual([]);
});
