import { FormEvent, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ThemeProvider } from "../../src/theme";
import { API, request } from "../../src/lib/api";
import { GUEST_READY_TEXT, GUEST_THROTTLED_TEXT, guestCooldownSeconds } from "../../src/lib/rateLimit";
import { careerData } from "../../src/lib/careerData";
import { friendlyLoginError, isValidEmail } from "../../src/lib/authMessages";
import type { CareerSearchResult, SearchIntent } from "../../src/types/career";
import { WebAuthProvider, useAuth, type WebUser } from "./webAuth";
import { ExploreBaseProvider, ADMIN_EXPLORE_BASE } from "../../src/lib/exploreNav";
import { getEducatorProfile } from "../../src/lib/educatorProfile";
import { adminReturnTo, isAdminWebPath, useWebRouteGate } from "./adminRouteGate";
import { adminAudienceForProfile } from "../../src/lib/adminAudience";
import type { EducatorProfile } from "../../src/types/institution";
import { AdminShell } from "../../src/screens/admin/AdminShell";
import { ADMIN_NAV_LABELS } from "../../src/lib/adminNav";
import { LevelUpWebWordmark } from "../../src/components/brand/LevelUpWebWordmark";
import { PersistentLearningPlanDockProvider } from "../../src/components/careerIntelligence/PersistentLearningPlanDock";
import { Search } from "lucide-react";
import { getDisplayName, DISPLAY_NAME_MAX } from "../../src/lib/displayName";
import Avatar from "../../src/components/account/Avatar";
import { parentRouteFor } from "../../src/lib/backFallback";
import { canGoBackInApp, pushWithDepth, replaceKeepingDepth } from "./historyIndex";
import { getActiveNavId, type NavId } from "../../src/lib/shellNav";
import { AUTH_HEADLINE, RouteGraphic } from "../../src/components/brand/RouteGraphic";
import { AuthAlert, AuthLink, BusyStatus, FormAnnouncer, WebField, WebPasswordField, reportFailure, restoreFocusIfLost, useFormAnnouncer, type FieldErrors } from "./authForm";
import { LegalDialog } from "./LegalDialog";
import { useSignInNotice } from "../../src/lib/signInNotice";
import { GuestSaveCarrier } from "../../src/components/GuestSaveCarrier";
import { ToastProvider } from "../../src/components/careerIntelligence/Toast";
import { SignupLinkNotice, addSignupLinkNotice, clearSignupLinkNotice } from "./signupLinkNotice";
import { checkDisplayName, describeCodeRequestFailure, describeLinkFailure, describeSignupFailure } from "../../src/lib/signupFeedback";
import { TERMS_VERSION, PRIVACY_VERSION } from "../../src/lib/legal";
import { focusContentWhenReady, watchContentFocus } from "../../src/lib/routeFocus";
import { useHasOpportunities } from "../../src/hooks/useHasOpportunities";
import "./styles.css";

const PLATFORM_NAV: { id: NavId; href: string; label: string }[] = [
  { id: "home", href: "/home", label: "Home" },
  { id: "explore", href: "/explore", label: "Explore" },
  { id: "opportunities", href: "/opportunities", label: "Opportunities" },
  { id: "myworld", href: "/myworld", label: "My World" },
];

const TOKEN_KEY = "sifter_auth_token_v2";

const AdminDashboardScreen = lazy(() => import("../../src/screens/admin/GeneralDashboardScreen"));
const AdminGuidanceScreen = lazy(() => import("../../src/screens/admin/SchoolGuidanceDashboardScreen"));
const AdminStudentsScreen = lazy(() => import("../../app/(admin)/students"));
const AdminVerifyScreen = lazy(() => import("../../src/screens/admin/VerificationScreen"));
const AdminClassSubjectsScreen = lazy(() => import("../../src/screens/admin/ClassSubjectsScreen"));
const AdminSkillsGapScreen = lazy(() => import("../../src/screens/admin/SkillsGapScreen"));
const AdminGuidanceStartScreen = lazy(() => import("../../src/screens/admin/GuidanceStartScreen"));

const ExploreScreen = lazy(() => import("../../src/screens/ExploreScreen"));
const AdmissionBrowseScreen = lazy(() => import("../../src/screens/careerIntelligence/AdmissionBrowseScreen"));
const ProgrammeDetailRefinedScreen = lazy(() => import("../../src/screens/careerIntelligence/ProgrammeDetailRefinedScreen"));
const DomainExplorerScreen = lazy(() => import("../../src/screens/careerIntelligence/DomainExplorerScreen"));
const DomainDetailScreen = lazy(() => import("../../src/screens/careerIntelligence/DomainDetailScreen"));
const SubgroupDetailScreen = lazy(() => import("../../src/screens/careerIntelligence/SubgroupDetailScreen"));
const RoleDetailScreen = lazy(() => import("../../src/screens/careerIntelligence/RoleDetailScreen"));
const SkillsMatcherScreen = lazy(() => import("../../src/screens/SkillsMatcherScreen"));
const ProgrammeCompareScreen = lazy(() => import("../../src/screens/careerIntelligence/ProgrammeCompareScreen"));
const CareerHomeScreen = lazy(() => import("../../src/screens/CareerHomeScreen"));
const MyWorldScreen = lazy(() => import("../../src/screens/MyWorldScreen"));
const ProfileScreen = lazy(() => import("../../src/screens/ProfileScreen"));
const SettingsScreen = lazy(() => import("../../src/screens/SettingsScreen"));
const OpportunitiesScreen = lazy(() => import("../../src/screens/OpportunitiesScreen"));
const OpportunityDetailScreen = lazy(() => import("../../src/screens/careerIntelligence/OpportunityDetailScreen"));
const OrganisationProfileScreen = lazy(() => import("../../src/screens/careerIntelligence/OrganisationProfileScreen"));
const ScholarshipsScreen = lazy(() => import("../../src/screens/careerIntelligence/ScholarshipsScreen"));
const ApplicationWindowsScreen = lazy(() => import("../../src/screens/careerIntelligence/ApplicationWindowsScreen"));
const PortfolioScreen = lazy(() => import("../../src/screens/PortfolioScreen"));
const PortfolioHubScreen = lazy(() => import("../../src/screens/PortfolioHubScreen"));
const DiaryScreen = lazy(() => import("../../src/screens/DiaryScreen"));
const GitHubScreen = lazy(() => import("../../src/screens/GitHubScreen"));
const FeedScreen = lazy(() => import("../../src/screens/FeedScreen"));
const GuildScreen = lazy(() => import("../../src/screens/GuildScreen"));
const FieldsScreen = lazy(() => import("../../src/screens/FieldsScreen"));
const SkillsScreen = lazy(() => import("../../src/screens/SkillsScreen"));
const QuantMapScreen = lazy(() => import("../../src/screens/QuantMapScreen"));
const ReferralScreen = lazy(() => import("../../src/screens/ReferralScreen"));
const MySchoolScreen = lazy(() => import("../../src/screens/MySchoolScreen"));
const WorldScreen = lazy(() => import("../../src/screens/WorldScreen"));
const TrackRoomScreen = lazy(() => import("../../src/screens/TrackRoomScreen"));
const LessonScreen = lazy(() => import("../../src/screens/LessonScreen"));
const IslandMapScreen = lazy(() => import("../../src/screens/IslandMapScreen"));
const EcosystemTrackScreen = lazy(() => import("../../src/screens/EcosystemTrackScreen"));
const StarknetTrackScreen = lazy(() => import("../../src/screens/StarknetTrackScreen"));
const CairoBuilderTrackScreen = lazy(() => import("../../src/screens/CairoBuilderTrackScreen"));
const LeaderboardScreen = lazy(() => import("../../src/screens/LeaderboardScreen"));
const PathwaysHubScreen = lazy(() => import("../../src/screens/careerIntelligence/PathwaysHubScreen"));
const EntrepreneurshipPathwayScreen = lazy(() => import("../../src/screens/careerIntelligence/EntrepreneurshipPathwayScreen"));
const CareerChangerScreen = lazy(() => import("../../src/screens/careerIntelligence/CareerChangerScreen"));
const QualificationUpgradesScreen = lazy(() => import("../../src/screens/careerIntelligence/QualificationUpgradesScreen"));
const CharteredCredentialsScreen = lazy(() => import("../../src/screens/careerIntelligence/CharteredCredentialsScreen"));
const PhdPathwayScreen = lazy(() => import("../../src/screens/careerIntelligence/PhdPathwayScreen"));
const ElitePathwaysHubScreen = lazy(() => import("../../src/screens/careerIntelligence/ElitePathwaysHubScreen"));
const ElitePathwayDetailScreen = lazy(() => import("../../src/screens/careerIntelligence/ElitePathwayDetailScreen"));
// Named export, so map it to the default shape lazy() expects (preview shell only; Metro mounts it from app/).
const AdminLearningInterestScreen = lazy(() => import("../../src/screens/admin/LearningInterestScreen").then((module) => ({ default: module.LearningInterestScreen })));
const AdminMarketScreen = lazy(() => import("../../src/screens/admin/MarketIntelligenceScreen"));
const AdminPeersScreen = lazy(() => import("../../src/screens/admin/PeersScreen"));
const AdminDomainReachScreen = lazy(() => import("../../src/screens/admin/DomainReachAuditScreen"));
const AdminExpertDossierScreen = lazy(() => import("../../src/screens/admin/ExpertDossierScreen"));
const AdminFeedbackScreen = lazy(() => import("../../src/screens/admin/AdminFeedbackScreen"));
const AdminAffiliationScreen = lazy(() => import("../../src/screens/admin/AffiliationScreen"));
const AdminSessionScreen = lazy(() => import("../../src/screens/admin/SessionModeScreen"));
const AdminProfileScreen = lazy(() => import("../../src/screens/admin/InstitutionProfileScreen"));
const AdminOrganizationGate = lazy(() => import("../../src/components/admin/AdminOrganizationGate").then((module) => ({ default: module.AdminOrganizationGate })));
const AdminStudentGuidanceRoute = lazy(() => import("../../app/(admin)/students/[userId]/guidance"));
// The page itself, so this address follows the same rule as in the app.
const StreaksRoute = lazy(() => import("../../app/(tabs)/streaks/index"));
const DisabledLearningScreen = lazy(() => import("../../src/screens/DisabledLearningScreen"));
const AccountTypeGate = lazy(() => import("../../src/screens/onboarding/AccountTypeGate"));

