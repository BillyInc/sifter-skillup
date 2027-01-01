import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { API } from "@/lib/api";
import { InterestQuestions } from "./InterestQuestions";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/lib/api", () => ({ API: { getLearningInterestAnalytics: jest.fn() } }));

const read = API.getLearningInterestAnalytics as jest.Mock;
const row = (entity_type: string, entity_label: string, now: number, additions = 99) => ({ entity_type, entity_id: `${entity_type}-${entity_label}`, entity_label, currently_selected_learners: now, additions });
const rows: Record<string, object[]> = {
  domain: [row("domain", "Medicine", 2), row("domain", "Law", 0)],
  area: [row("area", "Surgery", 7)],
  skill: [row("skill", "Writing", 1)],
  tool: [row("tool", "Excel", 4)],
};
const answer = (agreed: number | null) => read.mockImplementation(({ entity_type }: { entity_type: string }) => Promise.resolve({ top_selections: rows[entity_type] ?? [], opted_in_learners: agreed }));
const open = (props = {}) => render(<ThemeProvider><InterestQuestions schoolId="s1" organizationName="Test School" {...props} /></ThemeProvider>);
beforeEach(() => jest.clearAllMocks());

it("answers two questions with people, most first, and never counts taps", async () => {
  answer(9);
  open();
  expect(await screen.findByText("What do students want to explore?")).toBeTruthy();
  expect(screen.getByText("What do students want to learn?")).toBeTruthy();
  expect(screen.getAllByText(/^\d+ students?$/).map((node) => node.props.children)).toEqual(["7 students", "2 students", "4 students", "1 student"]);
  expect(screen.queryByText("Law")).toBeNull(); // nobody holds it now
  expect(screen.queryByText(/99/)).toBeNull();
  expect(screen.getByText(/^9 students at Test School agreed to share their choices\. Only they are counted/)).toBeTruthy();
  expect(screen.getByText(/does not mean that anything is arranged/)).toBeTruthy();
  expect(screen.getByText(/does not mean that students will enrol or pay/)).toBeTruthy();
  expect(read.mock.calls.every(([query]) => query.scope === "school" && query.school_id === "s1")).toBe(true);
  fireEvent.press(screen.getByRole("button", { name: "Medicine, 2 students. Open the field" }));
  expect(mockPush).toHaveBeenCalledWith("/(admin)/workspace-explore/domain/domain-Medicine");
});

it("says so in one line when nobody has agreed to share", async () => {
  answer(0);
  open();
  expect(await screen.findByText(/^No student at Test School has agreed to share/)).toBeTruthy();
  expect(screen.queryByText("What do students want to explore?")).toBeNull();
});

it("gives staff the platform view, and can try again", async () => {
  read.mockRejectedValue(new Error("Not ready yet."));
  open({ schoolId: undefined, organizationName: undefined });
  expect(await screen.findByText("Not ready yet.")).toBeTruthy();
  answer(null);
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByText(/^Only students who agreed to share/)).toBeTruthy();
  expect(read).toHaveBeenLastCalledWith(expect.objectContaining({ scope: "platform" }));
});
