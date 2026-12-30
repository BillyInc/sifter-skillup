/**
 * adminNav — typed navigation helpers for the institutional/admin stack.
 * Centralises route strings so admin screens don't hand-build hrefs.
 */
import type { Router } from "expo-router";
import type { OrgRole, OrganizationType } from "../types/institution";
import { adminAudienceForOrg } from "./adminAudience";
import { ADMIN_EXPLORE_SEGMENT } from "./exploreNav";
import { canSeeJsStageCounts } from "./jsStageIntelligence";

export type Nav = Pick<Router, "push" | "replace" | "back">;

/**
 * The visible label of every nav row. The row labels, each page's h1 and the
 * web document title all read from here, so a page cannot drift from the row
 * that opens it. Keyed by the page, not the audience: one destination, one name.
 */
export const ADMIN_NAV_LABELS = {
  home: "Home",
  students: "Students",
  jambAccounts: "JAMB accounts",
  sessions: "Student sessions",
  organisationReviews: "Organisation reviews",
  referrals: "Referrals",
  programmeSkillCoverage: "Programme skill coverage",
  domainReachAudit: "Domain reach audit",
  marketIntelligence: "Market intelligence",
  peerBenchmarks: "Peer benchmarks",
  learnerInterest: "Learner interest",
  knowledgeLibrary: "Knowledge library",
  profileTeam: "Profile + team",
  classSubjects: "Class subjects",
  verification: "Verification",
  feedback: "Feedback",
  accountSettings: "Account settings",
} as const;

export interface AdminNavItem {
  key: string;
  label: string;
  icon: string;
  go: (nav: Nav) => void;
  /** Matches a path segment to mark the row active. */
  match: string;
  /**
   * Query parameters that must be present for this row to be the current one.
   * Two rows can share a path segment (JAMB accounts and Students are both
   * /students); the parameters decide which one a location belongs to.
   */
  matchParams?: Readonly<Record<string, string>>;
  /**
   * Other path segments that belong to the same destination (a child route
   * whose own segment is not `match`). Only used by activeAdminNavKey.
   */
  aliases?: readonly string[];
  /** Privacy-locked (consent-gated) — rendered with a lock glyph. */
  locked?: boolean;
}

/**
 * The five groups of the admin navigation, in display order. The names follow
 * the career-intelligence admin blueprint (Home / Manage / Intelligence /
 * Explore / Settings). A group with no visible item for the audience is not
 * returned at all, so no empty heading is ever rendered.
 */
export type AdminNavGroupKey =
  | "home"
  | "manage"
  | "intelligence"
  | "explore"
  | "settings";

export interface AdminNavGroup {
  key: AdminNavGroupKey;
  title: string;
  items: AdminNavItem[];
}

export const ADMIN_NAV_GROUP_TITLES: Record<AdminNavGroupKey, string> = {
  home: "Home",
  manage: "Manage",
  intelligence: "Intelligence",
  explore: "Explore",
  settings: "Settings",
};

/**
 * Which group each nav item lives in, and its position inside that group.
 * Group membership and order are decided here and nowhere else; WHETHER an item
 * is visible to an audience is decided by getAdminNavGroups, unchanged.
 */
const ADMIN_NAV_PLACEMENT: Record<string, { group: AdminNavGroupKey; order: number }> = {
  dashboard: { group: "home", order: 0 },
  guidance: { group: "home", order: 0 },
  // Manage: people and institutional operations.
  students: { group: "manage", order: 0 },
  session: { group: "manage", order: 1 },
  "jamb-accounts": { group: "manage", order: 2 },
  affiliation: { group: "manage", order: 3 },
  "organisation-reviews": { group: "manage", order: 4 },
  // Intelligence: programme, market, comparison, then institution analytics.
  "skills-gap": { group: "intelligence", order: 0 },
  "domain-reach": { group: "intelligence", order: 1 },
  "market-intelligence": { group: "intelligence", order: 2 },
  peers: { group: "intelligence", order: 3 },
  "learning-interest": { group: "intelligence", order: 4 },
  explore: { group: "explore", order: 0 },
  // Settings: workspace profile and team, class subjects (set up about once a
  // year), verification, feedback, own account.
  profile: { group: "settings", order: 0 },
  "class-subjects": { group: "settings", order: 1 },
  verify: { group: "settings", order: 2 },
  feedback: { group: "settings", order: 3 },
  "account-settings": { group: "settings", order: 4 },
};

