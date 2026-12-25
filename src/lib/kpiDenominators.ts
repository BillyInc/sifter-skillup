/**
 * Denominator display and metric definitions for admin KPIs.
 *
 * One place decides how "X of Y" is written, so a zero or missing denominator
 * can never turn into NaN, Infinity or "percent of zero", and one place holds
 * the plain-language definitions shown in the on-screen popovers and repeated
 * in the CSV export.
 *
 * Nothing here computes a metric. Every number comes from the API; this only
 * words it. A definition says what is counted, over which window, and what it
 * is NOT. None implies growth, intent, a target or a benchmark.
 */

export type RatioKind =
  /** numerator <= denominator, denominator > 0: "X of Y". */
  | "ratio"
  /** Denominator is a real zero (and so is the numerator): nothing to show yet. */
  | "no_data"
  /** The numerator is not available (older server, failed read). */
  | "unavailable"
  /** The numerator is known but no total was supplied. */
  | "no_total"
  /** The numerator is larger than the total, so "X of Y" would be wrong. */
  | "exceeds";

export interface RatioDisplay {
  kind: RatioKind;
  /** Big number: the numerator, or an em dash when there is nothing to show. */
  value: string;
  /** Line under the number, e.g. "of 12 opted-in learners (25%)". */
  detail: string;
}

export interface RatioOptions {
  /** Plural noun for the denominator, e.g. "opted-in learners". */
  noun: string;
  /** Shown when the denominator is zero, e.g. "No learners have opted in yet". */
  noDataText?: string;
  /** e.g. "in the last 30 days". Placed inside the sentence for every kind that shows a number. */
  windowPhrase?: string;
}

const count = (n: unknown): number | null =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;

const fmt = (n: number) => n.toLocaleString("en-US");

/**
 * Whole-number percentage that never overstates: floor, "<1%" for a non-zero
 * share under one percent, ">99%" for under-100 shares above 99, and "100%" only
 * when the numerator equals the denominator.
 */
export function formatPercent(n: number, d: number): string {
  if (n === d) return "100%";
  // Integer arithmetic: (n / d) * 100 in floating point can land just under an
  // exact percentage (29/100 -> 28.999...), and floor would then read one low.
  const whole = Math.floor((n * 100) / d);
  if (n > 0 && whole < 1) return "<1%";
  if (n * 100 > 99 * d) return ">99%";
  return `${whole}%`;
}

export function ratioDisplay(
  numerator: unknown,
  denominator: unknown,
  { noun, noDataText = "No data yet", windowPhrase }: RatioOptions,
): RatioDisplay {
  const win = windowPhrase ? ` ${windowPhrase}` : "";
  const paren = windowPhrase ? ` (${windowPhrase})` : "";
  const n = count(numerator);
  const d = count(denominator);
  if (n === null) {
    return { kind: "unavailable", value: "—", detail: "Not available right now" };
  }
  if (d === null) {
    return { kind: "no_total", value: fmt(n), detail: `Total ${noun} not available${paren}` };
  }
  if (n > d) {
    return {
      kind: "exceeds",
      value: fmt(n),
      detail: `More than the ${fmt(d)} ${noun} counted today${paren}. See the definition.`,
    };
  }
  if (d === 0) {
    return { kind: "no_data", value: "—", detail: noDataText };
  }
  // d > 0 here, so the percentage is always finite.
  return { kind: "ratio", value: fmt(n), detail: `of ${fmt(d)} ${noun} (${formatPercent(n, d)})${win}` };
}

/** Plain count with an honest empty state (no ratio, e.g. a cohort size). */
export function countDisplay(value: unknown, noDataText = "No data yet"): RatioDisplay {
  const n = count(value);
  if (n === null) return { kind: "unavailable", value: "—", detail: "Not available right now" };
  if (n === 0) return { kind: "no_data", value: "—", detail: noDataText };
  return { kind: "ratio", value: fmt(n), detail: "" };
}

/** Screen-reader sentence for a display, e.g. "Claimed accounts: 3 of 12 accounts you added (25%)". */
export function ratioSpeech(label: string, display: RatioDisplay): string {
  return display.kind === "no_data" || display.kind === "unavailable"
    ? `${label}: ${display.detail}`
    : `${label}: ${display.value} ${display.detail}`.trim();
}

export interface MetricDefinitionText {
  /** Short heading, same as the visible label. */
  title: string;
  /** What is counted, over which window. */
  counts: string;
  /** What it is not. */
  notes: string;
}

