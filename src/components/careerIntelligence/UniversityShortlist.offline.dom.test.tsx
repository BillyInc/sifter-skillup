/**
 * @jest-environment jsdom
 *
 * The shortlist on web with the real careerData, write queue and request():
 * only storage, encryption and the network are faked. A university added
 * without internet can be taken away again, before or after it was sent.
 */
import { TextDecoder, TextEncoder } from "util";
Object.assign(globalThis, { TextDecoder, TextEncoder });
jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("expo-router", () => ({ useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]) }));
const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: {
  getItem: async (k: string) => mockStore.get(k) ?? null,
  setItem: async (k: string, v: string) => { mockStore.set(k, v); },
  removeItem: async (k: string) => { mockStore.delete(k); },
  getAllKeys: async () => [...mockStore.keys()],
  multiRemove: async (keys: string[]) => { keys.forEach((k) => mockStore.delete(k)); },
} }));
jest.mock("expo-crypto", () => {
  class Key {
    static generate = async () => new Key();
    static import = () => new Key();
    encoded = async () => "k";
  }
  return {
    AESEncryptionKey: Key,
    AESKeySize: { AES256: 256 },
    AESSealedData: { fromCombined: (v: string) => v },
    aesEncryptAsync: async (v: Uint8Array) => ({ combined: async () => Buffer.from(v).toString("base64") }),
    aesDecryptAsync: async (v: string) => Buffer.from(v, "base64"),
  };
});
jest.mock("@craftzdog/react-native-buffer", () => ({ Buffer: require("buffer").Buffer }));

import React from "react";
import { flushQueue, pendingWrites, setCareerCacheIdentity } from "@/lib/careerCache";
import { jwt } from "@/lib/testing/staleTabHarness";
import { click, flush, key, mount, q, type Mounted } from "../onboarding/domTestHarness";
import { ConsideringList, ConsideringToggle, UniversityShortlistProvider } from "./UniversityShortlist";

const server = { down: false, saved: [] as { id: string; entityType: string; entityId: string; label: string }[], calls: [] as string[] };
const answer = (data: unknown, status = 200) => ({ ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify({ success: status < 400, data }), json: async () => ({ success: status < 400, data }) });
const SCHOOL = { schoolId: "sch-1", schoolName: "Test University", officialName: "Test University" };
const SCHOOLS = [SCHOOL];
let m: Mounted;
const open = async () => {
  m = mount(<UniversityShortlistProvider userId="u1" programmeId="jamb-1" schools={SCHOOLS}><ConsideringToggle school={SCHOOL} programmeId="jamb-1" programmeName="Sociology" name="Test University" /></UniversityShortlistProvider>);
  await settle();
};
const settle = async () => { for (let i = 0; i < 8; i += 1) await flush(5); };
const box = () => q(m.container, '[role="checkbox"]')!;
const press = async () => { click(box()); await settle(); };

beforeEach(async () => {
  mockStore.clear();
  Object.assign(server, { down: false, saved: [], calls: [] });
  localStorage.setItem("sifter_auth_token_v2", jwt("u1"));
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    const path = String(url).replace("https://example.invalid", "");
    const method = init.method ?? "GET";
    server.calls.push(`${method} ${path}`);
    if (server.down) throw new TypeError("Network request failed");
    if (path === "/api/career/saved" && method === "POST") {
      const item = { id: "row-1", ...JSON.parse(String(init.body)) };
      server.saved = [item];
      return answer({ status: "real", data: item });
    }
    if (path === "/api/career/saved") return answer({ status: "real", data: server.saved });
    if (path.startsWith("/api/career/saved/") && method === "DELETE") {
      server.saved = server.saved.filter((item) => !path.endsWith(`/${item.id}`));
      return answer({ status: "real", data: null });
    }
    if (path.startsWith("/api/student/schools/sch-old/programmes")) return answer({ status: "real", data: [{ schoolId: "sch-1" }] });
    return answer(null, 404);
  }) as unknown as typeof fetch;
  await setCareerCacheIdentity("u1");
});
afterEach(() => m.unmount());

it("says in the page itself if it is ticked, and Space ticks it", async () => {
  await open();
  expect(box().getAttribute("aria-checked")).toBe("false");
  key(box(), " ");
  await settle();
  expect(box().getAttribute("aria-checked")).toBe("true");
  expect(server.saved).toHaveLength(1);
});

it("added without internet, sent later, then taken away: the account does not keep it", async () => {
  await open();
  server.down = true;
  await press();
  expect(box().getAttribute("aria-checked")).toBe("true");
  expect(await pendingWrites()).toBe(1);
  server.down = false;
  await flushQueue();
  expect(server.saved).toHaveLength(1);
  await press();
  expect(server.calls).toContain("DELETE /api/career/saved/row-1");
  expect(server.saved).toEqual([]);
  expect(box().getAttribute("aria-checked")).toBe("false");
});

it("added and taken away without internet: nothing is sent later", async () => {
  await open();
  server.down = true;
  await press();
  await press();
  expect(box().getAttribute("aria-checked")).toBe("false");
  server.down = false;
  await flushQueue();
  expect(server.saved).toEqual([]);
});

it("lists a university saved under another of its records by its name now", async () => {
  server.saved = ["sch-old", "sch-gone"].map((id) => ({ id, entityType: "school", entityId: `jamb-1|${id}`, label: `Saved ${id}` }));
  m = mount(<UniversityShortlistProvider userId="u1" programmeId="jamb-1" schools={SCHOOLS}><ConsideringList programmeId="jamb-1" schools={SCHOOLS} nameOf={(school) => school.schoolName ?? ""} onOpen={() => undefined} /></UniversityShortlistProvider>);
  await settle();
  await settle();
  expect(q(m.container, '[aria-label="Open Test University"]')).toBeTruthy();
  expect(m.container.textContent).not.toContain("Saved sch-old");
  expect(m.container.textContent).toContain("Saved sch-gone");
});

it("ticks a university saved under another of its records, and taking it away removes every one", async () => {
  const saved = (id: string) => ({ id, entityType: "school", entityId: `jamb-1|${id}`, label: `Saved ${id}` });
  server.saved = [saved("sch-old"), saved("sch-gone")];
  await open();
  await settle();
  expect(box().getAttribute("aria-checked")).toBe("true");
  // Added under both ids, for example on a device that did not know the old one.
  server.saved = [...server.saved, saved("sch-1")];
  m.unmount();
  await open();
  await settle();
  await press();
  expect(box().getAttribute("aria-checked")).toBe("false");
  expect(server.saved.map((item) => item.id)).toEqual(["sch-gone"]);
});

it("does not tick a university because another one is saved", async () => {
  server.saved = [{ id: "sch-gone", entityType: "school", entityId: "jamb-1|sch-gone", label: "Saved sch-gone" }];
  await open();
  await settle();
  expect(box().getAttribute("aria-checked")).toBe("false");
});