const GROUP_ORDER: AdminNavGroupKey[] = ["home", "manage", "intelligence", "explore", "settings"];

/**
 * Routes under app/(admin) that have no nav item of their own. They are
 * reached from inside another page (a child step or a hand-off), never from
 * the sidebar. Listed so a new route cannot silently be left unreachable: the
 * nav model test fails for any route that is neither in the nav nor here.
 */
export const ADMIN_ROUTES_OUTSIDE_NAV: Readonly<Record<string, string>> = {
  // students/[userId]/guidance is a child of the Students row (segment match),
  // and workspace-explore/* are children of the Knowledge library row.
  "guidance-start": "Opened from the guidance workspace to start a guidance session.",
  "expert-dossier": "Opened from a mapping the adviser flags; a child of the page that raised it.",
};

/**
 * The nav row to mark current for a path, or null when the page is not one of
 * the rows (a child step such as expert-dossier). Earlier path segments win, so
 * /students/<id>/guidance marks Students, not the guidance Home row. Bare
 * /admin marks Home.
 */
export function activeAdminNavKey(
  groups: readonly AdminNavGroup[],
  pathname: string | null | undefined,
  query?: Readonly<Record<string, string | undefined>> | null,
): string | null {
  const items = groups.flatMap((group) => group.items);
  const segments = (pathname ?? "").split("/").filter(Boolean);
  // Bare /admin renders the audience's home page (the web router serves the
  // dashboard there), so it marks the Home row when the audience has one.
  if (segments.length === 1 && segments[0] === "admin") {
    const home = groups.find((group) => group.key === "home")?.items[0];
    return home ? home.key : null;
  }
  for (const segment of segments) {
    const hits = items.filter(
      (item) => item.match === segment || item.aliases?.includes(segment),
    );
    if (hits.length === 0) continue;
    // Exactly one row per location. Rows sharing a segment are told apart by
    // their required query parameters: the row whose parameters all match wins
    // (most specific first), then a row that requires none, then the first.
    const satisfied = (item: AdminNavItem) =>
      Object.entries(item.matchParams ?? {}).every(
        ([key, value]) => query?.[key] === value,
      );
    const specific = hits
      .filter((item) => item.matchParams && satisfied(item))
      .sort(
        (a, b) =>
          Object.keys(b.matchParams ?? {}).length -
          Object.keys(a.matchParams ?? {}).length,
      )[0];
    const plain = hits.find((item) => !item.matchParams);
    return (specific ?? plain ?? hits[0]).key;
  }
  return null;
}

export interface AdminNavContext {
  organizationType?: OrganizationType;
  providerSessionOnly?: boolean;
  role?: OrgRole;
  isInternalStaff?: boolean;
}

type AdminAudience = "university" | "school" | "provider";

