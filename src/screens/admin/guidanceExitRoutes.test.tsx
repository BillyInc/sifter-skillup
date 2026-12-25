/** The way back that each start page writes into the guidance address is a page that exists. */
import { existsSync } from "fs";
import { join } from "path";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { GuidanceStartScreen } from "./GuidanceStartScreen";
import { SessionModeScreen } from "./SessionModeScreen";

const mockProfile = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: () => Promise.reject(new Error("409")) } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const entry = () => new URLSearchParams(String(mockPush.mock.calls[0]?.[0]).split("?")[1]).get("guidance_entry");
const expectRealPage = (expected: string) => {
  expect(entry()).toBe(expected);
  expect(existsSync(join(__dirname, "../../../app", `${expected}.tsx`))).toBe(true);
};
beforeEach(() => mockPush.mockClear());

it.each(["secondary_school", "university"])("guidance setup, %s", async (organizationType) => {
  mockProfile.mockResolvedValue({ organizationType, role: "owner" });
  render(<ThemeProvider><GuidanceStartScreen /></ThemeProvider>);
  await screen.findByText("Choose who and what you are guiding");
  if (organizationType === "secondary_school") {
    fireEvent.press(screen.getByText("SS2"));
    fireEvent.press(screen.getByText("Science"));
  }
  fireEvent.press(screen.getByRole("button", { name: "Start anonymous guidance" }));
  expectRealPage("/(admin)/guidance-start");
});

it.each(["tutorial_centre", "jamb_cafe"])("student sessions, %s", async (organizationType) => {
  mockProfile.mockResolvedValue({ organizationType, providerSessionOnly: true, role: "owner" });
  render(<ThemeProvider><SessionModeScreen /></ThemeProvider>);
  fireEvent.press(await screen.findByText("I know the programme, but not the university"));
  expectRealPage("/(admin)/session");
});
