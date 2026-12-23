/**
 * @jest-environment jsdom
 *
 * What happens when the website is loaded, and what is taken from open pages.
 * Back and Forward with the real router: OnePersonsPages.dom.test.tsx.
 */
const KEY = "sifter_tab_person";
const tab = (value: object) => sessionStorage.setItem(KEY, JSON.stringify(value));
const address = () => window.location.pathname + window.location.search + window.location.hash;
const visitOfEntry = () => (window.history.state as { visit?: number } | null)?.visit;
let forgetEarlierLoad = () => undefined as void;
/** As the browser does: the entry is there with its own state before the app starts. */
const load = (state: object | null, url: string) => {
  History.prototype.replaceState.call(window.history, state, "", url);
  forgetEarlierLoad();
  let app!: typeof import("./tabPerson");
  const listen = jest.spyOn(window, "addEventListener");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  jest.isolateModules(() => { app = require("./tabPerson"); });
  const added = [...listen.mock.calls];
  listen.mockRestore();
  forgetEarlierLoad = () => added.forEach(([type, listener]) => window.removeEventListener(type, listener));
  return app;
};
const BEN = { person: "ben", visit: 2, from: 2 };

it.each([
  ["an entry of the last person", BEN, { id: "a", visit: 1 }, "/explore"],
  ["an entry from before entries had a number", BEN, { id: "a" }, "/explore"],
  ["an entry of who left", { ...BEN, left: true, visit: 3 }, { id: "a", visit: 2 }, "/explore"],
  ["an entry of the person here", BEN, { id: "a", visit: 2 }, "/explore?q=typed#x"],
  ["an entry of the person who came back", { ...BEN, visit: 4 }, { id: "a", visit: 2 }, "/explore?q=typed#x"],
  ["a link that was just opened", BEN, null, "/explore?q=typed#x"],
  ["anything in a tab nobody signed in to before", { visit: 0, from: 0 }, { id: "a" }, "/explore?q=typed#x"],
])("on a refresh of %s", (_what, saved, state, expected) => {
  tab(saved);
  load(state, "/explore?q=typed#x");
  expect(address()).toBe(expected);
  // It is the present person's now, so it stays as it is on the next refresh.
  if (state === null) expect(visitOfEntry()).toBe(BEN.visit);
});

it("leaves the address alone when a link inside the page is followed", () => {
  tab(BEN);
  load({ id: "a", visit: 2 }, "/explore?q=typed");
  // The browser makes this entry itself, without a state.
  History.prototype.replaceState.call(window.history, null, "", "/explore?q=typed#main-content");
  window.dispatchEvent(new Event("popstate"));
  expect(address()).toBe("/explore?q=typed#main-content");
  expect(visitOfEntry()).toBe(2);
});

it("clears a page the browser kept whole, and what lies under it", () => {
  tab(BEN);
  const app = load({ id: "a", visit: 2 }, "/start");
  const resetRoot = jest.fn();
  app.setTabNavigation({ resetRoot, getRootState: () => ({ index: 0, routes: [{ name: "index", key: "i", params: { q: "typed" } }] }) });
  const show = (persisted: boolean) => window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted }));
  show(true);
  expect(resetRoot).not.toHaveBeenCalled();
  History.prototype.replaceState.call(window.history, { id: "a", visit: 1 }, "", "/explore?q=typed");
  show(false);
  expect(resetRoot).not.toHaveBeenCalled();
  show(true);
  expect(address()).toBe("/explore");
  expect(resetRoot).toHaveBeenCalledWith({ index: 0, routes: [{ name: "index", key: "i", params: {} }] });
});

it("keeps a card's link through a refresh when who was here turns out to have left", () => {
  tab({ person: "ada", visit: 1, from: 1 });
  const app = load(null, "/sign-in?claim=CODE");
  app.setTabPerson(null);
  expect(visitOfEntry()).toBe(2);
  load(window.history.state, address());
  expect(address()).toBe("/sign-in?claim=CODE");
  // Leaving is counted once.
  app.setTabPerson(null);
  expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ person: "ada", visit: 2, from: 1, left: true });
});

it("stores only the account and two numbers, and works when storage is blocked", () => {
  tab({ visit: 0, from: 0 });
  const app = load(null, "/explore?q=typed");
  app.setTabPerson("ada");
  app.setTabPerson("ben");
  expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ person: "ben", visit: 1, from: 1 });
  // What was opened after someone left belongs to the next one.
  app.setTabPerson(null);
  app.setTabPerson("dan");
  expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ person: "dan", visit: 2, from: 2 });
  const blocked = jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  app.setTabPerson("cai");
  expect(app.tabPerson()).toBe("cai");
  blocked.mockRestore();
});

it("does not go by the person before when storage is full", () => {
  tab({ person: "ada", visit: 0, from: 0 });
  const app = load({ id: "a", visit: 0 }, "/explore?q=typed");
  const full = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  app.setTabPerson("ben");
  full.mockRestore();
  expect(app.tabPerson()).toBe("ben");
  // Back to an entry of the last person.
  History.prototype.replaceState.call(window.history, { id: "a", visit: 0 }, "", "/explore?q=typed");
  window.dispatchEvent(new Event("popstate"));
  expect(address()).toBe("/explore");
  // Once it can be written again, storage counts.
  app.setTabPerson("cai");
  expect(JSON.parse(sessionStorage.getItem(KEY)!)).toMatchObject({ person: "cai" });
  tab({ person: "dan", visit: 9, from: 9 });
  expect(app.tabPerson()).toBe("dan");
});

describe("withoutParams", () => {
  const { withoutParams } = load(null, "/");
  const from = (...routes: any[]) => ({ index: routes.length - 1, routes });

  it("keeps what names the page and nothing else", () => {
    const before = from(
      { name: "domain/[id]", key: "d", path: "/domain/D1?q=typed", params: { id: "D1", q: "typed", anything: "new" } },
      { name: "docs/[...slug]", key: "s", params: { slug: ["a"], q: "typed" } },
      { name: "+not-found", key: "n", params: { "not-found": ["x"], q: "typed" } },
      { name: "index", key: "i" },
    );
    expect(withoutParams(before)).toEqual(from(
      { name: "domain/[id]", key: "d", params: { id: "D1" } },
      { name: "docs/[...slug]", key: "s", params: { slug: ["a"] } },
      { name: "+not-found", key: "n", params: { "not-found": ["x"] } },
      { name: "index", key: "i" },
    ));
  });

  it("goes into layouts, and into a tab that is named but not opened yet", () => {
    const params = { screen: "domain/[id]", params: { id: "D1", q: "typed" }, id: "D1", q: "typed" };
    const before = from({ name: "explore", params }, { name: "explore", params, state: from({ name: "domain/[id]", params: { id: "D1", q: "typed" } }) });
    expect(withoutParams(before)).toEqual(from(
      { name: "explore", params: { screen: "domain/[id]", params: { id: "D1" } } },
      { name: "explore", params: {}, state: from({ name: "domain/[id]", params: { id: "D1" } }) },
    ));
  });
});
