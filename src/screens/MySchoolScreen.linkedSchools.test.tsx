/**
 * A student who shared their progress must find the way to stop when they come
 * back: the linked schools come from the server, not from this visit only.
 */
import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { ThemeProvider } from "@/theme";

const mockRouter = { replace: jest.fn(), setParams: jest.fn() };
let mockFocus: () => void = () => undefined;
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => mockRouter, useLocalSearchParams: () => ({}),
    useFocusEffect: (cb: () => void) => { mockFocus = cb; useEffect(cb, [cb]); },
  };
});
let mockToken: string | null;
jest.mock("@/lib/api", () => ({ request: jest.fn(), API: { getToken: async () => mockToken } }));
let mockUser: { id: string; auth_provider: string };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser, refreshUser: jest.fn() }) }));
const mockAffiliations = jest.fn();
jest.mock("@/lib/careerData", () => ({ careerData: { getMyAffiliations: () => mockAffiliations() } }));
const mockReader = jest.fn();
jest.mock("@/lib/startingPoint", () => ({ readStartingPoint: (...a: unknown[]) => mockReader(...a) }));
const mockApi = {
  listConsentRequests: jest.fn(), respondToConsentRequest: jest.fn(), affiliate: jest.fn(), claim: jest.fn(),
  grantConsent: jest.fn(), revokeConsent: jest.fn(),
};
jest.mock("@/lib/provisioningData", () => ({
  studentAccountApi: new Proxy({}, { get: (_t, name: string) => (...a: unknown[]) => (mockApi as Record<string, jest.Mock>)[name](...a) }),
}));

/* eslint-disable import/first */
import MySchoolScreen from "./MySchoolScreen";
/* eslint-enable import/first */

const real = (...names: string[]) => ({ status: "real", data: names.map((n) => ({ id: `a-${n}`, schoolId: n, schoolName: `${n} School`, verificationLevel: "code_verified" })) });
const page = () => <ThemeProvider><MySchoolScreen /></ThemeProvider>;
const open = async () => {
  const view = render(page());
  await act(async () => undefined);
  return view;
};
/** A sign-in the app can read: its owner is in the token. */
const signIn = (id: string) => {
  mockToken = `h.${Buffer.from(JSON.stringify({ sub: id })).toString("base64url")}.s`;
  mockUser = { id, auth_provider: "email" };
  return { Authorization: `Bearer ${mockToken}` };
};
const press = async (label: string) => { await act(async () => { fireEvent.press(screen.getByLabelText(label)); }); };
const chosen = (label: string) => screen.getByLabelText(label).props.accessibilityState.selected;

beforeEach(() => {
  jest.clearAllMocks();
  signIn("u1");
  mockAffiliations.mockResolvedValue(real("Hill"));
  mockReader.mockResolvedValue({ answered: true, profile: { userType: "senior_secondary" } });
  mockApi.listConsentRequests.mockResolvedValue([]);
  for (const name of ["respondToConsentRequest", "claim", "grantConsent", "revokeConsent"] as const) mockApi[name].mockResolvedValue(undefined);
});

it("shows each linked school with its sharing choice on opening, and claims no answer it does not have", async () => {
  mockAffiliations.mockResolvedValue(real("Hill", "Lake"));
  await open();
  for (const name of ["Hill School", "Lake School"]) {
    expect(screen.getByText(`Linked to ${name}.`)).toBeTruthy();
    expect(chosen(`Share my progress with ${name}`)).toBe(false);
    expect(chosen(`Keep private from ${name}`)).toBe(false);
  }
  expect(screen.getAllByText(/it stays on until you press Keep private/)).toHaveLength(2);
  expect(screen.queryByText(/Sharing is on/)).toBeNull();
  expect(screen.getByPlaceholderText("School code")).toBeTruthy();
});

it("says what sharing opens, before the student shares", async () => {
  const all = "your whole saved path and your career report: your current route, your saved versions and the routes kept automatically, including guidance kept from another school.";
  mockApi.listConsentRequests.mockResolvedValue([
    { id: "r1", schoolId: "Lake", schoolName: "Lake School", scope: "progress" },
    { id: "r2", schoolId: "Bay", schoolName: "Bay School", scope: "contact" },
  ]);
  await open();
  expect(screen.getByText(`This lets Hill School see ${all} You can turn it off anytime.`)).toBeTruthy();
  // A request to be contacted opens none of it.
  expect(screen.getAllByText(`Share lets it see ${all}`)).toHaveLength(1);
});

