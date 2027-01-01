import fs from "fs";
import path from "path";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { EXAMPLE_FIELD } from "./VisitorStart";

const mockSignInGuest = jest.fn();
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: () => undefined,
}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ signInEmail: jest.fn(), signInGuest: mockSignInGuest }) }));
jest.mock("@/lib/provisioningData", () => ({ studentAccountApi: {} }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: ({ children }: any) => children }));

import AuthScreen from "@/screens/AuthScreen";
import { RateLimitedError } from "@/lib/rateLimit";

const press = async (name: string) => { await act(async () => { fireEvent.press(screen.getByRole("button", { name })); }); };

beforeEach(() => {
  jest.clearAllMocks();
  mockSignInGuest.mockResolvedValue(undefined);
  render(<ThemeProvider><AuthScreen initialMode="welcome" /></ThemeProvider>);
});

it("opens what was asked for, without an account", async () => {
  fireEvent.changeText(screen.getByLabelText("Search a programme, job or university"), " nursing ");
  await press("Search");
  expect(mockReplace).toHaveBeenLastCalledWith("/(tabs)/explore?q=nursing");
  await press("Use my subjects");
  expect(mockReplace.mock.lastCall[0]).toMatch(/^\/\(tabs\)\/explore\/admission\?.*subject/);
  await press("I’m not sure yet");
  expect(mockReplace).toHaveBeenLastCalledWith("/(tabs)/explore/skills-matcher");
  await press("See more about Social Sciences");
  expect(mockReplace.mock.lastCall[0]).toMatch(/^\/\(tabs\)\/explore\/domain\/D078/);
});

it("still opens it when it has to be tried again", async () => {
  mockSignInGuest.mockRejectedValueOnce(new RateLimitedError(0));
  await press("See more about Social Sciences");
  expect(mockReplace).not.toHaveBeenCalled();
  await press("Try again");
  expect(mockReplace.mock.lastCall[0]).toMatch(/^\/\(tabs\)\/explore\/domain\/D078/);
});

it("leads schools and returning people to their own way in", async () => {
  fireEvent.press(screen.getByRole("link", { name: "I represent a school or institution" }));
  expect(mockReplace).toHaveBeenLastCalledWith("/(auth)/signup");
  expect(mockSignInGuest).not.toHaveBeenCalled();
  await press("Log in");
  expect(screen.getByText("Welcome back")).toBeTruthy();
});

it("shows the example as the approved record has it", () => {
  const nodes = JSON.parse(fs.readFileSync(path.join(__dirname, "../../data/d078MethodAwareUiData.json"), "utf8")).nodes_by_id;
  const field = nodes["domain:D078"];
  expect(field.approval).toBe("approved");
  expect(field.overview.startsWith(EXAMPLE_FIELD.what)).toBe(true);
  expect(field.student_orientation.questions).toContain(EXAMPLE_FIELD.question);
  const jobs = Object.values<any>(nodes).filter((node) => node.kind === "role").map((node) => node.label);
  for (const job of EXAMPLE_FIELD.jobs) expect(jobs).toContain(job.toLocaleLowerCase());
});
