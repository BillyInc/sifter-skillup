/**
 * @jest-environment jsdom
 *
 * Every place that shows a save, on one page and through one sequence, with the
 * real careerData, write queue and request(). Only storage, encryption and the
 * network are faked. A second browser tab is a second copy of the data layer on
 * the same storage. At each step all of them must say the same true thing.
 */
import { TextDecoder, TextEncoder } from "util";
Object.assign(globalThis, { TextDecoder, TextEncoder });
jest.mock("react-native", () => {
  // Read once, when the module loads.
  (globalThis as { matchMedia?: unknown }).matchMedia = () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined });
  return jest.requireActual("react-native-web");
});
jest.mock("@expo/vector-icons", () => ({ Feather: Object.assign(() => null, { glyphMap: {} }) }));
jest.mock("react-native-safe-area-context", () => {
  const view = ({ children }: { children?: unknown }) => children;
  return { SafeAreaView: view, SafeAreaProvider: view, SafeAreaInsetsContext: jest.requireActual("react").createContext(null), useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock("expo-secure-store", () => require("@/lib/testing/staleTabHarness").secureStoreMock);
jest.mock("@/lib/deviceId", () => ({ getOrCreateDeviceId: async () => "device-1" }));
jest.mock("@/lib/config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("expo-router", () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  return { useRouter: () => router, usePathname: () => "/", useFocusEffect: (run: () => void) => jest.requireActual("react").useEffect(run, [run]) };
});
const mockStore = new Map<string, string>();
let otherTabWrites = false;
/** As in a browser: what another tab writes is announced here, and nothing else. */
const mockAnnounce = (key: string) => { if (otherTabWrites) window.dispatchEvent(new StorageEvent("storage", { key })); };
jest.mock("@react-native-async-storage/async-storage", () => {
  const say = (key: string) => mockAnnounce(key);
  return { __esModule: true, default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => { mockStore.set(k, v); say(k); },
    removeItem: async (k: string) => { mockStore.delete(k); say(k); },
    getAllKeys: async () => [...mockStore.keys()],
    multiRemove: async (keys: string[]) => { keys.forEach((k) => { mockStore.delete(k); say(k); }); },
  } };
});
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
let mockUser = { id: "u1", username: "Ada", email: "a@b.c", auth_provider: "email", account_type: "student", onboarding_completed: true };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn(), signOut: jest.fn() }) }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: async () => ({ userType: "jamb" }) }));
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: async () => null }));
jest.mock("@/screens/myworld/CollectionsSection", () => ({ CollectionsSection: () => null }));
jest.mock("@/components/account/AvatarPicker", () => () => null);
jest.mock("@/components/account/NameToShowField", () => () => null);
jest.mock("@/screens/TermsScreen", () => () => null);
jest.mock("@/screens/PrivacyScreen", () => () => null);
jest.mock("@/components/brand/LevelUpLogo", () => ({ LevelUpLogo: () => null }));

import React, { act, Fragment } from "react";
import { View } from "react-native";
import { LearningResourcesBlock } from "@/components/careerIntelligence/LearningResourcesBlock";
import { SaveButton } from "@/components/careerIntelligence/SaveButton";
import { ToastProvider } from "@/components/careerIntelligence/Toast";
import { ConsideringToggle, UniversityShortlistProvider } from "@/components/careerIntelligence/UniversityShortlist";
import { click, flush, mount, qa, type Mounted } from "@/components/onboarding/domTestHarness";
import { flushQueue, setCareerCacheIdentity } from "@/lib/careerCache";
import { careerData } from "@/lib/careerData";
import { jwt } from "@/lib/testing/staleTabHarness";
import type { CareerLearningResource } from "@/types/career";
import CareerHomeScreen from "./CareerHomeScreen";
import CareerProfileScreen from "./CareerProfileScreen";
import MyWorldScreen from "./MyWorldScreen";

const BOOK = { type: "resource" as const, id: "https://example.org/social-world", name: "The social world", chip: "Resource", url: "https://example.org/social-world" };
const SCHOOL = { schoolId: "sch-1", schoolName: "Test University", officialName: "Test University" };
const SCHOOLS = [SCHOOL];
const UNIVERSITY = { type: "school" as const, id: "jamb-1|sch-1", name: "Considering Test University for Sociology", chip: "School" };
/** What is saved in this run: a resource, or a university a student is considering. */
let item: typeof BOOK | typeof UNIVERSITY = BOOK;
const resource = { url: BOOK.url, targetName: BOOK.name, provider: "Open Press", resourceType: "programme_reading", ownershipScope: "programme", accessType: "free", reviewStatus: "approved_guidance_v1" } as unknown as CareerLearningResource;