it("Keep private ends every kind of sharing with that school only", async () => {
  mockAffiliations.mockResolvedValue(real("Hill", "Lake"));
  await open();
  await press("Keep private from Lake School");
  expect(mockApi.revokeConsent.mock.calls.map((c) => c.slice(0, 2).join(" ")).sort()).toEqual(["Lake contact", "Lake full", "Lake progress"]);
  expect(chosen("Keep private from Lake School")).toBe(true);
  expect(chosen("Keep private from Hill School")).toBe(false);
  expect(screen.getByText("Private. Your school only sees anonymous totals.")).toBeTruthy();
  await press("Share my progress with Lake School");
  expect(mockApi.grantConsent).toHaveBeenCalledWith("Lake", "progress", signIn("u1"));
  expect(screen.getByText("Sharing is on. Your school can see your progress.")).toBeTruthy();
});

it("says so when a change fails, and stops claiming the earlier answer", async () => {
  await open();
  await press("Share my progress with Hill School");
  mockApi.revokeConsent.mockImplementation(async (_id: string, scope: string) => { if (scope === "contact") throw new Error("500"); });
  await press("Keep private from Hill School");
  expect(screen.getByText("That did not go through. Please try again.")).toBeTruthy();
  expect(chosen("Share my progress with Hill School")).toBe(false);
  expect(chosen("Keep private from Hill School")).toBe(false);
  mockApi.revokeConsent.mockResolvedValue(undefined);
  await press("Keep private from Hill School");
  expect(screen.queryByText("That did not go through. Please try again.")).toBeNull();
  expect(chosen("Keep private from Hill School")).toBe(true);
});

it("offers a retry when the linked schools cannot be read", async () => {
  mockAffiliations.mockResolvedValue({ status: "coming_soon", data: null });
  await open();
  expect(screen.getByText("We could not check your linked schools.")).toBeTruthy();
  mockAffiliations.mockResolvedValue(real("Hill"));
  await act(async () => { fireEvent.press(screen.getByText("Try again")); });
  expect(screen.queryByText("We could not check your linked schools.")).toBeNull();
  expect(screen.getByText("Linked to Hill School.")).toBeTruthy();
});

it("a newly linked school is added once, without saying whether sharing is on", async () => {
  mockApi.affiliate.mockResolvedValue({ schoolId: "Lake", schoolName: "Lake School" });
  await open();
  mockAffiliations.mockResolvedValue(real("Hill", "Lake"));
  for (let i = 0; i < 2; i += 1) {
    fireEvent.changeText(screen.getByPlaceholderText("School code"), "LAKE-1");
    await act(async () => { fireEvent.press(screen.getByText("Link school")); });
  }
  expect(screen.getAllByText("Linked to Lake School.")).toHaveLength(1);
  expect(screen.getByText("Linked to Hill School.")).toBeTruthy();
  expect(chosen("Keep private from Lake School")).toBe(false);
});

it("a slow first answer does not take away a school linked meanwhile", async () => {
  let late: (v: unknown) => void = () => undefined;
  mockAffiliations.mockImplementationOnce(() => new Promise((r) => { late = r; }));
  mockAffiliations.mockResolvedValue(real("Hill", "Lake"));
  mockApi.affiliate.mockResolvedValue({ schoolId: "Lake", schoolName: "Lake School" });
  await open();
  fireEvent.changeText(screen.getByPlaceholderText("School code"), "LAKE-1");
  await act(async () => { fireEvent.press(screen.getByText("Link school")); });
  await act(async () => { late(real("Hill")); });
  expect(screen.getByText("Linked to Lake School.")).toBeTruthy();
  expect(screen.getByText("Linked to Hill School.")).toBeTruthy();
});

