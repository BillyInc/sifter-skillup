/**
 * @jest-environment jsdom
 */
/** Update and class changes open the form with the saved answers; a claim is confirmed and not asked again. */
import React, { act } from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("@expo/vector-icons", () => ({ Feather: () => null }));
const mockParams: { restart?: string } = {};
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams }));
jest.mock("@/hooks/useResponsive", () => ({
  useResponsive: () => ({ isDesktop: false }),
}));
const mockAuth: { user: { id: string; onboarding_completed?: boolean; account_type?: string } } = {
  user: { id: "u1" },
};
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => mockAuth }));
jest.mock("@/components/onboarding/OnboardingBackGuard", () => ({
  OnboardingBackGuard: () => null,
}));
const mockFlow = jest.fn();
jest.mock("@/screens/OnboardingFlow", () => {
  const { SavedAnswersNotice } = jest.requireActual(
    "@/components/onboarding/SavedAnswersNotice",
  );
  const R = jest.requireActual("react");
  return {
    __esModule: true,
    default: (props: any) => {
      mockFlow(props);
      return R.createElement(
        R.Fragment,
        null,
        R.createElement(SavedAnswersNotice),
        R.createElement("button", { onClick: props.onBackToChoices }, "back"),
      );
    },
    onboardingDraftChoiceKey: () => null,
  };
});
jest.mock("@/screens/admin/EducatorOnboarding", () => ({
  __esModule: true,
  default: ({ onBackToChoices }: { onBackToChoices: () => void }) => {
    const R = jest.requireActual("react");
    return ["organisation setup", R.createElement("button", { key: "back", onClick: onBackToChoices }, "back")];
  },
}));
const mockSaveDraft = jest.fn(async (_d: any) => undefined);
const mockGetDraft = jest.fn(async (): Promise<any> => null);
jest.mock("@/lib/onboardingDraft", () => ({
  clearOnboardingDraft: jest.fn(),
  getOnboardingDraft: () => mockGetDraft(),
  saveOnboardingDraft: (d: any) => mockSaveDraft(d),
}));
jest.mock("@/lib/professionalAccount", () => ({
  checkProfessionalAccount: jest.fn(async () => undefined),
}));
jest.mock("@/lib/plansNotice", () => ({
  savedPlansNotice: jest.fn(async () => null),
}));
jest.mock("@/lib/featureFlags", () => ({
  featureFlags: { jsUserTypes: false },
}));
const mockLoad = jest.fn();
jest.mock("@/lib/savedAnswers", () => ({
  ...jest.requireActual("@/lib/savedAnswers"),
  loadSavedAnswers: (...a: unknown[]) => mockLoad(...a),
}));

const mockSeat = jest.fn();
jest.mock("@/lib/educatorProfile", () => ({ getEducatorProfile: () => mockSeat() }));
jest.mock("@/components/home/WorkspaceReturnCard", () => ({
  WorkspaceReturnButton: () => {
    const R = jest.requireActual("react");
    return R.createElement("button", null, "Back to my workspace");
  },
}));

import AccountTypeGate, { ADMIN_NO_STARTING_POINT, ANOTHER_ORGANISATION_LABEL } from "./AccountTypeGate";
import { SAVED_DEVICE_NOTE, SAVED_FILLED_NOTE, SAVED_GRADES_NOTE, SAVED_UNREADABLE_NOTE } from "@/lib/savedAnswers";
import {
  click,
  flush,
  mount,
  q,
  qa,
  type Mounted,
} from "@/components/onboarding/domTestHarness";

const profile = {
  userType: "ss3_secondary",
  ssClass: "ss3",
  stream: "science",
  olevelSubjects: ["Biology"],
  jambSubjects: ["Physics"],
  secondarySchoolId: "s1",
  secondarySchoolName: "Testville Secondary School",
};
const chooserNote = (c: HTMLElement) =>
  q(c, '[data-testid="saved-answers-chooser-notice"]')?.textContent ?? "";
const statusNote = (c: HTMLElement) =>
  q(c, '[data-testid="saved-answers-status"]')?.textContent ?? "";
const formNote = (c: HTMLElement) =>
  q(c, '[data-testid="saved-answers-notice"]')?.textContent ?? "";
const pick = (c: HTMLElement, name: string) =>
  click(
    qa(c, '[role="radio"]').find((r) => r.getAttribute("aria-label") === name)!,
  );
const press = (c: HTMLElement, text: string) =>
  click(qa(c, '[role="button"], button').find((b) => b.textContent === text)!);
const opened = () => mockFlow.mock.calls.at(-1)?.[0].initialProfile;

