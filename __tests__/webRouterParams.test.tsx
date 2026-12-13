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
    expect({ ...firstValueParams("a=1&b=2&a=3") }).toEqual({ a: "1", b: "2" });
    expect({ ...firstValueParams("") }).toEqual({});
  });

  it("has no prototype, so no inherited name exists", () => {
    const params = firstValueParams("a=1");
    expect(Object.getPrototypeOf(params)).toBeNull();
    for (const name of ["constructor", "toString", "hasOwnProperty", "valueOf", "__proto__"]) {
      expect(name in params).toBe(false);
      expect(params[name]).toBeUndefined();
    }
  });

  it("keeps keys that are Object.prototype names, as plain own values", () => {
    const params = firstValueParams("constructor=c&toString=t&hasOwnProperty=h&valueOf=v&__proto__=p&x=1");
    expect(Object.keys(params).sort()).toEqual(["__proto__", "constructor", "hasOwnProperty", "toString", "valueOf", "x"].sort());
    expect(params.constructor).toBe("c");
    expect(params.toString).toBe("t");
    expect(params.hasOwnProperty).toBe("h");
    expect(params.valueOf).toBe("v");
    expect(params["__proto__"]).toBe("p");
  });

  it("keeps the first value of a repeated inherited-name key", () => {
    const params = firstValueParams("constructor=first&constructor=second&__proto__=a&__proto__=b");
    expect(params.constructor).toBe("first");
    expect(params["__proto__"]).toBe("a");
  });

  it("cannot pollute Object.prototype", () => {
    firstValueParams("__proto__=polluted&constructor=x&toString=y");
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).constructor).toBe(Object);
    expect(typeof ({} as Record<string, unknown>).toString).toBe("function");
  });

  it("survives Object.entries, spread and JSON like a normal params bag", () => {
    const params = firstValueParams("hasOwnProperty=x&toString=y");
    expect(Object.entries(params)).toEqual([["hasOwnProperty", "x"], ["toString", "y"]]);
    expect(JSON.parse(JSON.stringify(params))).toEqual({ hasOwnProperty: "x", toString: "y" });
    expect({ ...params }.toString).toBe("y");
  });
});

describe("useLocalSearchParams", () => {
  it("returns inherited-name keys from the URL", () => {
    window.history.replaceState({}, "", "/admin/students?__proto__=p&constructor=c&mode=jamb");
    let seen: Record<string, string> | null = null;
    window.history.replaceState({}, "", "/admin/students?__proto__=p&constructor=c&hasOwnProperty=h&mode=jamb");
    function Probe() {
      seen = useLocalSearchParams() as Record<string, string>;
      return null;
    }
    const el = document.createElement("div");
    const root = createRoot(el);
    act(() => root.render(<Probe />));
    expect(seen!.constructor).toBe("c");
    expect(seen!["__proto__"]).toBe("p");
    expect(seen!.mode).toBe("jamb");
    expect(Object.getPrototypeOf(seen)).toBeNull();
    act(() => root.unmount());
  });
});