it("reads the schools and requests again when the page is returned to", async () => {
  await open();
  await press("Keep private from Hill School");
  mockAffiliations.mockResolvedValue(real("Hill", "Lake"));
  mockApi.listConsentRequests.mockResolvedValue([{ id: "r1", schoolId: "Lake", schoolName: "Lake School", scope: "full" }]);
  await act(async () => { mockFocus(); });
  expect(screen.getByText("Linked to Lake School.")).toBeTruthy();
  expect(screen.getByText("School permission requests")).toBeTruthy();
  expect(chosen("Keep private from Hill School")).toBe(true);
});

it("a change stays with the person who made it when someone else signs in half-way", async () => {
  const view = await open();
  const first = signIn("u1");
  let answer: () => void = () => undefined;
  mockApi.revokeConsent.mockImplementationOnce(() => new Promise<void>((r) => { answer = r; }));
  await press("Keep private from Hill School");
  signIn("u2");
  view.rerender(page());
  await act(async () => { answer(); });
  expect(mockApi.revokeConsent.mock.calls.map((c) => c[2])).toEqual([first, first, first]);
  // The second person made no choice, so none is shown to them.
  expect(chosen("Keep private from Hill School")).toBe(false);
});

it("changes nothing when this page belongs to someone who is no longer signed in", async () => {
  const page1 = mockUser;
  await open();
  const other = signIn("u2").Authorization.slice(7);
  mockUser = page1;
  for (const token of [other, null]) {
    mockToken = token;
    await press("Keep private from Hill School");
    await press("Share my progress with Hill School");
    expect(screen.getByText("That did not go through. Please try again.")).toBeTruthy();
  }
  expect(mockApi.revokeConsent).not.toHaveBeenCalled();
  expect(mockApi.grantConsent).not.toHaveBeenCalled();
});

it("claiming an account shows the school that made it", async () => {
  mockAffiliations.mockResolvedValue(real());
  await open();
  mockAffiliations.mockResolvedValue(real("Hill"));
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "HILL-SS1-ABC");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(screen.getByText("Linked to Hill School.")).toBeTruthy();
});

it("agreeing to a school's request shows sharing as on", async () => {
  mockApi.listConsentRequests.mockResolvedValueOnce([{ id: "r1", schoolId: "Hill", schoolName: "Hill School", scope: "full" }]);
  await open();
  await act(async () => { fireEvent.press(screen.getAllByText("Share")[0]); });
  expect(chosen("Share my progress with Hill School")).toBe(true);
});

it("the next person on this device never sees the last one's schools, even from a late answer", async () => {
  let late: (v: unknown) => void = () => undefined;
  mockAffiliations.mockResolvedValueOnce(real("Hill"));
  const view = await open();
  await press("Share my progress with Hill School");
  mockAffiliations.mockImplementationOnce(() => new Promise((r) => { late = r; }));
  signIn("u2");
  view.rerender(page());
  await act(async () => undefined);
  expect(screen.queryByText("Linked to Hill School.")).toBeNull();
  mockAffiliations.mockResolvedValueOnce(real("Lake"));
  signIn("u3");
  view.rerender(page());
  await act(async () => { late(real("Hill")); });
  expect(screen.queryByText("Linked to Hill School.")).toBeNull();
  expect(screen.getByText("Linked to Lake School.")).toBeTruthy();
});

it("a guest is not asked for linked schools", async () => {
  mockUser = { id: "g1", auth_provider: "guest" };
  await open();
  expect(mockAffiliations).not.toHaveBeenCalled();
  expect(within(screen.getByText("Link your school").parent!.parent!).queryByText(/Linked to/)).toBeNull();
});

it("asks for the claim code only, and shows the reason when it cannot be used yet", async () => {
  await open();
  expect(screen.queryByPlaceholderText(/phone/i)).toBeNull();
  expect(screen.queryByPlaceholderText(/email/i)).toBeNull();
  expect(screen.getByText(/You keep signing in the way you do now\./)).toBeTruthy();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), " HILL-SS2-1 ");
  mockApi.claim.mockRejectedValueOnce(new Error("Create an account with your email first."));
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(screen.getByText("Create an account with your email first.")).toBeTruthy();
  expect(screen.getByPlaceholderText("Claim code").props.value).toBe(" HILL-SS2-1 ");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(mockApi.claim.mock.calls).toEqual([[{ code: "HILL-SS2-1" }], [{ code: "HILL-SS2-1" }]]);
  expect(screen.getByText("Your account is now yours. You're all set.")).toBeTruthy();
});

