/** On the website a slow start can be tried again, and that opens the address first asked for. */
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { ThemeProvider } from "@/theme";
import { AccountLoading, SLOW_ACCOUNT_MS } from "./AccountLoading";

const os = Platform.OS;
const realWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const at = (href: string) => {
  const { origin, pathname, search } = new URL(href);
  return { origin, pathname, search };
};
let location: ReturnType<typeof at> & { replace: jest.Mock; reload: jest.Mock };

const open = (href: string) => {
  location = { ...at(href), replace: jest.fn(), reload: jest.fn() };
  Object.defineProperty(globalThis, "window", { configurable: true, value: Object.assign(Object.create(globalThis), { location }) });
  render(<ThemeProvider><AccountLoading /></ThemeProvider>);
};
const wait = () => act(() => { jest.advanceTimersByTime(SLOW_ACCOUNT_MS); });
const tryAgain = () => fireEvent.press(screen.getByRole("button", { name: "Try again" }));

beforeEach(() => { jest.useFakeTimers(); Object.defineProperty(Platform, "OS", { configurable: true, value: "web" }); });
afterEach(() => {
  jest.useRealTimers();
  Object.defineProperty(Platform, "OS", { configurable: true, value: os });
  if (realWindow) Object.defineProperty(globalThis, "window", realWindow);
});

it("offers to try again only once it is slow, and does not ask for a reload", () => {
  open("https://app.example.test/myworld");
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  wait();
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  expect(screen.queryByText(/reload/i)).toBeNull();
});

it.each(["/myworld", "/explore/role/D001%7Cdev?programme_id=p1", "/settings/my-school?claim=SCHOOL-SS2-1A2B3C4D5E6F"])("opens %s again after the router changed the address", (asked) => {
  open(`https://app.example.test${asked}`);
  Object.assign(location, at("https://app.example.test/build"));
  wait();
  tryAgain();
  expect(location.replace).toHaveBeenCalledWith(`https://app.example.test${asked}`);
  expect(location.reload).not.toHaveBeenCalled();
});

it("reloads when the address is still the same", () => {
  open("https://app.example.test/home?x=1");
  wait();
  tryAgain();
  expect(location.reload).toHaveBeenCalledTimes(1);
  expect(location.replace).not.toHaveBeenCalled();
});

it("never leaves this site", () => {
  open("https://app.example.test//other.example/page");
  Object.assign(location, at("https://app.example.test/build"));
  wait();
  tryAgain();
  expect(new URL(location.replace.mock.calls[0][0]).origin).toBe("https://app.example.test");
});