/** Learner-interest dashboard (consent-gated aggregates, exact small cohorts). */
export const LEARNER_INTEREST_DEFINITIONS = {
  affiliated: {
    title: "Affiliated learners",
    counts:
      "Student accounts linked to this institution right now, through its school code or because the institution added them. Deleted accounts are not counted. This is today's total: it does not change with the time window or the filters.",
    notes:
      "This is not a count of active users, and it never shows who they are.",
  },
  optedIn: {
    title: "Opted in to analytics",
    counts:
      "Of the affiliated learners, those who currently allow their learning choices to be included in analytics, under the current Terms and Privacy version. It changes as soon as someone opts out or has to renew their choice.",
    notes:
      "This is not a count of learners who have chosen anything. Learners who have not opted in are never part of the results on this page.",
  },
  selectedNow: {
    title: "Learners with choices selected now",
    counts:
      "Opted-in learners who have at least one choice selected right now. It does not depend on the time window. The total it is compared with is today's count of currently affiliated, opted-in learners.",
    notes:
      "This is not completion, not a plan to enrol, and not a forecast. Selections made before a learner opted in are not recorded.",
  },
  added: {
    title: "Learners who added a choice",
    counts:
      "Opted-in learners who added at least one choice during the selected window, counted once each however many choices they added.",
    notes:
      "This is not the same as who has a choice selected now: a choice added and later removed still counts here. The total it is compared with is today's count of currently affiliated, opted-in learners, while this number comes from recorded events, so it can be higher than that total (for example if a learner has since opted out or left the institution).",
  },
  removed: {
    title: "Learners who removed a choice",
    counts:
      "Opted-in learners who removed at least one choice during the selected window, counted once each. The total it is compared with is today's count of currently affiliated, opted-in learners, while this number comes from recorded events, so it can be higher than that total (for example if a learner has since opted out or left the institution).",
    notes:
      "This is not a measure of lost interest. Removing a choice may mean the learner swapped it for another.",
  },
} as const satisfies Record<string, MetricDefinitionText>;

/** Student roster rollup shown on admin home (aggregate, no individuals). */
export const STUDENT_KPI_DEFINITIONS = {
  claimed: {
    title: "Claimed accounts",
    counts:
      "Of the student accounts you created, those the student has since claimed with their claim code.",
    notes:
      "Students who signed up themselves are not part of this count. This is not the same as unclaimed codes, which counts codes rather than accounts.",
  },
  signedIn: {
    title: "Signed in recently",
    counts:
      "Affiliated students whose most recent sign-in was within the window shown. Accounts you created that have not been claimed, and deleted accounts, are never counted. The student total it is compared with is the number of affiliations, so it can include deleted accounts.",
    notes:
      "This is not time spent or lessons completed. Only the latest sign-in is recorded, so a student who stays signed in on a device may not appear.",
  },
  unclaimedCodes: {
    title: "Unclaimed codes",
    counts:
      "Claim codes you have issued that have not been used or cancelled.",
    notes:
      "This counts codes, not student accounts.",
  },
} as const satisfies Record<string, MetricDefinitionText>;

/**
 * What the dashboards may say about small numbers. The server never hides the
 * counts, but sends no field mix below 5 linked students (_K_ANON_THRESHOLD in
 * institutions_routes.py). Do not say when a mix does appear: it counts the
 * field on `chosen_direction`, which no screen saves today.
 */
export const SMALL_NUMBERS_NOTE =
  "Small counts are not rounded or hidden. A field mix is never shown for fewer than 5 linked students.";

export const definitionText = (d: MetricDefinitionText) => `${d.counts} ${d.notes}`;

export interface StudentKpiInput {
  totalAffiliated?: number | null;
  provisionedByYou?: number | null;
  claimedCount?: number | null;
  activeInWindow?: number | null;
  activeWindowDays?: number | null;
}

export interface StudentKpis {
  claimed: RatioDisplay;
  signedIn: RatioDisplay;
  windowDays: number | null;
}

/**
 * "X of Y" for the two student-roster KPIs. Both denominators come from the same
 * payload as their numerators, so the pair is always from one moment.
 */
export function studentKpis(summary: StudentKpiInput): StudentKpis {
  const windowDays = count(summary.activeWindowDays);
  const signedIn = ratioDisplay(summary.activeInWindow, summary.totalAffiliated, {
    noun: "students",
    noDataText: "No students have joined yet",
    windowPhrase: windowDays !== null ? `in the last ${windowDays} days` : undefined,
  });
  return {
    claimed: ratioDisplay(summary.claimedCount, summary.provisionedByYou, {
      noun: "accounts you added",
      noDataText: "You have not added any accounts yet",
    }),
    signedIn,
    windowDays,
  };
}
