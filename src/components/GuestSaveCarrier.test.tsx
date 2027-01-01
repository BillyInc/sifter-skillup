import React from "react";
import { act, render } from "@testing-library/react-native";

let mockUser: unknown;
const mockSave = jest.fn();
const mockToast = jest.fn();
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("../lib/savedItems", () => ({ saveItem: (...a: unknown[]) => mockSave(...a) }));
let mockCurrent = true;
jest.mock("../lib/careerCache", () => ({ careerAccount: () => "a", isCurrentAccount: () => mockCurrent }));
jest.mock("./careerIntelligence/Toast", () => ({ showToast: (...a: unknown[]) => mockToast(...a) }));

import { GUEST_SAVE_TTL_MS, forgetGuestSave, guestSaveName, keepGuestSave } from "../lib/guestSave";
import { guestNote, GUEST_SIGN_UP_NOTE } from "../lib/authMessages";
import { clearGuestUserData } from "../lib/localUserState";
import { GuestSaveCarrier } from "./GuestSaveCarrier";

const item = { entityType: "programme" as const, entityId: "p1", label: "Sociology" };
const account = { id: "u1", auth_provider: "email", onboarding_completed: true, account_type: "student", account_type_selected_at: "2026-12-31" };
const show = async (user: unknown, page?: ReturnType<typeof render>) => {
  mockUser = user;
  const next = page ?? render(<GuestSaveCarrier />);
  if (page) page.rerender(<GuestSaveCarrier />);
  await act(async () => undefined);
  return next;
};

beforeEach(() => {
  forgetGuestSave();
  mockToast.mockClear();
  mockSave.mockReset().mockResolvedValue({ status: "real" });
});

it("saves the item once the new account has finished setup, and only once", async () => {
  const page = await show({ id: "g1", auth_provider: "guest", onboarding_completed: true });
  keepGuestSave(item);
  await show({ ...account, onboarding_completed: false }, page);
  expect(mockSave).not.toHaveBeenCalled();
  await show(account, page);
  await show({ ...account, id: "u2" }, page);
  expect(mockSave.mock.calls).toEqual([["programme", "p1", "Sociology"]]);
  expect(mockToast).toHaveBeenCalledWith("Sociology is saved in My World.", "info", 5000);
});

it("says when it was not saved", async () => {
  mockSave.mockResolvedValue({ status: "error" });
  keepGuestSave(item);
  await show(account);
  expect(mockToast).toHaveBeenCalledWith(expect.stringMatching(/was not saved/), "warning", 5000);
});

it("waits for the account type, and says nothing to the next person", async () => {
  keepGuestSave(item);
  const page = await show({ ...account, account_type_selected_at: null });
  await show({ ...account, account_type: "pending" }, page);
  expect(mockSave).not.toHaveBeenCalled();
  mockCurrent = false;
  await show(account, page);
  mockCurrent = true;
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockToast).not.toHaveBeenCalled();
});

it("drops it for an organisation, after half an hour, and when the guest leaves", async () => {
  keepGuestSave(item);
  await show({ ...account, account_type: "institution_admin" });
  keepGuestSave(item, Date.now() - GUEST_SAVE_TTL_MS - 1);
  await show(account);
  keepGuestSave(item);
  await clearGuestUserData("g1");
  await show({ ...account, id: "u3" });
  expect(mockSave).not.toHaveBeenCalled();
});

it("is named on the sign-up and sign-in pages while it waits", () => {
  expect(guestNote("sign-up", guestSaveName())).toBe(GUEST_SIGN_UP_NOTE);
  keepGuestSave(item);
  expect(guestNote("sign-up", guestSaveName())).toMatch(/^Create an account to save Sociology\./);
  expect(guestNote("sign-in", guestSaveName())).toMatch(/^Sign in to save Sociology\./);
});