export const adminNav = {
  dashboard(router: Nav) {
    router.replace("/(admin)/dashboard" as never);
  },
  programmeDashboard(router: Nav) {
    router.replace("/(admin)/dashboard" as never);
  },
  guidanceDashboard(router: Nav) {
    router.replace("/(admin)/guidance" as never);
  },
  guidanceStart(router: Nav) {
    router.push("/(admin)/guidance-start" as never);
  },
  /** Audience-correct home. Universities summarise; advisers look things up. */
  home(router: Nav, audience: AdminAudience) {
    router.replace(
      (audience === "university"
        ? "/(admin)/dashboard"
        : "/(admin)/guidance") as never,
    );
  },
  /**
   * NOT `/(admin)/profile` — that path is the student profile tab. Group names
   * are stripped from the URL, so the two files collided on `/profile` exactly
   * the way the Explore trees collided on `/explore`.
   */
  profile(router: Nav) {
    router.push("/(admin)/workspace-profile" as never);
  },
  /**
   * Market Intelligence (§5.2) — the merge point for what used to be five
   * separate screens: domain-intelligence, role-demand, trends, remote and
   * salary. All five read from only two endpoints (getDomainRanking,
   * getRoleDemand) and three of them rendered a single column of the same
   * data, so they are one screen with lenses now.
   */
  marketIntelligence(router: Nav) {
    router.push("/(admin)/market-intelligence" as never);
  },
  learningInterest(router: Nav) {
    router.push("/(admin)/analytics" as never);
  },
  /** §5.1 View A — curriculum portfolio reach. Structural, NOT market data. */
  domainReach(router: Nav) {
    router.push("/(admin)/domain-reach" as never);
  },
  skillsGap(router: Nav) {
    router.push("/(admin)/skills-gap" as never);
  },
  /**
   * §5.4 — the student Explore catalogue, caps lifted for verified admins.
   * `query` seeds the search box, so a dashboard search field can hand off
   * mid-thought instead of dropping the adviser on an empty landing.
   */
  explore(router: Nav, query?: string) {
    const q = (query ?? "").trim();
    router.push(
      (q
        ? `/(admin)/workspace-explore?q=${encodeURIComponent(q)}`
        : "/(admin)/workspace-explore") as never,
    );
  },
  peers(router: Nav) {
    router.push("/(admin)/peers" as never);
  },
  students(router: Nav) {
    router.push("/(admin)/students" as never);
  },
  jambAccounts(router: Nav) {
    router.push("/(admin)/students?mode=jamb" as never);
  },
  session(router: Nav) {
    router.push("/(admin)/session" as never);
  },
  affiliation(router: Nav) {
    router.push("/(admin)/affiliation" as never);
  },
  classSubjects(router: Nav) {
    router.push("/(admin)/class-subjects" as never);
  },
  verify(router: Nav) {
    router.push("/(admin)/verify" as never);
  },
  organisationReviews(router: Nav) {
    router.push("/(admin)/organisation-reviews" as never);
  },
  feedback(router: Nav) {
    router.push("/(admin)/feedback" as never);
  },
  /** The person's own account: security, name, password, sign out. Shared with the student app. */
  accountSettings(router: Nav) {
    router.push("/(tabs)/settings" as never);
  },
  expertDossier(router: Nav) {
    router.push("/(admin)/expert-dossier" as never);
  },
};

function audienceFor(ctx?: AdminNavContext | null): AdminAudience {
  if (
    ctx?.providerSessionOnly === true ||
    ctx?.organizationType === "tutorial_centre" ||
    ctx?.organizationType === "jamb_cafe"
  ) {
    return "provider";
  }
  // Delegate the university/school split to adminAudience — the shell reads
  // that module, so a second copy here is how the two drift.
  return adminAudienceForOrg(ctx?.organizationType) === "university"
    ? "university"
    : "school";
}

/**
 * The home row.
 *
 * Universities get the General Dashboard (§5.0). School and provider
 * audiences get the COHORT view at /(admin)/guidance instead: it was already
 * built (SchoolGuidanceDashboardScreen) but nothing routed to it — every
 * audience's home row pointed at /(admin)/dashboard, so secondary schools and
 * tutorial centres were shown the university dashboard, with a Domain Reach
 * Audit preview and a national rank that mean nothing for an organisation
 * with no programme mix.
 *
 * `match` was "(admin)", which is a group segment and never the last path
 * segment of /(admin)/dashboard — so the row could not highlight on its own
 * page. It matches the real leaf now.
 */
function dashboardItem(audience: AdminAudience): AdminNavItem {
  const university = audience === "university";
  return {
    key: university ? "dashboard" : "guidance",
    // The audience's landing page (adminHomeForProfile). Its h1 and document
    // title use this same label (ADMIN_NAV_LABELS.home), so the row and the page
    // cannot be named differently.
    label: ADMIN_NAV_LABELS.home,
    icon: "🏫",
    match: university ? "dashboard" : "guidance",
    // Start guidance is the guidance workspace's own setup step.
    aliases: university ? [] : ["guidance-start"],
    go: (n) =>
      university ? adminNav.dashboard(n) : adminNav.guidanceDashboard(n),
  };
}

/**
 * §5.4 Explore, shown as "Knowledge library" in the Explore group. It is the
 * national catalogue advisory audiences open from Home; it is not their landing
 * page (see adminHomeForProfile).
 */
