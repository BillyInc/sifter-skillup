/**
 * @jest-environment jsdom
 *
 * Checkboxes, radios and switches answer the Space key on the web and say what
 * is chosen.
 */
import React from "react";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", auth_provider: "email", settings: {} }, refreshUser: jest.fn(), signOut: jest.fn() }) }));
jest.mock("@/hooks/useSignOutWarning", () => ({ useSignOutWarning: () => ({ warning: null, mayLeave: async () => true }) }));
jest.mock("@/lib/api", () => ({ API: {} }));
jest.mock("./TermsScreen", () => ({ __esModule: true, default: () => "terms page" }));
jest.mock("./PrivacyScreen", () => ({ __esModule: true, default: () => "privacy page" }));

import LegalAcceptanceGate from "@/components/LegalAcceptanceGate";
import { RosterFilterBar } from "@/components/admin/RosterFilters";
import { EMPTY_ROSTER_FILTERS } from "@/lib/rosterFilters";
import { flush, key, mount, qa, type Mounted } from "@/components/onboarding/domTestHarness";

let m: Mounted;
afterEach(() => m?.unmount());
const boxes = () => qa(document.body, '[role="checkbox"]');

it("the agreement line opens what is still to be read, as a tap does", async () => {
  m = mount(<LegalAcceptanceGate />);
  await flush(50);
  expect(boxes().map((box) => box.getAttribute("aria-checked"))).toEqual(["false"]);
  key(boxes()[0], " ");
  await flush(50);
  expect(document.body.textContent).toContain("terms page");
});

it("a roster filter is chosen with Space", () => {
  const onChange = jest.fn();
  const groups = { stage: [{ key: "all", label: "All", count: 3 }, { key: "SS3", label: "SS3", count: 2 }], claimed: [], source: [] };
  m = mount(<RosterFilterBar groups={groups} filters={EMPTY_ROSTER_FILTERS} total={3} shown={3} onChange={onChange} onReset={jest.fn()} />);
  const radios = qa(m.container, '[role="radio"]');
  expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual(["true", "false"]);
  key(radios[1], " ");
  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ stage: "SS3" }));
});

it("every such control in the app is the shared one, or the row checkbox with its own Space key", () => {
  const root = join(__dirname, "../..");
  const files = ["app", "src"].flatMap((dir) => readdirSync(join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => join(root, dir, file)))
    .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"));
  const wrong = files.filter((file) => /<(?:TouchableOpacity|Pressable)\b(?:(?!<\/?[A-Z])[\s\S])*?accessibilityRole="(?:radio|checkbox|switch)"/.test(readFileSync(file, "utf8")));
  expect(files.length).toBeGreaterThan(100);
  expect(wrong.map((file) => file.slice(root.length + 1))).toEqual(["src/components/admin/SelectCheckbox.tsx"]);
});
