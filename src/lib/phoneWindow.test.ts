/** The phone app has a window with no events, location or session storage. Nothing may fail there. */
import { announceGlobalSearch } from "./globalSearchEvent";
import { clearPendingPrivyWebLogin, readPendingPrivyWebLogin, writePendingPrivyWebLogin } from "./privyShared";

const original = Object.getOwnPropertyDescriptor(globalThis, "window");
const useWindow = (value: unknown) => Object.defineProperty(globalThis, "window", { configurable: true, writable: true, value });
afterEach(() => { if (original) Object.defineProperty(globalThis, "window", original); });

it("opens the search without a browser window", () => {
  useWindow({});
  expect(() => announceGlobalSearch("law")).not.toThrow();
});

it("tells the web shell which words to search for", () => {
  const dispatchEvent = jest.fn();
  useWindow({ dispatchEvent });
  announceGlobalSearch("law");
  expect(dispatchEvent.mock.calls.map(([event]) => [event.type, event.detail])).toEqual([["sifter:open-global-search", "law"]]);
});

it("finishes a sign-in without session storage", () => {
  useWindow({});
  expect(() => writePendingPrivyWebLogin("a@example.test")).not.toThrow();
  expect(readPendingPrivyWebLogin()).toBeNull();
  expect(() => clearPendingPrivyWebLogin()).not.toThrow();
});