let m: Mounted;
beforeEach(() => {
  mockFlow.mockClear();
  mockSaveDraft.mockClear();
  mockLoad.mockReset();
  mockSeat.mockReset();
  mockAuth.user = { id: "u1", onboarding_completed: true };
  mockParams.restart = "1";
});
afterEach(() => m.unmount());

it("opens the form, and the draft, filled with the saved answers for the chosen class", async () => {
  mockLoad.mockResolvedValue({ source: "account", profile });
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS2 Student");
  expect(chooserNote(m.container)).toContain(
    "Your UTME subjects stay in your account",
  );
  press(m.container, "Continue");
  const expected = {
    userType: "senior_secondary",
    ssClass: "ss2",
    stream: "science",
    olevelSubjects: ["Biology"],
    subjectsReviewed: true,
    secondarySchoolId: "s1",
    secondarySchoolName: "Testville Secondary School",
  };
  expect(opened()).toEqual(expected);
  expect(mockSaveDraft.mock.calls[0][0]).toMatchObject({
    choice: "ss2_secondary",
    studentProfile: expected,
  });
  expect(formNote(m.container)).toContain(SAVED_FILLED_NOTE);
});

it("waits for the saved answers instead of opening blank, and opens once", async () => {
  let answer!: (v: unknown) => void;
  mockLoad.mockReturnValue(
    new Promise((r) => {
      answer = r;
    }),
  );
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  expect(mockFlow).not.toHaveBeenCalled();
  await act(async () => answer({ source: "account", profile }));
  await flush();
  expect(opened()).toMatchObject({
    olevelSubjects: ["Biology"],
    jambSubjects: ["Physics"],
  });
  expect(mockSaveDraft).toHaveBeenCalledTimes(1);
});

it("says when the saved answers could not be read, and reads them again on request", async () => {
  mockLoad
    .mockResolvedValueOnce({ source: "unreadable", profile: null })
    .mockResolvedValue({ source: "account", profile });
  m = mount(<AccountTypeGate />);
  await flush();
  expect(statusNote(m.container)).toBe(SAVED_UNREADABLE_NOTE);
  press(m.container, "Try reading my answers again");
  await flush();
  expect(statusNote(m.container)).toBe("");
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  expect(opened()).toMatchObject({ secondarySchoolId: "s1" });
});

it("shows the same message in a form that opens without the saved answers", async () => {
  mockLoad.mockResolvedValue({ source: "unreadable", profile: null });
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  expect(opened()).toEqual({ userType: "ss3_secondary", ssClass: "ss3" });
  expect(formNote(m.container)).toBe(SAVED_UNREADABLE_NOTE);
});

it("someone new does not wait and sees no message about saved answers", async () => {
  mockAuth.user = { id: "u1", onboarding_completed: false };
  mockParams.restart = undefined;
  mockLoad.mockReturnValue(new Promise(() => {}));
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS1 Student");
  press(m.container, "Continue");
  expect(opened()).toEqual({ userType: "senior_secondary", ssClass: "ss1" });
  expect(formNote(m.container)).toBe("");
});

describe("after claiming a card", () => {
  const school = {
    schoolId: "s1",
    schoolName: "Testville Secondary School",
    institutionType: "secondary_school",
    stage: "ss1",
    stream: "science",
  };
  beforeEach(() => {
    mockAuth.user = { id: "u1", onboarding_completed: false };
    mockParams.restart = undefined;
  });

  it("confirms the claim and opens the recorded class with the school filled in", async () => {
    mockLoad.mockResolvedValue({ source: "account", profile: null, school });
    m = mount(<AccountTypeGate />);
    await flush(50);
    expect(opened()).toEqual({
      userType: "senior_secondary",
      ssClass: "ss1",
      stream: "science",
      secondarySchoolId: "s1",
      secondarySchoolName: "Testville Secondary School",
    });
    expect(formNote(m.container)).toContain("Your claim worked");
    // Going back leaves the choice open; it does not jump into the form again.
    press(m.container, "back");
    await flush(50);
    expect(qa(m.container, '[role="radio"]').length).toBeGreaterThan(0);
    expect(statusNote(m.container)).toContain("Your claim worked");
  });

  it("asks only for the class when the school did not record one this app can offer here", async () => {
    mockLoad.mockResolvedValue({
      source: "account",
      profile: null,
      school: { ...school, stage: "js1", stream: null },
    });
    m = mount(<AccountTypeGate />);
    await flush(50);
    expect(mockFlow).not.toHaveBeenCalled();
    expect(statusNote(m.container)).toContain("Testville Secondary School");
  });
});

