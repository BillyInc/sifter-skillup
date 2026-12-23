/**
 * "Back to my workspace" and signing in reopen the last admin page. The admin
 * shell stays mounted behind Settings, so it also reports student addresses:
 * those must never be stored, or Back would open Settings again.
 */
import fs from "fs";
import path from "path";

const mockStore = new Map<string, string>();
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
  },
}));

/* eslint-disable import/first */
import { getAdminResume, saveAdminResume } from "./adminResume";
/* eslint-enable import/first */

const last = async () => (await getAdminResume("u1"))?.href;
beforeEach(() => mockStore.clear());

it.each(["settings", "settings/my-school", "home", "profile", "explore?q=law", "", "studentsettings"])(
  "opening /%s keeps the admin page before it", async (page) => {
    await saveAdminResume({ href: "/(admin)/analytics", label: "x" }, "u1");
    await saveAdminResume({ href: `/(admin)/${page}`, label: "x" }, "u1");
    expect(await last()).toBe("/(admin)/analytics");
  },
);

it("a student address already stored on a device is not used", async () => {
  mockStore.set("@levelup_admin_resume_v1:u1", JSON.stringify({ href: "/(admin)/settings" }));
  expect(await last()).toBeUndefined();
});

it("every page under app/(admin) can be returned to, on both web address forms", async () => {
  const pages = fs.readdirSync(path.join(__dirname, "..", "..", "app", "(admin)"))
    .map((name) => name.replace(/\.tsx?$/, "")).filter((name) => !name.startsWith("_"));
  expect(pages.length).toBeGreaterThan(10);
  for (const page of [...pages, "students?mode=jamb", "workspace-explore/domain/D001", "admin/dashboard"]) {
    await saveAdminResume({ href: `/(admin)/${page}`, label: "x" }, "u1");
    expect(await last()).toBe(`/(admin)/${page}`);
  }
});
