/**
 * @jest-environment jsdom
 *
 * Browser-level checks (react-native-web) that each setup form explains a
 * disabled Continue: the helper names what is missing and is tied to the button
 * with aria-describedby. Its polite announcement is a separate hidden region
 * that speaks only when the set of missing categories changes.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));
jest.mock("../LocalLegalNotice", () => () => null);
jest.mock("./LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
jest.mock("./LiveSubjectMultiSelect", () => ({ LiveSubjectMultiSelect: () => null, MAX_OLEVEL_SUBJECTS: 9 }));
jest.mock("./OlevelGradePicker", () => ({ OlevelGradePicker: () => null }));
jest.mock("@/lib/careerData", () => ({ careerData: {} }));

import { SeniorSecondaryExploreSetupForm } from "./SeniorSecondaryExploreSetupForm";
import { CurrentStudentSetupForm } from "./CurrentStudentSetupForm";
import { JambSetupForm } from "./JambSetupForm";
import { CONTINUE_HELPER_ID, ContinueHelper } from "./continueHelper";
import { click, mount, q, qa } from "./domTestHarness";

const noop = () => undefined;

function check(el: React.ReactElement, missingText: string | RegExp) {
  const m = mount(el);
  const helper = q(m.container, `#${CONTINUE_HELPER_ID}`)!;
  const button = q(m.container, '[role="button"][aria-label="Continue"]')!;
  expect(helper).not.toBeNull();
  // The visible sentence changes on every tap, so it is not itself live.
  expect(helper.getAttribute("role")).toBeNull();
  expect(helper.getAttribute("aria-live")).toBeNull();
  expect(button.getAttribute("aria-describedby")).toBe(CONTINUE_HELPER_ID);
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(helper.textContent).toMatch(missingText);
  return { m, helper, button };
}

describe("SS1/SS2 form", () => {
  it("names what is missing, then confirms when complete, in the same element", () => {
    const { m, helper, button } = check(
      <SeniorSecondaryExploreSetupForm value={{ userType: "senior_secondary", ssClass: "ss1" }} onChange={noop} onContinue={noop} />,
      "To continue, add your school and your subject stream. For subjects, add 5 subjects or a programme, or choose \u201CI\u2019ll add my subjects later\u201D.",
    );
    m.rerender(
      <SeniorSecondaryExploreSetupForm
        value={{ userType: "senior_secondary", ssClass: "ss1", secondarySchoolId: "s", stream: "art", olevelSubjects: ["a", "b", "c", "d", "e"] }}
        onChange={noop}
        onContinue={noop}
      />,
    );
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)).toBe(helper); // same node: stays mounted, no layout jump
    expect(helper.textContent).toBe("Everything needed is filled in.");
    expect(button.getAttribute("aria-disabled")).not.toBe("true");
    m.unmount();
  });
});

describe("undergraduate form", () => {
  it("names the university then the programme", () => {
    const { m, helper } = check(
      <CurrentStudentSetupForm value={{ userType: "student" }} onChange={noop} onContinue={noop} />,
      "To continue, add your university and your programme.",
    );
    m.rerender(<CurrentStudentSetupForm value={{ userType: "student", preferredSchoolId: "u" }} onChange={noop} onContinue={noop} />);
    expect(helper.textContent).toBe("To continue, add your programme.");
    m.unmount();
  });
});

describe("SS3 / JAMB form", () => {
  it("SS3 names the school and the question to answer", () => {
    const { m } = check(
      <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3" }} onChange={noop} onContinue={noop} />,
      "To continue, add your school and what you want to find out first.",
    );
    m.unmount();
  });
  it("JAMB names the preparation choice and the question", () => {
    const { m } = check(
      <JambSetupForm value={{ userType: "jamb" }} onChange={noop} onContinue={noop} />,
      "To continue, add how you are preparing and what you want to find out first.",
    );
    m.unmount();
  });
});

const continueButton = (c: ParentNode) => q(c, '[role="button"][aria-label="Continue"]')!;
const isEnabled = (b: HTMLElement) => b.getAttribute("aria-disabled") !== "true";

/** Presses Continue and reports whether the form let it through. */
function pressed(m: ReturnType<typeof mount>, onContinue: jest.Mock) {
  onContinue.mockClear();
  click(continueButton(m.container));
  return onContinue.mock.calls.length === 1;
}

