import React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

const mockCareer: Record<string, jest.Mock> = {
  getDomainClusters: jest.fn(async () => ({ status: "real", data: [{ cluster: "c", domains: [{ id: "D001", name: "Finance and Markets" }] }] })),
  getDomainV2ForStudent: jest.fn(async () => ({ status: "coming_soon" })),
  getJambProgramme: jest.fn(async (id: string) => (id === "4b1c0c6a-0000-4000-8000-000000000001" ? { status: "real", data: { jambName: "Law" } } : { status: "coming_soon" })),
  getProgrammeForStudent: jest.fn(async (id: string) => (id === "4b1c0c6a-0000-4000-8000-000000000002" ? { status: "real", data: { name: "Sociology" } } : { status: "coming_soon" })),
  getSubgroupV2ForStudent: jest.fn(async () => ({ status: "real", data: { subgroups: [{ id: "4b1c0c6a-0000-4000-8000-000000000003", name: "asset management" }] } })),
  getOpportunity: jest.fn(async () => ({ status: "real", data: { title: "Data internship" } })),
};
jest.mock("@/lib/careerData", () => ({ get careerData() { return mockCareer; } }));

import { storedSavedName, useSavedItemNames, type NameableSavedItem } from "./savedItemNames";

const id = (n: number) => `4b1c0c6a-0000-4000-8000-00000000000${n}`;

function Names({ items }: { items: NameableSavedItem[] }) {
  const nameOf = useSavedItemNames(items);
  return <>{items.map((item) => <Text key={item.entityId}>{nameOf(item)}</Text>)}</>;
}

it("never treats an id or field code as a name", () => {
  const item = { entityType: "programme", entityId: id(1) } as const;
  expect(storedSavedName(item)).toBeNull();
  expect(storedSavedName({ ...item, label: "  " })).toBeNull();
  expect(storedSavedName({ ...item, label: id(1) })).toBeNull();
  expect(storedSavedName({ ...item, label: id(9) })).toBeNull();
  expect(storedSavedName({ entityType: "subgroup", entityId: id(3), label: "D001" })).toBeNull();
  expect(storedSavedName({ entityType: "subgroup", entityId: "D078:economics", label: "D078:economics" })).toBeNull();
  expect(storedSavedName({ ...item, label: "Law" })).toBe("Law");
});

it("keeps stored names without asking for them", () => {
  render(<Names items={[{ entityType: "programme", entityId: id(1), label: "My course" }]} />);
  expect(screen.getByText("My course")).toBeTruthy();
  expect(mockCareer.getJambProgramme).not.toHaveBeenCalled();
});

it("shows a neutral name first, then the catalogue name, for rows saved without one", async () => {
  render(<Names items={[
    { entityType: "domain", entityId: "D001" },
    { entityType: "programme", entityId: id(1) },
    { entityType: "programme", entityId: id(2) },
    { entityType: "subgroup", entityId: id(3) },
    { entityType: "role", entityId: "D001|securities trader" },
    { entityType: "opportunity", entityId: id(4) },
    { entityType: "organisation", entityId: id(5) },
  ]} />);
  expect(screen.getByText("Bookmarked domain")).toBeTruthy();
  expect(screen.queryByText("D001")).toBeNull();
  for (const name of ["Finance and Markets", "Law", "Sociology", "Asset Management", "Securities Trader", "Data internship"]) {
    expect(await screen.findByText(name)).toBeTruthy();
  }
  // Employers have no catalogue yet, so the row stays neutral.
  expect(screen.getByText("Bookmarked employer")).toBeTruthy();
});

it("names a curriculum programme after itself, not after the JAMB programme linked to it", async () => {
  mockCareer.getProgrammeForStudent.mockResolvedValueOnce({ status: "real", data: { name: "Law", studentName: "Islamic Law/Sharia Law", studentNames: ["Islamic Law/Sharia Law"] } } as never);
  render(<Names items={[{ entityType: "programme", entityId: id(6) }]} />);
  expect(await screen.findByText("Law")).toBeTruthy();
});
