/**
 * Context carried by every guided programme/career transition.
 *
 * Keeping this shape in one place prevents a route from silently dropping the
 * exact JAMB identity, selected university, journey, or admin target student.
 * It is deliberately URL-safe and contains no private student profile data.
 */
export type GuidanceResumeStage =
  | "setup"
  | "programme_preview"
  | "university_offerings"
  | "university_context"
  | "domains"
  | "subgroups"
  | "roles"
  | "review";

export type GuidanceTarget =
  | "self"
  | "anonymous"
  | "provider_session"
  | "authorised_student";

export type GuidanceOrigin = "programme" | "guidance" | "university_list" | "my_world";

export type GuidanceRouteContext = {
  userType?: string;
  className?: string;
  stream?: string;
  programmeId?: string;
  /** Current broad field in the route being continued from. */
  domainId?: string;
  /** Current selected D078 area when a role is opened from that area route. */
  areaId?: string;
  /** Current role route when a learner adds role-owned learning. */
  roleId?: string;
  jambProgrammeId?: string;
  schoolId?: string;
  journeyMode?: string;
  guidanceTarget?: GuidanceTarget | string;
  guidanceStudentId?: string;
  resumeStage?: GuidanceResumeStage | string;
  /** Route to return to when a focused guidance session is exited. */
  entryPath?: string;
  /** The page that opened this one, set only by that page as it navigates.
   * Never copy it onward: it is true for a single step. */
  openedFrom?: GuidanceOrigin;
  /** Replace a transient picker route when opening the next focused detail. */
  replaceHistory?: boolean;
  /** Keep a focused guidance step in browser history for an intentional Back path. */
  preserveHistory?: boolean;
  focused?: boolean;
  /** Open the learning tray when returning from an item-level selection. */
  openTray?: boolean;
  viewOnly?: boolean;
  /** Subject choices that produced a programme discovery result. */
  subjectMatchOlevel?: string[];
  subjectMatchUtme?: string[];
  /** University offerings retained from that exact match result. */
  subjectMatchSchoolIds?: string[];
  subjectMatchBasis?: string;
  subjectMatchScopeApplied?: boolean;
};

/** Keep a programme's university list within the offering set established by a subject match. */
export function filterUniversityOfferingsBySubjectMatch<T extends { schoolId: string }>(
  offerings: T[],
  scopeApplied: boolean | undefined,
  matchingSchoolIds: string[] | undefined,
): T[] {
  if (!scopeApplied) return offerings;
  const matching = new Set(matchingSchoolIds ?? []);
  return offerings.filter((offering) => matching.has(offering.schoolId));
}

/**
 * Checks the identity-bearing parts of a route before a restored/deep-linked
 * route is allowed to reuse a checkpoint. Empty expected values mean that the
 * caller has no constraint for that field; a present value must match exactly.
 */
export function isGuidanceContextCompatible(
  actual: GuidanceRouteContext,
  expected: Partial<GuidanceRouteContext>,
): boolean {
  const fields: Array<keyof GuidanceRouteContext> = [
    "userType",
    "className",
    "stream",
    "programmeId",
    "domainId",
    "areaId",
    "roleId",
    "jambProgrammeId",
    "schoolId",
    "journeyMode",
    "guidanceTarget",
    "guidanceStudentId",
  ];
  return fields.every((field) => {
    const expectedValue = expected[field];
    if (expectedValue === undefined || expectedValue === "") return true;
    return actual[field] === expectedValue;
  });
}

export type GuidanceRouteTelemetry = {
  route: string;
  stage?: GuidanceResumeStage | string;
  userType?: string;
  journeyMode?: string;
  guidanceTarget?: GuidanceTarget | string;
  focused: boolean;
  viewOnly: boolean;
  hasProgramme: boolean;
  hasJambProgramme: boolean;
  hasUniversity: boolean;
  hasTargetStudent: boolean;
};

/**
 * Reduce route context to non-personal diagnostics. Student IDs and programme
 * or university IDs are intentionally omitted from telemetry.
 */
export function guidanceRouteTelemetry(
  route: string,
  context: GuidanceRouteContext = {},
  stage?: GuidanceResumeStage | string,
): GuidanceRouteTelemetry {
  return {
    route,
    stage: stage ?? context.resumeStage,
    userType: context.userType,
    journeyMode: context.journeyMode,
    guidanceTarget: context.guidanceTarget,
    focused: Boolean(context.focused),
    viewOnly: Boolean(context.viewOnly),
    hasProgramme: Boolean(context.programmeId),
    hasJambProgramme: Boolean(context.jambProgrammeId),
    hasUniversity: Boolean(context.schoolId),
    hasTargetStudent: Boolean(context.guidanceStudentId),
  };
}

/** Development-only route diagnostics; never logs IDs or student data. */
export function logGuidanceRoute(
  route: string,
  context: GuidanceRouteContext = {},
  stage?: GuidanceResumeStage | string,
): void {
  const runtime = globalThis as typeof globalThis & { __DEV__?: boolean };
  if (runtime.__DEV__ !== true || typeof console === "undefined") return;
  console.debug("[guidance-route]", guidanceRouteTelemetry(route, context, stage));
}

export function guidanceContextQuery(
  context: GuidanceRouteContext = {},
  options: { includeProgrammeId?: boolean } = {},
): string {
  const pairs: string[] = [];
  const add = (key: string, value?: string) => {
    if (value?.trim()) pairs.push(`${key}=${encodeURIComponent(value.trim())}`);
  };

  if (options.includeProgrammeId) add("programme_id", context.programmeId);
  add("domain_id", context.domainId);
  add("area_id", context.areaId);
  add("role_id", context.roleId);
  add("jamb_programme_id", context.jambProgrammeId);
  add("school_id", context.schoolId);
  add("user_type", context.userType);
  add("class_name", context.className);
  add("stream", context.stream);
  add("journey_mode", context.journeyMode);
  add("guidance_target", context.guidanceTarget);
  add("guidance_student_id", context.guidanceStudentId);
  add("resume", context.resumeStage);
  add("guidance_entry", context.entryPath);
  add("opened_from", context.openedFrom);
  if (context.subjectMatchOlevel?.length) add("olevel_subjects", context.subjectMatchOlevel.join(","));
  if (context.subjectMatchUtme?.length) add("subjects", context.subjectMatchUtme.join(","));
  if (context.subjectMatchSchoolIds?.length) add("university_match_ids", context.subjectMatchSchoolIds.join(","));
  if (context.subjectMatchScopeApplied) pairs.push("university_match_filter=1");
  add("subject_match_basis", context.subjectMatchBasis);
  if (context.focused) pairs.push("focus=guidance");
  if (context.openTray) pairs.push("open_tray=1");
  if (context.viewOnly) pairs.push("view_only=1");
  return pairs.join("&");
}

/**
 * True for an address (or its `?query`) that opens the admin's focused guidance
 * workspace, which hides the menu. It is never the page an admin is sent back to.
 */
export function isFocusedGuidanceHref(href: string): boolean {
  return /[?&](?:focus=guidance|guided=1|journey(?:_mode)?=guided_subject_discovery)(?:&|$)/.test(href);
}

export function withGuidanceContext(path: string, context?: GuidanceRouteContext): string {
  const query = guidanceContextQuery(context);
  if (!query) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${query}`;
}