type Row = { id: string; entityType: string; entityId: string; label?: string };
const server = { mode: "up" as "up" | "down" | "refuse", dropNext: 0, hold: null as Promise<void> | null, rows: {} as Record<string, Row[]>, ids: 0, posts: 0, reads: 0, listDown: false, refuseId: "" };
const reply = (data: unknown, status = 200) => {
  const body = { success: status < 400, data };
  return { ok: status < 400, status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body } as unknown as Response;
};
async function handle(url: string, init: RequestInit = {}): Promise<Response> {
  const path = String(url).replace("https://example.invalid", "");
  const method = init.method ?? "GET";
  const saves = path.startsWith("/api/career/saved");
  if (saves && method === "POST") server.posts += 1;
  if (saves && method !== "GET") await server.hold;
  if (server.mode === "down") throw new TypeError("Network request failed");
  if (saves && method !== "GET" && server.dropNext) { server.dropNext -= 1; throw new TypeError("Network request failed"); }
  if (saves && method === "GET") server.reads += 1;
  if (saves && (method === "GET" ? server.listDown : server.mode === "refuse" || (server.refuseId && path.endsWith(server.refuseId)))) return reply(null, 500);
  if (!saves) return reply({ status: "real", data: path === "/api/career/notes" ? [] : null });
  const who = JSON.parse(Buffer.from((init.headers as Record<string, string>).Authorization.split(".")[1], "base64").toString()).sub as string;
  const rows = (server.rows[who] ??= []);
  if (method === "POST") {
    const { entityType, entityId, label } = JSON.parse(String(init.body)) as Row;
    const row = rows.find((entry) => entry.entityId === entityId) ?? { id: `row-${(server.ids += 1)}`, entityType, entityId, label };
    if (!rows.includes(row)) rows.push(row);
    return reply({ status: "real", data: row });
  }
  if (method === "DELETE") server.rows[who] = rows.filter((row) => !path.endsWith(`/${row.id}`));
  return reply({ status: "real", data: method === "DELETE" ? null : [...rows] });
}

let m: Mounted;
const settle = async () => { for (let i = 0; i < 6; i += 1) await flush(5); };
const page = () => (
  <>
    <View testID="button"><SaveButton entityType={item.type} entityId={item.id} label={item.name} /></View>
    {item === BOOK ? (
      <>
        <View testID="standard"><LearningResourcesBlock resources={[resource]} /></View>
        <View testID="compact"><LearningResourcesBlock resources={[resource]} presentation="compact" /></View>
      </>
    ) : (
      <View testID="shortlist">
        <UniversityShortlistProvider key={mockUser.id} userId={mockUser.id} programmeId="jamb-1" schools={SCHOOLS}>
          <ConsideringToggle school={SCHOOL} programmeId="jamb-1" programmeName="Sociology" name={SCHOOL.schoolName} />
        </UniversityShortlistProvider>
      </View>
    )}
    <View testID="home"><CareerHomeScreen /></View>
    <View testID="profile"><CareerProfileScreen /></View>
    <View testID="world"><MyWorldScreen /></View>
  </>
);
const open = async () => { m = mount(page()); await settle(); };
const view = (id: string) => qa(m.container, `[data-testid="${id}"]`)[0];
/** The one text in a view that says where the item is, and nothing in it when the item is not listed. */
const said = (id: string, words: RegExp) => qa(view(id), "*").filter((el) => !el.children.length && words.test(el.textContent ?? "")).map((el) => el.textContent);
const BUTTON = /^(Save|Saving…|Saved|Only on this device)$/;
const ROW = /^((Resource|School)( · .*)?|Being saved|Only on this device|Saved in My World)$/;
const tick = () => qa(view("shortlist"), '[role="checkbox"]')[0];
const all = () => ({
  button: said("button", BUTTON),
  ...(item === BOOK ? { standard: said("standard", BUTTON), compact: said("compact", BUTTON) } : { ticked: tick().getAttribute("aria-checked") }),
  home: said("home", ROW), profile: said("profile", ROW), world: said("world", ROW),
});
/** What all() is when the buttons say `word`, the lists on Home and Profile add `mark`, and My World says `world`. */
const everywhere = (word: string, mark = "", world?: string) => {
  const row = world ? [`${item.chip}${mark}`] : [];
  return {
    button: [word],
    ...(item === BOOK ? { standard: [word], compact: [word] } : { ticked: String(Boolean(world)) }),
    home: row, profile: row, world: world ? [item.chip, world] : [],
  };
};
const NONE = () => everywhere("Save");
const SENDING = () => everywhere("Saving…", " · Being saved", "Being saved");
const HERE = () => everywhere("Only on this device", " · Only on this device", "Only on this device");
const SAVED = () => everywhere("Saved", "", "Saved in My World");
/** What My World says when the list is not what the account said just now. */
const COPY = /could not be reached|slow to answer/;
const notices = () => (m.container.textContent ?? "").match(/Saved on this device only/);
const saveControl = (id: string) => (id === "shortlist" ? tick() : qa(view(id), '[role="button"]').find((el) => BUTTON.test(el.textContent ?? ""))!);
const press = async (id: string) => { click(saveControl(id)); await settle(); };
/** A second tab of the same browser: its own copy of the data layer, on the same storage. */
const otherTab = async (run: (cache: typeof import("@/lib/careerCache"), data: typeof import("@/lib/careerData")["careerData"]) => Promise<unknown>) => {
  let modules!: [typeof import("@/lib/careerCache"), typeof import("@/lib/careerData")];
  jest.isolateModules(() => { modules = [require("@/lib/careerCache"), require("@/lib/careerData")]; });
  expect(modules[0].flushQueue).not.toBe(flushQueue);
  otherTabWrites = true;
  await modules[0].setCareerCacheIdentity("u1");
  await run(modules[0], modules[1].careerData);
  otherTabWrites = false;
  await settle();
};

