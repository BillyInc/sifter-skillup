import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockReplace = jest.fn();
const mockRouter = { replace: (href: string) => mockReplace(href) };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
let mockUser: Record<string, unknown> = {};
const mockCalls: string[] = [];
const mockRefresh = jest.fn(async () => { mockCalls.push("refresh"); mockUser = { ...mockUser, account_type: "institution_admin" }; });
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: mockRefresh }) }));
const mockOrganization = jest.fn();
jest.mock("@/lib/adminData", () => ({ adminData: { getMyOrganization: () => mockOrganization() } }));
const mockComplete = jest.fn();
jest.mock("@/lib/api", () => ({ API: { completeOnboarding: (...a: unknown[]) => mockComplete(...a) } }));
let mockHeaders: () => Promise<unknown>;
jest.mock("@/lib/onboardingDraft", () => ({ checkedWriteHeaders: () => mockHeaders() }));
jest.mock("@/lib/professionalStack", () => ({ clearProfessional: async (id: string) => { mockCalls.push(`clear ${id}`); } }));
const mockProfile = jest.fn();
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: (id: string) => mockProfile(id) }));

/* eslint-disable import/first */
import { WORKSPACE_RETURN_ERROR, WORKSPACE_RETURN_LABEL, WorkspaceReturnCard } from "./WorkspaceReturnCard";
/* eslint-enable import/first */

const show = async () => {
  render(<ThemeProvider><WorkspaceReturnCard /></ThemeProvider>);
  await act(async () => undefined);
};
const press = async () => { await act(async () => { fireEvent.press(screen.getByText(WORKSPACE_RETURN_LABEL)); }); };

beforeEach(() => {
  mockCalls.length = 0;
  for (const m of [mockReplace, mockRefresh, mockOrganization, mockComplete, mockProfile]) m.mockClear();
  mockUser = { id: "u1", account_type: "student" };
  mockOrganization.mockResolvedValue({ status: "real", data: { id: "s1", name: "Testville School" } });
  mockComplete.mockImplementation(async () => { mockCalls.push("complete"); });
  mockProfile.mockResolvedValue({ organizationType: "university" });
  mockHeaders = async () => ({ Authorization: "Bearer checked" });
});

it.each([["institution_admin"], ["educator"]])("an %s goes straight to the workspace of their organisation", async (account_type) => {
  mockUser = { id: "u1", account_type };
  await show();
  await press();
  expect(mockReplace).toHaveBeenCalledWith("/(admin)/dashboard");
  expect(mockOrganization).not.toHaveBeenCalled();
  expect(mockComplete).not.toHaveBeenCalled();
});

it("an administrator whose setup is not finished has it finished first, or the workspace would send them back", async () => {
  mockUser = { id: "u1", account_type: "institution_admin", onboarding_completed: false };
  await show();
  await press();
  expect(mockCalls).toEqual(["complete", "clear u1", "refresh"]);
  expect(mockReplace).toHaveBeenCalledWith("/(admin)/dashboard");
});

it("an account that was switched to student gets its workspace back first", async () => {
  await show();
  expect(screen.getByText(/still part of Testville School/)).toBeTruthy();
  await press();
  expect(mockComplete).toHaveBeenCalledWith({ account_type: "institution_admin" }, { Authorization: "Bearer checked" });
  expect(mockCalls).toEqual(["complete", "clear u1", "refresh"]);
  expect(mockReplace).toHaveBeenCalledWith("/(admin)/dashboard");
});

it.each([
  ["the server refuses", () => mockComplete.mockRejectedValue(new Error("403"))],
  ["this browser now belongs to someone else", () => { mockHeaders = async () => { throw new Error("session_changed"); }; }],
])("when %s, it stays, says so and can be pressed again", async (_what, arrange) => {
  arrange();
  await show();
  await press();
  expect(screen.getByText(WORKSPACE_RETURN_ERROR)).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
  expect(mockCalls).toEqual([]);
  expect(screen.getByText(WORKSPACE_RETURN_LABEL)).toBeTruthy();
});

it.each([
  ["no organisation", { status: "coming_soon", data: null }],
  ["nothing at all", { status: "real", data: null }],
])("a student with %s sees nothing", async (_what, answer) => {
  mockOrganization.mockResolvedValue(answer);
  await show();
  expect(screen.queryByTestId("workspace-return")).toBeNull();
});
