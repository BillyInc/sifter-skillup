/**
 * AdminShell — the institutional/administrator chrome.
 *
 * Owns the navigation frame for every admin screen so individual screens render
 * only their body. Responsive by construction:
 *   - Wide (web, width >= 900): a persistent left sidebar sits beside content.
 *   - Narrow (mobile / small web): the sidebar collapses; a hamburger opens it
 *     as an overlay drawer that dismisses on backdrop press or after a tap.
 *
 * Routing goes through src/lib/adminNav (typed hrefs, never hand-built). The
 * "Student management" item is privacy-locked by design: it carries a 🔒 glyph
 * and routes to the consent-gated /(admin)/students page, which adminData
 * returns as `locked` (never coming_soon). Chrome uses theme tokens only.
 */
import React, { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  View,
  Text,
  TextInput,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Platform,
  Modal,
  useWindowDimensions,
} from "react-native";
import { useRouter, usePathname, useGlobalSearchParams } from "expo-router";
import { GlyphIcon } from "../../components/icons/GlyphIcon";
import {
  useTheme,
  Spacing,
  Radius,
  FontSize,
  CompassFonts,
  Shadow,
} from "@/theme";
import {
  ADMIN_NAV_LABELS,
  activeAdminNavKey,
  isOpeningGroup,
  adminNav,
  getAdminNavGroups,
  type AdminNavGroup,
  type AdminNavItem,
} from "@/lib/adminNav";
import { getEducatorProfile } from "@/lib/educatorProfile";
import { AdminOrganizationContext } from "@/hooks/useAdminOrganization";
import { useGuidancePathNames } from "@/lib/guidancePathNames";
import { isFocusedGuidanceHref } from "@/lib/guidanceRouteContext";
import { guidedSessionOf, openGuidedSessions, setGuidedSession } from "@/lib/guidedSession";
import { useAuth } from "@/hooks/useAuth";
import { useVisibleStudentName } from "@/hooks/useVisibleStudentName";
import { useEscapeToClose } from "@/hooks/useEscapeToClose";
import {
  adminAudienceForProfile,
  adminAudienceLabel,
  isAdminHomePath,
  type AdminAudience,
} from "@/lib/adminAudience";
import type { EducatorProfile } from "../../types/institution";
import { saveAdminResume } from "@/lib/adminResume";
import { AdminWebNav, OPENING_GROUP_ICON, useOpenNavGroups } from "./AdminWebNav";
import { Feather } from "@expo/vector-icons";
import "@/styles/sharedWebStyles";

const SIDEBAR_WIDTH = 232;
const WIDE_BREAKPOINT = 900;

/**
 * The web admin shell swaps the sidebar for a drawer at this width. It mirrors
 * the stylesheet's `@media (max-width: 900px)` exactly, so the drawer is
 * mounted only while the sidebar is hidden. Without matchMedia (tests, SSR) the
 * viewport counts as narrow, which is the previous behaviour.
 */
const NARROW_QUERY = "(max-width: 900px)";
export function useNarrowViewport(): boolean {
  const supported = () => typeof window !== "undefined" && typeof window.matchMedia === "function";
  const [narrow, setNarrow] = useState(() => (supported() ? window.matchMedia(NARROW_QUERY).matches : true));
  useEffect(() => {
    if (!supported()) return undefined;
    const query = window.matchMedia(NARROW_QUERY);
    const update = () => setNarrow(query.matches);
    update();
    // Safari before 14 and some embedded webviews only have the legacy
    // addListener/removeListener pair.
    if (typeof query.addEventListener === "function") {
      query.addEventListener("change", update);
      return () => query.removeEventListener("change", update);
    }
    query.addListener?.(update);
    return () => query.removeListener?.(update);
  }, []);
  return narrow;
}

function adminResumeLabel(path: string) {
  if (path.includes("/students/")) return "Student guidance";
  if (path === "/students" || path.endsWith("/students")) return "Student account creation and roster";
  if (path.includes("/peers")) return "Peer comparison";
  if (path.includes("/workspace-explore/admission")) return "Admission guidance";
  if (path.includes("/workspace-explore")) return "Explore programmes and domains";
  if (path.includes("/verify")) return "Verification";
  if (path.includes("/class-subjects")) return "Class subjects";
  if (path.includes("/skills-gap")) return "Programme skills review";
  if (path.includes("/reports")) return "Reports";
  if (path.includes("/guidance")) return "Guidance workspace";
  return "Admin workspace";
}

// Keyed on `dashboard` because every audience has it. This was keyed on
// `domainIntelligence`, which §5.2 merged away — a nav helper rename broke
// an unrelated type alias here.
type Nav = Parameters<(typeof adminNav)["dashboard"]>[0];

