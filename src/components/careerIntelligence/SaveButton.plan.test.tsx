/** One press keeps the item and puts it in the learning plan; the same press takes both away. */
import React, { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email" } }) }));
jest.mock("./Toast", () => ({ showToast: jest.fn(), clearToast: jest.fn() }));
let mockRows: object[] = [];
const mockSave = jest.fn();
const mockRemove = jest.fn();
jest.mock("../../lib/careerData", () => ({
  careerData: {
    getSavedItems: async () => ({ status: "real", data: mockRows }),
    saveItem: (...a: unknown[]) => mockSave(...a),
    removeSavedItem: (...a: unknown[]) => mockRemove(...a),
  },
}));

import { showToast } from "./Toast";
import { SaveButton } from "./SaveButton";

const ROW = { id: "s1", entityType: "domain", entityId: "D1" };
let inPlan: boolean;
const Field = ({ start = false }: { start?: boolean }) => {
  const [selected, setSelected] = useState(start);
  inPlan = selected;
  return <ThemeProvider><SaveButton entityType="domain" entityId="D1" label="Law" plan={{ selected, set: setSelected }} /></ThemeProvider>;
};
const show = async (start = false) => { render(<Field start={start} />); await act(async () => {}); };
const press = async () => { fireEvent.press(screen.getByRole("button")); await act(async () => {}); };
const word = () => screen.getByRole("button").props.accessibilityLabel;

beforeEach(() => {
  jest.clearAllMocks();
  mockRows = [];
  mockSave.mockResolvedValue({ status: "real", data: ROW });
  mockRemove.mockResolvedValue({ status: "real", data: null });
});

it("keeps both, and Undo takes both away", async () => {
  await show();
  await press();
  expect([word(), inPlan, mockSave.mock.calls.length]).toEqual(["Law, saved", true, 1]);
  const [undo] = (showToast as jest.Mock).mock.calls[0][4];
  await act(async () => { undo.onPress(); });
  expect([word(), inPlan, mockRemove.mock.calls]).toEqual(["Law, save", false, [["s1"]]]);
});

it("something only in the plan, from before, reads as saved and can be taken out", async () => {
  await show(true);
  expect(word()).toBe("Law, saved");
  await press();
  expect([word(), inPlan, mockRemove.mock.calls.length]).toEqual(["Law, save", false, 0]);
});

it("the last of several quick presses counts for both", async () => {
  let answer!: (value: unknown) => void;
  mockSave.mockReturnValue(new Promise((go) => { answer = go; }));
  await show();
  await press();
  await press();
  expect(inPlan).toBe(false);
  await act(async () => { answer({ status: "real", data: ROW }); });
  await act(async () => {});
  expect([word(), inPlan, mockRemove.mock.calls]).toEqual(["Law, save", false, [["s1"]]]);
});
