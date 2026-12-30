/**
 * @jest-environment jsdom
 *
 * The page the website sends before its script has arrived. It has to say what it
 * is and that it is loading, and get out of the way when the app draws.
 */
import { readFileSync } from "fs";
import { join } from "path";

const html = readFileSync(join(__dirname, "../public/index.html"), "utf8");
const style = html.match(/<style id="first-load">([\s\S]*?)<\/style>/)![1];
const page = () => new DOMParser().parseFromString(html, "text/html");
const message = () => document.getElementById("first-load-message")!;

beforeEach(() => {
  document.head.innerHTML = `<style>${style}</style>`;
  document.body.innerHTML = page().body.innerHTML;
});

it("names the product and says it is loading, without a script", () => {
  expect(message().querySelector(".product")!.textContent).toBe("Sifter LevelUp");
  expect(message().querySelector('[role="status"]')!.textContent).toMatch(/^Loading\./);
  expect(page().querySelectorAll("script")).toHaveLength(0);
});

it("goes when the app draws, and not before", () => {
  const root = document.getElementById("root")!;
  expect(getComputedStyle(message()).display).toBe("flex");
  // What the app renders while it waits for its fonts.
  root.innerHTML = "<div></div>";
  expect(getComputedStyle(message()).display).toBe("flex");
  root.innerHTML = "<div><main></main></div>";
  expect(getComputedStyle(message()).display).toBe("none");
});

it("also goes in a browser without :has()", () => {
  expect(style).toMatch(/@supports not selector\(:has\(a\)\) \{\s*#root:not\(:empty\) \+ #first-load-message \{\s*display: none;/);
});

it("waits so that a fast load does not flash it, and never moves", () => {
  expect(style).toMatch(/animation: first-load-wait 0\.3s step-end;/);
  // Visibility is the only thing animated, so there is no motion to reduce.
  expect(style.match(/@keyframes first-load-wait \{\s*from \{([^}]*)\}\s*\}/)![1].trim()).toBe("visibility: hidden;");
  expect(style).not.toMatch(/transition|transform|infinite/);
});

it("after a minute says what to do, for a script that never arrives", () => {
  const slow = message().querySelector(".slow")!;
  expect(slow.textContent).toBe("This is taking longer than usual. If nothing happens, reload the page.");
  // Hidden by the same step until then; gone with the message, and with scripts off.
  expect(style).toMatch(/#first-load-message \.slow \{\s*animation: first-load-wait 60s step-end;/);
  expect(slow.classList.contains("loading")).toBe(true);
});

it("does not say it is loading when scripts are off", () => {
  expect(style).toMatch(/@media \(scripting: none\) \{\s*#first-load-message \.loading \{\s*display: none;/);
  expect(message().querySelector("noscript")!.textContent).toContain("You need to enable JavaScript to run this app.");
});

it("link previews do not promise cut-offs, which the app does not show", () => {
  const said = [...page().querySelectorAll("meta[content]")].map((m) => m.getAttribute("content"));
  expect(said.length).toBeGreaterThan(10);
  expect(said.join(" ")).not.toMatch(/cut-?\s?offs?/i);
});
