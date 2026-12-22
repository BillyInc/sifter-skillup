/** A saved programme keeps one id, which can be a JAMB id: its page must open from that id alone, and save under its real name. */
import React from "react";
import { render, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const JAMB_ID = "jamb-law";
const mockScaffold = jest.fn((_props: any) => null);
const mockCareer: Record<string, jest.Mock> = {
  getProgrammeForStudent: jest.fn(async (id: string) => (id === "prog-1" ? { status: "real", data: { id, name: "Sociology", domains: [] } } : { status: "coming_soon" })),
  getJambProgramme: jest.fn(async (id: string) => (id === JAMB_ID ? { status: "real", data: { jambName: "Law", studentName: "Law" } } : { status: "coming_soon" })),
  getJambProgrammeDomains: jest.fn(async () => ({ status: "real", data: { domains: [] } })),
  getJambProgrammeSchools: jest.fn(async () => ({ status: "real", data: [] })),
  searchJambProgrammes: jest.fn(async () => ({ status: "real", data: [] })),
};
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }), useLocalSearchParams: () => ({}) }));
jest.mock("@/lib/careerData", () => ({ careerData: new Proxy({}, { get: (_t, name) => mockCareer[String(name)] ?? (async () => ({ status: "coming_soon" })) }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn(async () => null) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/components/careerIntelligence", () => ({
  ...jest.requireActual("@/components/careerIntelligence"),
  DetailScaffold: (props: any) => mockScaffold(props),
}));

import ProgrammeDetailRefinedScreen from "./ProgrammeDetailRefinedScreen";

const last = () => mockScaffold.mock.calls.at(-1)![0];
beforeEach(() => mockScaffold.mockClear());

it.each([[JAMB_ID, "Law"], ["prog-1", "Sociology"]])("opens %s and saves it as %s", async (id, name) => {
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId={id} /></ThemeProvider>);
  // No name is offered for saving until the real one is loaded.
  expect(last().save.label).toBeUndefined();
  await waitFor(() => expect(last().state.status).toBe("real"));
  expect(last().save).toEqual({ entityType: "programme", entityId: id, label: name });
});

it("still says so when neither id is known", async () => {
  render(<ThemeProvider><ProgrammeDetailRefinedScreen programmeId="gone" /></ThemeProvider>);
  await waitFor(() => expect(last().state.status).toBe("coming_soon"));
  expect(last().save.label).toBeUndefined();
});
