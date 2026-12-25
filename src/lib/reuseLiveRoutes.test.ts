import { keepAppOnReset, reuseLiveRoutes } from "./reuseLiveRoutes";

const stack = (...routes: any[]) => ({ type: "stack", stale: false, index: routes.length - 1, routes });
const route = (name: string, key: string, rest = {}) => ({ name, key, ...rest });
const keys = (state: any) => state.routes.map((r: any) => r.key);

it("gives a page that is in the stack twice to the copy on screen", () => {
  const live = stack(route("role", "below", { params: { id: "1" } }), route("role", "top", { params: { id: "1" } }));
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1" } }] }, live))).toEqual(["top"]);
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1" } }, { name: "role", params: { id: "1" } }] }, live))).toEqual(["below", "top"]);
});

it("keeps what is open inside a layout that is only named, not opened, under the new page", () => {
  const inside = stack(route("list", "l"));
  const live = stack(route("students", "s", { state: inside }), route("old", "o"));
  expect(reuseLiveRoutes({ index: 1, routes: [{ name: "students" }, { name: "new" }] }, live).routes)
    .toEqual([{ name: "students", key: "s", state: inside }, { name: "new" }]);
});

it("does not take one record's layout or page for another's", () => {
  const student = (userId: string) => ({ name: "students/[userId]", params: { userId, tab: "notes" }, state: { routes: [{ name: "guidance" }] } });
  const live = stack(route("students/[userId]", "s1", { params: { userId: "1" }, state: stack(route("guidance", "g1")) }));
  expect(keys(reuseLiveRoutes({ routes: [student("1")] }, live))).toEqual(["s1"]);
  expect(keys(reuseLiveRoutes({ routes: [student("2")] }, live))).toEqual([undefined]);
  expect(keys(reuseLiveRoutes({ routes: [{ name: "guidance", params: { userId: "2" } }] }, stack(route("guidance", "g", { params: { userId: "1" } }))))).toEqual([undefined]);
  expect(keys(reuseLiveRoutes({ routes: [{ name: "(admin)", state: { routes: [{ name: "dashboard" }] } }] }, stack(route("(tabs)", "t"))))).toEqual([undefined]);
});

it("tells layouts with a catch-all folder name apart by the whole path in it", () => {
  const docs = (slug: string[]) => ({ name: "docs/[...slug]", params: { slug, tab: "notes" }, state: { routes: [{ name: "page" }] } });
  const live = stack(route("docs/[...slug]", "d", { params: { slug: ["a", "b"] }, state: stack(route("page", "p")) }));
  expect(keys(reuseLiveRoutes({ routes: [docs(["a", "b"])] }, live))).toEqual(["d"]);
  expect(keys(reuseLiveRoutes({ routes: [docs(["a", "c"])] }, live))).toEqual([undefined]);
});

it("takes a parameter without a value for one that is not there", () => {
  const live = stack(route("role", "r", { params: { id: "1", tab: undefined } }));
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1" } }] }, live))).toEqual(["r"]);
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1", from: undefined } }] }, live))).toEqual(["r"]);
});

it("takes a number or a list given in the app for the text the address has", () => {
  const live = stack(route("role", "r", { params: { id: 1, areas: ["a"] } }));
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1", areas: "a" } }] }, live))).toEqual(["r"]);
  expect(keys(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "2", areas: "a" } }] }, live))).toEqual([undefined]);
});

it("keeps the address the page was opened with, which the router shows again", () => {
  const live = stack(route("role", "r", { params: { id: "1" }, path: "/role/1?old=1" }));
  expect(reuseLiveRoutes({ routes: [{ name: "role", params: { id: "1" }, path: "/role/1" }] }, live).routes)
    .toEqual([{ name: "role", key: "r", params: { id: "1" }, path: "/role/1" }]);
});

it("leaves the other tabs alone and opens the one asked for with its new address", () => {
  const explore = route("explore", "e", { state: stack(route("index", "i")) });
  const live = { type: "tab", stale: false, index: 0, routes: [explore, route("profile", "p", { params: { from: "home" } })] };
  const next = reuseLiveRoutes({ routes: [{ name: "profile", params: { from: "saved" } }] }, live) as any;
  expect(next.index).toBe(1);
  expect(next.routes[0]).toBe(explore);
  expect(next.routes[1]).toEqual({ name: "profile", key: "p", params: { from: "saved" } });
});

it("passes a remembered page, and no page, through unchanged", () => {
  const reset = jest.fn();
  const container = { resetRoot: reset as (state?: never) => void, getRootState: () => stack(route("(tabs)", "live")) };
  const undo = keepAppOnReset(container);
  const remembered = stack(route("(tabs)", "then"));
  container.resetRoot(remembered as never);
  container.resetRoot();
  container.resetRoot({ routes: [{ name: "(tabs)" }] } as never);
  expect(reset.mock.calls).toEqual([[remembered], [undefined], [{ routes: [{ name: "(tabs)", key: "live" }] }]]);
  undo();
  expect(container.resetRoot).toBe(reset);
});