it("tells a guest that an account comes first, and takes the code to sign-up", async () => {
  mockUser = { id: "g1", auth_provider: "guest" };
  await open();
  expect(screen.getByText(/You will create an account first\./)).toBeTruthy();
  expect(screen.queryByText(/You keep signing in/)).toBeNull();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "HILL-SS2-1");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(mockApi.claim).not.toHaveBeenCalled();
  expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/signup?claim=HILL-SS2-1");
});

describe("a JS student", () => {
  const RULE = "Only a secondary school can see a JS1, JS2 or JS3 student by name, and only on its student list.";
  const LIST = "you on its student list: your name, the class a school recorded for you and whether career guidance is saved for you. It can open your saved path and career report only once a school records you in SS1, SS2 or SS3.";
  const linked = (institutionType: string | null) => ({ status: "real", data: [{ id: "a", schoolId: "Hill", schoolName: "Hill School", institutionType }] });
  const request = { id: "r1", schoolId: "Hill", schoolName: "Hill School", scope: "progress" };

  it.each(["tutorial_centre", "university", null])("is not told that an organisation of type %s can see their progress", async (type) => {
    mockReader.mockResolvedValue({ answered: true, profile: { userType: "js2" } });
    mockAffiliations.mockResolvedValue(linked(type));
    mockApi.listConsentRequests.mockResolvedValue([request]);
    await open();
    expect(screen.getAllByText(RULE)).toHaveLength(2); // the linked school and its request
    expect(screen.queryByText(/whole saved path|can see your progress|Share your individual|Share lets it see|This lets/)).toBeNull();
    expect(screen.queryByText("Share")).toBeNull();
    expect(screen.getByText("Hill School only sees anonymous totals. If you shared before, press Keep private to end that.")).toBeTruthy();
    await press("Keep private from Hill School");
    expect(mockApi.revokeConsent).toHaveBeenCalledTimes(3);
    expect(screen.getByText("Private. Your school only sees anonymous totals.")).toBeTruthy();
  });

  it("known only from the school's record is treated the same", async () => {
    mockReader.mockResolvedValue({ answered: true, profile: null, schoolRecord: { schoolId: "Lake", stage: "js1" } });
    mockAffiliations.mockResolvedValue(linked("tutorial_centre"));
    await open();
    expect(screen.queryByText("Share")).toBeNull();
  });

  it("a claimed card that changes the recorded class changes the page at once", async () => {
    mockReader.mockResolvedValue({ answered: true, profile: null, schoolRecord: { schoolId: "Hill", stage: "js2" } });
    mockAffiliations.mockResolvedValue(linked("secondary_school"));
    await open();
    expect(screen.getByText("Let Hill School see you on its student list?")).toBeTruthy();
    mockReader.mockResolvedValue({ answered: true, profile: null, schoolRecord: { schoolId: "Hill", stage: "ss2" } });
    fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "HILL-1");
    fireEvent.press(screen.getByText("Claim my account"));
    await act(async () => undefined);
    expect(await screen.findByText("Share your individual progress with Hill School?")).toBeTruthy();
  });

  it("is told that a secondary school gets a line of its list, not the saved path or report", async () => {
    mockReader.mockResolvedValue({ answered: true, profile: { userType: "js2" } });
    mockAffiliations.mockResolvedValue(linked("secondary_school"));
    mockApi.listConsentRequests.mockResolvedValue([request]);
    await open();
    expect(screen.getByText("Let Hill School see you on its student list?")).toBeTruthy();
    expect(screen.getByText(`This lets Hill School see ${LIST} You can turn it off anytime.`)).toBeTruthy();
    expect(screen.getByText(`Share lets it see ${LIST}`)).toBeTruthy(); // its request
    expect(screen.queryByText(/whole saved path/)).toBeNull();
    await press("Share with Hill School");
    expect(mockApi.grantConsent).toHaveBeenCalledWith("Hill", "progress", expect.anything());
    expect(screen.getByText("Sharing is on. Your school can see you on its student list.")).toBeTruthy();
  });

  it.each(["senior_secondary", "ss3_secondary", "jamb"])("a student at stage %s still reads that the path and report open", async (userType) => {
    mockReader.mockResolvedValue({ answered: true, profile: { userType } });
    mockAffiliations.mockResolvedValue(linked("secondary_school"));
    await open();
    expect(screen.getByText(/^This lets Hill School see your whole saved path and your career report/)).toBeTruthy();
    expect(screen.queryByText(/student list/)).toBeNull();
  });

  it("a request from a school that is not on the list states the rule beside what sharing gives", async () => {
    mockReader.mockResolvedValue({ answered: true, profile: { userType: "js2" } });
    mockAffiliations.mockResolvedValue({ status: "real", data: [] });
    mockApi.listConsentRequests.mockResolvedValue([request]);
    await open();
    expect(screen.getByText(`Share lets it see ${LIST} ${RULE}`)).toBeTruthy();
  });

  it.each(["tutorial_centre", "secondary_school"])("while the stage cannot be read, the page promises nothing (%s)", async (type) => {
    mockReader.mockResolvedValue({ answered: false, profile: null });
    mockAffiliations.mockResolvedValue(linked(type));
    await open();
    expect(screen.getByText(new RegExp(RULE))).toBeTruthy();
    await press("Share my progress with Hill School");
    expect(screen.getByText("Sharing is on.")).toBeTruthy();
  });

  it("the next account's stage is read for itself", async () => {
    mockReader.mockResolvedValue({ answered: true, profile: { userType: "js2" } });
    mockAffiliations.mockResolvedValue(linked("tutorial_centre"));
    const view = await open();
    let answer: (value: unknown) => void = () => undefined;
    mockReader.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    signIn("u2");
    view.rerender(page());
    await act(async () => undefined);
    expect(screen.getByText("Share your individual progress with Hill School?")).toBeTruthy(); // not read yet
    await act(async () => answer({ answered: true, profile: { userType: "jamb" } }));
    expect(screen.queryByText(new RegExp(RULE))).toBeNull();
    await press("Share my progress with Hill School");
    expect(screen.getByText("Sharing is on. Your school can see your progress.")).toBeTruthy();
  });
});

