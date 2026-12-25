/**
 * Admin navigation model: Home / Manage / Intelligence / Explore / Settings.
 *
 * What is pinned here:
 *  - the groups, their order and the rows per audience;
 *  - that the regroup changed placement and labels only: the set of rows each
 *    audience can see is identical to the pre-regroup set (legacy fixture);
 *  - that every admin route is still reachable from a nav row or is listed as
 *    a child route, and every row opens a route that exists;
 *  - the active-row rule.
 * Visibility is a UI convenience only; the route gate and the server decide
 * access, so nothing here asserts a permission.
 */
import fs from "fs";
import path from "path";
import {
  ADMIN_NAV_GROUP_TITLES,
  ADMIN_NAV_LABELS,
  ADMIN_ROUTES_OUTSIDE_NAV,
  activeAdminNavKey,
  getAdminNavGroups,
  type AdminNavContext,
  type AdminNavGroup,
} from "./adminNav";
import legacy from "./adminNavLegacyVisibility.fixture.json";

const tree = (groups: AdminNavGroup[]) =>
  groups.map((g) => `${g.title}: ${g.items.map((i) => i.label).join(" | ")}`);

const GROUP_ORDER = ["Home", "Manage", "Intelligence", "Explore", "Settings"];

const school: AdminNavContext = { organizationType: "secondary_school", role: "owner" };
const tutorial: AdminNavContext = { organizationType: "tutorial_centre", role: "owner" };
const cafe: AdminNavContext = { organizationType: "jamb_cafe", role: "owner" };
const providerSession: AdminNavContext = { organizationType: "secondary_school", role: "owner", providerSessionOnly: true };
const university: AdminNavContext = { organizationType: "university", role: "owner" };
const staff: AdminNavContext = { isInternalStaff: true };
const viewerSchool: AdminNavContext = { organizationType: "secondary_school", role: "data_viewer" };
const viewerUniversity: AdminNavContext = { organizationType: "university", role: "data_viewer" };