describe("Continue is enabled exactly when nothing is missing (DOM)", () => {
  const jambDone = { ssDoor: "know_what", intendedJambProgrammeId: "p", intendedProgramme: "Sociology" } as const;

  it("undergraduate: needs both the university and the programme", () => {
    const onContinue = jest.fn();
    const form = (value: object) => <CurrentStudentSetupForm value={{ userType: "student", ...value } as never} onChange={noop} onContinue={onContinue} />;
    const m = mount(form({ preferredSchoolId: "u" }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // school alone
    expect(pressed(m, onContinue)).toBe(false);
    m.rerender(form({ intendedJambProgrammeId: "p" }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // programme alone
    m.rerender(form({ preferredSchoolId: "u", intendedJambProgrammeId: "p" }));
    expect(isEnabled(continueButton(m.container))).toBe(true);
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)!.textContent).toBe("Everything needed is filled in.");
    expect(pressed(m, onContinue)).toBe(true);
    m.unmount();
  });

  it("SS3: needs the school and an answered question, not just one of them", () => {
    const onContinue = jest.fn();
    const form = (value: object) => <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3", ...value } as never} onChange={noop} onContinue={onContinue} />;
    const m = mount(form({ secondarySchoolId: "s" }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // base institution but no answer yet
    expect(pressed(m, onContinue)).toBe(false);
    m.rerender(form({ ...jambDone }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // answered but no school
    m.rerender(form({ secondarySchoolId: "s", ...jambDone }));
    expect(isEnabled(continueButton(m.container))).toBe(true);
    expect(pressed(m, onContinue)).toBe(true);
    m.unmount();
  });

  it("JAMB: self-taught and tutorial-centre routes enable it; an unfinished tutorial-centre route does not", () => {
    const onContinue = jest.fn();
    const form = (value: object) => <JambSetupForm value={{ userType: "jamb", ...value } as never} onChange={noop} onContinue={onContinue} />;
    const m = mount(form({ jambPrepMode: "self_taught" }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // base institution ok, no answer yet
    m.rerender(form({ jambPrepMode: "self_taught", ...jambDone }));
    expect(isEnabled(continueButton(m.container))).toBe(true);
    expect(pressed(m, onContinue)).toBe(true);
    m.rerender(form({ jambPrepMode: "tutorial_centre", ...jambDone }));
    expect(isEnabled(continueButton(m.container))).toBe(false); // centre not chosen
    m.rerender(form({ jambPrepMode: "tutorial_centre", tutorialCentreId: "t", ...jambDone }));
    expect(isEnabled(continueButton(m.container))).toBe(true);
    m.unmount();
  });
});

describe("ContinueHelper announces only a change of what is missing", () => {
  const region = (c: ParentNode) => qa(c, '[role="status"]')[0];
  const visible = (c: ParentNode) => q(c, `#${CONTINUE_HELPER_ID}`)!;

  it("stays silent while only the N-more count changes, and speaks when a category appears or disappears", () => {
    const m = mount(<ContinueHelper missing={["your school", "3 more O-level subjects"]} />);
    const live = region(m.container);
    expect(live.getAttribute("aria-live")).toBe("polite");
    const seen: string[] = [];
    new MutationObserver(() => seen.push(live.textContent ?? "")).observe(live, { childList: true, characterData: true, subtree: true });
    const initial = live.textContent;
    expect(initial).toBe("To continue, add your school and O-level subjects.");

    m.rerender(<ContinueHelper missing={["your school", "2 more O-level subjects"]} />);
    m.rerender(<ContinueHelper missing={["your school", "1 more O-level subject"]} />);
    expect(visible(m.container).textContent).toBe("To continue, add your school and 1 more O-level subject.");
    return Promise.resolve().then(() => {
      expect(live.textContent).toBe(initial);
      expect(seen).toEqual([]); // the visible count moved, the announcement did not

      m.rerender(<ContinueHelper missing={["1 more O-level subject"]} />); // school done
      expect(live.textContent).toBe("To continue, add O-level subjects.");
      m.rerender(<ContinueHelper missing={[]} readyText="All set." />); // ready
      expect(live.textContent).toBe("All set.");
      m.rerender(<ContinueHelper missing={["your school"]} readyText="All set." />);
      expect(live.textContent).toBe("To continue, add your school.");
      m.unmount();
    });
  });

  it("treats '5 subjects or a programme' and '2 more subjects or a programme' as one category", () => {
    const m = mount(<ContinueHelper missing={["5 subjects or a programme"]} />);
    const live = region(m.container);
    const first = live.textContent;
    m.rerender(<ContinueHelper missing={["1 more subject or a programme"]} />);
    expect(live.textContent).toBe(first);
    m.unmount();
  });

  it("does not move the layout: the live region is out of flow and the visible text keeps its node", () => {
    const m = mount(<ContinueHelper missing={["your school"]} />);
    const text = visible(m.container);
    expect(getComputedStyle(region(m.container)).position).toBe("absolute");
    m.rerender(<ContinueHelper missing={[]} />);
    expect(visible(m.container)).toBe(text);
    m.unmount();
  });
});

const laterToggle = (c: ParentNode) => q(c, '[role="button"][aria-label="I\u2019ll add my subjects later"]');

describe("I\u2019ll add my subjects later (DOM)", () => {
  const ss1 = { userType: "senior_secondary", ssClass: "ss1", secondarySchoolId: "s", stream: "art" } as const;

  it("SS1/SS2: enables Continue without 5 subjects, keeps what was entered, and can be undone", () => {
    const onContinue = jest.fn();
    const form = (value: object) => <SeniorSecondaryExploreSetupForm value={{ ...ss1, ...value } as never} onChange={noop} onContinue={onContinue} />;
    const m = mount(form({ olevelSubjects: ["English Language", "Mathematics"] }));
    const helper = q(m.container, `#${CONTINUE_HELPER_ID}`)!;
    const toggle = laterToggle(m.container)!;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(helper.textContent).toBe("To continue, add 3 more subjects or a programme, or choose \u201CI\u2019ll add my subjects later\u201D.");
    expect(isEnabled(continueButton(m.container))).toBe(false);
    expect(pressed(m, onContinue)).toBe(false);

    click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(helper.textContent).toBe("Everything needed is filled in. Subjects can be added later.");
    expect(q(m.container, '[role="status"]')!.textContent).toBe("Everything needed is filled in. Subjects can be added later.");
    expect(isEnabled(continueButton(m.container))).toBe(true);
    expect(pressed(m, onContinue)).toBe(true);

    click(toggle); // undo
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(isEnabled(continueButton(m.container))).toBe(false);
    m.unmount();
  });

  it("SS1/SS2: still needs the class, school and stream; the toggle never skips those", () => {
    const m = mount(<SeniorSecondaryExploreSetupForm value={{ userType: "senior_secondary", ssClass: "ss1" } as never} onChange={noop} onContinue={noop} />);
    click(laterToggle(m.container)!);
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)!.textContent).toBe("To continue, add your school and your subject stream.");
    expect(isEnabled(continueButton(m.container))).toBe(false);
    m.unmount();
  });

  it("SS1/SS2: no toggle once a programme is chosen or five subjects are entered", () => {
    const m = mount(<SeniorSecondaryExploreSetupForm value={{ ...ss1, intendedJambProgrammeId: "p" } as never} onChange={noop} onContinue={noop} />);
    expect(laterToggle(m.container)).toBeNull();
    m.rerender(<SeniorSecondaryExploreSetupForm value={{ ...ss1, olevelSubjects: ["a", "b", "c", "d", "e"] } as never} onChange={noop} onContinue={noop} />);
    expect(laterToggle(m.container)).toBeNull();
    m.unmount();
  });

  it("the toggle resets when the requirement is met and returns unpressed if it reappears", () => {
    const form = (value: object) => <SeniorSecondaryExploreSetupForm value={{ ...ss1, ...value } as never} onChange={noop} onContinue={noop} />;
    const m = mount(form({}));
    click(laterToggle(m.container)!);
    expect(laterToggle(m.container)!.getAttribute("aria-pressed")).toBe("true");
    m.rerender(form({ intendedJambProgrammeId: "p" }));
    expect(laterToggle(m.container)).toBeNull();
    m.rerender(form({}));
    expect(laterToggle(m.container)!.getAttribute("aria-pressed")).toBe("false");
    m.unmount();
  });

  it("unsure door: enables Continue with zero or partial subjects and needs no stream", () => {
    const onContinue = jest.fn();
    const form = (value: object) => <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3", secondarySchoolId: "s", ssDoor: "unsure", ...value } as never} onChange={noop} onContinue={onContinue} />;
    const m = mount(form({}));
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)!.textContent).toBe(
      "To continue, add your subject stream, 5 more O-level subjects and 4 more UTME subjects, or choose \u201CI\u2019ll add my subjects later\u201D.",
    );
    click(laterToggle(m.container)!);
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)!.textContent).toBe("Everything needed is filled in. Subjects can be added later.");
    expect(pressed(m, onContinue)).toBe(true);
    m.rerender(form({ stream: "science", olevelSubjects: ["a", "b", "c"], jambSubjects: ["x"] }));
    expect(pressed(m, onContinue)).toBe(true); // partial lists are saved as they are
    m.unmount();
  });

  it("unsure door: switching door removes the toggle and the deferral", () => {
    const form = (value: object) => <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3", secondarySchoolId: "s", ...value } as never} onChange={noop} onContinue={noop} />;
    const m = mount(form({ ssDoor: "unsure" }));
    click(laterToggle(m.container)!);
    m.rerender(form({ ssDoor: "know_what" }));
    expect(laterToggle(m.container)).toBeNull();
    expect(q(m.container, `#${CONTINUE_HELPER_ID}`)!.textContent).toBe("To continue, add your programme.");
    m.rerender(form({ ssDoor: "unsure" }));
    expect(laterToggle(m.container)!.getAttribute("aria-pressed")).toBe("false");
    expect(isEnabled(continueButton(m.container))).toBe(false);
    m.unmount();
  });

  it("is a 44 px button that stays in the Tab order", () => {
    const m = mount(<SeniorSecondaryExploreSetupForm value={{ ...ss1 } as never} onChange={noop} onContinue={noop} />);
    const toggle = laterToggle(m.container)!;
    expect(parseFloat(getComputedStyle(toggle).minHeight)).toBeGreaterThanOrEqual(44);
    expect(toggle.getAttribute("tabindex")).not.toBe("-1");
    expect(toggle.getAttribute("role")).toBe("button");
    expect(toggle.hasAttribute("disabled")).toBe(false);
    m.unmount();
  });

  it("changing door keeps the subjects, grades and programme; pressing the same door changes nothing", () => {
    const onChange = jest.fn();
    const programme = { intendedProgramme: "Computer Science", intendedJambProgrammeId: "p1", preferredSchool: "Testville University", preferredSchoolId: "u9" };
    const base = { userType: "ss3_secondary", ssClass: "ss3", secondarySchoolId: "s", stream: "science", olevelSubjects: ["English Language", "Mathematics", "Biology"], olevelGrades: { Biology: "B3" }, jambSubjects: ["x"] };
    const form = (value: object) => <JambSetupForm value={{ ...base, ...value } as never} onChange={onChange} onContinue={noop} />;
    const door = (m: ReturnType<typeof mount>, title: string) => qa(m.container, '[role="radio"], [role="button"]').find((el) => el.textContent?.includes(title))!;
    const last = () => onChange.mock.calls.at(-1)![0];
    const m = mount(form({ ssDoor: "know_where", ...programme }));
    onChange.mockClear();
    click(door(m, "I know the programme and the university")); // already selected
    expect(onChange).not.toHaveBeenCalled();
    click(door(m, "I know the programme, not the university"));
    expect(last()).toEqual({ ssDoor: "know_what", intendedProgramme: "Computer Science", intendedJambProgrammeId: "p1", preferredSchool: undefined, preferredSchoolId: undefined });
    // The unsure door sets the programme aside, says so, and gives it back.
    click(door(m, "I don\u2019t know the programme yet"));
    expect(last()).toMatchObject({ ssDoor: "unsure", intendedProgramme: undefined, preferredSchool: undefined });
    m.rerender(form({ ssDoor: "unsure" }));
    expect(m.container.textContent).toContain("Computer Science at Testville University will no longer be saved in your plan");
    click(door(m, "I know the programme and the university"));
    expect(last()).toEqual({ ssDoor: "know_where", ...programme });
    const doorPatches = onChange.mock.calls.map(([patch]) => patch).filter((patch) => "ssDoor" in patch);
    for (const patch of doorPatches) {
      expect(Object.keys(patch)).not.toEqual(expect.arrayContaining([expect.stringMatching(/Subjects|Grades/)]));
    }
    m.unmount();
  });

  it("keeps the subject check open on leaving the unsure door while it holds subjects", () => {
    const form = (ssDoor: string) => <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3", secondarySchoolId: "s", stream: "science", ssDoor, olevelSubjects: ["English Language", "Mathematics", "Biology"] } as never} onChange={noop} onContinue={noop} />;
    const m = mount(form("unsure"));
    m.rerender(form("know_what"));
    expect(m.container.textContent).toContain("Hide optional subject check");
    m.unmount();
  });

  it("the optional subject check stays open when moving between the two programme doors, and closes on leaving the unsure door without subjects", () => {
    const form = (ssDoor: string) => <JambSetupForm value={{ userType: "ss3_secondary", ssClass: "ss3", secondarySchoolId: "s", stream: "science", ssDoor } as never} onChange={noop} onContinue={noop} />;
    const hasSubjectCheck = (m: ReturnType<typeof mount>) => /Hide optional subject check/.test(m.container.textContent ?? "");
    const m = mount(form("know_what"));
    expect(hasSubjectCheck(m)).toBe(false);
    click(qa(m.container, "div").find((el) => el.textContent === "Check my subjects against this programme")!);
    expect(hasSubjectCheck(m)).toBe(true);
    m.rerender(form("know_where"));
    expect(hasSubjectCheck(m)).toBe(true);
    m.rerender(form("unsure"));
    m.rerender(form("know_what"));
    expect(hasSubjectCheck(m)).toBe(false);
    m.unmount();
  });
});
