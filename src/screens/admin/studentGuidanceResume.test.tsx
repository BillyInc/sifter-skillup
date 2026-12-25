/** A student's guidance page shows what is saved and goes back to it. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { ApiError } from "@/lib/errors";
import AdminStudentGuidancePage from "../../../app/(admin)/students/[userId]/guidance";

const mockPush = jest.fn();
const mockPath = jest.fn();
const mockJamb = jest.fn();
jest.mock("expo-router", () => {
  const router = { push: (href: string) => mockPush(href) };
  return { useRouter: () => router, useLocalSearchParams: () => ({ userId: "s1", student_class: "SS2", student_type: "ss2", stream: "science" }) };
});
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: async () => ({ organizationType: "secondary_school", role: "owner" }) }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: async () => ({ students: [] }), getGuidancePath: () => mockPath() } }));
jest.mock("@/lib/careerData", () => ({ careerData: { getJambProgramme: (id: string) => mockJamb(id) } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
jest.mock("@/components/LocalLegalNotice", () => () => null);

const programme = { id: "p1", name: "Sociology" };
const university = { id: "u1", name: "ABU" };
const domains = [{ id: "D078", name: "Social Sciences" }];
const open = async (path: unknown) => {
  mockPath.mockResolvedValueOnce(path === null ? null : { path });
  render(<ThemeProvider><AdminStudentGuidancePage /></ThemeProvider>);
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
};
beforeEach(() => { mockPush.mockReset(); mockPath.mockReset(); mockJamb.mockReset().mockResolvedValue({ status: "real", data: { id: "p1" } }); });

it.each([
  ["a programme", { programme }, "Resume student guidance", /programme\/p1\?.*resume=programme_preview/],
  ["a university", { programme, university }, "Review student guidance", /programme\/p1\?jamb_programme_id=p1&school_id=u1.*resume=university_context/],
  ["fields", { programme, university, domains }, "Review student guidance", /domain-guidance\?.*jamb_programme_id=p1/],
])("returns to %s", async (_, path, label, href) => {
  await open(path);
  expect(screen.getByTestId("saved-guidance")).toHaveTextContent(/Programme: Sociology/);
  fireEvent.press(screen.getByRole("button", { name: label }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(href));
  expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("guidance_student_id=s1"));
  fireEvent.press(screen.getByRole("button", { name: "Choose another programme" }));
  expect(mockPush).toHaveBeenLastCalledWith(expect.stringMatching(/admission\?mode=programme/));
});

it("starts from the programme search when nothing is saved", async () => {
  await open(null);
  expect(screen.queryByTestId("saved-guidance")).toBeNull();
  expect(screen.queryByText("Choose another programme")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Start student guidance" }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/admission\?mode=programme/));
});

it("opens the university when the programme cannot be looked up", async () => {
  mockJamb.mockRejectedValue(new Error("offline"));
  await open({ programme, university, domains });
  fireEvent.press(screen.getByRole("button", { name: "Review student guidance" }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(/programme\/p1\?.*school_id=u1/));
});

it("does not offer Start while the saved guidance is unknown", async () => {
  mockPath.mockRejectedValueOnce(new Error("offline"));
  await open({ programme });
  expect(screen.getByRole("alert")).toHaveTextContent(/could not read this student's saved guidance/);
  expect(screen.queryByText(/(Start|Resume|Review) student guidance/)).toBeNull();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Try again" })); });
  expect(await screen.findByText("Resume student guidance")).toBeTruthy();
});

it.each([
  [new ApiError("This student is outside your organisation's guidance scope.", 403), "This student is outside your organisation's guidance scope."],
  [new ApiError("Request failed (403)", 403), "You do not have access to this student's saved guidance."],
  [new ApiError("Student not found for your guidance scope.", 404), "Student not found for your guidance scope."],
  [new ApiError("Service unavailable", 503), "We could not read this student's saved guidance. Check your connection and try again."],
])("says why the saved guidance cannot be read: %s", async (cause, shown) => {
  mockPath.mockReset().mockRejectedValue(cause);
  render(<ThemeProvider><AdminStudentGuidancePage /></ThemeProvider>);
  await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
  expect(screen.getByRole("alert")).toHaveTextContent(shown);
});

it.each([
  ["a university", { programme, university, domains }, /programme\/p1\?.*school_id=u1/],
  ["no university", { programme, domains }, /programme\/p1\?(?!.*school_id)/],
])("reopens the programme page when the lookup fails, with %s", async (_, path, href) => {
  mockJamb.mockResolvedValue({ status: "coming_soon", data: null });
  await open(path);
  fireEvent.press(screen.getByRole("button", { name: /(Resume|Review) student guidance/ }));
  expect(mockPush).toHaveBeenCalledWith(expect.stringMatching(href));
});