describe("grouped admin navigation per audience", () => {
  it("secondary school owner", () => {
    expect(tree(getAdminNavGroups(school))).toEqual([
      "Home: Home",
      "Manage: Students | Referrals",
      "Intelligence: Market intelligence | Learner interest",
      "Explore: Knowledge library",
      "Settings: Profile + team | Class subjects | Verification | Feedback | Account settings",
    ]);
  });

  it("tutorial centre and JAMB café owners (provider)", () => {
    const expected = [
      "Home: Home",
      "Manage: Student sessions | JAMB accounts | Referrals",
      "Intelligence: Market intelligence | Learner interest",
      "Explore: Knowledge library",
      "Settings: Profile + team | Verification | Feedback | Account settings",
    ];
    expect(tree(getAdminNavGroups(tutorial))).toEqual(expected);
    expect(tree(getAdminNavGroups(cafe))).toEqual(expected);
    expect(tree(getAdminNavGroups(providerSession))).toEqual(expected);
  });

  it("university owner", () => {
    expect(tree(getAdminNavGroups(university))).toEqual([
      "Home: Home",
      "Manage: Referrals",
      "Intelligence: Programme skill coverage | Domain reach audit | Market intelligence | Peer benchmarks | Learner interest",
      "Explore: Knowledge library",
      "Settings: Profile + team | Verification | Feedback | Account settings",
    ]);
  });

  it("internal staff without an organisation get the school tree plus Learner interest and Organisation reviews", () => {
    expect(tree(getAdminNavGroups(staff))).toEqual([
      "Home: Home",
      "Manage: Students | Referrals | Organisation reviews",
      "Intelligence: Market intelligence | Learner interest",
      "Explore: Knowledge library",
      "Settings: Profile + team | Verification | Feedback | Account settings",
    ]);
  });

  it("data viewers have Home and the reduced rows: no Learner interest, Verification, Feedback or students", () => {
    expect(tree(getAdminNavGroups(viewerSchool))).toEqual([
      "Home: Home",
      "Manage: Referrals",
      "Intelligence: Market intelligence",
      "Explore: Knowledge library",
      "Settings: Profile + team | Account settings",
    ]);
    expect(tree(getAdminNavGroups(viewerUniversity))).toEqual([
      "Home: Home",
      "Manage: Referrals",
      "Intelligence: Programme skill coverage | Domain reach audit | Market intelligence | Peer benchmarks",
      "Explore: Knowledge library",
      "Settings: Profile + team | Account settings",
    ]);
  });

  it("the server's educator role, which manages students, has Home and Students", () => {
    const keys = getAdminNavGroups({ organizationType: "secondary_school", role: "educator" }).flatMap((g) => g.items.map((i) => i.key));
    expect(keys).toEqual(expect.arrayContaining(["guidance", "students"]));
  });

  it("lists Class subjects only for a student-managing seat of an explicit secondary school", () => {
    const has = (ctx: AdminNavContext) => getAdminNavGroups(ctx).some((g) => g.items.some((i) => i.key === "class-subjects"));
    for (const role of ["owner", "institution_admin", "admin", "educator", "provisioning_manager"] as const) {
      expect(has({ organizationType: "secondary_school", role })).toBe(true);
    }
    for (const role of [undefined, "data_viewer", "counsellor", "hod", "dean", "course_advisor", "admissions_officer"] as const) {
      expect(has({ organizationType: "secondary_school", role })).toBe(false);
    }
    for (const ctx of [tutorial, cafe, providerSession, university, staff, { role: "owner" } as AdminNavContext]) {
      expect(has(ctx)).toBe(false);
    }
  });

  it("a non-management role has no Verification row, and a role without learner scope has no student rows", () => {
    const hod = getAdminNavGroups({ organizationType: "secondary_school", role: "hod" });
    expect(hod.flatMap((g) => g.items).some((i) => i.key === "verify")).toBe(false);
    const advisor = getAdminNavGroups({ organizationType: "secondary_school", role: "course_advisor" });
    expect(advisor.flatMap((g) => g.items).some((i) => i.key === "students")).toBe(false);
  });

  it("never lists university-only rows for advisory audiences, or student rows for universities", () => {
    for (const ctx of [school, tutorial, cafe, staff]) {
      const keys = getAdminNavGroups(ctx).flatMap((g) => g.items.map((i) => i.key));
      for (const k of ["domain-reach", "skills-gap", "peers"]) expect(keys).not.toContain(k);
    }
    const uni = getAdminNavGroups(university).flatMap((g) => g.items.map((i) => i.key));
    for (const k of ["students", "session", "jamb-accounts"]) expect(uni).not.toContain(k);
  });
});

