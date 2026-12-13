import {
  countDisplay,
  formatPercent,
  definitionText,
  LEARNER_INTEREST_DEFINITIONS,
  ratioDisplay,
  ratioSpeech,
  STUDENT_KPI_DEFINITIONS,
  studentKpis,
} from "./kpiDenominators";

const opts = { noun: "opted-in learners", noDataText: "No learners have opted in yet" };

describe("ratioDisplay", () => {
  it("writes X of Y with a rounded percentage", () => {
    expect(ratioDisplay(3, 12, opts)).toEqual({ kind: "ratio", value: "3", detail: "of 12 opted-in learners (25%)" });
    expect(ratioDisplay(0, 12, opts).detail).toBe("of 12 opted-in learners (0%)");
    expect(ratioDisplay(12, 12, opts).detail).toBe("of 12 opted-in learners (100%)");
    expect(ratioDisplay(1, 3, opts).detail).toBe("of 3 opted-in learners (33%)");
    expect(ratioDisplay(2, 3, opts).detail).toBe("of 3 opted-in learners (66%)"); // floor, not 67
  });

  it("shows exact small-cohort counts without suppression", () => {
    expect(ratioDisplay(1, 1, opts).detail).toBe("of 1 opted-in learners (100%)");
    expect(ratioDisplay(1, 2, opts).value).toBe("1");
  });

  it("never prints a percentage of zero", () => {
    const zero = ratioDisplay(0, 0, opts);
    expect(zero).toEqual({ kind: "no_data", value: "—", detail: "No learners have opted in yet" });
    expect(`${zero.value}${zero.detail}`).not.toMatch(/NaN|Infinity|%/);
  });

  it("uses a default no-data sentence", () => {
    expect(ratioDisplay(0, 0, { noun: "x" }).detail).toBe("No data yet");
  });

  it("does not claim a ratio when the numerator exceeds the total", () => {
    const over = ratioDisplay(5, 3, opts);
    expect(over.kind).toBe("exceeds");
    expect(over.value).toBe("5");
    expect(over.detail).not.toMatch(/%|of 3 opted/);
    expect(over.detail).toMatch(/More than the 3/);
    expect(ratioDisplay(2, 0, opts).kind).toBe("exceeds");
  });

  it("reports unknown instead of zero when a value is missing", () => {
    expect(ratioDisplay(null, 5, opts).kind).toBe("unavailable");
    expect(ratioDisplay(undefined, 5, opts).value).toBe("—");
    expect(ratioDisplay(4, null, opts)).toEqual({ kind: "no_total", value: "4", detail: "Total opted-in learners not available" });
    expect(ratioDisplay(4, undefined, opts).kind).toBe("no_total");
  });

  it.each([NaN, Infinity, -1, "7" as unknown as number])("treats %p as not available", (bad) => {
    expect(ratioDisplay(bad, 10, opts).kind).toBe("unavailable");
    expect(ratioDisplay(3, bad, opts).kind).toBe("no_total");
  });

  it("formats large numbers with separators", () => {
    expect(ratioDisplay(1200, 15000, { noun: "students" }).detail).toBe("of 15,000 students (8%)");
  });
});

describe("formatPercent never overstates", () => {
  it("floors, with <1% and >99% bounds and 100% only when equal", () => {
    expect(formatPercent(0, 10)).toBe("0%");
    expect(formatPercent(1, 1000)).toBe("<1%");
    expect(formatPercent(1, 101)).toBe("<1%");
    expect(formatPercent(1, 100)).toBe("1%");
    expect(formatPercent(99, 100)).toBe("99%");
    expect(formatPercent(995, 1000)).toBe(">99%");
    expect(formatPercent(999, 1000)).toBe(">99%");
    expect(formatPercent(1000, 1000)).toBe("100%");
    expect(formatPercent(2, 3)).toBe("66%");
  });
});

describe("formatPercent is exact on whole percentages", () => {
  it.each([[29, 100, "29%"], [57, 100, "57%"], [58, 100, "58%"], [29, 50, "58%"], [87, 150, "58%"]])(
    "%i of %i is %s",
    (n, d, expected) => expect(formatPercent(n, d)).toBe(expected),
  );

  it("matches floor(n*100/d) for every n < d, d <= 200, within the <1% and >99% bounds", () => {
    for (let d = 2; d <= 200; d += 1) {
      for (let n = 0; n < d; n += 1) {
        const exact = Math.floor((n * 100) / d);
        const expected = n > 0 && exact < 1 ? "<1%" : n * 100 > 99 * d ? ">99%" : `${exact}%`;
        expect(formatPercent(n, d)).toBe(expected);
      }
    }
  });
});