beforeEach(async () => {
  mockStore.clear();
  mockUser = { ...mockUser, id: "u1" };
  Object.assign(server, { mode: "up", dropNext: 0, hold: null, rows: {}, ids: 0, posts: 0, reads: 0, listDown: false, refuseId: "" });
  localStorage.setItem("sifter_auth_token_v2", jwt("u1"));
  globalThis.fetch = handle as typeof fetch;
  await setCareerCacheIdentity("u1");
});
afterEach(async () => {
  m.unmount();
  await setCareerCacheIdentity(null);
});

it.each([
  ["button", BOOK], ["standard", BOOK], ["compact", BOOK], ["button", UNIVERSITY], ["shortlist", UNIVERSITY],
])("pressed on the %s: every view says the same true thing at every step", async (pressed, saves) => {
  item = saves;
  await open();
  expect(all()).toEqual(NONE());

  // Pressed, twice at once where one press must not become two, and not answered.
  let release!: () => void;
  const hold = () => { server.hold = new Promise((resolve) => { release = resolve; }); };
  hold();
  act(() => { click(saveControl(pressed)); if (pressed === "button" || pressed === "shortlist") click(saveControl(pressed)); });
  await settle();
  expect(server.posts).toBe(1);
  expect(all()).toEqual(SENDING());

  // The first request is dropped, and the app's own retry is accepted.
  server.dropNext = 1;
  server.hold = null;
  release();
  await settle();
  expect(server.rows.u1).toHaveLength(1);
  expect(all()).toEqual(SAVED());

  // Removed, in My World: on the account until the account has answered.
  const remove = () => qa(view("world"), `[aria-label="Remove ${item.name}"]`)[0];
  hold();
  click(remove());
  await settle();
  expect(all()).toEqual(SAVED());
  server.hold = null;
  release();
  await settle();
  expect(server.rows.u1).toEqual([]);
  expect(all()).toEqual(NONE());

  // Offline, then the server refuses, then a reload while it still does.
  server.mode = "down";
  await press(pressed);
  expect(all()).toEqual(HERE());
  server.mode = "refuse";
  await flushQueue();
  await settle();
  expect(all()).toEqual(HERE());
  m.unmount();
  await open();
  expect(all()).toEqual(HERE());
  expect(view("world").textContent).not.toMatch(COPY); // the account answered: it only refused the save

  // Sent here, with the page open, while the list cannot be read. A reload then says the same.
  server.mode = "up";
  server.listDown = true;
  await flushQueue();
  await settle();
  expect(server.rows.u1).toHaveLength(1);
  expect(all()).toEqual(SAVED());
  m.unmount();
  await open();
  expect(all()).toEqual(SAVED());
  server.listDown = false;
  m.unmount();
  await open();
  expect(all()).toEqual(SAVED());

  // Removed in another tab, saved offline again, and sent by another tab.
  await otherTab((_cache, data) => data.removeSavedItem(server.rows.u1[0].id));
  expect(all()).toEqual(NONE());
  server.mode = "down";
  await press(pressed);
  expect(all()).toEqual(HERE());
  expect(notices()).not.toBeNull();
  server.mode = "up";
  await otherTab((cache) => cache.flushQueue());
  expect(server.rows.u1).toHaveLength(1);
  expect(all()).toEqual(SAVED());
  expect(notices()).toBeNull();

  // Removed offline, and sent later.
  const REMOVED = "Removed on this device.";
  server.mode = "down";
  m.unmount();
  await open();
  click(remove());
  await settle();
  expect(all()).toEqual(NONE());
  expect(view("world").textContent).toContain(REMOVED);
  expect(view("world").textContent).toMatch(COPY);
  server.mode = "up";
  await flushQueue();
  await settle();
  expect(server.rows.u1).toEqual([]);
  expect(view("world").textContent).not.toContain(REMOVED);
  expect(view("world").textContent).not.toMatch(COPY);

  // Waiting again, and taken away before it was sent.
  server.mode = "down";
  await press(pressed);
  click(remove());
  await settle();
  expect(all()).toEqual(NONE());
  server.mode = "up";
  await flushQueue();
  await settle();
  expect(server.rows.u1).toEqual([]);

  // Someone else signs in, with the page open: nothing of the first learner's.
  await press(pressed);
  expect(all()).toEqual(SAVED());
  localStorage.setItem("sifter_auth_token_v2", jwt("u2"));
  await setCareerCacheIdentity("u2", { dropOthers: true });
  await settle();
  expect(all()).toEqual(NONE());
  mockUser = { ...mockUser, id: "u2" };
  m.rerender(page());
  await settle();
  expect(all()).toEqual(NONE());
}, 60_000);