type AuthMode = "welcome" | "login" | "signup" | "forgot";

function currentPath() {
  return `${window.location.pathname}${window.location.search}`;
}

/**
 * Expo Router group names are part of native route hrefs but are not web
 * routes in the Vite shell. Shared resume links can therefore arrive here as
 * `/(tabs)/home` (or another grouped path). Normalize those compatibility
 * URLs at the web boundary instead of making every shared navigation helper
 * platform-aware.
 */
function normalizeWebPath(rawPath: string): string {
  let path = rawPath;
  try {
    path = decodeURIComponent(rawPath);
  } catch {
    // Keep the original path if a malformed encoded URL reaches the router.
  }

  const tabsMatch = path.match(/^\/\(tabs\)(\/.*)?$/);
  if (tabsMatch) return tabsMatch[1] || "/home";

  const adminMatch = path.match(/^\/\(admin\)(\/.*)?$/);
  if (adminMatch) return `/admin${adminMatch[1] || ""}`;

  const authMatch = path.match(/^\/\(auth\)(\/.*)?$/);
  if (authMatch) {
    const authPath = authMatch[1] || "/sign-in";
    if (authPath === "/sign-in") return "/login";
    if (authPath === "/create-account" || authPath === "/signup") return "/signup";
    return authPath;
  }

  return path;
}

