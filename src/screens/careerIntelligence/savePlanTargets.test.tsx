/** Each detail page gives "Save as a plan" its own target, and only once the page has loaded. */
import React from "react";
import { act, render } from "@testing-library/react-native";

let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => mockParams }));
const mockScaffold = jest.fn();
jest.mock("@/components/careerIntelligence", () => ({ DetailScaffold: (props: unknown) => { mockScaffold(props); return null; } }));
jest.mock("@/components/careerIntelligence/ProgrammeCurriculumCarryForward", () => ({}));
jest.mock("@/components/careerIntelligence/D078RuntimeBoundary", () => ({ D078RuntimeBoundary: () => null }));
const mockAnswer = jest.fn();
jest.mock("@/lib/careerData", () => ({
  careerData: { getDomainV2ForStudent: () => mockAnswer(), getSubgroupV2ForStudent: () => mockAnswer(), getRoleV2ForStudent: () => mockAnswer() },
}));

import { ThemeProvider } from "@/theme";
import { DomainDetailScreen } from "./DomainDetailScreen";
import { RoleDetailScreen } from "./RoleDetailScreen";
import SubgroupDetailScreen from "./SubgroupDetailScreen";

const AREA = "11111111-1111-4111-8111-111111111111";
const domain = (id: string, areaId: string) => ({ id, name: "example field", subgroups: [{ id: areaId, name: "example area" }], roles: [] });
const role = (key: string, domainId: string) => ({ key, name: "example role", subgroupId: AREA, appearsIn: [{ domainId, domainName: "x", roleKey: key }] });

async function targets(Screen: React.ComponentType, params: Record<string, string>, data: unknown) {
  mockParams = params;
  mockScaffold.mockClear();
  mockAnswer.mockResolvedValue(data ? { status: "real", data } : { status: "error", data: null });
  render(<ThemeProvider><Screen /></ThemeProvider>);
  expect(mockScaffold.mock.calls[0][0].planTarget).toBeUndefined();
  await act(async () => undefined);
  return mockScaffold.mock.calls.at(-1)![0].planTarget;
}

it.each([
  ["field", DomainDetailScreen, { id: "D001" }, domain("D001", AREA), { kind: "domain", id: "D001" }],
  ["area", SubgroupDetailScreen, { id: "D001", subgroupId: AREA }, domain("D001", AREA), { kind: "subgroup", id: AREA, domainId: "D001" }],
  ["D078 area", SubgroupDetailScreen, { id: "D078", subgroupId: "D078:a" }, domain("D078", "D078:a"), { kind: "subgroup", id: "D078:a", domainId: "D078" }],
  ["role", RoleDetailScreen, { id: "D001|example role" }, role("D001|example role", "D001"), { kind: "role", id: "D001|example role", areaId: null }],
  ["D078 role", RoleDetailScreen, { id: "D078|example role", area_id: "D078:a" }, role("D078|example role", "D078"), { kind: "role", id: "D078|example role", areaId: "D078:a" }],
] as const)("%s page", async (_name, Screen, params, data, expected) => {
  expect(await targets(Screen as React.ComponentType, params as never, data)).toMatchObject(expected);
  expect(await targets(Screen as React.ComponentType, params as never, null)).toBeUndefined();
});

/** Save sends this name, so the saved list does not show an id. */
it.each([
  ["field", DomainDetailScreen, { id: "D001" }, { entityType: "domain", entityId: "D001", label: "example field" }],
  ["area", SubgroupDetailScreen, { id: "D001", subgroupId: AREA }, { entityType: "subgroup", entityId: AREA, label: "Example Area" }],
] as const)("%s page: Save carries the name", async (_name, Screen, params, expected) => {
  await targets(Screen as React.ComponentType, params as never, domain("D001", AREA));
  expect(mockScaffold.mock.calls.at(-1)![0].save).toMatchObject(expected);
});
