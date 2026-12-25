/** What My World tells a guest an account gives: only things that exist. */
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockPush = jest.fn();
jest.mock("@/lib/api", () => ({ API: { getToken: async () => null }, request: jest.fn() }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "g1", auth_provider: "guest" } }) }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: () => undefined }));

import MyWorldScreen from "./MyWorldScreen";

it("names saved items and notes, and none of the retired pages", () => {
  render(<ThemeProvider><MyWorldScreen /></ThemeProvider>);
  expect(screen.getByText(/save programmes, universities, fields and roles, and to write private notes/)).toBeTruthy();
  expect(screen.queryByText(/progress|portfolio|guild|feed/i)).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Create account" }));
  expect(mockPush).toHaveBeenCalledWith("/(auth)/signup");
});
