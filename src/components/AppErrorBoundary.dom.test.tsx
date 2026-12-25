/**
 * The Expo website's top-level error screen: what it shows, what it hides,
 * focus, tab title, logging, and recovery when the address changes.
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo", () => ({ reloadAppAsync: jest.fn() }));
jest.mock("./brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));
jest.mock("../lib/logger", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

import { logger } from "../lib/logger";
import { AppErrorBoundary } from "./AppErrorBoundary";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "Cannot read 'x' of user ada@example.test";
let renders = 0;
function App() {
  renders += 1;
  if (window.location.pathname === "/broken") throw new Error(SECRET);
  return <p>Working page</p>;
}

let root: Root;
let el: HTMLElement;
let consoleError: jest.SpyInstance;
const open = (url: string) => {
  window.history.replaceState(null, "", url);
  act(() => root.render(<AppErrorBoundary><App /></AppErrorBoundary>));
};
const navigate = (url: string) => {
  window.history.pushState(null, "", url);
  act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
};

beforeEach(() => {
  consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  (logger.error as jest.Mock).mockClear();
  document.title = "Sifter LevelUp";
  el = document.body.appendChild(document.createElement("div"));
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  consoleError.mockRestore();
});

it("leaves a working app alone", () => {
  open("/fine");
  expect(el.textContent).toBe("Working page");
  expect(document.title).toBe("Sifter LevelUp");
});

it("shows a plain message with Reload and Home, and no error text", () => {
  open("/broken");
  expect(el.querySelector("main h1")?.textContent).toBe("Something went wrong");
  expect(el.querySelector("[role='button'], button")?.textContent).toBe("Reload page");
  const home = el.querySelector("a");
  expect(home?.textContent).toBe("Go to Home");
  expect(home?.getAttribute("href")).toBe("/home");
  expect(el.innerHTML).not.toContain("ada@example.test");
  expect(el.innerHTML).not.toMatch(/Cannot read|Error:|\.tsx| at App/);
});

it("moves focus to the heading and names the tab", () => {
  open("/broken");
  expect(document.activeElement).toBe(el.querySelector("h1"));
  expect(document.title).toBe("Something went wrong | Sifter LevelUp");
});

it("still logs the error", () => {
  open("/broken");
  expect(logger.error).toHaveBeenCalledTimes(1);
  expect(logger.error).toHaveBeenCalledWith("ErrorBoundary caught error", expect.objectContaining({
    errorMessage: SECRET,
    componentStack: expect.stringContaining("App"),
  }));
});

it("clears when browser Back changes the address, but does not retry the same one", () => {
  open("/broken");
  const before = renders;
  navigate("/broken");
  expect(renders).toBe(before);
  expect(el.querySelector("h1")).not.toBeNull();
  navigate("/fine");
  expect(el.textContent).toBe("Working page");
  expect(document.title).toBe("Sifter LevelUp");
});