describe("structure of every audience's tree", () => {
  const ORG = [undefined, "secondary_school", "tutorial_centre", "jamb_cafe", "university"] as const;
  const ROLES = [undefined, "owner", "admin", "institution_admin", "dean", "hod", "counsellor", "course_advisor", "admissions_officer", "provisioning_manager", "data_viewer"] as const;
  const all = ORG.flatMap((organizationType) =>
    ROLES.flatMap((role) =>
      [false, true].flatMap((isInternalStaff) =>
        [false, true].map((providerSessionOnly) => ({
          id: `${organizationType}|${role}|${isInternalStaff}|${providerSessionOnly}`,
          ctx: { organizationType, role, isInternalStaff, providerSessionOnly } as AdminNavContext,
        })),
      ),
    ),
  );

  it("uses only the five group titles, in order, with no empty group and no repeated key or label", () => {
    for (const { id, ctx } of all) {
      const groups = getAdminNavGroups(ctx);
      const titles = groups.map((g) => g.title);
      expect(titles.every((t) => GROUP_ORDER.includes(t))).toBe(true);
      expect(titles).toEqual(GROUP_ORDER.filter((t) => titles.includes(t)));
      expect(groups.every((g) => g.title === ADMIN_NAV_GROUP_TITLES[g.key])).toBe(true);
      expect(groups.every((g) => g.items.length > 0)).toBe(true);
      const items = groups.flatMap((g) => g.items);
      expect(new Set(items.map((i) => i.key)).size).toBe(items.length);
      expect(new Set(items.map((i) => i.label)).size).toBe(items.length);
      // Home is always first when present.
      if (titles.includes("Home")) expect(groups[0].key).toBe("home");
      expect(id).toBeTruthy();
    }
  });

  it("has no counts, badges or role/learner text in any label or group title", () => {
    for (const { ctx } of all) {
      for (const g of getAdminNavGroups(ctx)) {
        expect(g.title).not.toMatch(/\d|workspace|_/i);
        for (const i of g.items) expect(i.label).not.toMatch(/\d|_|\bID\b/);
      }
    }
  });

  it("shows exactly the rows each audience could see before the regroup (placement changed, visibility did not)", () => {
    const sets = legacy.sets as Record<string, string[]>;
    const combos = legacy.combos as Record<string, string>;
    expect(Object.keys(combos)).toHaveLength(all.length);
    for (const { id, ctx } of all) {
      const now = getAdminNavGroups(ctx).flatMap((g) => g.items.map((i) => i.key)).sort();
      // Added since: every seat gets Account settings (two-step security is there),
      // and a view-only seat gets the Home row it already lands on.
      const before = [...sets[combos[id]], "account-settings"];
      const addsHome = ctx.role === "data_viewer" && !before.includes("dashboard");
      // Added since, for secondary schools only.
      const addsClasses = ctx.organizationType === "secondary_school" && !ctx.providerSessionOnly
        && ["owner", "admin", "institution_admin", "provisioning_manager"].includes(ctx.role ?? "");
      // Added since, for Sifter's own staff only: Organisation reviews.
      expect({ id, keys: now }).toEqual({
        id,
        keys: [...before, ...(addsHome ? ["guidance"] : []), ...(addsClasses ? ["class-subjects"] : []), ...(ctx.isInternalStaff ? ["organisation-reviews"] : [])].sort(),
      });
    }
  });
});

describe("every admin route stays reachable", () => {
  const adminDir = path.join(__dirname, "..", "..", "app", "(admin)");
  const routes = fs
    .readdirSync(adminDir)
    .map((name) => name.replace(/\.tsx?$/, ""))
    .filter((name) => !name.startsWith("_"));
  const everyRow = [school, tutorial, university, staff, viewerSchool].flatMap((ctx) =>
    getAdminNavGroups(ctx).flatMap((g) => g.items),
  );

  it("each app/(admin) route has a nav row for some audience or is listed as a child route", () => {
    expect(routes.length).toBeGreaterThan(10);
    const unaccounted = routes.filter(
      (route) => !everyRow.some((i) => i.match === route) && !(route in ADMIN_ROUTES_OUTSIDE_NAV),
    );
    expect(unaccounted).toEqual([]);
  });

  it("the child-route list names real routes that have no nav row", () => {
    for (const route of Object.keys(ADMIN_ROUTES_OUTSIDE_NAV)) {
      expect(routes).toContain(route);
      expect(everyRow.some((i) => i.match === route)).toBe(false);
    }
  });

  it("Account settings opens the shared Settings page, for every audience and role", () => {
    const rows = everyRow.filter((i) => i.key === "account-settings");
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
      row.go(router);
      expect(router.push).toHaveBeenCalledWith("/(tabs)/settings");
    }
    expect(fs.existsSync(path.join(adminDir, "..", "(tabs)", "settings", "index.tsx"))).toBe(true);
  });

  it("every other row opens an existing admin route, keeping its query (JAMB accounts mode)", () => {
    for (const row of everyRow.filter((i) => i.key !== "account-settings")) {
      const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
      row.go(router);
      const href = [...router.push.mock.calls, ...router.replace.mock.calls][0][0] as string;
      expect(href.startsWith("/(admin)/")).toBe(true);
      expect(routes).toContain(href.slice("/(admin)/".length).split(/[?/]/)[0]);
    }
    const jamb = everyRow.find((i) => i.key === "jamb-accounts")!;
    const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
    jamb.go(router);
    expect(router.push).toHaveBeenCalledWith("/(admin)/students?mode=jamb");
  });

  it("Home opens the audience's own landing route", () => {
    const home = (ctx: AdminNavContext) => getAdminNavGroups(ctx)[0].items[0];
    const r1 = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
    home(university).go(r1);
    expect(r1.replace).toHaveBeenCalledWith("/(admin)/dashboard");
    const r2 = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
    home(school).go(r2);
    expect(r2.replace).toHaveBeenCalledWith("/(admin)/guidance");
  });
});

