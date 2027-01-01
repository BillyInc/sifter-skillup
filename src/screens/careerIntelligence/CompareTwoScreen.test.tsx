import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { compareHref } from "@/lib/compareTwo";
import type { SavedItem } from "@/types/career";

const mockRead = jest.fn();
const mockPush = jest.fn();
let mockSaved: any[] = [];
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), usePathname: () => "/explore/compare", useSegments: () => [] }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("@/lib/savedItems", () => ({ askSavedItems: async () => undefined, useSavedItems: () => ({ status: "real", data: mockSaved }) }));
jest.mock("@/lib/savedItemNames", () => ({ useSavedItemNames: () => (item: any) => item.label }));
jest.mock("@/lib/careerData", () => ({ careerData: { getDomainV2ForStudent: (id: string) => mockRead(id), getRoleV2ForStudent: (id: string) => mockRead(id) } }));

import CompareTwoScreen from "./CompareTwoScreen";

const real = (data: unknown) => ({ status: "real", data });
const field = (id: string, name: string, description: string | undefined, jobs: string[]) => real({
  id, name, description, subgroups: [], roles: jobs.map((job) => ({ key: `${id}|${job}`, name: job, description: `${job} at work in this field every day.` })),
});
const show = async (kind: "domain" | "role", ids: string[]) => {
  render(<ThemeProvider><CompareTwoScreen kind={kind} ids={ids} /></ThemeProvider>);
  await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
};
const order = (...texts: (string | RegExp)[]) => {
  const all = screen.getAllByText(/./).map((node) => String(node.props.children));
  const at = texts.map((text) => all.findIndex((line) => typeof text === "string" ? line === text : text.test(line)));
  expect(at).not.toContain(-1);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

beforeEach(() => { jest.clearAllMocks(); mockSaved = []; });

it("says the difference first, then what is shared, then the same facts side by side", async () => {
  mockRead.mockImplementation(async (id) => id === "D1"
    ? field("D1", "Nursing", "Nurses look after people who are ill, at home or in a hospital.", ["nurse", "health researcher"])
    : field("D2", "Medicine", undefined, ["doctor", "health researcher"]));
  await show("domain", ["D1", "D2"]);
  order("The main difference", /^Nurses look after/, /^Jobs only here: Doctor$/, "What they share", /^Jobs in both: Health researcher$/i, "Side by side");
  // Neither has a specialisation on record, so that is not a row.
  expect(screen.queryByText("Specialisations")).toBeNull();
});

it("compares jobs, and does not claim something in common that is not recorded", async () => {
  mockRead.mockImplementation(async (id) => real({ key: id, name: id === "D1|nurse" ? "nurse" : "baker", appearsIn: [{ domainId: "D1", domainName: id }], workProfile: { activities: [id === "D1|nurse" ? "Check patients." : "Bake bread."] } }));
  await show("role", ["D1|nurse", "D9|baker"]);
  expect(screen.getByText("Nothing in common is recorded.")).toBeTruthy();
  expect(screen.getByText("• Bake bread.")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: /^Open Baker/i }));
  expect(mockPush.mock.lastCall[0]).toContain("/role/D9%7Cbaker");
});

it("can swap the second for another saved one", async () => {
  mockRead.mockImplementation(async (id) => field(id, `Field ${id}`, `About ${id} and the work that people do in it.`, []));
  mockSaved = [{ id: "s3", entityType: "domain", entityId: "D3", label: "Law", createdAt: "3" }, { id: "s4", entityType: "role", entityId: "D1|x", label: "A job", createdAt: "4" }];
  await show("domain", ["D1", "D2"]);
  expect(screen.queryByText("A job")).toBeNull();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Law" })); });
  expect(mockRead).toHaveBeenCalledWith("D3");
});

it("offers a comparison only with two of a kind, newest first", () => {
  const item = (entityType: string, entityId: string, createdAt: string) => ({ id: entityId, entityType, entityId, createdAt }) as SavedItem;
  expect(compareHref([item("role", "a", "1"), item("domain", "b", "2")], "role")).toBeUndefined();
  expect(compareHref([item("school", "a", "1"), item("school", "b", "2")], "school")).toBeUndefined();
  expect(compareHref([item("role", "D1|a", "1"), item("role", "D1|b", "3"), item("role", "D1|c", "2")], "role")).toBe("/(tabs)/explore/compare?kind=role&ids=D1%257Cb,D1%257Cc");
  expect(compareHref([item("programme", "p1", "1"), item("programme", "p2", "2")], "programme")).toBe("/(tabs)/explore/compare?ids=p2,p1");
});
