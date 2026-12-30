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

const STUDENT_NOTICE =
  "Your class, stream, school and subject choices are used to personalise guidance. They do not determine admission or eligibility. If you are under 18, involve a parent, guardian, school or counsellor before sharing personal or academic information.";
const INSTITUTION_NOTICE =
  "Only submit student or institution information you are authorised to handle. For minors, follow the guardian, school safeguarding and data-protection rules applicable in Nigeria and your state; verification does not by itself unlock individual student data.";

describe("LocalLegalNotice audiences", () => {
  it("graduate notice: account-saved disclosure, no-outcome, no-contact and minors lines; no class/stream/subject", () => {
    const { getByText } = render(<LocalLegalNotice audience="graduate" />);
    const text = GRADUATE_NOTICE;
    expect(getByText(text)).toBeTruthy();
    expect(text).toMatch(/university and programme you add are saved to your account/);
    expect(text).toContain("They do not determine admission, eligibility or any outcome.");
    expect(text).toContain("do not enter contact details");
    expect(text).toContain("If you are under 18, involve a parent, guardian, school or counsellor");
    expect(text).not.toMatch(/class|stream|subject/i);
    expect(text).not.toMatch(/guarantee|will get|promise/i);
  });
  it("student notice is byte-identical", () => {
    const { getByText } = render(<LocalLegalNotice audience="student" />);
    expect(getByText(STUDENT_NOTICE)).toBeTruthy();
  });
  it("institution notice is byte-identical", () => {
    const { getByText } = render(<LocalLegalNotice audience="institution" />);
    expect(getByText(INSTITUTION_NOTICE)).toBeTruthy();
  });
});

describe("notice wiring", () => {
  it("graduate form renders the graduate audience", () => {
    const seen: string[] = [];
    jest.isolateModules(() => {
      jest.doMock("./LocalLegalNotice", () => ({ __esModule: true, default: ({ audience }: any) => { seen.push(audience); return null; } }));
      jest.doMock("@/theme", () => ({
        Brand: { primary: "#f80" },
        FontSize: { xs: 10, sm: 12, md: 14, xxl: 20 },
        Spacing: { xs: 3, sm: 6, md: 10, lg: 14, xl: 18 },
        useTheme: () => ({ colors: { text: "#111", textSoft: "#333", textMuted: "#666" } }),
      }));
      jest.doMock("./ui", () => ({ SifterButton: () => null }));
      jest.doMock("./onboarding/SavedAnswersNotice", () => ({ SavedAnswersNotice: () => null }));
      jest.doMock("./onboarding/LiveAdmissionSearchField", () => ({ LiveAdmissionSearchField: () => null }));
      const { GraduateSetupForm } = require("./onboarding/GraduateSetupForm");
      render(<GraduateSetupForm value={{ userType: "graduate" }} onChange={() => {}} onContinue={() => {}} />);
    });
    expect(seen).toEqual(["graduate"]);
  });
  it("student forms still use the student audience", () => {
    for (const f of ["JambSetupForm", "SeniorSecondaryExploreSetupForm", "CurrentStudentSetupForm"]) {
      expect(read(`components/onboarding/${f}.tsx`)).toContain('audience="student"');
    }
  });
});

describe("educator card and profile copy", () => {
  it("only the secondary-school card mentions JS1, and only while JS accounts are open", () => {
    const src = read("screens/admin/EducatorOnboarding.tsx");
    const orgs = src.slice(src.indexOf("const ORGS"), src.indexOf("/** Roles offered"));
    expect(orgs).toContain('Guide ${featureFlags.jsUserTypes ? "JS1" : "SS1"} to SS3 students through');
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
