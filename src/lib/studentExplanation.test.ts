import { studentContextSections, studentFacingCopy, studentGeographicContext, studentItemLimitations, studentOutputCopy, studentReasonCopy, studentResourceRationale, completeSentences, withoutReviewerNotes } from "./studentExplanation";

test("separates a source-marked output from the task text", () => {
  expect(studentOutputCopy(
    "Compare records. Output: a cited comparison noting missing evidence.",
    "Compare records. Output: a cited comparison noting missing evidence.",
  )).toBe("a cited comparison noting missing evidence.");
});

test("does not repeat a task as a separate output when no output is stated", () => {
  const task = "Check how people understand a survey question before fieldwork.";
  expect(studentOutputCopy(task, task)).toBe("");
});

test("retains a distinct output even when it has no task/output marker", () => {
  expect(studentOutputCopy("A tested questionnaire and documented response export.", "Build and test the questionnaire."))
    .toBe("A tested questionnaire and documented response export.");
});

test("recovers an embedded output from contextual use when the separate output field is empty", () => {
  const context = "Use the method for the selected question. Task: Compare sources. Output: A cited comparison with one limitation. Guardrail: Do not infer causes from one association.";
  expect(studentOutputCopy(null, context)).toBe("A cited comparison with one limitation.");
  expect(studentContextSections(context)).toEqual({
    meaning: "Use the method for the selected question.",
    task: "Compare sources.",
    output: "A cited comparison with one limitation.",
    guardrail: "Do not infer causes from one association.",
  });
});

test("does not append a guardrail to an output stored in a combined expected-output field", () => {
  expect(studentOutputCopy(
    "Task: Compare sources. Output: A cited comparison with one limitation. Guardrail: Do not infer causes.",
    "Use the method for the selected question.",
  )).toBe("A cited comparison with one limitation.");
});

test("explains a technical word the first time it appears", () => {
  expect(studentFacingCopy("Computational work uses an algorithm."))
    .toBe("Computational (using defined computer-run steps or models to organize or analyse data, measure patterns or simulate scenarios; simply using a computer is not enough) work uses an algorithm (a set of precise instructions a computer follows to sort, count, match or change information).");
  expect(studentFacingCopy("A chi-square check can sit beside ethnography."))
    .toContain("chi-square (a calculation that summarizes how far actual category counts differ from the counts predicted by a stated starting assumption)");
  expect(studentFacingCopy("A chi-square check can sit beside ethnography."))
    .toContain("ethnography (research into how people carry out and understand everyday practices in context");
  expect(studentFacingCopy("Computational and digital social science uses network analysis."))
    .toContain("Computational and digital social science (social research that uses explicit computer-run steps");
  expect(studentFacingCopy("Computational and digital social science uses network analysis."))
    .toContain("network analysis (a way to represent people or organizations as points");
});

test("removes staff-only placement notes while retaining learner explanation", () => {
  const staffNote = studentFacingCopy("A useful method for comparing accounts. Route note: show only in the selected area. Task: Compare two accounts.");
  expect(staffNote).toMatch(/^A useful method \(.+\) for comparing accounts\.$/);
  expect(staffNote).not.toMatch(/Route note|Task:/);
  expect(studentFacingCopy("Area-specific enrichment candidate for the selected route."))
    .toBe("");
});

test("does not present disposition vocabulary as the learner-facing reason", () => {
  expect(studentReasonCopy("Shared foundation candidate for evidence routes."))
    .toBe("");
  expect(studentReasonCopy("It is useful when a route requires a comparison of groups."))
    .toBe("It is useful when a route requires a comparison of groups.");
});

test("removes an internal useful-edge label without hiding its learner-facing explanation", () => {
  expect(studentReasonCopy("Useful additional edge · useful additional edge"))
    .toBe("");
  expect(studentReasonCopy("Useful additional edge: It can help you compare evidence across groups, while remaining optional."))
    .toMatch(/^It can help you compare evidence \(.+\) across groups, while remaining optional\.$/);
  expect(studentReasonCopy("This useful additional edge can help with a selected research route."))
    .toMatch(/^This useful additional edge can help with a selected research \(.+\) route\.$/);
});

test("explains why an attached resource may help without overstating what it covers", () => {
  expect(studentResourceRationale(
    "question-writing guide",
    "Survey design",
    "In Sociology, the method can compare how groups experience access to education.",
    "Question wording and response options",
  )).toContain("It supports the work explained above, but it may cover only part of that work.");
  expect(studentResourceRationale(undefined, "Survey design", "Draft and test questions.")).toContain(
    "This resource is attached as a place to learn or read more about Survey design.",
  );
  expect(studentResourceRationale(undefined, "Survey design", "Draft and test questions.")).toContain(
    "A learning link is not proof that you can already do the work",
  );
});

test("explains the evidence geography without implying local rules are universal", () => {
  expect(studentGeographicContext("nigeria")).toMatch(/Nigerian sources or application/);
  expect(studentGeographicContext("nigeria")).toMatch(/differ across states, institutions and employers/);
  expect(studentGeographicContext("global")).toMatch(/international/);
  expect(studentGeographicContext("global")).toMatch(/only where local rules, data and working conditions fit/);
  expect(studentGeographicContext("nigeria_to_global")).toMatch(/Nigerian connection/);
});

test("shows an honest non-mastery limit when no item-specific limitation is recorded", () => {
  expect(studentItemLimitations([])).toEqual([
    "No item-specific limitation is recorded. Seeing this item in your learning path does not show that you have mastered it. Where the work requires a qualification, permission or supervision, this learning item does not replace it.",
  ]);
  expect(studentItemLimitations(["This method cannot establish that one factor caused another."]))
    .toEqual([expect.stringMatching(/^This method \(.+\) cannot establish that one factor caused another\.$/)]);
});

