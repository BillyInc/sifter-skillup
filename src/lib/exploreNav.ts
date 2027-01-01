/**
 * exploreNav — typed navigation helpers for the Explore stack.
 *
 * Centralises the route strings so screens don't hand-build hrefs. Each helper
 * takes the expo-router `router` (from useRouter()).
 *
 * BASE-AWARE. The same Explore screens are mounted twice: under
 * `/(tabs)/explore` for students and under `/(admin)/workspace-explore` for verified
 * admins (§5.4: "do not build new screens. Reuse the existing student-facing
 * Explore detail screens inside the admin shell"). These helpers used to
 * hardcode the `(tabs)` prefix, so every card and every search result on the
 * ADMIN Explore page pushed the student stack — the admin sidebar vanished
 * mid-task and the only way back was the browser's back button.
 *
 * Screens should call {@link useExploreNav}, which resolves the base from
 * context. The bare {@link exploreNav} export stays bound to `(tabs)` for
 * non-React callers and for anything outside an ExploreBaseProvider.
 */
import React from "react";
import type { Router } from "expo-router";
import { guidedRouter } from "./guidedSession";
import { guidanceContextQuery, logGuidanceRoute, withGuidanceContext, type GuidanceRouteContext } from "./guidanceRouteContext";

type Nav = Pick<Router, "push" | "replace" | "back">;

export const TABS_EXPLORE_BASE = "/(tabs)/explore";
/**
 * NOT `/(admin)/explore`. Expo-router group names are invisible in the URL, so
 * `(tabs)/explore/domains` and `(admin)/explore/domains` both serialise to
 * `/explore/domains` — the same 15 paths declared twice. On a cold load of that
 * URL the router picked the admin file, so a signed-out guest opening a shared
 * link landed inside the "School guidance workspace" shell (the admin group has
 * no auth guard). A distinct segment is what actually removes the ambiguity;
 * guarding the group would only have changed which wrong thing happened.
 */
export const ADMIN_EXPLORE_BASE = "/(admin)/workspace-explore";
/** URL segment for ADMIN_EXPLORE_BASE — what `useSegments()` reports. */
export const ADMIN_EXPLORE_SEGMENT = "workspace-explore";

export type ExploreNav = ReturnType<typeof makeExploreNav>;