const EXPLORE_ITEM: AdminNavItem = {
  key: "explore",
  label: ADMIN_NAV_LABELS.knowledgeLibrary,
  icon: "🔎",
  // The native URL segment, deliberately NOT "explore" — see
  // ADMIN_EXPLORE_BASE.
  match: ADMIN_EXPLORE_SEGMENT,
  // The web shell also serves the same catalogue at /admin/explore. Safe to
  // alias here: activeAdminNavKey only runs inside the admin shell, so the
  // student stack's own "explore" segment never reaches it.
  aliases: ["explore"],
  go: (n) => adminNav.explore(n),
};

const PROFILE_ITEM: AdminNavItem = {
  key: "profile",
  label: ADMIN_NAV_LABELS.profileTeam,
  icon: "◎",
  match: "workspace-profile",
  go: (n) => adminNav.profile(n),
};

// The school-code / referral surface. Every admin type sees it (university,
// secondary school, tutorial centre, JAMB cafe) and every role within the
// organisation: the endpoint behind it is aggregate-only and scoped
// server-side to the caller's own institution.
const AFFILIATION_ITEM: AdminNavItem = {
  key: "affiliation",
  label: ADMIN_NAV_LABELS.referrals,
  icon: "🔗",
  match: "affiliation",
  go: (n) => adminNav.affiliation(n),
};

/** Secondary schools only, for a seat that manages students (the server's own rule). */
const CLASS_SUBJECTS_ITEM: AdminNavItem = {
  key: "class-subjects",
  label: ADMIN_NAV_LABELS.classSubjects,
  icon: "📚",
  match: "class-subjects",
  go: (n) => adminNav.classSubjects(n),
};

const VERIFICATION_ITEM: AdminNavItem = {
  key: "verify",
  label: ADMIN_NAV_LABELS.verification,
  icon: "✅",
  match: "verify",
  go: (n) => adminNav.verify(n),
};

/** Sifter's own staff, whatever seat they hold. */
const ORGANISATION_REVIEWS_ITEM: AdminNavItem = {
  key: "organisation-reviews",
  label: ADMIN_NAV_LABELS.organisationReviews,
  icon: "📁",
  match: "organisation-reviews",
  go: (n) => adminNav.organisationReviews(n),
};

// Two-step security lives here, so every role needs a way in.
const ACCOUNT_SETTINGS_ITEM: AdminNavItem = {
  key: "account-settings",
  label: ADMIN_NAV_LABELS.accountSettings,
  icon: "⚙️",
  match: "settings",
  go: (n) => adminNav.accountSettings(n),
};

/** The seats that open Learner interest, as on the server. */
export const LEARNER_INTEREST_ROLES: readonly string[] = ["owner", "admin", "institution_admin", "dean", "hod", "counsellor"];

/**
 * The admin navigation for an audience, grouped Home / Manage / Intelligence /
 * Explore / Settings.
 *
 * Visibility: which rows an audience may see is derived from the organisation
 * type and role exactly as before this regrouping, and it is a UI convenience
 * only, not an access control: the route gate and the server
 * decide who may open a page and read its data. Placement (group and order) is
 * a separate, static table, ADMIN_NAV_PLACEMENT.
 *
 * Universities have no student rows (the Students route is not offered to
 * them, as before). Advisory audiences have no university-only rows.
 */