it("after a claim, shows the success and brings the button back with the next code", async () => {
  await open();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "CARD-1");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(screen.getByText("Your account is now yours. You're all set.")).toBeTruthy();
  expect(screen.queryByText("Claim my account")).toBeNull();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "CARD-2");
  expect(screen.getByText("Claim my account")).toBeTruthy();
});

it.each([
  ["after it", false], ["before the answer arrives", true],
])("a claim's success is not shown to the next person who signs in %s", async (_name, late) => {
  let answer: () => void = () => undefined;
  if (late) mockApi.claim.mockImplementationOnce(() => new Promise<void>((r) => { answer = r; }));
  const view = await open();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "CARD-1");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  signIn("u2");
  view.rerender(page());
  await act(async () => { answer(); });
  expect(screen.queryByText("Your account is now yours. You're all set.")).toBeNull();
  expect(screen.getByText(/If your school set up an account for you/)).toBeTruthy();
  expect(screen.getByText("Claim my account")).toBeTruthy();
});

it("a claim that failed is not shown to the next person, and a guest's code is still there after they sign up", async () => {
  mockApi.claim.mockRejectedValueOnce(new Error("That code is not valid."));
  const view = await open();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "CARD-1");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  expect(screen.getByText("That code is not valid.")).toBeTruthy();
  signIn("u2");
  view.rerender(page());
  await act(async () => undefined);
  expect(screen.queryByText("That code is not valid.")).toBeNull();
  expect(screen.getByPlaceholderText("Claim code").props.value).toBe("CARD-1");
});

it("a claim that fails after the next person has signed in is not shown to them", async () => {
  let refuse: (cause: Error) => void = () => undefined;
  mockApi.claim.mockImplementationOnce(() => new Promise<void>((_, reject) => { refuse = reject; }));
  const view = await open();
  fireEvent.changeText(screen.getByPlaceholderText("Claim code"), "CARD-1");
  await act(async () => { fireEvent.press(screen.getByText("Claim my account")); });
  signIn("u2");
  view.rerender(page());
  await act(async () => { refuse(new Error("That code is not valid.")); });
  expect(screen.queryByText("That code is not valid.")).toBeNull();
  expect(screen.getByText("Claim my account")).toBeTruthy();
});
