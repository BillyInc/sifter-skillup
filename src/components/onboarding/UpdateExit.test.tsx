/** The way out on a phone: Android Back and the iOS gesture arrive as `beforeRemove`. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

let mockRemove: ((event: any) => void) | undefined;
const mockNavigation = { addListener: (_n: string, cb: (event: any) => void) => { mockRemove = cb; return () => undefined; }, dispatch: jest.fn() };
jest.mock("@react-navigation/native", () => ({ useNavigation: () => mockNavigation }));
const mockRouter = { canGoBack: () => true, replace: jest.fn(), back: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockClear = jest.fn();
let mockTell: ((draft: any) => void) | undefined;
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: (id: string) => mockClear(id),
  watchOnboardingDraft: (_id: string, cb: (draft: any) => void) => { mockTell = cb; return () => undefined; },
}));

import { KEEP_STARTING_POINT_LABEL, LEAVE_UPDATE_TITLE, UpdateExit } from "./UpdateExit";

const draft = (stream?: string) => act(() => mockTell!({ studentProfile: { userType: "jamb", stream } }));
const remove = (type = "GO_BACK") => {
  const event = { data: { action: { type } }, preventDefault: jest.fn() };
  act(() => mockRemove!(event));
  return event;
};
beforeEach(() => {
  jest.useFakeTimers();
  [mockNavigation.dispatch, mockRouter.back, mockRouter.replace, mockClear].forEach((fn) => fn.mockClear());
  render(<UpdateExit userId="u1" administrator={false} />);
});

afterEach(() => jest.useRealTimers());

it("lets Back through when nothing changed, and drops the draft", () => {
  draft("science");
  expect(remove().preventDefault).not.toHaveBeenCalled();
  expect(mockClear).toHaveBeenCalledWith("u1");
});

it("asks when something changed, and then goes on with that same Back", () => {
  draft();
  draft("science");
  const event = remove();
  expect(event.preventDefault).toHaveBeenCalled();
  expect(mockClear).not.toHaveBeenCalled();
  expect(screen.getByText(LEAVE_UPDATE_TITLE)).toBeTruthy();
  fireEvent.press(screen.getByText("Leave without saving"));
  expect(mockNavigation.dispatch).toHaveBeenCalledWith(event.data.action);
  expect(remove().preventDefault).not.toHaveBeenCalled();
});

it("does not stand in the way of the finished form opening the next page", () => {
  draft();
  draft("science");
  expect(remove("REPLACE").preventDefault).not.toHaveBeenCalled();
  expect(mockClear).not.toHaveBeenCalled();
});

it("Cancel goes back", () => {
  fireEvent.press(screen.getByText(KEEP_STARTING_POINT_LABEL));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});
