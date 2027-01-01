/** Specialisation page: a shortened answer always has its full text behind "More about this specialisation". */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

let mockDomain: Record<string, unknown> = {};
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
  return { useRouter: () => router, useLocalSearchParams: () => ({ id: "D001", subgroupId: "D001:records" }), usePathname: () => "/explore/domain/D001", useFocusEffect: jest.fn() };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("@/lib/careerData", () => ({
  careerData: new Proxy({}, { get: (_t, name) => async () => (name === "getDomainV2ForStudent" ? { status: "real", data: mockDomain } : { status: "empty", data: null }) }),
}));
jest.mock("@/components/careerIntelligence/SaveButton", () => ({ SaveButton: () => null }));

import SubgroupDetailScreen from "./SubgroupDetailScreen";

const show = (whatPeopleDo: string) => {
  mockDomain = {
    id: "D001", name: "Test Domain", roles: [], tools: [], resources: [], domainItems: [],
    subgroups: [{ id: "D001:records", name: "Records", whatPeopleDo, tools: [], certifications: [], resources: [], contextItems: [], workContext: [] }],
  };
  render(<ThemeProvider><SubgroupDetailScreen /></ThemeProvider>);
};

it("opens the full text of a long answer that has no other details", async () => {
  const long = Array.from({ length: 12 }, (_, i) => `People in this work keep record number ${i + 1} in good order.`).join(" ");
  show(long);
  const more = await screen.findByRole("button", { name: "More about this specialisation" });
  expect(screen.queryByText(long)).toBeNull();
  fireEvent.press(more);
  expect(screen.getByText(long)).toBeTruthy();
});

it("has nothing to open when the answer is already complete", async () => {
  show("People keep records.");
  expect(await screen.findByText("People keep records.")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "More about this specialisation" })).toBeNull();
});
