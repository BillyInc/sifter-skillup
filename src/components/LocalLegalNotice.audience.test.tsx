/**
 * Audit copy fixes: the graduate setup/edit notice describes what graduates
 * actually add (university, programme); the student/institution notices keep
 * their text; educator card and Profile do not duplicate/omit labels.
 */
import React from "react";
import fs from "fs";
import path from "path";
import { render } from "@testing-library/react-native";
import LocalLegalNotice, { GRADUATE_NOTICE } from "./LocalLegalNotice";

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

describe("LocalLegalNotice audiences", () => {
  it("graduate notice names university and programme, not class/stream/subjects", () => {
    const { getByText, queryByText } = render(<LocalLegalNotice audience="graduate" />);
    expect(getByText(GRADUATE_NOTICE)).toBeTruthy();
    expect(GRADUATE_NOTICE).toMatch(/university and programme/);
    expect(GRADUATE_NOTICE).not.toMatch(/class|stream|subject|under 18/i);
    expect(GRADUATE_NOTICE).toMatch(/do not determine admission, eligibility or any outcome/);
    expect(queryByText(/under 18/)).toBeNull();
  });
  it("student notice keeps the minors guidance verbatim", () => {
    const { getByText } = render(<LocalLegalNotice audience="student" />);
    expect(
      getByText(
        "Your class, stream, school and subject choices are used to personalise guidance. They do not determine admission or eligibility. If you are under 18, involve a parent, guardian, school or counsellor before sharing personal or academic information.",
      ),
    ).toBeTruthy();
  });
  it("institution notice is unchanged", () => {
    const { getByText } = render(<LocalLegalNotice audience="institution" />);
    expect(getByText(/Only submit student or institution information you are authorised to handle/)).toBeTruthy();
  });
});

describe("notice wiring", () => {
  it("graduate form uses the graduate audience; student forms still use student", () => {
    expect(read("components/onboarding/GraduateSetupForm.tsx")).toContain('audience="graduate"');
    expect(read("components/onboarding/GraduateSetupForm.tsx")).not.toContain('audience="student"');
    for (const f of ["JambSetupForm", "SeniorSecondaryExploreSetupForm", "CurrentStudentSetupForm"]) {
      expect(read(`components/onboarding/${f}.tsx`)).toContain('audience="student"');
    }
  });
});

describe("educator card and profile copy", () => {
  it("only the secondary-school card mentions JS1 to SS3", () => {
    const src = read("screens/admin/EducatorOnboarding.tsx");
    const orgs = src.slice(src.indexOf("const ORGS"), src.indexOf("/** Roles offered"));
    expect(orgs).toContain("Guide JS1 to SS3 students through");
    expect(orgs).not.toContain("SS1 to SS3");
    expect(orgs.match(/JS1/g)).toHaveLength(1);
    expect(orgs.indexOf("JS1")).toBeLessThan(orgs.indexOf('type: "university"'));
  });
  it("Profile summary never falls back to the user-type label shown as the title", () => {
    const src = read("screens/ProfileScreen.tsx");
    const fn = src.slice(src.indexOf("function startingPointSummary"), src.indexOf("function startingPointSummary") + 1600);
    expect(fn).not.toContain("USER_TYPE_LABEL");
    expect(fn).toContain('"Guidance profile saved"');
  });
});