describe("window phrase placement", () => {
  const w = { noun: "students", windowPhrase: "in the last 30 days" };
  it("sits at the end of a ratio and inside the other sentences", () => {
    expect(ratioDisplay(5, 20, w).detail).toBe("of 20 students (25%) in the last 30 days");
    expect(ratioDisplay(30, 20, w).detail).toBe("More than the 20 students counted today (in the last 30 days). See the definition.");
    expect(ratioDisplay(4, null, w).detail).toBe("Total students not available (in the last 30 days)");
  });
  it("is absent for no data and unavailable", () => {
    expect(ratioDisplay(0, 0, w).detail).toBe("No data yet");
    expect(ratioDisplay(null, 5, w).detail).toBe("Not available right now");
  });
  it("studentKpis never appends the window after a finished sentence", () => {
    const k = studentKpis({ totalAffiliated: 3, activeInWindow: 5, activeWindowDays: 30 });
    expect(k.signedIn.detail).not.toMatch(/See the definition\. in/);
    expect(k.signedIn.detail).toBe("More than the 3 students counted today (in the last 30 days). See the definition.");
    expect(studentKpis({ activeInWindow: 2, activeWindowDays: 30 }).signedIn.detail).toBe("Total students not available (in the last 30 days)");
  });
});

describe("countDisplay and speech", () => {
  it("handles zero and missing counts", () => {
    expect(countDisplay(0, "None yet")).toEqual({ kind: "no_data", value: "—", detail: "None yet" });
    expect(countDisplay(null).kind).toBe("unavailable");
    expect(countDisplay(12)).toEqual({ kind: "ratio", value: "12", detail: "" });
  });

  it("reads naturally to a screen reader", () => {
    expect(ratioSpeech("Claimed accounts", ratioDisplay(3, 12, { noun: "accounts you added" }))).toBe(
      "Claimed accounts: 3 of 12 accounts you added (25%)",
    );
    expect(ratioSpeech("Claimed accounts", ratioDisplay(0, 0, { noun: "x", noDataText: "No accounts yet" }))).toBe(
      "Claimed accounts: No accounts yet",
    );
  });
});

describe("studentKpis", () => {
  it("pairs each numerator with its denominator and names the window", () => {
    const k = studentKpis({ totalAffiliated: 20, provisionedByYou: 8, claimedCount: 6, activeInWindow: 5, activeWindowDays: 30 });
    expect(k.claimed.detail).toBe("of 8 accounts you added (75%)");
    expect(k.signedIn.detail).toBe("of 20 students (25%) in the last 30 days");
    expect(k.windowDays).toBe(30);
  });

  it("is honest for an older server that does not send the new fields", () => {
    const k = studentKpis({ totalAffiliated: 20, provisionedByYou: 8 });
    expect(k.claimed.kind).toBe("unavailable");
    expect(k.signedIn.kind).toBe("unavailable");
    expect(k.signedIn.detail).toBe("Not available right now");
  });

  it("shows No data yet for a cohort with no accounts you added", () => {
    const k = studentKpis({ totalAffiliated: 4, provisionedByYou: 0, claimedCount: 0, activeInWindow: 2, activeWindowDays: 30 });
    expect(k.claimed).toEqual({ kind: "no_data", value: "—", detail: "You have not added any accounts yet" });
    expect(k.signedIn.detail).toBe("of 4 students (50%) in the last 30 days");
  });

  it("does not attach a window to an empty cohort", () => {
    const k = studentKpis({ totalAffiliated: 0, provisionedByYou: 0, claimedCount: 0, activeInWindow: 0, activeWindowDays: 30 });
    expect(k.signedIn.detail).toBe("No students have joined yet");
  });
});

describe("definitions", () => {
  const all = [...Object.values(LEARNER_INTEREST_DEFINITIONS), ...Object.values(STUDENT_KPI_DEFINITIONS)];

  it("every definition says what is counted and what it is not", () => {
    for (const d of all) {
      expect(d.title.length).toBeGreaterThan(3);
      expect(d.counts.length).toBeGreaterThan(40);
      expect(d.notes).toMatch(/\bnot\b/i);
    }
  });

  it("never implies growth, intent, targets or benchmarks", () => {
    const forbidden = /\b(grow|growth|trend|increase|decrease|target|benchmark|goal|on track|better|worse|improv|intend|intent to|will enrol)/i;
    for (const d of all) {
      // "a plan to enrol" and "a forecast" appear only in negated "Not ..." sentences.
      const positive = d.counts;
      expect(positive).not.toMatch(forbidden);
    }
    expect(definitionText(LEARNER_INTEREST_DEFINITIONS.selectedNow)).toMatch(/not completion, not a plan to enrol, and not a forecast/);
  });

  it("states the window and its limits", () => {
    expect(LEARNER_INTEREST_DEFINITIONS.affiliated.counts).toMatch(/does not change with the time window/);
    expect(LEARNER_INTEREST_DEFINITIONS.added.counts).toMatch(/during the selected window/);
    expect(STUDENT_KPI_DEFINITIONS.signedIn.notes).toMatch(/latest sign-in/);
  });
});