/** As in the app: the pages belong to one person, and the toast above them does not. */
const app = () => (
  <ToastProvider>
    <Fragment key={mockUser.id}>
      {page()}
      <View testID="icon"><SaveButton compact entityType={item.type} entityId={item.id} label={item.name} /></View>
    </Fragment>
  </ToastProvider>
);
const signIn = async (id: string, provider = "email") => {
  localStorage.removeItem("sifter_auth_token_v2");
  await setCareerCacheIdentity(null, { keepStored: true });
  await settle();
  if (provider === "email") localStorage.setItem("sifter_auth_token_v2", jwt(id));
  await setCareerCacheIdentity(id);
  mockUser = { ...mockUser, id, auth_provider: provider };
  m.rerender(app());
  await settle();
};
const lists = () => ["home", "profile", "world"].map((id) => view(id).textContent).join(" ");
const MESSAGE = /to My World\.|from My World\.|on this device\.|the universities you are considering\./;

it.each([
  ["icon", BOOK, "u2"], ["icon", BOOK, "guest_1"], ["compact", BOOK, "guest_1"], ["shortlist", UNIVERSITY, "u2"],
])("an answer to %s that comes after the learner has left changes nothing for the next", async (pressed, saves, next) => {
  item = saves;
  const provider = next === "u2" ? "email" : "guest";
  const hers = { id: "row-u2", entityType: "role", entityId: "nurse", label: "Nurse" };
  server.rows.u2 = [hers];
  m = mount(app());
  await settle();
  // A resource is only removed in My World.
  const button = (removing: boolean) => (pressed === "icon" ? qa(view("icon"), '[role="button"]')[0]
    : removing && saves === BOOK ? qa(view("world"), `[aria-label="Remove ${item.name}"]`)[0] : saveControl(pressed));

  for (const removing of [false, true]) {
    let release!: () => void;
    server.hold = new Promise((resolve) => { release = resolve; });
    click(button(removing));
    await settle();
    await signIn(next, provider);
    // The next learner does not wait for the first one's request.
    if (next === "u2") expect(lists()).toContain("Nurse");
    const before = lists();
    expect(before).not.toContain(item.name);

    const seen: string[] = [];
    const watch = new MutationObserver(() => { seen.push(m.container.textContent ?? ""); });
    watch.observe(m.container, { subtree: true, childList: true, characterData: true });
    const reads = server.reads;
    server.hold = null;
    release();
    await settle();
    watch.disconnect();
    expect(server.rows.u1).toHaveLength(removing ? 0 : 1);
    expect([m.container.textContent, ...seen].filter((text) => MESSAGE.test(text ?? ""))).toEqual([]);
    expect(lists()).toBe(before);
    expect(server.reads).toBe(reads);
    expect(server.rows.u2).toEqual([hers]);

    await signIn("u1");
    if (removing) expect(lists()).not.toContain(item.name);
    else expect(lists()).toContain(item.name);
  }
}, 60_000);