export function makeExploreNav(base: string) {
  return {
    base,
    explore(router: Nav) {
      router.push(base as never);
    },
    programme(router: Nav, programmeId: string, context?: GuidanceRouteContext) {
      const query = guidanceContextQuery(context);
      logGuidanceRoute(`${base}/programme`, context, "programme_preview");
      const href = `${base}/programme/${encodeURIComponent(programmeId)}${query ? `?${query}` : ""}` as never;
      // Most focused transitions replace the originating search surface. An
      // intentional multi-step guidance route may opt into browser history so
      // Preview -> University selection -> University overview remains a
      // reversible sequence.
      if (context?.replaceHistory || (context?.focused && !context?.preserveHistory)) router.replace(href);
      else router.push(href);
    },
    guided(router: Nav, context?: GuidanceRouteContext) {
      if (context?.programmeId || context?.jambProgrammeId) {
        return this.domainGuidance(router, context);
      }
      router.push(withGuidanceContext(`${base}/pathways?guided=1`, { ...context, focused: true }) as never);
    },
    /** Programme-to-domain guidance. Keep this route separate from the
     * pathways hub so the URL and shell match the user's current task. */
    domainGuidance(router: Nav, context?: GuidanceRouteContext) {
      const query = guidanceContextQuery(context, { includeProgrammeId: true });
      logGuidanceRoute(`${base}/domain-guidance`, context, "domains");
      router.push(`${base}/domain-guidance${query ? `?${query}` : ""}` as never);
    },
    /** Student Skills Matcher. Lives under Explore, outside the gated legacy
     * `/skills` learning prefix, so it stays reachable for students. */
    skillsMatcher(router: Nav) {
      router.push(`${base}/skills-matcher` as never);
    },
    compare(router: Nav, programmeIds: string[] = []) {
      const ids = programmeIds.slice(0, 4).map(encodeURIComponent).join(",");
      router.push(`${base}/compare${ids ? `?ids=${ids}` : ""}` as never);
    },
    role(router: Nav, roleId: string, contextOrStudentId?: GuidanceRouteContext | string, focused?: boolean) {
      const context: GuidanceRouteContext = typeof contextOrStudentId === "string"
        ? { guidanceStudentId: contextOrStudentId, focused }
        : { ...(contextOrStudentId ?? {}), focused: contextOrStudentId?.focused ?? focused };
      // D078 has no direct domain-to-role routes in the current route contract.
      // A generic search, saved-item, or legacy card must not open a D078 role
      // without the learner first selecting an area in the method-aware path.
      if (roleId.trim().toLocaleLowerCase().startsWith("d078|") && !context.areaId) {
        const query = guidanceContextQuery(context, { includeProgrammeId: true });
        logGuidanceRoute(`${base}/domain`, context, "domains");
        router.replace(`${base}/domain/D078${query ? `?${query}` : ""}` as never);
        return;
      }
      const query = guidanceContextQuery(context, { includeProgrammeId: true });
      router.push(`${base}/role/${roleId}${query ? `?${query}` : ""}` as never);
    },
    /** The field list. `field` is a catalogue cluster name and opens the list on that field. */
    domains(router: Nav, field?: string) {
      router.push(`${base}/domains${field ? `?field=${encodeURIComponent(field)}` : ""}` as never);
    },
    domain(
      router: Nav,
      domainId: string,
      contextOrStudentId?: GuidanceRouteContext | string,
      focusedOrMatchType?: boolean | string,
      legacyMatchType?: string,
    ) {
      const context: GuidanceRouteContext = typeof contextOrStudentId === "string"
        ? { guidanceStudentId: contextOrStudentId, focused: typeof focusedOrMatchType === "boolean" ? focusedOrMatchType : undefined }
        : { ...(contextOrStudentId ?? {}), focused: contextOrStudentId?.focused ?? (typeof focusedOrMatchType === "boolean" ? focusedOrMatchType : undefined) };
      const matchType = typeof focusedOrMatchType === "string" ? focusedOrMatchType : legacyMatchType;
      const query = [
        guidanceContextQuery(context, { includeProgrammeId: true }),
        matchType ? `match_type=${encodeURIComponent(matchType)}` : "",
      ].filter(Boolean).join("&");
      router.push(`${base}/domain/${domainId}${query ? `?${query}` : ""}` as never);
    },
    subgroup(router: Nav, domainId: string, subgroupId: string, contextOrStudentId?: GuidanceRouteContext | string, focused?: boolean) {
      const context: GuidanceRouteContext = typeof contextOrStudentId === "string"
        ? { guidanceStudentId: contextOrStudentId, focused }
        : { ...(contextOrStudentId ?? {}), focused: contextOrStudentId?.focused ?? focused };
      const query = guidanceContextQuery(context, { includeProgrammeId: true });
      router.push(`${base}/domain/${encodeURIComponent(domainId)}/subgroup/${encodeURIComponent(subgroupId)}${query ? `?${query}` : ""}` as never);
    },
    subgroupDirect(router: Nav, subgroupId: string, context?: GuidanceRouteContext) {
      const query = guidanceContextQuery(context, { includeProgrammeId: true });
      router.push(`${base}/subgroup/${encodeURIComponent(subgroupId)}${query ? `?${query}` : ""}` as never);
    },

    // ─── Phase 7: elite pathways & special flows ────────────────
    elitePathways(router: Nav) {
      router.push(`${base}/elite` as never);
    },
    elitePathway(router: Nav, pathwayId: string) {
      router.push(`${base}/elite/${pathwayId}` as never);
    },
    /** The special-flows hub (PhD, career-change, upgrades, credentials). */
    pathways(router: Nav) {
      router.push(`${base}/pathways` as never);
    },
    phd(router: Nav) {
      router.push(`${base}/pathways/phd` as never);
    },
    careerChange(router: Nav) {
      router.push(`${base}/pathways/career-change` as never);
    },
    qualificationUpgrades(router: Nav) {
      router.push(`${base}/pathways/upgrades` as never);
    },
    charterships(router: Nav) {
      router.push(`${base}/pathways/credentials` as never);
    },
    entrepreneurship(router: Nav, context?: GuidanceRouteContext & { programmeName?: string; domainId?: string }) {
      const query = [
        guidanceContextQuery(context, { includeProgrammeId: true }),
        context?.programmeName ? `programme_name=${encodeURIComponent(context.programmeName)}` : "",
        context?.domainId ? `domain_id=${encodeURIComponent(context.domainId)}` : "",
      ].filter(Boolean).join("&");
      router.push(`${base}/pathways/entrepreneurship${query ? `?${query}` : ""}` as never);
    },

    // ─── Phase 8: admission intelligence ─────────────────────────
    /**
     * Admission entry points are deliberately typed.  A programme-name door
     * must not reopen the mixed programme/university/subjects hub, and a
     * subject door must carry the learner context that owns its subject rules.
     */
    admissionHub(
      router: Nav,
      mode?: "programme" | "subjects" | "school",
      adminType?: string | null,
      options?: {
        entry?: "programme_and_university" | "programme_search" | "subject_match";
        userType?: string | null;
        className?: string | null;
        stream?: string | null;
        examType?: "utme" | "olevel" | "combined";
        journey?: string | null;
        /** Open on the answer from the saved subjects instead of on the subject choice. */
        results?: boolean;
      },
    ) {
      const query = [
          mode ? `mode=${mode}` : "",
          options?.entry ? `entry=${options.entry}` : "",
          options?.userType ? `user_type=${encodeURIComponent(options.userType)}` : "",
          options?.className ? `class_name=${encodeURIComponent(options.className)}` : "",
          options?.stream ? `stream=${encodeURIComponent(options.stream)}` : "",
          options?.examType ? `exam_type=${options.examType}` : "",
          options?.results ? "results=1" : "",
          options?.journey ? `journey=${encodeURIComponent(options.journey)}` : "",
          base === ADMIN_EXPLORE_BASE ? "admin=1" : "",
          base === ADMIN_EXPLORE_BASE && adminType ? `admin_type=${encodeURIComponent(adminType)}` : "",
        ].filter(Boolean).join("&");
      router.push(`${base}/admission${query ? `?${query}` : ""}` as never);
    },
    /** Full admission-insight screen for a JAMB name or programme. */
    admission(router: Nav, jambNameOrProgrammeId: string) {
      router.push(
        `${base}/admission/${encodeURIComponent(jambNameOrProgrammeId)}` as never,
      );
    },
  };
}

