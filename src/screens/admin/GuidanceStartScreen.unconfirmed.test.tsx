/** Anonymous guidance stays open while a claim waits; a failed read is not a claim. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { GuidanceStartScreen } from "./GuidanceStartScreen";

const mockProfile = jest.fn();
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush, replace: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "a1" } }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockProfile() }));
jest.mock("@/lib/provisioningData", () => ({ provisioningData: { getRoster: () => Promise.reject(new Error("409")) } }));
jest.mock("./AdminShell", () => ({ AdminShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const open = async () => { render(<ThemeProvider><GuidanceStartScreen /></ThemeProvider>); await screen.findByText(/^(Which class is the student in\?|Guide an undergraduate)$/); };
const start = () => fireEvent.press(screen.getByRole("button", { name: "Start" }));
const sent = () => new URLSearchParams(String(mockPush.mock.calls[0]?.[0]).split("?")[1]);
beforeEach(() => { mockPush.mockClear(); mockProfile.mockReset(); });

it("offers every non-JS stage, no student record, and sends no organisation type", async () => {
  mockProfile.mockResolvedValue(null);
  await open();
  for (const stage of ["SS1", "SS2", "SS3", "JAMB", "Undergraduate"]) expect(screen.getByText(stage)).toBeTruthy();
  expect(screen.queryByText(/JS ?[123]/)).toBeNull();
  expect(screen.queryByText("Authorised student")).toBeNull();
  fireEvent.press(screen.getByText("SS2"));
  start();
  expect(mockPush).not.toHaveBeenCalled(); // a secondary student needs a stream
  fireEvent.press(screen.getByText("Science"));
  start();
  expect(sent().get("class_name")).toBe("ss2");
  expect(sent().get("stream")).toBe("science");
  expect(sent().get("guidance_target")).toBe("self");
  expect(sent().has("admin_type")).toBe(false);
});

it("asks no stream of a JAMB or undergraduate student and drops one chosen before", async () => {
  mockProfile.mockResolvedValue(null);
  await open();
  fireEvent.press(screen.getByText("SS2"));
  fireEvent.press(screen.getByText("Science"));
  fireEvent.press(screen.getByText("Undergraduate"));
  expect(screen.queryByText("Stream")).toBeNull();
  expect(screen.queryByText("UTME-only check")).toBeNull();
  start();
  expect(sent().get("class_name")).toBe("undergraduate");
  expect(sent().has("stream")).toBe(false);
  expect(sent().get("journey")).toBe("programme_to_role");
});

it("keeps a confirmed school to its own stages", async () => {
  mockProfile.mockResolvedValue({ organizationType: "secondary_school", role: "owner" });
  await open();
  expect(screen.getByText("SS1")).toBeTruthy();
  expect(screen.queryByText("Undergraduate")).toBeNull();
});

it("does not treat a failed read as a waiting claim", async () => {
  mockProfile.mockRejectedValue(new Error("offline"));
  render(<ThemeProvider><GuidanceStartScreen /></ThemeProvider>);
  expect(await screen.findByText("We could not confirm your organisation")).toBeTruthy();
  expect(screen.queryByText("SS2")).toBeNull();
});