describe("activeAdminNavKey", () => {
  const schoolGroups = getAdminNavGroups(school);
  const uniGroups = getAdminNavGroups(university);
  const providerGroups = getAdminNavGroups(tutorial);

  it("marks the row for a top-level page, native and web paths alike", () => {
    expect(activeAdminNavKey(schoolGroups, "/guidance")).toBe("guidance");
    expect(activeAdminNavKey(schoolGroups, "/admin/analytics")).toBe("learning-interest");
    expect(activeAdminNavKey(uniGroups, "/admin/dashboard")).toBe("dashboard");
    expect(activeAdminNavKey(uniGroups, "/admin/peers")).toBe("peers");
    expect(activeAdminNavKey(schoolGroups, "/admin/workspace-profile")).toBe("profile");
    expect(activeAdminNavKey(schoolGroups, "/admin/affiliation")).toBe("affiliation");
  });

  it("marks Knowledge library for the nested catalogue, on both web path spellings", () => {
    expect(activeAdminNavKey(schoolGroups, "/workspace-explore/domain/D001")).toBe("explore");
    expect(activeAdminNavKey(uniGroups, "/admin/workspace-explore/programme/p1")).toBe("explore");
    expect(activeAdminNavKey(uniGroups, "/admin/explore")).toBe("explore");
  });

  it("marks Students, not Home, on a student's guidance page", () => {
    expect(activeAdminNavKey(schoolGroups, "/admin/students/u-1/guidance")).toBe("students");
    expect(activeAdminNavKey(schoolGroups, "/students/u-1/guidance")).toBe("students");
  });

  it("keeps the guidance setup step under Home for advisory audiences", () => {
    expect(activeAdminNavKey(schoolGroups, "/admin/guidance-start")).toBe("guidance");
  });

  it("marks the audience's Home row for bare /admin", () => {
    expect(activeAdminNavKey(uniGroups, "/admin")).toBe("dashboard");
    expect(activeAdminNavKey(schoolGroups, "/admin")).toBe("guidance");
    expect(activeAdminNavKey(providerGroups, "/admin")).toBe("guidance");
    expect(activeAdminNavKey(getAdminNavGroups(staff), "/admin")).toBe("guidance");
    expect(activeAdminNavKey(getAdminNavGroups(viewerUniversity), "/admin")).toBe("dashboard");
    expect(activeAdminNavKey(getAdminNavGroups(viewerSchool), "/admin")).toBe("guidance");
    // Only the bare path: a child page still marks no row.
    expect(activeAdminNavKey(uniGroups, "/admin/expert-dossier")).toBeNull();
  });

  it("marks no row for a child page that has no row, rather than a wrong one", () => {
    expect(activeAdminNavKey(schoolGroups, "/admin/expert-dossier")).toBeNull();
    expect(activeAdminNavKey(uniGroups, "/admin/guidance-start")).toBeNull();
    expect(activeAdminNavKey(uniGroups, "/admin/students")).toBeNull();
    expect(activeAdminNavKey(schoolGroups, "")).toBeNull();
    expect(activeAdminNavKey(schoolGroups, undefined)).toBeNull();
  });

  it("marks one row only; provider /students is the JAMB accounts row", () => {
    expect(activeAdminNavKey(providerGroups, "/admin/students")).toBe("jamb-accounts");
    expect(activeAdminNavKey(providerGroups, "/admin/session")).toBe("session");
  });

  describe("rows that share a path segment", () => {
    // JAMB accounts and Students are both /students. No audience lists both
    // today, but the rule must hold if one does: one row per location.
    const jambRow = providerGroups.flatMap((g) => g.items).find((i) => i.key === "jamb-accounts")!;
    const studentsRow = schoolGroups.flatMap((g) => g.items).find((i) => i.key === "students")!;
    const both: AdminNavGroup[] = [
      { key: "manage", title: "Manage", items: [jambRow, studentsRow] },
    ];
    const bothReversed: AdminNavGroup[] = [
      { key: "manage", title: "Manage", items: [studentsRow, jambRow] },
    ];

    it("marks JAMB accounts, and only it, for ?mode=jamb", () => {
      expect(activeAdminNavKey(both, "/admin/students", { mode: "jamb" })).toBe("jamb-accounts");
      expect(activeAdminNavKey(bothReversed, "/admin/students", { mode: "jamb" })).toBe("jamb-accounts");
    });

    it("marks Students, and only it, without the jamb mode, whatever the row order", () => {
      expect(activeAdminNavKey(both, "/admin/students")).toBe("students");
      expect(activeAdminNavKey(bothReversed, "/admin/students")).toBe("students");
      expect(activeAdminNavKey(both, "/admin/students", { mode: "school" })).toBe("students");
      expect(activeAdminNavKey(both, "/admin/students", { mode: undefined })).toBe("students");
      expect(activeAdminNavKey(both, "/admin/students/u-1/guidance", { mode: "jamb" })).toBe("jamb-accounts");
    });

    it("an audience with only one of the rows still marks that row", () => {
      expect(activeAdminNavKey(providerGroups, "/admin/students", { mode: "jamb" })).toBe("jamb-accounts");
      expect(activeAdminNavKey(providerGroups, "/admin/students", { mode: "school" })).toBe("jamb-accounts");
      expect(activeAdminNavKey(schoolGroups, "/admin/students", { mode: "jamb" })).toBe("students");
    });

    it("never yields more than one key for any row set, path and mode", () => {
      for (const groups of [both, bothReversed, schoolGroups, providerGroups, uniGroups]) {
        for (const path of ["/admin/students", "/students", "/admin/session", "/admin/dashboard", "/admin"]) {
          for (const mode of [undefined, "jamb", "school"]) {
            const key = activeAdminNavKey(groups, path, { mode });
            expect(key === null || typeof key === "string").toBe(true);
          }
        }
      }
    });
  });
});

describe("nav labels are the single source for row labels", () => {
  const everyAudience = [school, tutorial, cafe, providerSession, university, staff, viewerSchool, viewerUniversity];
  it("every row label is one of ADMIN_NAV_LABELS", () => {
    const allowed = new Set<string>(Object.values(ADMIN_NAV_LABELS));
    for (const ctx of everyAudience) {
      for (const item of getAdminNavGroups(ctx).flatMap((g) => g.items)) {
        expect(allowed).toContain(item.label);
      }
    }
  });
  it("every ADMIN_NAV_LABELS entry is used by some audience's row", () => {
    const used = new Set(everyAudience.flatMap((ctx) => getAdminNavGroups(ctx).flatMap((g) => g.items.map((i) => i.label))));
    for (const label of Object.values(ADMIN_NAV_LABELS)) expect(used).toContain(label);
  });
});