/**
 * The page "Exit guidance" returns to, or null for the audience's Home. Only
 * the two pages that start a session count. `/admin/…` is what older addresses
 * carry; the exported website has no such path.
 */
function guidanceExitHref(entry?: string): string | null {
  const page = entry?.match(/^\/(?:\(admin\)|admin)\/(guidance-start|session)$/)?.[1];
  return page ? `/(admin)/${page}` : null;
}

/** Staff without a seat: the pages that need no organisation. */
const STAFF_ROWS = ["organisation-reviews", "learning-interest", "market-intelligence", "explore", "feedback", "account-settings"];

/**
 * The sidebar is built by getAdminNavGroups() in src/lib/adminNav.ts — the
 * single source of truth for admin navigation: groups (Home / Manage /
 * Intelligence / Explore / Settings), their order, and which rows an audience
 * sees. Nothing here adds or reorders rows. Without a confirmed organisation
 * only the rows that are the same for every type are kept.
 */
const TYPE_FREE_ROWS = ["learning-interest", "market-intelligence", "explore", "profile", "verify", "feedback"];
export function navGroupsFor(
  profile: EducatorProfile | null,
  isInternalStaff: boolean,
): AdminNavGroup[] {
  const groups = getAdminNavGroups({
    organizationType: profile?.organizationType,
    providerSessionOnly: profile?.providerSessionOnly,
    role: profile?.role,
    isInternalStaff,
  });
  if (profile) return groups;
  const rows = isInternalStaff ? STAFF_ROWS : TYPE_FREE_ROWS;
  return groups
    .map((group) => ({ ...group, items: group.items.filter((item) => rows.includes(item.key)) }))
    .filter((group) => group.items.length > 0);
}

export interface AdminShellProps {
  /** Page title shown in the top bar / sidebar header. */
  title?: string;
  /** Optional eyebrow above the title (e.g. the institution name). */
  eyebrow?: string;
  /** Optional actions rendered in the top bar (e.g. export buttons). */
  actions?: ReactNode;
  /**
   * The children are a navigator (Knowledge library), not a page. On the Expo
   * web export a navigator fills its parent instead of growing with its
   * content, so the content region needs a height; see public/index.html.
   */
  nestedStack?: boolean;
  /** Leaves out the Explore search: Home asks its own question first. */
  hideSearch?: boolean;
  children: ReactNode;
}

