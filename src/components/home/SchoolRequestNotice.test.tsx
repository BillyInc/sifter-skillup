/** Home points to a pending request and never answers it, claims there is none, or shows someone else's. */
import React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
const mockPush = jest.fn();
let mockReturn: () => void = () => undefined;
let mockLeave: () => void = () => undefined;
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (run: () => () => void) => {
    jest.requireActual("react").useEffect(() => {
      mockReturn = () => { mockLeave = run(); };
      mockReturn();
      return () => mockLeave();
    }, [run]);
  },
}));
const mockList = jest.fn();
const mockRespond = jest.fn();
jest.mock("@/lib/provisioningData", () => ({
  studentAccountApi: { listConsentRequests: () => mockList(), respondToConsentRequest: mockRespond },
}));

import { ThemeProvider } from "@/theme";
import { jwt, resetHarness } from "@/lib/testing/staleTabHarness";
import { MY_SCHOOL_HREF, REQUEST_CHECK_FAILED, REQUEST_CHECK_RUNNING, SchoolRequestNotice } from "./SchoolRequestNotice";

const request = (over = {}) => ({ id: "r1", schoolId: "s1", schoolName: "Hill College", scope: "progress", status: "pending", ...over });
const view = (userId = "u1") => <ThemeProvider><SchoolRequestNotice key={userId} userId={userId} /></ThemeProvider>;
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const show = async () => { const shown = render(view()); await flush(); return shown; };
const notice = () => screen.queryByTestId("school-request-notice");

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockReset().mockResolvedValue([]);
  resetHarness(jwt("u1"));
});

it("names the school, says where to answer, and answers nothing itself", async () => {
  mockList.mockResolvedValue([request()]);
  await show();
  expect(screen.getByText("Hill College has sent you a permission request.")).toBeTruthy();
  expect(screen.getByText("You can read it and choose your answer in My School.")).toBeTruthy();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  fireEvent.press(screen.getByRole("button", { name: "Open My School" }));
  expect(mockPush).toHaveBeenCalledWith(MY_SCHOOL_HREF);
  expect(mockRespond).not.toHaveBeenCalled();
});

it("uses words that do not lean to one answer", async () => {
  mockList.mockResolvedValue([request()]);
  await show();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/accept|allow|approve|grant|should|must|need to|please|required|waiting|benefit/i);
});

it("counts several, and copes with a school that has no name", async () => {
  mockList.mockResolvedValue([request(), request({ id: "r2", schoolId: "s2" })]);
  const first = await show();
  expect(screen.getByText("You have 2 school permission requests.")).toBeTruthy();
  expect(screen.getByText("You can read them and choose your answers in My School.")).toBeTruthy();
  first.unmount();
  mockList.mockResolvedValue([request({ schoolName: null })]);
  await show();
  expect(screen.getByText("A school has sent you a permission request.")).toBeTruthy();
});

it("is silent while it checks, when there is none, and when all are answered", async () => {
  mockList.mockReturnValueOnce(new Promise(() => undefined));
  const first = render(view());
  expect(notice()).toBeNull();
  first.unmount();
  await show();
  expect(notice()).toBeNull();
  screen.unmount();
  mockList.mockResolvedValue([request({ status: "accepted" }), request({ id: "r2", status: "declined" }), request({ id: "r3", status: "withdrawn" })]);
  await show();
  expect(notice()).toBeNull();
});

it("goes once answered in My School: gone on leaving, and not back while the new check runs", async () => {
  mockList.mockResolvedValue([request()]);
  await show();
  expect(notice()).toBeTruthy();
  act(() => mockLeave());
  expect(notice()).toBeNull();
  let answer: (list: unknown[]) => void = () => undefined;
  mockList.mockReturnValue(new Promise((r) => { answer = r; }));
  act(() => mockReturn());
  await flush();
  expect(notice()).toBeNull();
  await act(async () => answer([]));
  expect(notice()).toBeNull();
});

it("finds a request that arrived since Home was last open", async () => {
  await show();
  mockList.mockResolvedValue([request()]);
  act(() => { mockLeave(); mockReturn(); });
  await flush();
  expect(notice()).toBeTruthy();
});

it("says when the check failed, and can look again", async () => {
  mockList.mockRejectedValueOnce(new Error("offline"));
  await show();
  expect(screen.getByText(REQUEST_CHECK_FAILED)).toBeTruthy();
  expect(screen.queryByText("Open My School")).toBeNull();
  mockList.mockResolvedValue([request()]);
  fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  await flush();
  expect(screen.getByText("Hill College has sent you a permission request.")).toBeTruthy();
});

it("shows and announces that it is checking again, once, and that it failed again", async () => {
  const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);
  expect(Platform.OS).toBe("ios");
  mockList.mockRejectedValueOnce(new Error("offline"));
  await show();
  let fail: (e: Error) => void = () => undefined;
  mockList.mockReturnValue(new Promise((_, r) => { fail = r; }));
  const button = () => screen.getByRole("button");
  expect(button().props.accessibilityState).toMatchObject({ busy: false });
  fireEvent.press(button());
  const line = screen.getByText(REQUEST_CHECK_RUNNING);
  expect(line.props).toMatchObject({ role: "status", "aria-live": "polite", accessibilityLiveRegion: "polite" });
  expect(screen.queryByText(REQUEST_CHECK_FAILED)).toBeNull();
  expect(screen.getByText("Trying again…")).toBeTruthy();
  expect(button().props.accessibilityState).toMatchObject({ busy: true });
  fireEvent.press(button());
  expect(mockList).toHaveBeenCalledTimes(2);
  await act(async () => fail(new Error("offline")));
  expect(screen.getByText(REQUEST_CHECK_FAILED)).toBeTruthy();
  expect(screen.getByText("Try again")).toBeTruthy();
  expect(announce.mock.calls.map(([text]) => text)).toEqual([REQUEST_CHECK_FAILED, REQUEST_CHECK_RUNNING, REQUEST_CHECK_FAILED]);
  announce.mockRestore();
});

it("a check left running does not look busy on return", async () => {
  mockList.mockRejectedValueOnce(new Error("offline"));
  await show();
  mockList.mockReturnValueOnce(new Promise(() => undefined));
  fireEvent.press(screen.getByRole("button"));
  mockList.mockRejectedValue(new Error("offline"));
  act(() => { mockLeave(); mockReturn(); });
  await flush();
  expect(screen.getByText("Try again")).toBeTruthy();
});

it("a slow older check does not replace a newer one", async () => {
  let old: (list: unknown[]) => void = () => undefined;
  mockList.mockReturnValueOnce(new Promise((r) => { old = r; }));
  await show();
  act(() => { mockLeave(); mockReturn(); });
  await flush();
  await act(async () => old([request()]));
  await flush();
  expect(notice()).toBeNull();
});

it("never shows another learner's request: not after a change of account, nor from another tab's sign-in", async () => {
  mockList.mockResolvedValue([request()]);
  const shown = await show();
  expect(notice()).toBeTruthy();
  resetHarness(jwt("u2"));
  mockList.mockReturnValue(new Promise(() => undefined));
  shown.rerender(view("u2"));
  expect(notice()).toBeNull();
  shown.unmount();

  // The page is still u1's, but the stored sign-in is now u2's.
  mockList.mockResolvedValue([request()]);
  await show();
  expect(screen.queryByText(/Hill College/)).toBeNull();
});
