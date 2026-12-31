/** The answer to Save is in the row whose button was pressed, and is true while staff guide a student on that student's own page. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import type { CareerLearningResource } from "@/types/career";

const mockSave = jest.fn();
const mockPush = jest.fn();
let mockUser: { id: string; auth_provider: string } = { id: "u1", auth_provider: "email" };
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/careerData", () => ({
  careerData: {
    getSavedItems: async () => ({ status: "real", data: [], meta: {} }),
    saveItem: (...args: unknown[]) => mockSave(...args),
  },
}));

import { guidedSessionOf, openGuidedSessions, setGuidedSession } from "@/lib/guidedSession";
import { takeGuestSave } from "@/lib/guestSave";
import { LearningResourcesBlock } from "./LearningResourcesBlock";

const resources = ["First", "Second", "Third"].map((name) => ({
  url: `https://example.org/${name}`, targetName: `${name} book`, provider: `${name} press`, resourceType: "programme_reading",
  ownershipScope: "programme", accessType: "free", reviewStatus: "approved_guidance_v1",
}) as unknown as CareerLearningResource);
const NOT_SAVED = "Not saved. Saved items belong to your own account, not to the student you are guiding.";
const shows = () => JSON.stringify(screen.toJSON());

let close: () => void;
beforeEach(() => { jest.clearAllMocks(); close = openGuidedSessions(); });
afterEach(() => close());

const pressSecond = async (presentation: "standard" | "compact") => {
  render(<ThemeProvider><LearningResourcesBlock resources={resources} presentation={presentation} /></ThemeProvider>);
  await act(async () => {});
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: /^Save / })[1], { stopPropagation: () => undefined }); });
};
/** Between the second row and the third. */
const expectInSecondRow = (answer: string) => {
  expect(screen.getAllByText(answer)).toHaveLength(1);
  expect(screen.getByText(answer).props.accessibilityLiveRegion).toBe("polite");
  const page = shows();
  expect(page.lastIndexOf("Second book")).toBeGreaterThan(-1);
  expect(page.indexOf(answer)).toBeGreaterThan(page.indexOf("Second book"));
  expect(page.indexOf(answer)).toBeLessThan(page.indexOf("Third book"));
};

it.each(["standard", "compact"] as const)("%s: a student who is guided", async (presentation) => {
  setGuidedSession(guidedSessionOf(true, { guidance_student_id: "stu-1", guidance_target: "authorised_student" }));
  await pressSecond(presentation);
  expectInSecondRow(NOT_SAVED);
  expect(screen.queryByText(/was not opened for them/)).toBeNull();
  expect(mockSave).not.toHaveBeenCalled();
});

it.each(["standard", "compact"] as const)("%s: a person's own save", async (presentation) => {
  mockSave.mockResolvedValue({ status: "real", data: { id: "row-1" }, meta: {} });
  await pressSecond(presentation);
  expectInSecondRow("Saved to My World");
});

it.each(["standard", "compact"] as const)("%s: a save that broke off says so in its row, and can be tried again", async (presentation) => {
  mockSave.mockRejectedValueOnce(new Error("offline"));
  await pressSecond(presentation);
  expectInSecondRow("Could not save this resource yet. Try again.");
  mockSave.mockResolvedValue({ status: "real", data: { id: "row-1" }, meta: {} });
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: /^Save / })[1], { stopPropagation: () => undefined }); });
  expectInSecondRow("Saved to My World");
});

it.each(["standard", "compact"] as const)("%s: two places in one book are two rows, and only the pressed one answers", async (presentation) => {
  const chapters = ["First", "Second", "Third"].map((name) => ({ ...resources[0], targetName: `${name} book`, url: "https://example.org/book", sourceProvenance: { locator: `Chapter ${name}` } })) as unknown as CareerLearningResource[];
  mockSave.mockResolvedValue({ status: "error", data: null, meta: { notice: "The server did not answer." } });
  render(<ThemeProvider><LearningResourcesBlock resources={chapters} presentation={presentation} /></ThemeProvider>);
  await act(async () => {});
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: /^Save / })[1], { stopPropagation: () => undefined }); });
  expectInSecondRow("The server did not answer.");
});

it.each(["standard", "compact"] as const)("%s: a guest is sent to create an account, and nothing is saved on the guest record", async (presentation) => {
  mockUser = { id: "g1", auth_provider: "guest" };
  try {
    await pressSecond(presentation);
    expect(mockSave).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/(auth)/signup");
    expect(takeGuestSave()).toMatchObject({ entityType: "resource", entityId: "https://example.org/Second" });
    expect(screen.queryByText("Saved to My World")).toBeNull();
  } finally {
    mockUser = { id: "u1", auth_provider: "email" };
  }
});
