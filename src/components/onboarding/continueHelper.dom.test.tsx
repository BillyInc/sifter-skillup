/**
 * @jest-environment jsdom
 *
 * Browser-level checks (react-native-web) that each setup form explains a
 * disabled Continue: the helper names what is missing, is a polite status
 * region, and is tied to the button with aria-describedby.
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
import { CONTINUE_HELPER_ID } from "./continueHelper";
import { mount, q } from "./domTestHarness";

const noop = () => undefined;

function check(el: React.ReactElement, missingText: string | RegExp) {
  const m = mount(el);
  const helper = q(m.container, `#${CONTINUE_HELPER_ID}`)!;
  const button = q(m.container, '[role="button"][aria-label="Continue"]')!;
  expect(helper).not.toBeNull();
  expect(helper.getAttribute("role")).toBe("status");
  expect(helper.getAttribute("aria-live")).toBe("polite");
  expect(button.getAttribute("aria-describedby")).toBe(CONTINUE_HELPER_ID);
  expect(button.getAttribute("aria-disabled")).toBe("true");
  expect(helper.textContent).toMatch(missingText);
  return { m, helper, button };
}

describe("SS1/SS2 form", () => {
  it("names what is missing, then confirms when complete, in the same element", () => {
    const { m, helper, button } = check(
      <SeniorSecondaryExploreSetupForm value={{ userType: "senior_secondary", ssClass: "ss1" }} onChange={noop} onContinue={noop} />,
      "To continue, add your school, your subject stream and 5 subjects or a programme.",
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
