/** My plans in the native app, where a failed read can show the device's read-only copy. */
import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";
import { readPlanEntry } from "@/lib/planModel";
import { plansData } from "@/lib/plansData";
import { PlansSection } from "./PlansSection";

const mockList = jest.fn();
jest.mock("@/lib/plansData", () => ({
  ...jest.requireActual("@/lib/plansData"),
  plansData: { list: (...a: unknown[]) => mockList(...a), update: jest.fn(), remove: jest.fn() },
}));
jest.mock("@/lib/api", () => ({ API: { getToken: async () => null }, request: jest.fn() }));
jest.mock("@/lib/startingPoint", () => ({ readStartingPoint: async () => ({ answered: true, profile: { userType: "graduate", programmeName: "Law" } }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));

const plan = (id: string, state: string) =>
  readPlanEntry({
    id, revision: 1, createdAt: null, updatedAt: "2026-12-21T10:00:00Z",
    plan: {
      schemaVersion: 1, kind: "graduate_programme", title: `Plan ${id}`, state,
      startingContext: { userType: "graduate", capturedAt: null, programme: { jambProgrammeId: null, name: "Economics", schoolId: null, schoolName: null }, currentRole: null, capabilities: [] },
      target: null, toExplore: [],
    },
    targetStatus: { status: "none", currentLabel: null },
  });

it("the saved copy says when it was loaded and cannot be changed", async () => {
  mockList.mockResolvedValue({
    ok: true, readOnly: true, loadedAt: "2026-12-20T08:00:00Z",
    plans: [plan("a", "active"), readPlanEntry({ id: "b", unreadable: true, reason: "damaged" })],
  });
  render(<ThemeProvider><PlansSection /></ThemeProvider>);
  await waitFor(() => expect(screen.getByText(/^Last updated .*2026/)).toBeTruthy());
  fireEvent.press(screen.getByLabelText(/^Plan a\. Active/));
  expect(screen.getByText("Programme: Economics")).toBeTruthy();
  for (const name of [/^Edit/, /^Pause/, /^Close plan/, /^Delete/, /^Use my current/, /^Keep saved/]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  mockList.mockResolvedValue({ ok: true, readOnly: false, loadedAt: "2026-12-22T08:00:00Z", plans: [plan("a", "active")] });
  fireEvent.press(screen.getByRole("button", { name: "Try again: My plans" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Edit Plan a" })).toBeTruthy());
  expect(screen.queryByText(/^Last updated/)).toBeNull();
});

it("ignores other presses while a change is being saved", async () => {
  mockList.mockResolvedValue({ ok: true, readOnly: false, loadedAt: "2026-12-22T08:00:00Z", plans: [plan("a", "active")] });
  (plansData.update as jest.Mock).mockReturnValue(new Promise(() => undefined));
  render(<ThemeProvider><PlansSection /></ThemeProvider>);
  fireEvent.press(await screen.findByLabelText(/^Plan a\. Active/));
  fireEvent.press(screen.getByRole("button", { name: "Pause: Plan a" }));
  fireEvent.press(screen.getByRole("button", { name: "Edit Plan a" }));
  expect(screen.queryByText("Edit plan")).toBeNull();
});

it("every control is at least 44 high and no text is under 12", async () => {
  mockList.mockResolvedValue({ ok: true, readOnly: false, loadedAt: "2026-12-22T08:00:00Z", plans: [plan("a", "active"), plan("c", "closed")] });
  const view = render(<ThemeProvider><PlansSection /></ThemeProvider>);
  fireEvent.press(await screen.findByLabelText(/^Plan a\. Active/));
  fireEvent.press(screen.getByRole("button", { name: "Edit Plan a" }));
  const flat = (style: unknown): Record<string, number> => Object.assign({}, ...[style].flat(9).filter(Boolean));
  const buttons = screen.getAllByRole("button");
  expect(buttons.length).toBeGreaterThan(5);
  for (const b of buttons) {
    const style = flat(b.props.style);
    expect(style.minHeight ?? style.height).toBeGreaterThanOrEqual(44);
  }
  const sizes = [...JSON.stringify(view.toJSON()).matchAll(/"fontSize":(\d+)/g)].map((m) => Number(m[1]));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  await act(() => new Promise((done) => setTimeout(done, 200))); // the dialog's delayed screen-reader focus
});