describe("technical glosses are idempotent", () => {
  it("does not nest a definition inside an existing definition when applied twice", () => {
    const text = "Python cannot repair biased or incomplete data on its own.";
    const once = studentFacingCopy(text);
    expect(once).toContain("data (");
    expect(studentFacingCopy(once)).toBe(once);
  });

  it("does not insert a definition inside a hyphenated compound", () => {
    expect(studentFacingCopy("Only for causal-estimation work.")).toBe("Only for causal-estimation work.");
  });
});

describe("Social Sciences copy is written for learners", () => {
  // Every entry of the app's own reviewed data, not a hand-picked sample.
  const nodes: Record<string, any>[] = Object.values(require("@/data/d078MethodAwareUiData.json").nodes_by_id);
  const nodeCopy = ["meaning", "plain_language_meaning", "meaning_in_domain", "description", "what_it_is", "why_it_matters", "field_context",
    "contextual_use", "how_used", "use_case", "learner_output", "task_output", "task_evidence_text"];
  const conditions = nodes.map((node) => node.requirement_scope?.condition).filter((value) => typeof value === "string");
  const shown: string[] = [
    ...conditions,
    ...nodes.flatMap((node) => nodeCopy.map((key) => node[key])),
    ...nodes.flatMap((node) => (Array.isArray(node.limitations) ? node.limitations : [])),
    ...nodes.flatMap((node) => Object.values(node.role_task_context_copy ?? {}).flatMap((copy: any) => [copy.why_it_matters, copy.contextual_use, copy.practice_output])),
  ].filter((value) => typeof value === "string" && value.trim());

  it("shows no source address, evidence excerpt or reviewer note in any entry", () => {
    expect(conditions.length).toBeGreaterThan(200);
    for (const text of shown) {
      expect(studentFacingCopy(text)).not.toMatch(
        /https?:|Task\/output basis|Current role-task records|Role-record task|Authoritative task\/profile|\bESCO\b|non-displayable|role evidence is used|adjudicat|single occurrence|\btask family,/i,
      );
    }
  });

  it("keeps an explanation for every entry that has one", () => {
    for (const node of nodes) {
      const meaning = node.meaning ?? node.plain_language_meaning ?? node.meaning_in_domain ?? node.description;
      if (typeof meaning === "string" && meaning.trim()) expect(withoutReviewerNotes(meaning)).not.toBe("");
    }
  });

  it("keeps the learner's part of a condition word for word", () => {
    expect(withoutReviewerNotes(
      "Task/output basis: Use numeric data to answer a bounded question. Output: measures and limits. The role evidence is used to test the output context, not to turn an occurrence label into a requirement. "
      + "Current role-task records: demographer: Study populations. Authoritative task/profile sources: https://example.org/data — profile.",
    )).toBe("Use numeric data to answer a bounded question. Output: measures and limits.");
    expect(withoutReviewerNotes("In the business-economics-research task family, use the knowledge only when trade matters."))
      .toBe("Use the knowledge only when trade matters.");
    const ordinary = "Use interviews when the question needs detailed accounts; they do not show how common a view is.";
    expect(withoutReviewerNotes(ordinary)).toBe(ordinary);
  });

  it("speaks to the learner in every condition", () => {
    for (const condition of conditions) {
      expect(studentFacingCopy(condition)).not.toMatch(/\bD078\b|\bthe learner (?:chooses|selects|may)\b|(?:^|\. )(?:Show|Offer|Introduce) |\btoo broad to present\b|\bnot established here\b|\blearnable unit\b/);
    }
  });

  it.each([
    ["Show only when the task needs a new measure. It is skippable.", "Use this only when the task needs a new measure. It is skippable."],
    ["Show this optional preparation only after a learner chooses Network Analysis.", "Use this optional preparation only after you choose Network Analysis."],
    ["Offer Casevo only after the learner selects a simulation route. The learner may use Mesa.", "Use Casevo only after you select a simulation route. You may use Mesa."],
    ["An optional method. Introduce only for a relevant economic question.", "An optional method. Use it only for a relevant economic question."],
    ["For a D078 geographer, connect physical evidence to people.", "For a Social Sciences geographer, connect physical evidence to people."],
    ["Security studies is relevant only if the task examines conflict; that connection is not established here.", "Security studies is relevant only if the task examines conflict."],
    ["Risk assessment is plausible in development coordination but too broad to present without a project framework.", ""],
  ])("keeps the condition and says it to the learner: %s", (record, shown) => {
    expect(withoutReviewerNotes(record)).toBe(shown);
  });

  it("leaves advice, ordinary uses of the same words and record keys alone", () => {
    for (const text of [
      "Do not imply that every evidence synthesis evaluates a programme.",
      "Show only the figures that support your conclusion.",
      "Offer a summary to the people who took part.",
      "D078|media scientist",
    ]) expect(withoutReviewerNotes(text)).toBe(text);
  });

  it("never places a definition inside a web address", () => {
    const address = "https://data.example.org/data/survey";
    expect(studentFacingCopy(`Open ${address} and read the data.`)).toContain(`Open ${address} and read the data (`);
  });
});

it("leaves out a last sentence that is cut off", () => {
  expect(completeSentences("They study people. They write reports. They analyse the ")).toBe("They study people. They write reports.");
  expect(completeSentences("They study people.")).toBe("They study people.");
  expect(completeSentences("They study")).toBe("");
  expect(completeSentences(undefined)).toBe("");
});
