/** A student's guidance page says whose it is, only when the server lists that student for this admin. */
import React from "react";
import { act, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import AdminStudentGuidancePage from "../../../app/(admin)/students/[userId]/guidance";

const mockRoster = jest.fn();
jest.mock("expo-router", () => {
  const router = { push: jest.fn() };
  return { useRouter: () => router, useLocalSearchParams: () => ({ userId: "s1", student_class: "SS2", stream: "science" }) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => Promise.resolve({ organizationType: "secondary_school", role: "owner" }) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: () => mockRoster(), getGuidancePath: () => Promise.resolve(null) } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);

const open = async () => {
  render(<ThemeProvider><AdminStudentGuidancePage /></ThemeProvider>);
  await act(async () => { await Promise.resolve(); });
};

it("names the student", async () => {
  mockRoster.mockResolvedValue({ students: [{ userId: "s1", fullName: "Bisi Roster", visible: true }, { userId: "s2", fullName: "Ade Roster", visible: true }] });
  await open();
  expect(await screen.findByText("Bisi Roster")).toBeTruthy();
  expect(screen.queryByText("Ade Roster")).toBeNull();
});

it.each([
  ["does not list this student", () => mockRoster.mockResolvedValue({ students: [{ userId: "s2", fullName: "Ade Roster", visible: true }] })],
  ["cannot be loaded", () => mockRoster.mockRejectedValue(new Error("offline"))],
])("gives no name when the roster %s", async (_, answer) => {
  answer();
  await open();
  expect(screen.getByText("Guidance is scoped to this student")).toBeTruthy();
  expect(screen.queryByText(/Roster/)).toBeNull();
});