export function AdminShell({
  title = "Administrator",
  eyebrow,
  actions,
  nestedStack = false,
  hideSearch = false,
  children,
}: AdminShellProps) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useGlobalSearchParams<Record<string, string | string[]>>();
  const { user, signOut } = useAuth();
  const [profile, setProfile] = useState<EducatorProfile | null>(useContext(AdminOrganizationContext));
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [adminSearch, setAdminSearch] = useState("");

  const wide = Platform.OS === "web" && width >= WIDE_BREAKPOINT;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const audience = adminAudienceForProfile(profile);
  const navGroups = navGroupsFor(profile, user?.is_internal_staff === true);
  // Back visibility is decided by isAdminHomePath so it can tell a home page
  // from a child page; the current nav row by activeAdminNavKey.
  const readParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;
  const resumeQuery = useMemo(
    () => Object.entries(searchParams ?? {})
      .flatMap(([key, value]) => (Array.isArray(value) ? value.map((item) => [key, item] as const) : [[key, value] as const]))
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      .join("&"),
    [searchParams],
  );
  const focusedGuidance = isFocusedGuidanceHref(`?${resumeQuery}`);
  const guidancePathLabel = useGuidancePathNames({
    programmeId: readParam(searchParams?.programme_id),
    jambProgrammeId: readParam(searchParams?.jamb_programme_id),
    schoolId: readParam(searchParams?.school_id),
    domainId: readParam(searchParams?.domain_id),
    subgroupId: readParam(searchParams?.subgroup_id),
    roleId: readParam(searchParams?.role_id) || readParam(searchParams?.role_key),
  }, focusedGuidance);
  const guidanceStudentId = readParam(searchParams?.guidance_student_id);
  const guidanceStudentName = useVisibleStudentName(focusedGuidance ? guidanceStudentId : null, user?.id);
  const session = useMemo(
    () => guidedSessionOf(focusedGuidance, searchParams ?? {}, profile?.organizationType),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `resumeQuery` is what the address says
    [focusedGuidance, resumeQuery, profile?.organizationType],
  );
  // Before the effects of the page inside, which may save.
  useLayoutEffect(() => openGuidedSessions(), []);
  useLayoutEffect(() => setGuidedSession(session), [session]);
  // The stack inside opens after the organisation is known. Until then the router
  // knows only the first part of the address and shortens what the browser has,
  // so the next reload would lose the page and whom it is for. Say it in full again.
  useEffect(() => {
    if (!nestedStack) return;
    const timer = setTimeout(() => router.setParams({}), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the shell opens
  }, []);
  const guidanceExit = guidanceExitHref(readParam(searchParams?.guidance_entry));

  useEffect(() => {
    if (!user?.id || !pathname) return;
    const href = `/(admin)${pathname}${resumeQuery ? `?${resumeQuery}` : ""}`;
    void saveAdminResume({ href, label: adminResumeLabel(pathname) }, user.id);
  }, [pathname, resumeQuery, user?.id]);

  useEffect(() => {
    let active = true;
    getEducatorProfile(user?.id).then(
      (p) => {
        if (active) setProfile(p);
      },
      () => {
        if (active) setProfile(null);
      },
    );
    return () => {
      active = false;
    };
  }, [user?.id]);

  // The current row comes from the path, not the last segment alone: Explore
  // is a nested stack (/explore/domain/D001) and a student's guidance page ends
  // in /guidance. A page that is no row's destination (a child step such as the
  // expert dossier) marks no row current rather than a wrong one.
  const activeKey = activeAdminNavKey(navGroups, pathname, { mode: readParam(searchParams?.mode) });
  // Home means the audience's home route ITSELF, not anything pushed on top of
  // it (and not Explore, which advisory audiences open from Guidance).
  // A focused-guidance session on the home path (?guided=1) still needs its
  // "Exit guidance" button: the sidebar is collapsed there.
  const isHome = !focusedGuidance && isAdminHomePath(pathname, audience);
  const goBack = () => {
    if (focusedGuidance && guidanceExit) {
      router.replace(guidanceExit as never);
      return;
    }
    if (focusedGuidance) {
      adminNav.home(router as Nav, audience);
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    adminNav.home(router as Nav, audience);
  };

  const navigate = (item: AdminNavItem) => {
    setDrawerOpen(false);
    item.go(router as Nav);
  };

  const submitAdminSearch = () => {
    const query = adminSearch.trim();
    if (!query) return;
    setDrawerOpen(false);
    adminNav.explore(router as Nav, query);
  };

  // Sign out is the only account action in the shell. Account deletion lives on
  // Profile + team (DeleteAccountSection), away from the primary navigation.
  const runSignOut = async () => {
    if (!signOutOpen || actionBusy) return;
    setActionBusy(true);
    try {
      await signOut();
      router.replace("/(auth)/sign-in" as never);
      setSignOutOpen(false);
    } finally {
      setActionBusy(false);
    }
  };

  const Nav = (
    <NavList
      activeKey={activeKey}
      audience={audience}
      known={profile !== null}
      groups={navGroups}
      onNavigate={navigate}
      onClose={() => setDrawerOpen(false)}
      showClose={!wide}
      onSignOut={() => setSignOutOpen(true)}
    />
  );

  // The browser has its own admin information architecture. The native
  // React-Native chrome remains the mobile reference, but rendering that
  // chrome as a stack of RN Views on Vite made admin pages look like the
  // student shell and hid the workspace identity. Keep the route/context
  // logic shared, and switch only the presentation layer here.
  if (Platform.OS === "web") {
    return (
      <WebAdminShell
        title={title}
        eyebrow={eyebrow}
        actions={actions}
        nestedStack={nestedStack}
        children={children}
        audience={audience}
        profile={profile}
        groups={navGroups}
        activeKey={activeKey}
        focusedGuidance={focusedGuidance}
        guidancePathLabel={guidancePathLabel}
        guidanceStudentName={guidanceStudentName}
        isHome={isHome}
        drawerOpen={drawerOpen}
        onDrawerOpen={() => setDrawerOpen(true)}
        onDrawerClose={() => setDrawerOpen(false)}
        onNavigate={navigate}
        onBack={goBack}
        onSignOut={() => {
          // One overlay at a time: the dialog replaces the phone drawer.
          setDrawerOpen(false);
          setSignOutOpen(true);
        }}
        signOutOpen={signOutOpen}
        actionBusy={actionBusy}
        onCancelAction={() => setSignOutOpen(false)}
        onRunAction={() => void runSignOut()}
        adminSearch={adminSearch}
        onAdminSearchChange={setAdminSearch}
        onAdminSearchSubmit={hideSearch ? undefined : submitAdminSearch}
      />
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.surface.base }]}>
      {/* Persistent sidebar (wide only) */}
      {wide && !focusedGuidance ? (
        <View
          style={[
            styles.sidebar,
            { backgroundColor: colors.surface.raised, borderRightColor: colors.borderRole.subtle },
          ]}
        >
          {Nav}
        </View>
      ) : null}

      {/* Content column */}
      <View style={styles.content}>
        {/* Top bar */}
        <View
          style={[
            styles.topBar,
            { backgroundColor: colors.surface.raised, borderBottomColor: colors.borderRole.subtle },
          ]}
        >
          {!wide ? (
            <TouchableOpacity
              onPress={() => setDrawerOpen(true)}
              hitSlop={10}
              style={styles.menuBtn}
              accessibilityLabel="Open navigation"
            >
              <GlyphIcon glyph="☰" size={20} color={colors.text} />
            </TouchableOpacity>
          ) : null}

          {!isHome ? (
            <TouchableOpacity
              onPress={goBack}
              hitSlop={10}
              style={[styles.backBtn, { borderColor: colors.borderRole.subtle }]}
              accessibilityLabel="Go back"
            >
              <Text style={[styles.backText, CompassFonts.bodySemibold, { color: colors.text }]}>
                {focusedGuidance ? "Exit guidance" : "Back"}
              </Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.titleWrap}>
            {eyebrow ? (
              <Text
                style={[styles.eyebrow, CompassFonts.bodySemibold, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                {eyebrow}
              </Text>
            ) : null}
            <Text
              style={[styles.title, CompassFonts.bodySemibold, { color: colors.text }]}
              numberOfLines={1}
            >
            {focusedGuidance ? "Guidance workspace" : title}
            </Text>
          </View>

          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>

        {!focusedGuidance && !hideSearch ? (
          <View style={[styles.adminSearchRow, { backgroundColor: colors.surface.raised, borderBottomColor: colors.borderRole.subtle }]}>
            <TextInput
              value={adminSearch}
              onChangeText={setAdminSearch}
              onSubmitEditing={submitAdminSearch}
              placeholder="Search programmes, universities, fields or jobs"
              placeholderTextColor={colors.textRole.placeholder}
              returnKeyType="search"
              accessibilityLabel="Search the Explore catalogue"
              style={[styles.adminSearchInput, { color: colors.textRole.primary, borderColor: colors.borderRole.subtle }]}
            />
            <TouchableOpacity onPress={submitAdminSearch} accessibilityRole="button" style={[styles.adminSearchButton, { backgroundColor: colors.accentRole.action }]}>
              <Text style={[CompassFonts.bodySemibold, { color: colors.textRole.inverse }]}>Search</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {focusedGuidance ? (
          <GuidanceContextBanner
            studentClass={readParam(searchParams?.student_class) || readParam(searchParams?.class_name) || readParam(searchParams?.student_type)}
            stream={readParam(searchParams?.stream)}
            journey={readParam(searchParams?.journey_mode) || readParam(searchParams?.journey)}
            pathLabel={guidancePathLabel}
            studentTarget={guidanceStudentId ? "student" : "anonymous"}
            studentName={guidanceStudentName}
          />
        ) : null}
        <View style={{ flex: 1 }}>{children}</View>
      </View>

      {/* Overlay drawer (narrow only) */}
      {!wide && drawerOpen ? (
        <Drawer onClose={() => setDrawerOpen(false)}>{Nav}</Drawer>
      ) : null}
      <Modal visible={signOutOpen} transparent animationType="fade" onRequestClose={() => setSignOutOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface.raised, borderColor: colors.borderRole.subtle }]}>
            <Text style={[styles.modalTitle, CompassFonts.displayBold, { color: colors.textRole.primary }]}>
              Sign out?
            </Text>
            <Text style={[styles.modalBody, CompassFonts.body, { color: colors.textRole.secondary }]}>
              You will need to sign in again to continue.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setSignOutOpen(false)} disabled={actionBusy} style={[styles.modalButton, { borderColor: colors.borderRole.subtle }]}>
                <Text style={[styles.modalButtonText, { color: colors.textRole.primary }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={runSignOut} disabled={actionBusy} style={[styles.modalButton, { backgroundColor: colors.accentRole.danger, borderColor: colors.accentRole.danger, opacity: actionBusy ? 0.6 : 1 }]}>
                <Text style={[styles.modalButtonText, { color: "#fff" }]}>Sign out</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function WebAdminShell({
  title,
  eyebrow,
  actions,
  nestedStack,
  children,
  audience,
  profile,
  groups,
  activeKey,
  focusedGuidance,
  guidancePathLabel,
  guidanceStudentName = "",
  isHome,
  drawerOpen,
  onDrawerOpen,
  onDrawerClose,
  onNavigate,
  onBack,
  onSignOut,
  signOutOpen,
  actionBusy,
  onCancelAction,
  onRunAction,
  adminSearch,
  onAdminSearchChange,
  onAdminSearchSubmit,
}: {
  title: string;
  eyebrow?: string;
  actions?: ReactNode;
  nestedStack?: boolean;
  children: ReactNode;
  audience: AdminAudience;
  profile: EducatorProfile | null;
  groups: AdminNavGroup[];
  activeKey: string | null;
  focusedGuidance: boolean;
  guidancePathLabel: string;
  /** The student being guided, when this admin may see them. */
  guidanceStudentName?: string;
  isHome: boolean;
  drawerOpen: boolean;
  onDrawerOpen: () => void;
  onDrawerClose: () => void;
  onNavigate: (item: AdminNavItem) => void;
  onBack: () => void;
  onSignOut: () => void;
  signOutOpen: boolean;
  actionBusy: boolean;
  onCancelAction: () => void;
  onRunAction: () => void;
  adminSearch: string;
  onAdminSearchChange: (value: string) => void;
  onAdminSearchSubmit?: () => void;
}) {
  const workspaceName = profile ? profile.organizationName || adminAudienceLabel(audience) : "Administrator";
  const drawerRef = useRef<HTMLElement | null>(null);
  // A ref, not getElementById: the Expo web stack keeps earlier screens mounted
  // but hidden, so several shells (and several #main-content) can be in the DOM.
  const mainRef = useRef<HTMLElement | null>(null);
  const narrow = useNarrowViewport();
  // Focused guidance has no sidebar at any width, so its menu is the drawer.
  const usesDrawer = narrow || focusedGuidance;
  const drawerActive = drawerOpen && usesDrawer;
  // The drawer state survives a resize. Widening past the breakpoint shows the
  // sidebar, so close the drawer: only one navigation landmark is ever exposed.
  useEffect(() => {
    if (drawerOpen && !usesDrawer) onDrawerClose();
  }, [drawerOpen, usesDrawer, onDrawerClose]);
  // When the drawer unmounts because the viewport widened, the control that
  // opened it (the menu button) is hidden and cannot take focus back, so focus
  // would be lost to <body>. Land on the main content region instead.
  const drawerWasActive = useRef(false);
  useEffect(() => {
    if (drawerWasActive.current && !drawerActive && !usesDrawer) {
      mainRef.current?.focus();
    }
    drawerWasActive.current = drawerActive;
  }, [drawerActive, usesDrawer]);
  // The page's heading is the document title, so a tab, history entry or screen
  // reader announcement names the page the same way the nav row and h1 do. A
  // page that renders its own h1 inside the content region makes the title more
  // specific, but only for the Knowledge library, whose child pages (domain,
  // programme, role) share one shell and would otherwise all carry the same
  // title. Every other page keeps its nav label as the title.
  const heading = focusedGuidance ? "Guidance workspace" : title;
  const [childHeading, setChildHeading] = useState<string | null>(null);
  useEffect(() => {
    const main = mainRef.current;
    if (!main || focusedGuidance || heading !== ADMIN_NAV_LABELS.knowledgeLibrary) {
      setChildHeading(null);
      return undefined;
    }
    const read = () => setChildHeading(main.querySelector("h1")?.textContent?.trim() || null);
    read();
    if (typeof MutationObserver !== "function") return undefined;
    const observer = new MutationObserver(read);
    // Cost: the callback is one querySelector and setState bails out when the
    // text is unchanged. childList+subtree is needed because the h1 can appear
    // anywhere below the region; characterData is needed because React updates
    // an h1's text in place (no node added or removed). No attribute watching.
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [focusedGuidance, heading]);
  // Gated on the page here as well as in the effect: childHeading is state, so
  // on the render that navigates away from the Knowledge library it still holds
  // the old value until the effect clears it, and would give a stale title.
  const documentTitle =
    heading === ADMIN_NAV_LABELS.knowledgeLibrary && childHeading && childHeading !== heading
      ? `${childHeading} | ${heading}`
      : heading;
  useEffect(() => {
    const previous = document.title;
    document.title = `${documentTitle} | Sifter LevelUp`;
    return () => {
      document.title = previous;
    };
  }, [documentTitle]);
  // Escape closes the mobile drawer, Tab stays inside it, and focus returns to
  // the menu button that opened it.
  useEscapeToClose(drawerActive, onDrawerClose, () => drawerRef.current);
  useEffect(() => {
    if (drawerActive) drawerRef.current?.focus();
  }, [drawerActive]);
  // The sign-out dialog takes focus, keeps Tab inside, closes on Escape and
  // returns focus to whatever opened it.
  const dialogRef = useRef<HTMLElement | null>(null);
  useEscapeToClose(signOutOpen, () => { if (!actionBusy) onCancelAction(); }, () => dialogRef.current);
  useEffect(() => {
    if (signOutOpen) dialogRef.current?.focus();
  }, [signOutOpen]);
  // The sidebar and the drawer both render this tree, so each instance gets its
  // own id prefix: the group labels are referenced by aria-labelledby.
  const renderNav = (idPrefix: string) => (
    <div className="web-admin-nav-inner">
      <div className="web-admin-brand">
        <Image
          source={{ uri: "/brand/levelup-lockup-light.png" }}
          accessibilityLabel="LevelUp"
          accessible
          resizeMode="contain"
          style={{ width: 214, height: 56, flexShrink: 0 }}
        />
        <span className="web-admin-brand-context"><small>{workspaceName}</small></span>
        {idPrefix === "drawer" ? <button className="web-admin-close" onClick={onDrawerClose} aria-label="Close navigation">×</button> : null}
      </div>
      <AdminWebNav groups={groups} activeKey={activeKey} idPrefix={idPrefix} onNavigate={onNavigate} label={idPrefix === "drawer" ? "Administrator navigation menu" : "Administrator navigation"} />
      {profile && audience === "school" ? <p className="web-admin-privacy-note">Student data stays private. Individual access requires verified consent.</p> : null}
      <div className="web-admin-account">
        <button onClick={onSignOut}>Sign out</button>
      </div>
    </div>
  );

  return (
    <div className={`web-admin-shell${focusedGuidance ? " is-focused" : ""}`} data-nested-stack={nestedStack ? "" : undefined}>
      {!focusedGuidance ? <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); mainRef.current?.focus(); mainRef.current?.scrollIntoView?.(); }}>Skip to content</a> : null}
      {!focusedGuidance ? <aside className="web-admin-sidebar" aria-label="Administrator sidebar">{renderNav("sidebar")}</aside> : null}
      {drawerActive ? <div className="web-admin-drawer-layer"><button className="web-admin-drawer-backdrop" onClick={onDrawerClose} aria-label="Close navigation" /><aside className="web-admin-drawer" ref={drawerRef} tabIndex={-1} aria-label="Administrator navigation drawer">{renderNav("drawer")}</aside></div> : null}
      <section className="web-admin-main">
        <header className="web-admin-header">
          <button className="web-admin-menu" onClick={onDrawerOpen} aria-label="Open navigation"><GlyphIcon glyph="☰" size={20} color="currentColor" /></button>
          {!isHome ? <button className="web-admin-back" onClick={onBack}>{focusedGuidance ? "Exit guidance" : "Back"}</button> : null}
          <div className="web-admin-heading">
            {focusedGuidance ? <><span className="web-admin-guidance-brand-full"><Image source={{ uri: "/brand/levelup-lockup-light.png" }} accessibilityLabel="LevelUp" accessible resizeMode="contain" style={{ width: 132, height: 35, flexShrink: 0 }} /></span><span className="web-admin-guidance-brand-compact"><Image source={{ uri: "/brand/levelup-icon-light.png" }} accessibilityLabel="LevelUp icon" accessible resizeMode="contain" style={{ width: 34, height: 34, flexShrink: 0 }} /></span></> : null}
            {eyebrow ? <span>{eyebrow}</span> : null}
            <h1>{heading}</h1>
          </div>
          {!focusedGuidance && onAdminSearchSubmit ? (
            <form className="web-admin-global-search" onSubmit={(event) => { event.preventDefault(); onAdminSearchSubmit(); }}>
              <input
                value={adminSearch}
                onChange={(event) => onAdminSearchChange(event.target.value)}
                placeholder="Search programmes, universities, fields or jobs"
                aria-label="Search the Explore catalogue"
              />
              <button type="submit">Search</button>
            </form>
          ) : null}
          {actions ? <div className="web-admin-actions">{actions}</div> : null}
        </header>
        {focusedGuidance ? <div className="web-admin-context" role="status"><strong>{guidanceStudentName ? `Guiding ${guidanceStudentName}` : "Focused guidance workspace"}</strong><span>{guidancePathLabel ? `${guidancePathLabel}. ` : ""}Use Exit guidance to leave.</span></div> : null}
        <main className="web-admin-content" id="main-content" tabIndex={-1} ref={mainRef}>{children}</main>
      </section>
      {signOutOpen ? <div className="web-admin-modal-backdrop" role="presentation"><section className="web-admin-modal" ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="web-admin-action-title"><h2 id="web-admin-action-title">Sign out?</h2><p>You will need to sign in again to continue.</p><div><button className="secondary" onClick={onCancelAction} disabled={actionBusy}>Cancel</button><button className="danger-button" onClick={onRunAction} disabled={actionBusy}>Sign out</button></div></section></div> : null}
    </div>
  );
}

function GuidanceContextBanner({ studentClass, stream, journey, pathLabel, studentTarget, studentName }: { studentClass?: string; stream?: string; journey?: string; pathLabel?: string; studentTarget: "student" | "anonymous"; studentName?: string }) {
  const { colors } = useTheme();
  const journeyLabel = journey ? journey.replace(/_/g, " ") : "";
  const context = [studentClass, stream].filter(Boolean).join(" · ");
  return (
    <View
      accessibilityRole="summary"
      style={[styles.guidanceContext, { backgroundColor: colors.surface.subtle, borderBottomColor: colors.borderRole.subtle }]}
    >
      <View style={styles.guidanceContextCopy}>
        <Text style={[styles.guidanceContextEyebrow, CompassFonts.bodySemibold, { color: colors.accentRole.action }]}>{studentTarget === "student" ? "TARGET STUDENT GUIDANCE" : "ANONYMOUS GUIDANCE"}</Text>
        <Text style={[styles.guidanceContextTitle, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{studentTarget === "student" ? (studentName ? `Guiding ${studentName}` : "This workspace is scoped to the selected student") : "This workspace is not attached to a student record"}</Text>
        <Text style={[styles.guidanceContextBody, CompassFonts.body, { color: colors.textRole.secondary }]}>{studentTarget === "student" ? "Selections use this student&apos;s authorised guidance path. Access and consent checks remain enforced." : "Use this for your own or a walk-in-style exploration without identifying or inspecting a student."}</Text>
      </View>
      {pathLabel ? <Text style={[styles.guidanceContextMeta, CompassFonts.data, { color: colors.textRole.muted }]}>{pathLabel}</Text> : null}
      {context || journeyLabel ? <Text style={[styles.guidanceContextMeta, CompassFonts.data, { color: colors.textRole.muted }]}>{[context, journeyLabel].filter(Boolean).join(" · ")}</Text> : null}
    </View>
  );
}

// ─── Nav list ──────────────────────────────────────────────────
function NavList({
  activeKey,
  audience,
  known,
  groups,
  onNavigate,
  onClose,
  showClose,
  onSignOut,
}: {
  activeKey: string | null;
  audience: AdminAudience;
  /** False while the organisation is not confirmed. */
  known: boolean;
  groups: AdminNavGroup[];
  onNavigate: (item: AdminNavItem) => void;
  onClose: () => void;
  showClose: boolean;
  onSignOut: () => void;
}) {
  const { colors } = useTheme();
  const { isOpen, toggle } = useOpenNavGroups(groups, activeKey);
  return (
    <View style={{ flex: 1 }}>
      {/* Brand header */}
      <View style={[styles.brand, { borderBottomColor: colors.borderRole.subtle }]}>
        <View
          style={[
            styles.brandMark,
            { backgroundColor: colors.surface.subtle, borderColor: colors.borderRole.subtle },
          ]}
        >
          <Text style={[styles.brandEmoji, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>S</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.brandName, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>
            {known ? adminAudienceLabel(audience) : "Administrator"}
          </Text>
          <Text style={[styles.brandSub, CompassFonts.bodySemibold, { color: colors.textRole.muted }]}>
            Workspace
          </Text>
        </View>
        {showClose ? (
          <TouchableOpacity onPress={onClose} hitSlop={10}>
            <Text style={[styles.close, CompassFonts.bodySemibold, { color: colors.textMuted }]}>✕</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.navScroll}
        showsVerticalScrollIndicator={false}
      >
        {groups.map((group) => (
          <View key={group.key} style={styles.navGroup}>
            {isOpeningGroup(group) ? (
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: isOpen(group) }} onPress={() => toggle(group)} style={styles.navRow}>
                <Feather name={OPENING_GROUP_ICON[group.key] ?? "folder"} size={16} color={colors.accentRole.action} />
                <Text style={[styles.navLabel, CompassFonts.bodySemibold, { color: colors.textRole.primary }]}>{group.title}</Text>
                <Feather name={isOpen(group) ? "chevron-up" : "chevron-down"} size={16} color={colors.textRole.muted} />
              </TouchableOpacity>
            ) : null}
            {(isOpeningGroup(group) && !isOpen(group) ? [] : group.items).map((item) => {
              const active = item.key === activeKey;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => onNavigate(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  activeOpacity={0.75}
                    style={[
                      styles.navRow,
                      active && { backgroundColor: colors.surface.inverse },
                    ]}
                  >
                    <GlyphIcon glyph={item.icon} size={16} color={active ? colors.textRole.inverse : colors.textRole.secondary} fallbackStyle={styles.navIcon} />
                    <Text
                      style={[
                        styles.navLabel,
                        active ? CompassFonts.bodyBold : CompassFonts.bodyMedium,
                        {
                          color: active ? colors.textRole.inverse : colors.textRole.secondary,
                        },
                      ]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                  {item.locked ? (
                    <GlyphIcon glyph="🔒" size={13} color={colors.textRole.muted} accessibilityLabel="Locked" />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        ))}

        {known && audience === "school" ? (
          <Text style={[styles.privacyNote, { color: colors.textMuted }]}>
            Student data stays private. Individual access requires verified
            consent.
          </Text>
        ) : null}

        <View style={styles.accountActions}>
          <TouchableOpacity onPress={onSignOut} style={styles.accountRow}>
            <Text style={[styles.accountText, { color: colors.textRole.secondary }]}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

// ─── Overlay drawer ────────────────────────────────────────────
function Drawer({
  onClose,
  children,
}: {
  onClose: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const slide = useRef(new Animated.Value(-SIDEBAR_WIDTH)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(slide, {
        toValue: 0,
        duration: 240,
        useNativeDriver: true,
      }),
      Animated.timing(fade, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
    ]).start();
  }, [slide, fade]);

  return (
    <View style={styles.drawerOverlay} pointerEvents="box-none">
      <Animated.View style={[styles.backdrop, { opacity: fade }]}>
        <TouchableOpacity
          style={styles.backdropTouch}
          activeOpacity={1}
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        style={[
          styles.drawer,
          {
            backgroundColor: colors.surface.raised,
            borderRightColor: colors.borderRole.subtle,
            transform: [{ translateX: slide }],
          },
          Shadow.lg,
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

export default AdminShell;

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row" },
  sidebar: {
    width: SIDEBAR_WIDTH,
    borderRightWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  content: { flex: 1 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuBtn: { paddingVertical: 2, paddingHorizontal: 2 },
  menuIcon: { fontSize: 22 },
  backBtn: {
    minHeight: 44,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  backText: { fontSize: FontSize.sm },
  titleWrap: { flex: 1, gap: 1 },
  eyebrow: {
    fontSize: FontSize.xs,
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  title: { fontSize: FontSize.lg },
  actions: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  adminSearchRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  adminSearchInput: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: Spacing.md, fontSize: FontSize.sm },
  adminSearchButton: { minHeight: 44, borderRadius: Radius.md, paddingHorizontal: Spacing.lg, alignItems: "center", justifyContent: "center" },

  // Brand
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  brandEmoji: { fontSize: 15 },
  brandName: {
    fontSize: FontSize.md,
    letterSpacing: 0,
  },
  brandSub: {
    fontSize: 10,
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  close: { fontSize: FontSize.lg },

  // Nav
  navScroll: { paddingVertical: Spacing.md, gap: Spacing.lg },
  navGroup: { paddingHorizontal: Spacing.md, gap: 2 },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 44,
    paddingVertical: 9,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
  },
  navIcon: { fontSize: 15, width: 20, textAlign: "center" },
  navLabel: { flex: 1, fontSize: FontSize.sm },
  lock: { fontSize: FontSize.sm },
  privacyNote: {
    fontSize: FontSize.xs,
    lineHeight: FontSize.xs * 1.6,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
  },
  accountActions: {
    marginTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.lg,
    gap: 2,
  },
  accountRow: {
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.md,
  },
  accountText: {
    fontSize: FontSize.sm,
    fontWeight: "700",
  },

  // Drawer
  drawerOverlay: { ...StyleSheet.absoluteFillObject, flexDirection: "row" },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
  },
  backdropTouch: { flex: 1 },
  drawer: {
    width: SIDEBAR_WIDTH,
    height: "100%",
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  modalOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.45)", alignItems: "center", justifyContent: "center", padding: Spacing.xl },
  modalCard: { width: "100%", maxWidth: 420, borderRadius: Radius.xl, borderWidth: 1, padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { fontSize: FontSize.xl },
  modalBody: { fontSize: FontSize.sm, lineHeight: 20 },
  modalActions: { flexDirection: "row", gap: Spacing.sm },
  modalButton: { flex: 1, minHeight: 44, borderWidth: 1, borderRadius: Radius.xl, alignItems: "center", justifyContent: "center", paddingHorizontal: Spacing.sm },
  modalButtonText: { fontSize: FontSize.sm, fontWeight: "800" },
  guidanceContext: { borderBottomWidth: StyleSheet.hairlineWidth, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: Spacing.md },
  guidanceContextCopy: { flex: 1, gap: 2 },
  guidanceContextEyebrow: { fontSize: FontSize.xs, letterSpacing: 0.8 },
  guidanceContextTitle: { fontSize: FontSize.sm },
  guidanceContextBody: { fontSize: FontSize.xs, lineHeight: FontSize.xs * 1.4 },
  guidanceContextMeta: { fontSize: FontSize.xs, textTransform: "capitalize" },
});
