/** Closing the legal layer without pressing "Sign out" must not cost the person their unsent work. */
import React from "react";
import { Modal } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import LegalAcceptanceGate from "../src/components/LegalAcceptanceGate";
import { ThemeProvider } from "../src/theme";

const mockSignOut = jest.fn(async () => undefined);
const mockUser = { id: "ada", auth_provider: "email", settings: {} };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn(), signOut: mockSignOut }) }));

it("Escape or device Back keeps unsent work; the Sign out button is a full sign-out", async () => {
  const view = render(<ThemeProvider><LegalAcceptanceGate /></ThemeProvider>);
  await waitFor(() => expect(view.getByText("Sign out and return to sign in")).toBeTruthy());
  await act(async () => { view.UNSAFE_getAllByType(Modal)[0].props.onRequestClose(); });
  expect(mockSignOut).toHaveBeenLastCalledWith({ preserveLocalUserState: true });
  view.unmount();
  const again = render(<ThemeProvider><LegalAcceptanceGate /></ThemeProvider>);
  await waitFor(() => expect(again.getByText("Sign out and return to sign in")).toBeTruthy());
  await act(async () => { fireEvent.press(again.getByText("Sign out and return to sign in")); });
  expect(mockSignOut).toHaveBeenLastCalledWith(undefined);
});