it("a save or removal is never sent with the sign-in of another tab's learner", async () => {
  item = BOOK;
  await open();
  localStorage.setItem("sifter_auth_token_v2", jwt("u2"));
  await press("button");
  expect(server.rows.u2 ?? []).toEqual([]);
  expect(server.posts).toBe(0);
  expect(all()).toEqual(HERE());
  localStorage.setItem("sifter_auth_token_v2", jwt("u1"));
  await flushQueue();
  await settle();
  expect(all()).toEqual(SAVED());

  const row = server.rows.u1[0];
  localStorage.setItem("sifter_auth_token_v2", jwt("u2"));
  expect((await careerData.removeSavedItem(row.id)).status).toBe("pending");
  expect(server.rows.u1).toEqual([row]);
  localStorage.setItem("sifter_auth_token_v2", jwt("u1"));
  await flushQueue();
  await settle();
  expect(server.rows.u1).toEqual([]);
}, 60_000);

it("a guidance path read while the learner leaves is not the next one's", async () => {
  await open();
  localStorage.setItem("sifter_auth_token_v2", jwt("u2"));
  await setCareerCacheIdentity("u2");
  server.mode = "down";
  await careerData.saveGuidancePath({ path: { notes: ["theirs"] } as never });
  localStorage.setItem("sifter_auth_token_v2", jwt("u1"));
  await setCareerCacheIdentity(null, { keepStored: true });
  await setCareerCacheIdentity("u1");
  const reading = careerData.getGuidancePath();
  await setCareerCacheIdentity("u2");
  expect(JSON.stringify(await reading)).not.toContain("theirs");
});

it("a note or guidance path is never sent with the sign-in of another tab's learner", async () => {
  await open();
  const sent: string[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => { if (init.method && init.method !== "GET") sent.push(url); return handle(url, init); }) as typeof fetch;
  localStorage.setItem("sifter_auth_token_v2", jwt("u2"));
  expect((await careerData.upsertNote("role", "nurse", "mine")).status).toBe("pending");
  expect((await careerData.saveGuidancePath({ path: { notes: ["mine"] } as never })).status).toBe("pending");
  expect((await careerData.deleteGuidanceSnapshot("s1")).status).toBe("coming_soon");
  expect(sent).toEqual([]);
});

it("My World says what was removed only while that is true", async () => {
  item = BOOK;
  const [first, second] = [{ id: "row-a", entityType: "role", entityId: "a", label: "Nurse" }, { id: "row-b", entityType: "role", entityId: "b", label: "Baker" }];
  server.rows.u1 = [first, second];
  await open();
  const remove = async (name: string) => { click(qa(view("world"), `[aria-label="Remove ${name}"]`)[0]); await settle(); };
  const REMOVED = "Removed on this device.";
  server.mode = "down";
  await remove("Nurse");
  await remove("Baker");
  expect(view("world").textContent).toContain(REMOVED);
  // The first is sent, the second not yet.
  server.mode = "up";
  server.refuseId = second.id;
  await flushQueue();
  await settle();
  expect(server.rows.u1).toEqual([second]);
  expect(view("world").textContent).toContain(REMOVED);
  server.refuseId = "";
  await flushQueue();
  await settle();
  expect(server.rows.u1).toEqual([]);
  expect(view("world").textContent).not.toContain(REMOVED);

  // Removed here, and saved again in another tab.
  server.rows.u1 = [first];
  m.unmount();
  await open();
  await remove("Nurse");
  expect(view("world").textContent).toContain("Nurse removed from My World.");
  await otherTab((_cache, data) => data.saveItem("role", "a", "Nurse"));
  expect(view("world").textContent).toContain("Nurse");
  expect(view("world").textContent).not.toContain("removed from My World.");
}, 60_000);
