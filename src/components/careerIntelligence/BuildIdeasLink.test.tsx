/** "Things you can build" on a field's page: only when there are ideas for that field. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockOpen = jest.fn();
const mockGetMap = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({}) }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/lib/exploreNav", () => ({ useExploreNav: () => ({ entrepreneurship: (_router: unknown, params: unknown) => mockOpen(params) }) }));
jest.mock("@/lib/api", () => ({ request: jest.fn() }));
jest.mock("@/lib/entrepreneurshipData", () => {
  const actual = jest.requireActual("@/lib/entrepreneurshipData");
  return { entrepreneurshipData: { ...actual.entrepreneurshipData, getOpportunityMap: (p: unknown) => mockGetMap(p) } };
});

import { ThemeProvider } from "@/theme";
import { BuildIdeasLink } from "./BuildIdeasLink";

const idea = (id: string, domainIds: string[]) => ({ id, title: id, domainIds, ventureModes: [], lenses: [] });
const show = async (answer: unknown) => {
  mockGetMap.mockResolvedValue(answer);
  render(<ThemeProvider><BuildIdeasLink domainId="D001" domainName="Stub Field" /></ThemeProvider>);
  await act(async () => undefined);
};

it("counts the field's own ideas and opens them", async () => {
  await show({ status: "real", data: { roles: [idea("a", ["D001"]), idea("b", ["D001", "D002"]), idea("c", ["D002"])] } });
  fireEvent.press(screen.getByRole("button", { name: /2 project, service or business ideas from Stub Field/ }));
  expect(mockOpen).toHaveBeenCalledWith({ domainId: "D001" });
});

it.each([
  ["none for this field", { status: "real", data: { roles: [idea("c", ["D002"])] } }],
  ["nothing published", { status: "coming_soon", data: null }],
  ["a failed read", { status: "error", data: null }],
])("is left out with %s", async (_name, answer) => {
  await show(answer);
  expect(screen.queryByText("Things you can build")).toBeNull();
});