it("never opens the next user's form with the previous user's answers", async () => {
  let first!: (v: unknown) => void;
  mockLoad
    .mockReturnValueOnce(
      new Promise((r) => {
        first = r;
      }),
    )
    .mockResolvedValue({ source: "account", profile: null });
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  mockAuth.user = { id: "u2", onboarding_completed: true };
  m.rerender(<AccountTypeGate />);
  await flush();
  await act(async () => first({ source: "account", profile }));
  await flush();
  expect(mockFlow).not.toHaveBeenCalled();
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  expect(opened()).toEqual({ userType: "ss3_secondary", ssClass: "ss3" });
});

it("says so when the device copy is shown and the grades were not read, only where grades are asked for", async () => {
  mockLoad.mockResolvedValue({ source: "device", profile, gradesUnread: true });
  m = mount(<AccountTypeGate />);
  await flush();
  pick(m.container, "SS3 Student");
  press(m.container, "Continue");
  expect(formNote(m.container)).toBe(SAVED_DEVICE_NOTE + SAVED_GRADES_NOTE);
  press(m.container, "back");
  pick(m.container, "SS2 Student");
  press(m.container, "Continue");
  expect(formNote(m.container)).not.toContain(SAVED_GRADES_NOTE);
});

describe("an administrator", () => {
  const cards = () => qa(m.container, '[role="radio"]').length;
  const open = async () => {
    mockAuth.user = { id: "a1", onboarding_completed: true, account_type: "institution_admin" };
    mockLoad.mockResolvedValue({ source: "account", profile: null });
    m = mount(<AccountTypeGate />);
    await flush();
  };

  it.each([
    ["with a place in an organisation", () => mockSeat.mockResolvedValue({ organizationType: "secondary_school" })],
    ["whose organisation could not be read", () => mockSeat.mockRejectedValue(new Error("offline"))],
  ])("%s is not offered a starting point, only the way back", async (_who, arrange) => {
    arrange();
    await open();
    expect(cards()).toBe(0);
    expect(m.container.textContent).toContain(ADMIN_NO_STARTING_POINT);
    expect(m.container.textContent).toContain("Back to my workspace");
  });

  it("who has left the organisation may choose one", async () => {
    mockSeat.mockResolvedValue(null);
    await open();
    expect(cards()).toBeGreaterThan(0);
    expect(m.container.textContent).not.toContain(ADMIN_NO_STARTING_POINT);
  });

  it("finishing an organisation's own setup keeps that page when the account becomes an administrator's", async () => {
    mockSeat.mockResolvedValue({ organizationType: "secondary_school" });
    mockAuth.user = { id: "a1", onboarding_completed: false, account_type: "pending" };
    mockLoad.mockResolvedValue({ source: "account", profile: null });
    m = mount(<AccountTypeGate />);
    await flush();
    pick(m.container, "Educator / Institution");
    press(m.container, "Continue");
    mockAuth.user = { id: "a1", onboarding_completed: true, account_type: "institution_admin" };
    m.rerender(<AccountTypeGate />);
    await flush();
    expect(m.container.textContent).toBe("organisation setupback");
  });

  it("with a place can still join or set up another organisation, and come back", async () => {
    mockSeat.mockResolvedValue({ organizationType: "secondary_school" });
    await open();
    press(m.container, ANOTHER_ORGANISATION_LABEL);
    expect(m.container.textContent).toBe("organisation setupback");
    expect(mockSaveDraft).toHaveBeenLastCalledWith(expect.objectContaining({ userId: "a1", mode: "educator", choice: "educator" }));
    press(m.container, "back");
    expect(m.container.textContent).toContain(ADMIN_NO_STARTING_POINT);
    press(m.container, ANOTHER_ORGANISATION_LABEL);
    expect(m.container.textContent).toBe("organisation setupback");
  });

  it("stays in the organisation setup when an older student draft arrives late", async () => {
    mockParams.restart = "0";
    let arrive: (d: unknown) => void = () => undefined;
    mockGetDraft.mockReturnValueOnce(new Promise((r) => { arrive = r; }));
    mockSeat.mockResolvedValue({ organizationType: "secondary_school" });
    await open();
    press(m.container, ANOTHER_ORGANISATION_LABEL);
    arrive({ mode: "student", choice: "jamb", studentProfile: { userType: "jamb" } });
    await flush();
    expect(m.container.textContent).toBe("organisation setupback");
  });

  it("is refused although the account signed in before had no place", async () => {
    mockSeat.mockResolvedValue(null);
    await open();
    expect(cards()).toBeGreaterThan(0);
    mockSeat.mockReturnValue(new Promise(() => undefined)); // the next account's answer is still on its way
    mockAuth.user = { id: "a2", onboarding_completed: true, account_type: "institution_admin" };
    m.rerender(<AccountTypeGate />);
    await flush();
    expect(cards()).toBe(0);
    expect(m.container.textContent).toContain(ADMIN_NO_STARTING_POINT);
  });
});
