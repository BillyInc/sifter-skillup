/**
 * The web router shim reads the query into a plain object. Inherited property
 * names must neither be dropped (`key in params` is true for `constructor`) nor
 * reach the prototype (`params.__proto__ = value`).
 * @jest-environment jsdom
 */
import React, { act } from "react";
import { createRoot } from "react-dom/client";

import { firstValueParams, useLocalSearchParams } from "../web/src/expo-router";


// jest-expo's native URL polyfill is not usable under jsdom; use Node's.
Object.defineProperty(window, "URLSearchParams", { value: require("url").URLSearchParams, configurable: true });

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("firstValueParams", () => {
  it("keeps the first value of a repeated key", () => {
    expect(firstValueParams("a=1&b=2&a=3")).toEqual({ a: "1", b: "2" });
    expect(firstValueParams("")).toEqual({});
  });

  it("keeps keys that are inherited Object.prototype names", () => {
    const params = firstValueParams("constructor=c&toString=t&hasOwnProperty=h&valueOf=v&__proto__=p&x=1");
    expect(Object.keys(params).sort()).toEqual(["__proto__", "constructor", "hasOwnProperty", "toString", "valueOf", "x"].sort());
    expect(Object.prototype.hasOwnProperty.call(params, "constructor")).toBe(true);
    expect(Object.getOwnPropertyDescriptor(params, "constructor")?.value).toBe("c");
    expect(Object.getOwnPropertyDescriptor(params, "__proto__")?.value).toBe("p");
    expect(Object.getOwnPropertyDescriptor(params, "toString")?.value).toBe("t");
  });

  it("keeps the first value of a repeated inherited-name key", () => {
    const params = firstValueParams("constructor=first&constructor=second&__proto__=a&__proto__=b");
    expect(Object.getOwnPropertyDescriptor(params, "constructor")?.value).toBe("first");
    expect(Object.getOwnPropertyDescriptor(params, "__proto__")?.value).toBe("a");
  });

  it("does not pollute or replace the prototype", () => {
    const params = firstValueParams("__proto__=polluted&constructor=x");
    expect(Object.getPrototypeOf(params)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
    expect(JSON.parse(JSON.stringify(params))).toEqual({ ["__proto__"]: "polluted", constructor: "x" });
  });

  it("an ordinary key never reports an inherited name as present", () => {
    const params = firstValueParams("a=1");
    expect(Object.prototype.hasOwnProperty.call(params, "constructor")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(params, "__proto__")).toBe(false);
  });
});

describe("useLocalSearchParams", () => {
  it("returns inherited-name keys from the URL", () => {
    window.history.replaceState({}, "", "/admin/students?__proto__=p&constructor=c&mode=jamb");
    let seen: Record<string, string> | null = null;
    function Probe() {
      seen = useLocalSearchParams() as Record<string, string>;
      return null;
    }
    const el = document.createElement("div");
    const root = createRoot(el);
    act(() => root.render(<Probe />));
    expect(Object.getOwnPropertyDescriptor(seen, "constructor")?.value).toBe("c");
    expect(Object.getOwnPropertyDescriptor(seen, "__proto__")?.value).toBe("p");
    expect(seen!.mode).toBe("jamb");
    expect(Object.getPrototypeOf(seen)).toBe(Object.prototype);
    act(() => root.unmount());
  });
});
