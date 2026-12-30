/**
 * The web app's error screen: what it shows, what it hides, focus, recovery on
 * navigation, logging, and that the web entry actually uses it.
 * @jest-environment jsdom
 */
import fs from "fs";
import path from "path";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { logger } from "../src/lib/logger";
import { WebErrorBoundary } from "../web/src/WebErrorBoundary";

jest.mock("../src/lib/logger", () => ({ logger: { error: jest.fn(), info: jest.fn() } }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = "Cannot read 'x' of user ada@example.test";
let renders = 0;

// Fails on /broken only, like one bad page inside a working app.
function App() {
  renders += 1;
  if (window.location.pathname === "/broken") throw new Error(SECRET);
  return <p>Working page</p>;
}

let root: Root;
let el: HTMLElement;
let consoleError: jest.SpyInstance;

function open(url: string) {
  window.history.replaceState(null, "", url);
  act(() => root.render(<WebErrorBoundary><App /></WebErrorBoundary>));
}
function navigate(url: string) {
  window.history.pushState(null, "", url);
  act(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
}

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
});

it("shows a plain message with Reload and Home, and no technical text", () => {
  open("/broken");
  expect(el.querySelector("main h1")?.textContent).toBe("Something went wrong");
  expect(el.querySelector("button")?.textContent).toBe("Reload page");
  const home = el.querySelector("a");
  expect(home?.textContent).toBe("Go to Home");
  expect(home?.getAttribute("href")).toBe("/home");
  expect(el.innerHTML).not.toContain("ada@example.test");
  expect(el.innerHTML).not.toMatch(/Cannot read|Error:|\.tsx| at App/);
});

it("moves focus to the heading, describes it and names the page", () => {
  open("/broken");
  const heading = el.querySelector("h1");
  expect(document.activeElement).toBe(heading);
  expect(document.getElementById(heading!.getAttribute("aria-describedby")!)?.textContent).toMatch(/could not be shown/);
  expect(document.title).toBe("Something went wrong | Sifter LevelUp");
});

it("clears the error when the address changes and restores the title", () => {
  open("/broken");
  navigate("/fine");
  expect(el.textContent).toBe("Working page");
  expect(document.title).toBe("Sifter LevelUp");
  // And it still catches the next one.
  act(() => root.render(<WebErrorBoundary><App /></WebErrorBoundary>));
  navigate("/broken");
  open("/broken");
  expect(el.querySelector("h1")?.textContent).toBe("Something went wrong");
});

it("does not retry when the address is unchanged", () => {
  open("/broken");
  const before = renders;
  navigate("/broken");
  expect(renders).toBe(before);
  expect(el.querySelector("h1")).not.toBeNull();
});

it("still reports the error to the logger", () => {
  open("/broken");
  expect(logger.error).toHaveBeenCalledTimes(1);
  expect(logger.error).toHaveBeenCalledWith("ErrorBoundary caught error", expect.objectContaining({
    errorMessage: SECRET,
    componentStack: expect.stringContaining("App"),
  }));
});

it("wraps the whole web app at the entry", () => {
  const main = fs.readFileSync(path.join(__dirname, "../web/src/main.tsx"), "utf8");
  expect(main).toMatch(/<WebErrorBoundary>\s*<WebApp \/>\s*<\/WebErrorBoundary>/);
});