export function getAdminNavGroups(
  ctx?: AdminNavContext | null,
): AdminNavGroup[] {
  const audience = audienceFor(ctx);
  const learnerItems: AdminNavItem[] =
    audience === "provider"
      ? [{
          key: "session",
          label: ADMIN_NAV_LABELS.sessions,
          icon: "🎯",
          match: "session",
          go: (n) => adminNav.session(n),
        }, {
          key: "jamb-accounts",
          label: ADMIN_NAV_LABELS.jambAccounts,
          icon: "USER",
          match: "students",
          matchParams: { mode: "jamb" },
          go: (n) => adminNav.jambAccounts(n),
        }]
      : audience === "school"
        ? [{
            key: "students",
            label: ADMIN_NAV_LABELS.students,
            icon: "👥",
            match: "students",
            go: (n) => adminNav.students(n),
          }]
        : [];

  const items: AdminNavItem[] = [dashboardItem(audience)];
  if (audience !== "university") items.push(EXPLORE_ITEM);

  // Domain Reach Audit is UNIVERSITIES ONLY (§5.1: "University administrators
  // only, institution_type = 'university'"). It is CCMAS curriculum-portfolio
  // planning — meaningless for a secondary school or tutorial centre.
  if (audience === "university") {
    items.push({
      key: "domain-reach",
      label: ADMIN_NAV_LABELS.domainReachAudit,
      icon: "🧭",
      match: "domain-reach",
      go: (n) => adminNav.domainReach(n),
    });
  }

  items.push(
    ...(ctx?.isInternalStaff || (ctx?.role && LEARNER_INTEREST_ROLES.includes(ctx.role))
      ? [{
          key: "learning-interest",
          label: ADMIN_NAV_LABELS.learnerInterest,
          icon: "◉",
          match: "analytics",
          go: (n: Nav) => adminNav.learningInterest(n),
        }]
      : []),
    {
      key: "market-intelligence",
      // The page is titled "Market Intelligence" for every audience.
      label: ADMIN_NAV_LABELS.marketIntelligence,
      icon: "📊",
      match: "market-intelligence",
      go: (n) => adminNav.marketIntelligence(n),
    },
    ...(audience === "university"
      ? [{
          key: "skills-gap",
          label: ADMIN_NAV_LABELS.programmeSkillCoverage,
          icon: "🧩",
          match: "skills-gap",
          go: (n: Nav) => adminNav.skillsGap(n),
        }]
      : []),
    ...(audience === "university" ? [EXPLORE_ITEM] : []),
    ...learnerItems,
    {
      // §5.6/§6A.1 — SUBMIT only. This is not an inbox: feedback is outbound to
      // the Sifter team and no admin can read anyone else's.
      key: "feedback",
      label: ADMIN_NAV_LABELS.feedback,
      icon: "✉️",
      match: "feedback",
      go: (n) => adminNav.feedback(n),
    },
  );

  // Peer benchmarking stays university-only (§0.6): schools must not see other
  // institutions' comparative data.
  if (audience === "university") {
    items.push({
      key: "peers",
      label: ADMIN_NAV_LABELS.peerBenchmarks,
      icon: "🏛️",
      match: "peers",
      go: (n) => adminNav.peers(n),
    });
  }

  const role = ctx?.role;
  const managementRole = !role || ["owner", "admin", "institution_admin", "dean"].includes(role);
  const guidanceRole = !role || ["owner", "admin", "institution_admin", "dean", "hod", "counsellor", "course_advisor", "admissions_officer", "provisioning_manager", "educator"].includes(role);
  const learnerRole = !role || ["owner", "admin", "institution_admin", "dean", "hod", "counsellor", "provisioning_manager", "educator"].includes(role);
  const scopedIntelligence = guidanceRole
    ? items.filter((item) => learnerRole || !["students", "session", "jamb-accounts"].includes(item.key))
    : items.filter((item) => ["guidance", "dashboard", "market-intelligence", "domain-reach", "skills-gap", "explore", "peers"].includes(item.key));
  const setupItems = managementRole
    ? [PROFILE_ITEM, AFFILIATION_ITEM, VERIFICATION_ITEM]
    : [PROFILE_ITEM, AFFILIATION_ITEM];
  // Never guessed: an unknown type or role has no such row.
  if (audience === "school" && canSeeJsStageCounts(ctx)) setupItems.push(CLASS_SUBJECTS_ITEM);

  if (ctx?.isInternalStaff === true) setupItems.push(ORGANISATION_REVIEWS_ITEM);

  const visible = [...scopedIntelligence, ...setupItems, ACCOUNT_SETTINGS_ITEM];
  return GROUP_ORDER.flatMap((groupKey) => {
    const groupItems = visible
      .filter((item) => ADMIN_NAV_PLACEMENT[item.key]?.group === groupKey)
      .sort(
        (a, b) =>
          ADMIN_NAV_PLACEMENT[a.key].order - ADMIN_NAV_PLACEMENT[b.key].order,
      );
    return groupItems.length
      ? [{ key: groupKey, title: ADMIN_NAV_GROUP_TITLES[groupKey], items: groupItems }]
      : [];
  });
}
