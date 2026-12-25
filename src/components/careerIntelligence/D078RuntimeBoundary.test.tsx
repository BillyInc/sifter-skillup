/** What a D078 page shows while its data downloads, fails and recovers. */
import React from "react";
import { Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

type Settle = { resolve: (runtime: unknown) => void; reject: (error: Error) => void };
let mockLoaded: unknown = null;
const mockRequests: Settle[] = [];
const mockRequest = jest.fn(() => new Promise((resolve, reject) => { mockRequests.push({ resolve, reject }); }));
const mockRetry = jest.fn(() => mockRequest());
jest.mock("@/lib/d078RuntimeAccess", () => ({
  peekD078Runtime: () => mockLoaded,
  loadD078Runtime: () => mockRequest(),
  retryD078Runtime: () => mockRetry(),
}));

import { D078RuntimeBoundary } from "./D078RuntimeBoundary";

const runtime = { d078Node: () => ({ label: "Ready label" }) };
const show = () => render(
  <ThemeProvider>
    <D078RuntimeBoundary>{({ d078Node }) => <Text>{d078Node("x")?.label}</Text>}</D078RuntimeBoundary>
  </ThemeProvider>,
);
const settle = async (run: (request: Settle) => void) => {
  await act(async () => { run(mockRequests[mockRequests.length - 1]); });
};

beforeEach(() => {
  mockLoaded = null;
  mockRequests.length = 0;
  jest.clearAllMocks();
});

it("renders at once, with no loading state, when the data is already there (native)", () => {
  mockLoaded = runtime;
  show();
  expect(screen.getByText("Ready label")).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
});

it("says it is loading, then shows the page", async () => {
  show();
  expect(screen.getByText("Loading the Social Sciences route…")).toBeTruthy();
  await settle((request) => request.resolve(runtime));
  expect(screen.getByText("Ready label")).toBeTruthy();
  expect(screen.queryByText("Loading the Social Sciences route…")).toBeNull();
});

it("explains a failure in plain words and recovers with Try again", async () => {
  show();
  await settle((request) => request.reject(new Error("Loading module /_expo/x.js failed.")));
  expect(screen.getByText(/Check your connection and try again/)).toBeTruthy();
  expect(screen.queryByText(/_expo/)).toBeNull();
  fireEvent.press(screen.getByText("Try again"));
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Loading the Social Sciences route…")).toBeTruthy();
  await settle((request) => request.resolve(runtime));
  expect(screen.getByText("Ready label")).toBeTruthy();
});