function go(path: string, replace = false) {
  if (replace) replaceKeepingDepth(path);
  else pushWithDepth(path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function platformBackFallback(path: string): string {
  if (path === "/onboarding") return "/home";
  return parentRouteFor(path, { domainId: new URLSearchParams(window.location.search).get("domain_id") });
}

function platformBack(path: string) {
  // A real in-app step goes back through history; a cold entry (deep link,
  // new tab) goes to the parent of the current route instead.
  if (canGoBackInApp()) {
    window.history.back();
    return;
  }
  go(platformBackFallback(path), true);
}

function useLocation() {
  const [location, setLocation] = useState(currentPath);
  useEffect(() => {
    const onPopState = () => setLocation(currentPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  return location;
}

function routeMode(): AuthMode {
  const path = window.location.pathname;
  if (path === "/login" || path === "/sign-in") return "login";
  if (path === "/signup" || path === "/create-account") return "signup";
  if (path === "/forgot-password") return "forgot";
  const mode = new URLSearchParams(window.location.search).get("mode");
  return mode === "login" || mode === "signup" || mode === "forgot" ? mode : "welcome";
}

export function WebApp() {
  return (
    <WebAuthProvider>
      <ThemeProvider>
        <ToastProvider>
          <GuestSaveCarrier />
          <WebRouterApp />
        </ToastProvider>
      </ThemeProvider>
    </WebAuthProvider>
  );
}

function WebRouterApp() {
  const location = useLocation();
  const { user, loading } = useAuth();
  const rawPath = location.split("?")[0] || "/";
  const path = normalizeWebPath(rawPath);
  const isGuest = user?.auth_provider === "guest";

  useEffect(() => {
    if (rawPath === path) return;
    const query = window.location.search;
    const hash = window.location.hash;
    replaceKeepingDepth(`${path}${query}${hash}`);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, [path, rawPath]);

  if (loading) return <div className="loading">Loading Sifter LevelUp…</div>;

  const isPublic = path === "/" || path === "/login" || path === "/sign-in" || path === "/signup" || path === "/create-account" || path === "/forgot-password";
  // `/` is the public landing entry only for signed-out visitors. A refresh
  // by an authenticated user should reopen the workspace, not the marketing
  // entry or a route-loading dead end.
  if (path === "/" && user && !isGuest) return <RoleGatedWebApp user={user} path="/home" />;
  if (path === "/") return <AuthEntry initialMode="welcome" />;
  if (user && isPublic && !isGuest) {
    // A signed-out deep link to an admin route carries return_to; take the
    // user straight there (the admin gate still decides whether they may stay).
    const returnTo = adminReturnTo(window.location.search);
    if (returnTo) return <PostSignInRedirect href={returnTo} />;
    return <RoleGatedWebApp user={user} path="/home" />;
  }
  if (user && isPublic && isGuest) return <AuthEntry initialMode={routeMode()} />;
  if (!user && !isPublic) {
    go(`/?mode=login&return_to=${encodeURIComponent(location)}`, true);
    return <div className="loading">Opening sign in…</div>;
  }

  if (!user) return <AuthEntry initialMode={routeMode()} />;

  return <RoleGatedWebApp user={user} path={path} />;
}

function PostSignInRedirect({ href }: { href: string }) {
  useEffect(() => { go(href, true); }, [href]);
  return <div className="loading">Opening your workspace…</div>;
}

// Holds the admin shell (and every admin data fetch) back until the account's
// role is known, then redirects accounts that do not belong on the route.
// Keyed by user so a switched account never reuses the previous account's gate.
function RoleGatedWebApp({ user, path }: { user: WebUser; path: string }) {
  return <RoleGate key={user.id} user={user} path={path} />;
}

function RoleGate({ user, path }: { user: WebUser; path: string }) {
  const gate = useWebRouteGate(user, path);
  const redirectHref = gate.status === "redirect" ? gate.href : null;
  useEffect(() => {
    if (redirectHref) go(redirectHref, true);
  }, [redirectHref]);
  if (gate.status !== "allow") return <div className="loading" role="status">Opening your workspace…</div>;
  return <AuthenticatedWebApp user={user} path={path} />;
}

const AUTH_TITLES: Record<AuthMode, string> = { welcome: "Welcome", login: "Log in", signup: "Create your account", forgot: "Reset your password" };

export function AuthEntry({ initialMode }: { initialMode: AuthMode }) {
  const [mode, setMode] = useState(initialMode);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const previousMode = useRef(initialMode);
  useEffect(() => {
    const onPopState = () => setMode(routeMode());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  // Switching between welcome / log in / sign up / reset replaces the card's
  // contents, which drops focus to <body>. Name the new page in the title and
  // move focus to its heading (not on first load, which must not steal focus).
  // The title is restored when the auth screens unmount.
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${AUTH_TITLES[mode]} | Sifter LevelUp`;
    // Compare with the previous mode instead of a first-render flag so a
    // StrictMode double effect on first load does not steal focus.
    if (previousMode.current !== mode) {
      previousMode.current = mode;
      cardRef.current?.querySelector<HTMLElement>("h2")?.focus();
    }
    return () => { document.title = previousTitle; };
  }, [mode]);
  const change = (next: AuthMode) => {
    setMode(next);
    const path = next === "welcome" ? "/" : next === "login" ? "/login" : next === "signup" ? "/signup" : "/forgot-password";
    // Keep a pending admin return_to while moving between the auth screens.
    const returnTo = adminReturnTo(window.location.search);
    go(returnTo ? `${path}?return_to=${encodeURIComponent(returnTo)}` : path);
  };

  return (
    <main className="shell">
      <section className="auth-layout">
        <div className={`intro-panel${mode === "welcome" ? " is-welcome" : ""}`}>
          <div className="intro-brand-lockup"><LevelUpWebWordmark variant="dark" width={220} height={63} /></div>
          <div className="intro-story">
            <h1>{AUTH_HEADLINE}</h1>
            <RouteGraphic tone="dark" />
          </div>
          <p className="intro-note">Guidance only. Schools and employers make their own decisions.</p>
        </div>
        <div className="auth-card" ref={cardRef}>
          {mode === "welcome" && <Welcome onLogin={() => change("login")} onSignup={() => change("signup")} />}
          {mode === "login" && <Login onBack={() => change("welcome")} onSignup={() => change("signup")} onForgot={() => change("forgot")} />}
          {mode === "signup" && <Signup onBack={() => change("welcome")} onLogin={() => change("login")} />}
          {mode === "forgot" && <ForgotPassword onBack={() => change("login")} />}
        </div>
      </section>
    </main>
  );
}

function Welcome({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  const { signInGuest } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Seconds left before guest creation may be retried after a 429; null = not throttled.
  const [cooldown, setCooldown] = useState<number | null>(null);
  // Plain text (no role): the cooldown is announced once through the polite status region instead.
  const [throttleNote, setThrottleNote] = useState("");
  const [announcement, announce] = useFormAnnouncer();
  const hits = useRef(0);
  const guestButton = useRef<HTMLButtonElement | null>(null);
  const cooling = cooldown !== null && cooldown > 0;
  useEffect(() => {
    if (cooldown === null) return;
    if (cooldown <= 0) {
      // The wait is over: replace the stale text, announce once, and keep focus on the button.
      setThrottleNote(GUEST_READY_TEXT);
      announce(GUEST_READY_TEXT);
      restoreFocusIfLost(guestButton.current);
      return;
    }
    const id = setTimeout(() => setCooldown((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(id);
  }, [cooldown, announce]);
  async function guest() {
    if (busy || cooling) return;
    setBusy(true); setError(""); setThrottleNote(""); announce("");
    try { await signInGuest(); hits.current = 0; go("/explore", true); } catch (e) {
      const wait = guestCooldownSeconds(e, hits.current + 1);
      if (wait !== undefined) {
        hits.current += 1;
        setCooldown(wait);
        setThrottleNote(GUEST_THROTTLED_TEXT);
        announce(GUEST_THROTTLED_TEXT);
      } else {
        hits.current = 0;
        setCooldown(null);
        setError(e instanceof Error ? e.message : "Could not continue as guest.");
      }
    } finally { setBusy(false); }
  }
  const guestLabel = busy ? "Opening guest mode…" : cooldown === null ? "Continue as guest" : cooling ? `Try again in ${cooldown}s` : "Try again";
  return <>
    <div className="auth-header"><h2 tabIndex={-1}>Get started</h2><p className="muted">Create an account, or look around first.</p></div>
    <AuthAlert message={error} />
    <div className="stack"><button className="primary" onClick={onSignup}>Create account</button><button className="secondary" onClick={onLogin}>Log in</button><button ref={guestButton} className="link-button" onClick={guest} aria-disabled={busy || cooling || undefined} aria-busy={busy || undefined}>{guestLabel}</button></div>
    {throttleNote && <p className={cooling ? "error" : "success"}>{throttleNote}</p>}
    <FormAnnouncer announcement={announcement} />
    <BusyStatus message={busy ? "Opening guest mode…" : ""} />
  </>;
}

function Login({ onBack, onSignup, onForgot }: { onBack: () => void; onSignup: () => void; onForgot: () => void }) {
  const { signInEmail } = useAuth();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [announcement, announce] = useFormAnnouncer();
  const sessionNotice = useSignInNotice();
  const fail = (next: FieldErrors) => reportFailure(() => setErrors(next), next, ["login-email", "login-password"], announce);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrors({}); announce("");
    const normalizedEmail = email.trim();
    if (!normalizedEmail) return fail({ "login-email": "Enter your email address." });
    if (!isValidEmail(normalizedEmail)) return fail({ "login-email": "Enter a valid email address, such as name@example.com." });
    if (!password) return fail({ "login-password": "Enter your password." });
    setBusy(true);
    try { await signInEmail(normalizedEmail, password); go(adminReturnTo(window.location.search) ?? "/home", true); }
    catch (e) { setErrors({ form: friendlyLoginError(e) }); }
    finally { setBusy(false); }
  }
  return <>
    <AuthLink href="/" className="back" onNavigate={onBack}><span aria-hidden="true">←</span>&nbsp;Back</AuthLink>
    <div className="auth-header"><h2 tabIndex={-1}>Welcome back</h2><p className="muted">Log in to see what is saved to your account.</p></div>
    <div role="status" className="sign-in-notice">{sessionNotice ? <p className="muted">{sessionNotice}</p> : null}</div>
    <AuthAlert message={errors.form} />
    <form onSubmit={submit} className="form" noValidate aria-label="Log in">
      <WebField id="login-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={email} error={errors["login-email"]} onChange={(e) => { setEmail(e.target.value); setErrors((c) => ({ ...c, "login-email": undefined })); announce(""); }} />
      <WebPasswordField id="login-password" label="Password" autoComplete="current-password" required value={password} error={errors["login-password"]} onChange={(e) => { setPassword(e.target.value); setErrors((c) => ({ ...c, "login-password": undefined })); announce(""); }} />
      <AuthLink href="/forgot-password" className="forgot-link" onNavigate={onForgot}>Forgot password?</AuthLink>
      <button className="primary" aria-disabled={busy || undefined} aria-busy={busy || undefined}>{busy ? "Logging in…" : "Log in"}</button>
      <FormAnnouncer announcement={announcement} />
      <BusyStatus message={busy ? "Logging in…" : ""} />
    </form>
    <p className="switch">New to LevelUp? <AuthLink href="/signup" onNavigate={onSignup}>Create an account</AuthLink></p>
  </>;
}

function Signup({ onBack, onLogin }: { onBack: () => void; onLogin: () => void }) {
  const { signUpEmail } = useAuth();
  const [form, setForm] = useState({ firstName: "", middleName: "", displayName: "", lastName: "", dateOfBirth: "", email: "", password: "", confirmPassword: "", schoolCode: "", claimCode: "", code: "" });
  const [sent, setSent] = useState(false); const [errors, setErrors] = useState<FieldErrors>({}); const [busy, setBusy] = useState(false);
  // Once the code is sent the page is about the code; the details stay in the form and can be opened again.
  const [editing, setEditing] = useState(false);
  const [namesOpen, setNamesOpen] = useState(false);
  const showDetails = !sent || editing;
  const [termsAccepted, setTermsAccepted] = useState(false); const [privacyAccepted, setPrivacyAccepted] = useState(false); const [analytics, setAnalytics] = useState(false); const [document, setDocument] = useState<"terms" | "privacy" | null>(null);
  const update = (key: keyof typeof form, id: string) => (event: React.ChangeEvent<HTMLInputElement>) => { setForm((current) => ({ ...current, [key]: event.target.value })); setErrors((current) => ({ ...current, [id]: undefined })); announce(""); };
  const ORDER = ["signup-first-name", "signup-last-name", "signup-display-name", "signup-dob", "signup-email", "signup-password", "signup-confirm-password", "signup-terms", "signup-code"];
  const [announcement, announce] = useFormAnnouncer();
  // A field with an error must be on screen before focus can move to it.
  const showErrors = (next: FieldErrors) => {
    setErrors(next);
    if (next["signup-display-name"]) setNamesOpen(true);
    if (ORDER.some((id) => next[id] && id !== "signup-terms" && id !== "signup-code")) setEditing(true);
  };
  const fail = (next: FieldErrors) => reportFailure(() => showErrors(next), next, ORDER, announce, { "signup-terms": termsAccepted ? "signup-privacy" : "signup-terms" });
  const today = new Date().toISOString().slice(0, 10);
  function fieldErrors(): FieldErrors {
    const next: FieldErrors = {};
    if (!form.firstName.trim()) next["signup-first-name"] = "Enter your first name.";
    if (!form.lastName.trim()) next["signup-last-name"] = "Enter your last name.";
    const name = checkDisplayName(form.displayName);
    if (!name.ok) next["signup-display-name"] = name.error;
    if (!form.dateOfBirth) next["signup-dob"] = "Enter your date of birth.";
    else if (form.dateOfBirth < "1900-01-01" || form.dateOfBirth > today) next["signup-dob"] = "Enter a valid date of birth.";
    if (!isValidEmail(form.email.trim())) next["signup-email"] = "Enter a valid email address, such as name@example.com.";
    if (form.password.length < 8) next["signup-password"] = "Password must be at least 8 characters.";
    else if (form.password !== form.confirmPassword) next["signup-confirm-password"] = "Passwords do not match.";
    return next;
  }
  async function sendCode() {
    if (busy) return;
    setErrors({}); announce("");
    const next = fieldErrors();
    if (Object.keys(next).length) return fail(next);
    setBusy(true);
    try { await request("/api/auth/email-code/request", { method: "POST", body: JSON.stringify({ email: form.email.trim() }) }); setSent(true); setEditing(false); }
    catch (e) { setErrors({ form: describeCodeRequestFailure(e) }); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrors({}); announce("");
    const next = fieldErrors();
    if (sent && !form.code.trim()) next["signup-code"] = "Enter the verification code sent to your email.";
    if (!termsAccepted || !privacyAccepted) next["signup-terms"] = "Read and explicitly accept both documents before creating your account.";
    if (Object.keys(next).length) return fail(next);
    setBusy(true);
    // A new sign-up starts: whatever notice an earlier account left on this device is not this person's.
    clearSignupLinkNotice();
    const name = checkDisplayName(form.displayName);
    try { await signUpEmail(form.email.trim(), form.password, { email_code: form.code, first_name: form.firstName.trim(), middle_name: form.middleName.trim() || undefined, last_name: form.lastName.trim(), display_name: name.ok ? name.value : undefined, date_of_birth: form.dateOfBirth, terms_version: TERMS_VERSION, privacy_version: PRIVACY_VERSION, analytics_consent: analytics }); }
    catch (e) {
      const failure = describeSignupFailure(e);
      if (failure.field) fail({ [failure.field]: failure.message }); else setErrors({ form: failure.message });
      setBusy(false);
      return;
    }
    // The account now exists and the form is about to unmount, so a failed school or claim code is
    // reported by the signed-in app (SignupLinkNotice) instead of being dropped.
    if (form.schoolCode.trim()) { await request("/api/provisioning/students/affiliate", { method: "POST", body: JSON.stringify({ school_code: form.schoolCode.trim().toUpperCase() }) }).catch((e) => addSignupLinkNotice(describeLinkFailure("school", e))); }
    if (form.claimCode.trim()) { await request("/api/provisioning/students/claim", { method: "POST", body: JSON.stringify({ code: form.claimCode.trim().toUpperCase(), email: form.email.trim() }) }).catch((e) => addSignupLinkNotice(describeLinkFailure("claim", e))); }
    go("/onboarding", true);
    setBusy(false);
  }
  const requiredAccepted = termsAccepted && privacyAccepted;
  return <>
    <AuthLink href="/" className="back" onNavigate={onBack}><span aria-hidden="true">←</span>&nbsp;Back</AuthLink>
    <div className="auth-header"><h2 tabIndex={-1}>{sent ? "Check your email" : "Create your account"}</h2><p className="muted">{sent ? `Enter the code we sent to ${form.email.trim()}. It can take a minute. Check your spam folder too.` : "We will email you a code to confirm it is you."}</p></div>
    <AuthAlert message={errors.form} />
    <form onSubmit={submit} className="form" noValidate aria-label="Create your account">
      <div className="form-details" hidden={!showDetails}>
        <div className="two-col">
          <WebField id="signup-first-name" label="First name" autoComplete="given-name" autoCapitalize="words" required value={form.firstName} error={errors["signup-first-name"]} onChange={update("firstName", "signup-first-name")} />
          <WebField id="signup-last-name" label="Last name" autoComplete="family-name" autoCapitalize="words" required value={form.lastName} error={errors["signup-last-name"]} onChange={update("lastName", "signup-last-name")} />
        </div>
        <WebField id="signup-dob" label="Date of birth" type="date" autoComplete="bday" min="1900-01-01" max={today} required value={form.dateOfBirth} hint="Used for account safety and age-appropriate guidance." error={errors["signup-dob"]} onChange={update("dateOfBirth", "signup-dob")} />
        <WebField id="signup-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={form.email} error={errors["signup-email"]} onChange={(event) => { update("email", "signup-email")(event); setSent(false); setForm((current) => ({ ...current, code: "" })); }} />
        <WebPasswordField id="signup-password" label="Password" autoComplete="new-password" minLength={8} required value={form.password} hint="At least 8 characters." error={errors["signup-password"]} onChange={update("password", "signup-password")} />
        <WebPasswordField id="signup-confirm-password" label="Confirm password" autoComplete="new-password" minLength={8} required value={form.confirmPassword} error={errors["signup-confirm-password"]} onChange={update("confirmPassword", "signup-confirm-password")} />
        <div className="more-group">
          <details className="more" open={namesOpen} onToggle={(event) => setNamesOpen(event.currentTarget.open)}>
            <summary>Add a middle name or nickname</summary>
            <div className="more-body">
              <WebField id="signup-middle-name" label="Middle name" optional autoComplete="additional-name" autoCapitalize="words" value={form.middleName} onChange={update("middleName", "signup-middle-name")} />
              <WebField id="signup-display-name" label="Name to show" optional autoComplete="nickname" autoCapitalize="words" maxLength={DISPLAY_NAME_MAX * 2} value={form.displayName} hint="This is the name you will see in the app. It is not your legal name, so you can use a nickname or just your first name. Do not use an email address or phone number. You can skip this and change it later in Settings." error={errors["signup-display-name"]} onChange={update("displayName", "signup-display-name")} />
            </div>
          </details>
          <details className="more">
            <summary>My school gave me a code</summary>
            <div className="more-body">
              <WebField id="signup-school-code" label="School code" optional autoComplete="off" autoCapitalize="characters" spellCheck={false} value={form.schoolCode} placeholder="SCHOOL-XXXXXXXX" hint="Use a code shared by your school to link your account." onChange={update("schoolCode", "signup-school-code")} />
              <WebField id="signup-claim-code" label="Student claim code" optional autoComplete="off" autoCapitalize="characters" spellCheck={false} value={form.claimCode} placeholder="SCHOOL-SS1-XXXXXXXX" hint="Use this if your school created an account for you." onChange={update("claimCode", "signup-claim-code")} />
            </div>
          </details>
        </div>
      </div>
      {sent && <WebField id="signup-code" label="Email verification code" inputMode="numeric" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required value={form.code} error={errors["signup-code"]} onChange={update("code", "signup-code")} />}
      <fieldset className={`legal-box${requiredAccepted ? " is-accepted" : ""}`} aria-describedby={errors["signup-terms"] ? "signup-terms-error" : undefined}>
        <legend className="legal-heading">Terms and privacy</legend>
        <div className="consent-status" role="status"><span className={`consent-check ${requiredAccepted ? "is-accepted" : ""}`} aria-hidden="true">{requiredAccepted ? "✓" : ""}</span><span>{requiredAccepted ? "Terms & Conditions and Privacy Policy accepted" : "Read and accept both to create your account."}</span></div>
        <div className="legal-actions"><button type="button" id="signup-terms" className="secondary" aria-describedby={errors["signup-terms"] && !termsAccepted ? "signup-terms-error" : undefined} onClick={() => setDocument("terms")}>{termsAccepted ? "Terms accepted" : "Read and accept Terms"}</button><button type="button" id="signup-privacy" className="secondary" aria-describedby={errors["signup-terms"] && !privacyAccepted ? "signup-terms-error" : undefined} onClick={() => setDocument("privacy")}>{privacyAccepted ? "Privacy accepted" : "Read and accept Privacy"}</button></div>
        {errors["signup-terms"] ? <small id="signup-terms-error" className="field-error">{errors["signup-terms"]}</small> : null}
        {requiredAccepted && <><p className="analytics-explanation" id="signup-analytics-explanation">Optional analytics helps us see which screens are useful and where people get stuck. It records anonymous product-usage events, not your password, email content, private report content, or school records. You can leave it off and change this choice later in Settings.</p><label className="check-row"><input type="checkbox" aria-describedby="signup-analytics-explanation" checked={analytics} onChange={(e) => setAnalytics(e.target.checked)} /> Share anonymous usage analytics (optional)</label></>}
      </fieldset>
      <div className="action-row">{sent && <button className="primary" aria-disabled={busy || !requiredAccepted || undefined} aria-busy={busy || undefined}>{busy ? "Creating…" : "Create account"}</button>}<button type="button" className={sent ? "secondary" : "secondary is-main"} onClick={sendCode} aria-disabled={busy || undefined}>{sent ? "Send a new code" : busy ? "Sending…" : "Send email code"}</button>{sent && !editing && <button type="button" className="link-button" onClick={() => setEditing(true)}>Change my details</button>}</div>
      <FormAnnouncer announcement={announcement} />
      <BusyStatus message={busy ? (sent ? "Creating your account…" : "Sending the verification code…") : ""} />
    </form>
    <p className="switch">Already have an account? <AuthLink href="/login" onNavigate={onLogin}>Log in</AuthLink></p>
    {document && <LegalDialog key={document} kind={document} version={document === "terms" ? TERMS_VERSION : PRIVACY_VERSION} onClose={() => setDocument(null)} onAccept={() => { if (document === "terms") { setTermsAccepted(true); setErrors((c) => ({ ...c, "signup-terms": undefined })); announce(""); setDocument(privacyAccepted ? null : "privacy"); } else { setPrivacyAccepted(true); setErrors((c) => ({ ...c, "signup-terms": undefined })); announce(""); setDocument(null); } }} />}
  </>;
}

function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [announcement, announce] = useFormAnnouncer();
  const fail = (next: FieldErrors) => reportFailure(() => setErrors(next), next, ["forgot-email", "forgot-code", "forgot-password", "forgot-confirm-password"], announce);
  const clear = (id: string) => { setErrors((current) => ({ ...current, [id]: undefined })); announce(""); };

  async function sendCode(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setErrors({}); setMessage(""); announce("");
    const normalized = email.trim();
    if (!isValidEmail(normalized)) return fail({ "forgot-email": normalized ? "Enter a valid email address, such as name@example.com." : "Enter your email address." });
    setBusy(true);
    try { await API.requestPasswordResetCode(normalized); setSent(true); announce(""); setMessage("If an account matches that email, a reset code has been sent. Check your inbox and spam folder."); }
    catch (e) { setErrors({ form: e instanceof Error ? e.message : "Could not request a reset code." }); }
    finally { setBusy(false); }
  }

  async function reset(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setErrors({}); announce("");
    const next: FieldErrors = {};
    if (!isValidEmail(email.trim())) next["forgot-email"] = "Enter a valid email address, such as name@example.com.";
    if (!code.trim()) next["forgot-code"] = "Enter the reset code.";
    if (password.length < 6) next["forgot-password"] = "Password must be at least 6 characters.";
    else if (password !== confirmPassword) next["forgot-confirm-password"] = "Passwords do not match.";
    if (Object.keys(next).length) return fail(next);
    setBusy(true);
    try { await API.confirmPasswordReset(email.trim(), code.trim(), password); setMessage("Your password has been changed. You can now log in."); announce(""); setSent(false); setCode(""); setPassword(""); setConfirmPassword(""); }
    catch (e) { const text = e instanceof Error ? e.message : ""; setErrors({ form: /invalid reset code/i.test(text) ? "That reset code is not correct. Check it and try again." : text || "Could not reset your password." }); }
    finally { setBusy(false); }
  }

  return <>
    <AuthLink href="/login" className="back" onNavigate={onBack}><span aria-hidden="true">←</span>&nbsp;Back to log in</AuthLink>
    <div className="auth-header"><h2 tabIndex={-1}>Reset your password</h2><p className="muted">Enter your email and we will send you a reset code.</p></div>
    {message && <p className="success" role="status">{message}</p>}
    <AuthAlert message={errors.form} />
    <form onSubmit={sent ? reset : sendCode} className="form" noValidate aria-label="Reset your password">
      <WebField id="forgot-email" label="Email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} required value={email} error={errors["forgot-email"]} onChange={(e) => { setEmail(e.target.value); clear("forgot-email"); }} />
      {sent && <>
        <WebField id="forgot-code" label="Reset code" inputMode="numeric" autoComplete="one-time-code" autoCapitalize="none" spellCheck={false} required value={code} error={errors["forgot-code"]} onChange={(e) => { setCode(e.target.value); clear("forgot-code"); }} />
        <WebPasswordField id="forgot-password" label="New password" autoComplete="new-password" minLength={6} required value={password} hint="At least 6 characters." error={errors["forgot-password"]} onChange={(e) => { setPassword(e.target.value); clear("forgot-password"); }} />
        <WebPasswordField id="forgot-confirm-password" label="Confirm new password" autoComplete="new-password" minLength={6} required value={confirmPassword} error={errors["forgot-confirm-password"]} onChange={(e) => { setConfirmPassword(e.target.value); clear("forgot-confirm-password"); }} />
      </>}
      <button className="primary" aria-disabled={busy || undefined} aria-busy={busy || undefined}>{busy ? (sent ? "Saving…" : "Sending…") : sent ? "Set new password" : "Send reset code"}</button>
      <FormAnnouncer announcement={announcement} />
      <BusyStatus message={busy ? (sent ? "Saving…" : "Sending…") : ""} />
    </form>
    {sent && <button type="button" className="link-button recovery-resend" onClick={() => void sendCode()} aria-disabled={busy || undefined}>Send another code</button>}
    <p className="switch">Remembered it? <AuthLink href="/login" onNavigate={onBack}>Log in</AuthLink></p>
  </>;
}

type GlobalSearchKind = "programme" | "university" | "domain" | "subgroup" | "role" | "skill" | "tool" | "certification" | "opportunity";
type GlobalSearchRow = { id: string; title: string; subtitle?: string; kind: GlobalSearchKind; domainId?: string };
type GlobalSearchGroup = { label: string; rows: GlobalSearchRow[] };

const GLOBAL_SEARCH_INTENTS: Array<{ value: SearchIntent; label: string; description: string }> = [
  { value: "programme_guidance", label: "Find a programme", description: "Programme names open Admission Intelligence, where you can compare universities with that programme." },
  { value: "university_requirements", label: "Check a university", description: "University results open its programme list and any available requirements." },
  { value: "career_exploration", label: "Explore career paths", description: "Career results show the field, specialisation and job routes connected to your search." },
  { value: "skills_and_tools", label: "Find skills and tools", description: "See catalogue skills, tools and credentials, then open their connected field." },
  { value: "opportunities", label: "Find opportunities", description: "Search the opportunities catalogue; availability depends on published source data." },
];

function globalSearchGroups(result: CareerSearchResult | null, intent: SearchIntent | null): GlobalSearchGroup[] {
  if (!result) return [];
  const groups: GlobalSearchGroup[] = [];
  const add = (label: string, rows: GlobalSearchRow[], allowed: SearchIntent[]) => {
    if ((!intent || allowed.includes(intent)) && rows.length) groups.push({ label, rows: rows.slice(0, 4) });
  };
  add("Programmes", (result.programmes ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.discipline ?? "Programme catalogue", kind: "programme" })), ["programme_guidance"]);
  add("Universities", (result.universities ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: [item.city, item.state].filter(Boolean).join(", ") || "University", kind: "university" })), ["university_requirements"]);
  add("Fields", (result.domains ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.cluster ?? "Career field", kind: "domain" })), ["career_exploration"]);
  add("Specialisations", (result.subgroups ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.domainName ? `In ${item.domainName}` : "Specialisation", kind: "subgroup", domainId: item.domainId })), ["career_exploration"]);
  add("Jobs", (result.roles ?? []).flatMap((item) => (item.domains ?? []).map((domain) => ({ id: domain.roleKey, title: item.name, subtitle: domain.domainName, kind: "role" as const }))), ["career_exploration"]);
  add("Skills", (result.skills ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.domainName ? `Used in ${item.domainName}` : "Career skill", kind: "skill", domainId: item.domainId })), ["skills_and_tools"]);
  add("Tools", (result.tools ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.domainName ? `Used in ${item.domainName}` : "Career tool", kind: "tool", domainId: item.domainId })), ["skills_and_tools"]);
  add("Credentials", (result.certifications ?? []).map((item) => ({ id: item.id, title: item.name, subtitle: item.domainName ? `Relevant to ${item.domainName}` : "Career credential", kind: "certification", domainId: item.domainId })), ["skills_and_tools"]);
  add("Opportunities", (result.opportunities ?? []).map((item) => ({ id: item.id, title: item.title, subtitle: [item.type, item.scope].filter(Boolean).join(" · ") || "Opportunity", kind: "opportunity" })), ["opportunities"]);
  return groups;
}

function GlobalSearchDropdown({
  query,
  intent,
  onIntentChange,
  loading,
  result,
  onSelect,
  onClose,
}: {
  query: string;
  intent: SearchIntent | null;
  onIntentChange: (intent: SearchIntent | null) => void;
  loading: boolean;
  result: CareerSearchResult | null;
  onSelect: (row: GlobalSearchRow) => void;
  onClose: () => void;
}) {
  const groups = globalSearchGroups(result, intent);
  const hasQuery = query.trim().length >= 2;
  return <div className="global-search-dropdown" role="region" aria-label="Search suggestions" onMouseDown={(event) => event.preventDefault()}>
    <div className="global-search-context">
      <span className="global-search-label">Search context</span>
      <button className={!intent ? "active" : ""} onClick={() => onIntentChange(null)}>Everything</button>
      {GLOBAL_SEARCH_INTENTS.map((option) => <button key={option.value} className={intent === option.value ? "active" : ""} onClick={() => onIntentChange(option.value)}>{option.label}</button>)}
    </div>
    {intent ? <p className="global-search-guidance">{GLOBAL_SEARCH_INTENTS.find((option) => option.value === intent)?.description}</p> : result?.searchContext?.guidance ? <p className="global-search-guidance">{result.searchContext.guidance}</p> : null}
    {!hasQuery ? <p className="global-search-hint">Type at least two characters. Results are grouped so “nursing” can be distinguished as a programme, university, field, job or skill.</p> : null}
    {loading ? <p className="global-search-hint">Searching the current catalogue…</p> : null}
    {!loading && hasQuery && !groups.length ? <p className="global-search-hint">No matching catalogue items yet. For UTME/O-level matching and university programme details, open Admission Intelligence in Explore.</p> : null}
    {!loading && groups.map((group) => <section key={group.label} className="global-search-group"><h3>{group.label}</h3>{group.rows.map((row) => <button key={`${row.kind}-${row.id}`} className="global-search-result" onClick={() => onSelect(row)}><span><strong>{row.title}</strong><small>{row.subtitle}</small></span><em>{row.kind === "programme" ? "Open admission flow" : row.kind === "university" ? "View programmes" : "Open guidance"}</em></button>)}</section>)}
    <button className="global-search-close" onClick={onClose}>Close search</button>
  </div>;
}

function AuthenticatedWebApp({ user, path }: { user: WebUser; path: string }) {
  const { signOut } = useAuth();
  const query = new URLSearchParams(window.location.search);
  // A route change swaps the page under the sidebar link that was clicked, and a
  // step change inside a route unmounts the control that had focus. In both
  // cases focus belongs on the new content's heading, not on the Skip link.
  const previousFocusPath = useRef(path);
  useEffect(() => {
    if (previousFocusPath.current === path) return;
    previousFocusPath.current = path;
    return focusContentWhenReady();
  }, [path]);
  useEffect(() => watchContentFocus(), []);
  const activeNav = getActiveNavId(path);
  const showOpportunities = useHasOpportunities(user.auth_provider !== "guest", activeNav) || activeNav === "opportunities";
  const focusedGuidance = query.get("focus") === "guidance"
    || query.get("guided") === "1"
    || query.get("journey") === "guided_subject_discovery"
    || query.get("journey_mode") === "guided_subject_discovery";
  const guidanceEntry = query.get("guidance_entry");
  const [adminProfile, setAdminProfile] = useState<EducatorProfile | null>(null);
  useEffect(() => {
    if (!isAdminWebPath(path)) return;
    let active = true;
    getEducatorProfile(user.id).then((profile) => {
      if (active) setAdminProfile(profile);
    }).catch(() => {
      if (active) setAdminProfile(null);
    });
    return () => { active = false; };
  }, [path, user.id]);
  const route = path.startsWith("/admin/explore")
    ? path.replace(/^\/admin\/explore/, "/explore")
    : path.startsWith("/admin/workspace-explore")
      ? path.replace(/^\/admin\/workspace-explore/, "/explore")
      : path;
  const isAdminExplore = path.startsWith("/admin/explore") || path.startsWith("/admin/workspace-explore");
  const isAdminRoute = isAdminWebPath(path);
  const isRootPlatformRoute = path === "/" || path === "/home" || path === "/explore" || path === "/build" || path === "/explore/pathways/entrepreneurship" || path === "/opportunities" || path === "/myworld" || path === "/profile";
  // These detail screens render their own contextual back link (DetailScaffold:
  // "Back to programme", "Back to student guidance", ...), so the shell's generic
  // Back would show a second one. Focused guidance keeps the shell's "Exit guidance".
  const routeHasOwnBack = !focusedGuidance && (
    route === "/explore/skills-matcher"
    || /^\/explore\/(programme|role)\/[^/]+/.test(route)
    || /^\/explore\/domain\/[^/]+(\/subgroup\/[^/]+)?$/.test(route)
    || /^\/opportunities\/(opportunity|organisation)\//.test(path)
    || path === "/opportunities/scholarships"
    // SettingsScreen renders its own "Back to Profile" link.
    || path === "/settings"
  );
  // Account setup is a short, single-purpose task: the global navigation,
  // catalogue search and shell Back would only pull the person out of it. On
  // this route the shell shrinks to the brand, who is signed in and Sign out.
  // Leaving by Back is handled by OnboardingBackGuard, which asks first.
  const isOnboardingWorkspace = !isAdminRoute && route === "/onboarding";
  const showPlatformBack = !isAdminRoute && !isOnboardingWorkspace && !routeHasOwnBack && (focusedGuidance || !isRootPlatformRoute);

  function content() {
    if (route === "/" || route === "/home") return <CareerHomeScreen />;
    if (route === "/onboarding") return <Suspense fallback={<RouteLoading />}><AccountTypeGate /></Suspense>;
    if (route === "/explore") return <ExploreScreen initialQuery={query.get("q") ?? ""} adminAudience={isAdminRoute ? adminAudienceForProfile(adminProfile) : undefined} adminType={isAdminRoute ? adminProfile?.organizationType : undefined} />;
    if (route === "/build") return <DomainExplorerScreen />;
    if (route === "/explore/admission") return <AdmissionBrowseScreen />;
    const legacyAdmission = route.match(/^\/explore\/admission\/([^/]+)$/)?.[1];
    if (legacyAdmission) return <LegacyAdmissionRedirect jambName={decodeURIComponent(legacyAdmission)} admin={isAdminRoute} />;
    if (route === "/explore/domains") return <DomainExplorerScreen />;
    if (route === "/explore/compare") return <ProgrammeCompareScreen />;
    if (route === "/explore/skills-matcher" && !isAdminRoute) return <SkillsMatcherScreen studentView />;
    if (route === "/explore/pathways") return <PathwaysHubScreen />;
    if (route === "/explore/pathways/entrepreneurship") return <EntrepreneurshipPathwayScreen />;
    if (route === "/explore/pathways/career-change") return <CareerChangerScreen />;
    if (route === "/explore/pathways/upgrades") return <QualificationUpgradesScreen />;
    if (route === "/explore/pathways/credentials") return <CharteredCredentialsScreen />;
    if (route === "/explore/pathways/phd") return <PhdPathwayScreen />;
    if (route === "/explore/elite") return <ElitePathwaysHubScreen />;
    if (route.startsWith("/explore/elite/")) return <ElitePathwayDetailScreen />;
    const programme = route.match(/^\/explore\/programme\/([^/]+)/)?.[1];
    if (programme) return <ProgrammeDetailRefinedScreen programmeId={decodeURIComponent(programme)} jambProgrammeId={query.get("jamb_programme_id") ?? undefined} initialSchoolId={query.get("school_id") ?? undefined} userType={query.get("user_type") ?? undefined} guidanceStudentId={query.get("guidance_student_id") ?? undefined} guidanceTarget={query.get("guidance_target") ?? undefined} guidanceEntry={guidanceEntry ?? undefined} viewOnly={query.get("view_only") === "1"} journeyMode={query.get("journey_mode") ?? undefined} />;
    const domain = route.match(/^\/explore\/domain\/([^/]+)$/)?.[1];
    if (domain) return <DomainDetailScreen domainId={decodeURIComponent(domain)} />;
    const subgroup = route.match(/^\/explore\/domain\/([^/]+)\/subgroup\/([^/]+)$/);
    if (subgroup) return <SubgroupDetailScreen />;
    const role = route.match(/^\/explore\/role\/([^/]+)$/)?.[1];
    if (role) return <RoleDetailScreen roleId={decodeURIComponent(role)} />;
    const opportunity = path.match(/^\/opportunities\/opportunity\/([^/]+)/)?.[1];
    if (opportunity) return <OpportunityDetailScreen opportunityId={decodeURIComponent(opportunity)} />;
    const organisation = path.match(/^\/opportunities\/organisation\/([^/]+)/)?.[1];
    if (organisation) return <OrganisationProfileScreen organisationId={decodeURIComponent(organisation)} />;
    if (path === "/opportunities/scholarships") return <ScholarshipsScreen />;
    if (path === "/opportunities/windows") return <ApplicationWindowsScreen />;
    if (path === "/opportunities") return <OpportunitiesScreen />;
    if (path === "/portfolio/hub") return <PortfolioHubScreen />;
    if (path === "/portfolio") return <PortfolioScreen />;
    if (path === "/profile/diary") return <DiaryScreen />;
    if (path === "/profile/github") return <GitHubScreen />;
    if (path === "/feed") return <FeedScreen />;
    if (path === "/guild") return <GuildScreen />;
    if (path === "/leaderboard") return <LeaderboardScreen />;
    if (path === "/fields") return <FieldsScreen />;
    if (path === "/skills/quant-map") return <QuantMapScreen />;
    if (path === "/skills/interview") return <DisabledLearningScreen area="Interview mode" />;
    if (path === "/skills/lesson") return <DisabledLearningScreen area="Lessons" />;
    if (path === "/skills") return <SkillsScreen />;
    if (path === "/streaks") return <StreaksRoute />;
    if (path === "/referral") return <ReferralScreen />;
    if (path === "/settings/my-school") return <MySchoolScreen />;
    if (path === "/world") return <WorldScreen />;
    if (path === "/track-room") return <TrackRoomScreen />;
    if (path === "/map/island") return <IslandMapScreen />;
    if (path === "/map/lesson") return <LessonScreen />;
    if (path === "/map") return <WorldScreen />;
    if (path === "/ecosystem-track") return <EcosystemTrackScreen />;
    if (path === "/starknet-track") return <StarknetTrackScreen />;
    if (path === "/cairo-builder-track") return <CairoBuilderTrackScreen />;
    if (path === "/myworld") return <MyWorldScreen />;
    if (path === "/myworld/game-profile") return <DisabledLearningScreen area="Learning progress and game profile" />;
    if (path === "/profile") return <ProfileScreen />;
    if (path === "/settings") return <SettingsScreen />;
    if (path === "/admin" || path === "/admin/dashboard") return <Suspense fallback={<RouteLoading />}><AdminDashboardScreen /></Suspense>;
    if (path === "/admin/guidance") return <Suspense fallback={<RouteLoading />}><AdminGuidanceScreen /></Suspense>;
    if (path === "/admin/guidance-start") return <Suspense fallback={<RouteLoading />}><AdminGuidanceStartScreen /></Suspense>;
    if (path === "/admin/students") return <Suspense fallback={<RouteLoading />}><AdminStudentsScreen /></Suspense>;
    if (/^\/admin\/students\/[^/]+\/guidance$/.test(path)) return <Suspense fallback={<RouteLoading />}><AdminStudentGuidanceRoute /></Suspense>;
    if (path === "/admin/verify") return <Suspense fallback={<RouteLoading />}><AdminVerifyScreen /></Suspense>;
    if (path === "/admin/class-subjects") return <Suspense fallback={<RouteLoading />}><AdminClassSubjectsScreen /></Suspense>;
    if (path === "/admin/skills-gap") return <Suspense fallback={<RouteLoading />}><AdminSkillsGapScreen /></Suspense>;
    if (path === "/admin/analytics") return <Suspense fallback={<RouteLoading />}><AdminLearningInterestScreen /></Suspense>;
    if (path === "/admin/market-intelligence") return <Suspense fallback={<RouteLoading />}><AdminMarketScreen /></Suspense>;
    if (path === "/admin/peers") return <Suspense fallback={<RouteLoading />}><AdminPeersScreen /></Suspense>;
    if (path === "/admin/domain-reach") return <Suspense fallback={<RouteLoading />}><AdminDomainReachScreen /></Suspense>;
    if (path === "/admin/expert-dossier") return <Suspense fallback={<RouteLoading />}><AdminExpertDossierScreen /></Suspense>;
    if (path === "/admin/feedback") return <Suspense fallback={<RouteLoading />}><AdminFeedbackScreen /></Suspense>;
    if (path === "/admin/affiliation") return <Suspense fallback={<RouteLoading />}><AdminAffiliationScreen /></Suspense>;
    if (path === "/admin/session") return <Suspense fallback={<RouteLoading />}><AdminSessionScreen /></Suspense>;
    if (path === "/admin/workspace-profile") return <Suspense fallback={<RouteLoading />}><AdminProfileScreen /></Suspense>;
    return <NotFound path={path} />;
  }

  const [globalQuery, setGlobalQuery] = useState(query.get("q") ?? "");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIntent, setSearchIntent] = useState<SearchIntent | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchPayload, setSearchPayload] = useState<CareerSearchResult | null>(null);
  const searchGeneration = useRef(0);
  const searchShellRef = useRef<HTMLDivElement | null>(null);
  const searchUserType = user.account_type === "student" ? "student" : undefined;

  useEffect(() => {
    setGlobalQuery(new URLSearchParams(window.location.search).get("q") ?? "");
  }, [path]);

  useEffect(() => {
    const openGlobalSearch = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (typeof detail === "string") setGlobalQuery(detail);
      setSearchOpen(true);
    };
    window.addEventListener("sifter:open-global-search", openGlobalSearch);
    return () => window.removeEventListener("sifter:open-global-search", openGlobalSearch);
  }, []);

  useEffect(() => {
    const term = globalQuery.trim();
    if (!searchOpen || term.length < 2) {
      setSearchPayload(null);
      setSearchLoading(false);
      return;
    }
    const generation = ++searchGeneration.current;
    setSearchLoading(true);
    const timer = window.setTimeout(() => {
      void careerData.searchCareer(term, searchIntent ?? undefined, searchUserType, null)
        .then((result) => {
          if (generation !== searchGeneration.current) return;
          setSearchPayload(result.status === "real" ? result.data ?? null : null);
        })
        .catch(() => {
          if (generation === searchGeneration.current) setSearchPayload(null);
        })
        .finally(() => {
          if (generation === searchGeneration.current) setSearchLoading(false);
        });
    }, 240);
    return () => window.clearTimeout(timer);
  }, [globalQuery, searchIntent, searchOpen, searchUserType]);

  useEffect(() => {
    if (!searchOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !searchShellRef.current?.contains(target)) setSearchOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [searchOpen]);

  const submitGlobalSearch = (event: FormEvent) => {
    event.preventDefault();
    const value = globalQuery.trim();
    setSearchOpen(false);
    go(value ? `/explore?q=${encodeURIComponent(value)}` : "/explore");
  };

  const openSearchResult = (row: GlobalSearchRow) => {
    setSearchOpen(false);
    if (row.kind === "programme") {
      go(`/explore/admission?mode=programme&q=${encodeURIComponent(row.title)}`);
    } else if (row.kind === "university") {
      go(`/explore/admission?mode=school&school_id=${encodeURIComponent(row.id)}`);
    } else if (row.kind === "domain") {
      go(`/explore/domain/${encodeURIComponent(row.id)}`);
    } else if (row.kind === "subgroup" && row.domainId) {
      go(`/explore/domain/${encodeURIComponent(row.domainId)}/subgroup/${encodeURIComponent(row.id)}`);
    } else if (row.kind === "role") {
      go(`/explore/role/${encodeURIComponent(row.id)}`);
    } else if (row.kind === "opportunity") {
      go(`/opportunities/opportunity/${encodeURIComponent(row.id)}`);
    } else if (row.domainId) {
      go(`/explore/domain/${encodeURIComponent(row.domainId)}`);
    }
  };

  // The learning-plan tray is a viewport dock, portaled to document.body.
  // It has to sit outside this page shell. The Vite page scrolls the window,
  // so a tray left inside the route content stays at the bottom of the page.
  const shell = isAdminExplore ? (
      <AdminShell title={ADMIN_NAV_LABELS.knowledgeLibrary}>
        <ExploreBaseProvider base={ADMIN_EXPLORE_BASE}>
          <div className="admin-web-content">
            <Suspense fallback={<RouteLoading />}><AdminOrganizationGate>{content()}</AdminOrganizationGate></Suspense>
          </div>
        </ExploreBaseProvider>
      </AdminShell>
    ) : isAdminRoute ? (
    // Every native admin screen owns an AdminShell. Do not wrap it in the
    // student platform shell on Vite: that produced two competing navigation
    // systems and made browser admin pages look like student pages.
    <Suspense fallback={<RouteLoading />}><AdminOrganizationGate>{content()}</AdminOrganizationGate></Suspense>
  ) : <main className={`platform-shell${focusedGuidance ? " is-guidance-workspace" : ""}${isOnboardingWorkspace ? " is-onboarding-workspace" : ""}`}>
    {!focusedGuidance ? <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); const target = document.getElementById("main-content"); target?.focus(); target?.scrollIntoView?.(); }}>Skip to content</a> : null}
    {isOnboardingWorkspace ? <header className="onboarding-bar" data-focus-scope="onboarding">
      <span className="onboarding-bar-brand"><LevelUpWebWordmark variant="light" width={124} height={34} /></span>
      <div className="onboarding-bar-account">
        <Avatar user={user} size={28} />
        <span className="onboarding-bar-name">{getDisplayName(user) || user.email || "Account"}</span>
        {/* An explicit Sign out is a full sign-out, as in the sidebar: it clears this device's setup draft (school, grades, access code). Only the leave dialog's "Continue later" keeps it. */}
        <button className="text-button" onClick={() => { void signOut().then(() => go("/", true)); }}>Sign out</button>
      </div>
    </header> : !focusedGuidance ? <aside className="platform-sidebar">
      <a className="brand" href="/home" onClick={(event) => { event.preventDefault(); go("/home"); }} aria-label="LevelUp home">
        <LevelUpWebWordmark variant="light" width={188} height={50} />
      </a>
      <nav className="platform-nav" aria-label="Main navigation">
        {PLATFORM_NAV.filter((item) => item.id !== "opportunities" || showOpportunities).map((item) => {
          const active = activeNav === item.id;
          return <a key={item.id} href={item.href} className={active ? "is-active" : undefined} aria-current={active ? "page" : undefined} onClick={(e) => { e.preventDefault(); go(item.href); }}>{item.label}</a>;
        })}
      </nav>
      <div className="platform-sidebar-account"><a className="platform-sidebar-identity" href="/profile" aria-label="Open your profile and settings" aria-current={activeNav === "profile" ? "page" : undefined} onClick={(event) => { event.preventDefault(); go("/profile"); }}><Avatar user={user} size={28} /><span>{getDisplayName(user) || user.email || "Account"}</span></a><button className="text-button" onClick={() => { void signOut().then(() => go("/", true)); }}>Sign out</button></div>
    </aside> : null}
    <section className="platform-main">
      {isOnboardingWorkspace ? null : <header className="platform-toolbar">
        {showPlatformBack ? <button className="platform-back" onClick={() => {
          // Focused guidance is a task workspace entered from Home. If an
          // older saved link has no explicit entry path, its safe destination
          // is still Home—not the transient admission picker or Explore hub.
          if (focusedGuidance) go(guidanceEntry?.startsWith("/") ? guidanceEntry : "/home", true);
          else platformBack(path);
        }} aria-label="Go back">← {focusedGuidance ? "Exit guidance" : "Back"}</button> : null}
        {focusedGuidance ? <div className="platform-guidance-title"><span className="platform-guidance-brand platform-guidance-brand-full"><LevelUpWebWordmark variant="light" width={126} height={34} /></span><span className="platform-guidance-brand platform-guidance-brand-compact"><LevelUpWebWordmark variant="light" width={34} height={34} compact /></span><span>Focused guidance workspace</span><strong>Follow your selected path</strong></div> : <div className="global-search-shell" ref={searchShellRef}>
        <form className="global-search" onSubmit={submitGlobalSearch} role="search">
          <span aria-hidden="true" style={{ display: "inline-flex" }}><Search size={16} strokeWidth={2} /></span>
          <input value={globalQuery} onFocus={() => setSearchOpen(true)} onChange={(event) => { setGlobalQuery(event.target.value); setSearchOpen(true); }} placeholder="Search programmes, universities, fields, jobs or skills" aria-label="Search Sifter" />
          <button type="submit">Search</button>
        </form>
        {searchOpen ? <GlobalSearchDropdown query={globalQuery} intent={searchIntent} onIntentChange={setSearchIntent} loading={searchLoading} result={searchPayload} onSelect={openSearchResult} onClose={() => setSearchOpen(false)} /> : null}
        </div>}
      </header>}
      <div className="platform-content" id="main-content" tabIndex={-1}><SignupLinkNotice userId={user.id} onOpenMySchool={() => go("/settings/my-school")} /><Suspense fallback={<RouteLoading />}>{content()}</Suspense></div>
    </section>
  </main>;
  return <PersistentLearningPlanDockProvider>{shell}</PersistentLearningPlanDockProvider>;
}

function RouteLoading() { return <div className="web-panel"><p className="muted">Loading Sifter LevelUp…</p></div>; }
function LegacyAdmissionRedirect({ jambName, admin }: { jambName: string; admin?: boolean }) {
  useEffect(() => {
    const next = new URLSearchParams(window.location.search);
    next.set("mode", "programme");
    next.set("q", jambName);
    if (admin) next.set("admin", "1");
    go(`/explore/admission?${next.toString()}`, true);
  }, [admin, jambName]);
  return <RouteLoading />;
}
function NotFound({ path }: { path: string }) { return <section className="web-panel"><p className="eyebrow">Web route</p><h1>This route is not available yet.</h1><p className="muted">{path}</p><button className="primary" onClick={() => go("/home")}>Return home</button></section>; }
