/** The last page of organisation set-up says what was asked for and what is still to be confirmed. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import EducatorOnboarding from "./EducatorOnboarding";

let mockDraft: unknown = null;
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: false } }));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined } }));
jest.mock("@/lib/api", () => ({ request: async (_path: string, options?: { method?: string }) => (options?.method ? null : mockDraft), API: {} }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" }, refreshUser: jest.fn() }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn() }) }));
jest.mock("@/lib/educatorProfile", () => ({ saveEducatorProfile: jest.fn() }));
jest.mock("@/lib/accountType", () => ({ setLocalAccountType: jest.fn() }));
jest.mock("@/lib/adminData", () => ({ adminData: {} }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({ OnboardingBackGuard: () => null }));
jest.mock("@/components/LocalLegalNotice", () => () => null);

const open = async (step: number, organizationType: string) => {
  mockDraft = { mode: "educator", choice: "educator", step, updatedAt: "2026-01-01T00:00:00.000Z", educatorProfile: { organizationType, organizationName: "Testville", role: "owner", accessGranted: true } };
  render(<ThemeProvider><EducatorOnboarding /></ThemeProvider>);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
};

it("says the role was asked for and is confirmed later", async () => {
  await open(4, "tutorial_centre");
  expect(await screen.findByText("Role you asked for")).toBeTruthy();
  expect(screen.getByText("Owner / Operator")).toBeTruthy();
  expect(screen.getByText("We confirm it when we check your proof")).toBeTruthy();
  expect(screen.getByText("Student accounts and guidance sessions")).toBeTruthy();
});

it("names only the classes a school can add while JS accounts are closed", async () => {
  await open(1, "secondary_school");
  expect(await screen.findByText(/^Guide SS1 to SS3 students/)).toBeTruthy();
  expect(screen.queryByText(/JS1/)).toBeNull();
});
