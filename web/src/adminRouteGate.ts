import { useEffect, useState } from "react";
import { adminRouteDecision, isAdminAccount, needsLegacyTypeSelection, useEffectiveAccountType } from "../../src/lib/accountType";
import { adminHomeForProfile } from "../../src/lib/adminAudience";
import { isRetiredPath, RETIRED_PAGE_HREF } from "../../src/lib/learningGate";
import { getEducatorProfile } from "../../src/lib/educatorProfile";
import type { EducatorProfile } from "../../src/types/institution";
import type { WebUser } from "./webAuth";

/**
 * Web route gate. It closes the retired learning pages, applies the same rules
 * as the native admin layout (adminRouteDecision) and sends admin accounts from
 * the student landing (/home) to their admin home. It is a UI gate only, NOT a security boundary:
 * the server enforces access on every admin endpoint. Nothing is rendered or
 * fetched for the guarded route until the decision resolves.
 */
export type WebRouteGate =
  | { status: "loading" }
  | { status: "allow" }
  | { status: "redirect"; href: string };

export function isAdminWebPath(path: string): boolean {
  return path === "/admin" || path.startsWith("/admin/");
}

/** Native route syntax ("/(tabs)/home", "/(auth)/onboarding?x=1") to a web path. */
export function webHrefFor(href: string): string {
  const [pathPart, ...rest] = href.split("?");
  const query = rest.length ? `?${rest.join("?")}` : "";
  const path = pathPart
    .replace(/^\/\(tabs\)(\/.*)?$/, (_m, tail) => tail || "/home")
    .replace(/^\/\(admin\)(\/.*)?$/, (_m, tail) => `/admin${tail || ""}`)
    .replace(/^\/\(auth\)\/sign-in$/, "/login")
    .replace(/^\/\(auth\)(\/.*)$/, (_m, tail) => tail);
  return `${path}${query}`;
}

/**
 * A `return_to` is honoured only for an in-app admin route. Anything else
 * (other origins, protocol-relative or backslash tricks, student routes) is
 * ignored. Whether the account may actually open it is decided by the gate.
 */
const MAX_RETURN_TO = 512;

export function adminReturnTo(search: string): string | null {
  const raw = new URLSearchParams(search).get("return_to");
  if (!raw || raw.length > MAX_RETURN_TO || !raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\")) return null;
  const target = webHrefFor(raw);
  const pathOnly = target.split(/[?#]/)[0];
  return isAdminWebPath(pathOnly) ? target : null;
}

export function useWebRouteGate(user: WebUser, path: string): WebRouteGate {
  const { accountType, hydrated } = useEffectiveAccountType(user.account_type, user.id);
  const adminPath = isAdminWebPath(path);
  const landing = path === "/home";
  const landsOnAdminHome = landing && hydrated && isAdminAccount(accountType)
    && user.auth_provider !== "guest" && !needsLegacyTypeSelection(user) && user.onboarding_completed === true;
  const [profile, setProfile] = useState<EducatorProfile | null | undefined>(undefined);

  useEffect(() => {
    if (!landsOnAdminHome) return;
    let active = true;
    getEducatorProfile(user.id).then(
      (next) => { if (active) setProfile(next); },
      () => { if (active) setProfile(null); },
    );
    return () => { active = false; };
  }, [landsOnAdminHome, user.id]);

  // Same rule as the native RouteIntegrityGuard: the learning game and learner
  // referral pages are closed while the learning flag is off, for every account.
  // Signed-out visitors never get here; WebRouterApp sends them to sign-in.
  if (isRetiredPath(path)) return { status: "redirect", href: webHrefFor(RETIRED_PAGE_HREF) };
  if (!adminPath && !landing) return { status: "allow" };
  if (!hydrated) return { status: "loading" };
  if (adminPath) {
    const decision = adminRouteDecision({ user, loading: false, hydrated, accountType });
    if (decision.kind === "redirect") return { status: "redirect", href: webHrefFor(decision.href) };
    return decision.kind === "allow" ? { status: "allow" } : { status: "loading" };
  }
  if (!landsOnAdminHome) return { status: "allow" };
  if (profile === undefined) return { status: "loading" };
  return { status: "redirect", href: webHrefFor(adminHomeForProfile(profile)) };
}