/** Default binding: the student tab stack. */
export const exploreNav = makeExploreNav(TABS_EXPLORE_BASE);

/** While staff guide someone, every link of the staff Explore pages stays in that session. */
function inSession(nav: ExploreNav): ExploreNav {
  return Object.fromEntries(Object.entries(nav).map(([name, go]) => [
    name,
    typeof go === "function"
      ? (router: Nav, ...rest: unknown[]) => (go as (...args: unknown[]) => void).call(nav, guidedRouter(router), ...rest)
      : go,
  ])) as unknown as ExploreNav;
}

const adminExploreNav = inSession(makeExploreNav(ADMIN_EXPLORE_BASE));

const ExploreBaseContext = React.createContext<string>(TABS_EXPLORE_BASE);

/**
 * Mounted by `app/(admin)/workspace-explore/_layout.tsx` so every Explore screen beneath
 * it navigates within the admin stack. Absent it, the default is `(tabs)`.
 */
export function ExploreBaseProvider({
  base,
  children,
}: {
  base: string;
  children: React.ReactNode;
}) {
  return React.createElement(
    ExploreBaseContext.Provider,
    { value: base },
    children,
  );
}

/** The Explore navigator bound to whichever stack this screen is mounted in. */
export function useExploreNav(): ExploreNav {
  const base = React.useContext(ExploreBaseContext);
  return base === ADMIN_EXPLORE_BASE ? adminExploreNav : exploreNav;
}
