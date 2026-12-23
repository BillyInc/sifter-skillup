/**
 * @jest-environment jsdom
 *
 * Which opened addresses are kept for sign-in, and who gets them.
 * Loaded through tabPerson.ts, as the website does.
 */
type Shared = typeof import("./sharedLink");
type Tab = typeof import("./tabPerson");
let shared: Shared;
let tab: Tab;
let forgetEarlierLoad = () => undefined as void;

/** `state` is null for a link the browser has just opened. */
const load = (url: string, state: object | null = null) => {
  History.prototype.replaceState.call(window.history, state, "", url);
  forgetEarlierLoad();
  const listen = jest.spyOn(window, "addEventListener");
  /* eslint-disable @typescript-eslint/no-require-imports */
  jest.isolateModules(() => {
    tab = require("./tabPerson");
    shared = require("./sharedLink");
  });
  /* eslint-enable @typescript-eslint/no-require-imports */
  const added = [...listen.mock.calls];
  listen.mockRestore();
  forgetEarlierLoad = () => added.forEach(([type, listener]) => window.removeEventListener(type, listener));
};
const seen = () => shared.sharedLink();
/** What the layouts do for someone who is not signed in. */
const signedOutPage = () => { tab.setTabPerson(null); if (shared.isOpenedLink()) shared.noteSharedLink(); };
const signIn = (id: string) => tab.setTabPerson(id);
const signOut = () => tab.setTabPerson(null);

beforeEach(() => sessionStorage.clear());

it("keeps the page and its parameters for the person who signs in, through a profile refresh", () => {
  load("/explore/role/D001%7Cdev?focus=guidance#x");
  signedOutPage();
  signIn("ada");
  signIn("ada");
  expect(seen()).toBe("/explore/role/D001%7Cdev?focus=guidance");
  shared.forgetSharedLink();
  expect(seen()).toBeNull();
});

it.each([
  ["another site", "//evil.example/explore"],
  ["Home", "/home"],
  ["the first page", "/"],
  ["a school's claim code", "/settings/my-school?claim=PROBE-SS2-0123456789AB"],
  ["an endless address", `/explore?q=${"a".repeat(2000)}`],
])("does not keep %s", (_what, url) => {
  // jsdom refuses to put "//host" in the history, as browsers do.
  if (url.startsWith("//")) load(window.location.origin + url);
  else load(url);
  expect(shared.isOpenedLink()).toBe(false);
  signedOutPage();
  signIn("ada");
  expect(seen()).toBeNull();
});

it("does not take a refreshed page or one reached with Back for a new link", () => {
  load("/explore?q=typed", { id: "a", visit: 0 });
  signedOutPage();
  signIn("ada");
  expect(seen()).toBeNull();
});

it("the person after gets nothing: not the page used, nor one that was never used", () => {
  load("/explore?q=ada");
  signedOutPage();
  signIn("ada");
  signOut();
  expect(seen()).toBeNull();
  // Back to the page of the first person, in the same visit.
  signedOutPage();
  signIn("ben");
  expect(seen()).toBeNull();
});

it("an account that follows another without a sign-out gets nothing", () => {
  load("/explore?q=ada");
  signedOutPage();
  signIn("ada");
  signIn("ben");
  expect(seen()).toBeNull();
});

it("a page opened while signed in is not kept", () => {
  load("/explore?q=ada");
  signIn("ada");
  signOut();
  expect(shared.isOpenedLink()).toBe(false);
  signedOutPage();
  expect(seen()).toBeNull();
});

it("a new link in a tab where someone was signed in before belongs to who opened it", () => {
  sessionStorage.setItem("sifter_tab_person", JSON.stringify({ person: "ada", visit: 0, from: 0 }));
  load("/explore?q=ben");
  signedOutPage();
  signIn("ben");
  expect(seen()).toBe("/explore?q=ben");
});

it("nothing is written to the browser's storage", () => {
  load("/explore?q=private");
  signedOutPage();
  signIn("ada");
  expect(seen()).toBe("/explore?q=private");
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("private");
});
