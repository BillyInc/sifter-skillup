/**
 * The web build aliases "react-native-safe-area-context" to web/src/safeArea.tsx
 * (see web/vite.config.mjs). Any named import from the real package that the
 * shim does not export is a runtime SyntaxError in the browser, so every named
 * import in src/ and app/ must be covered by the shim.
 */
import fs from "fs";
import path from "path";
import React from "react";
import { Text } from "react-native";
import { render, act, screen } from "@testing-library/react-native";

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { addEventListener: jest.fn(() => () => undefined), fetch: jest.fn() },
}));

// Render app code against the shim exactly as the web bundle resolves it.
jest.mock("react-native-safe-area-context", () => jest.requireActual("../web/src/safeArea"));

const ROOT = path.resolve(__dirname, "..");
const PACKAGE = "react-native-safe-area-context";

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name) && !/\.(test|spec)\.[jt]sx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

/** name -> files, for every named import/re-export from the package. */
function namedImports(): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const re = new RegExp(`(?:import|export)\\s+(?:type\\s+)?\\{([^}]*)\\}\\s*from\\s*["']${PACKAGE}["']`, "g");
  for (const dir of ["src", "app"]) {
    const base = path.join(ROOT, dir);
    if (!fs.existsSync(base)) continue;
    for (const file of walk(base)) {
      const text = fs.readFileSync(file, "utf8");
      const isTypeOnlyStatement = (stmt: string) => /^(?:import|export)\s+type\b/.test(stmt);
      for (const m of text.matchAll(re)) {
        if (isTypeOnlyStatement(m[0])) continue;
        for (const raw of m[1].split(",")) {
          const spec = raw.trim();
          if (!spec || /^type\s/.test(spec)) continue;
          const name = spec.split(/\s+as\s+/)[0].trim();
          found.set(name, [...(found.get(name) ?? []), path.relative(ROOT, file)]);
        }
      }
    }
  }
  return found;
}

describe("web safe-area shim", () => {
  const shim = jest.requireActual("../web/src/safeArea") as Record<string, unknown>;

  it("finds the imports it is meant to guard", () => {
    const names = [...namedImports().keys()];
    expect(names).toEqual(expect.arrayContaining(["SafeAreaView", "useSafeAreaInsets", "SafeAreaProvider", "SafeAreaInsetsContext"]));
  });

  it("exports every named import from react-native-safe-area-context used by src/ and app/", () => {
    const missing = [...namedImports().entries()]
      .filter(([name]) => !(name in shim))
      .map(([name, files]) => `${name} (imported by ${files.join(", ")})`);
    expect(missing).toEqual([]);
  });

  it("useSafeAreaInsets reads SafeAreaInsetsContext, whose value is zero insets", () => {
    const { SafeAreaInsetsContext, useSafeAreaInsets } = shim as any;
    const zero = { top: 0, right: 0, bottom: 0, left: 0 };
    let seen: unknown;
    const Probe = () => { seen = useSafeAreaInsets(); return <Text>probe</Text>; };
    render(<Probe />);
    expect(seen).toEqual(zero);
    let ctxValue: unknown;
    render(<SafeAreaInsetsContext.Consumer>{(v: unknown) => { ctxValue = v; return <Text>ctx</Text>; }}</SafeAreaInsetsContext.Consumer>);
    expect(ctxValue).toEqual(zero);
    render(<SafeAreaInsetsContext.Provider value={{ top: 7, right: 0, bottom: 0, left: 0 }}><Probe /></SafeAreaInsetsContext.Provider>);
    expect((seen as { top: number }).top).toBe(7);
  });

  it("renders ToastProvider under the shim", () => {
    jest.useFakeTimers();
    try {
      const { ToastProvider, showToast } = require("../src/components/careerIntelligence/Toast");
      render(<ToastProvider><Text>app</Text></ToastProvider>);
      act(() => showToast("hello", "info", 1000));
      expect(screen.getByText("hello")).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });
});
