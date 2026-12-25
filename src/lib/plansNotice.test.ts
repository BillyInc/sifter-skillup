import { featureFlags } from "./featureFlags";
import { checkedWriteHeaders } from "./onboardingDraft";
import { PLANS_MAY_STAY_NOTICE, PLANS_STAY_NOTICE, savedPlansNotice } from "./plansNotice";
import { plansData } from "./plansData";
import { getStartingPoint } from "./startingPoint";

jest.mock("./featureFlags", () => ({ featureFlags: { savedPlans: true } }));
jest.mock("./onboardingDraft", () => ({ checkedWriteHeaders: jest.fn() }));
jest.mock("./plansData", () => ({ plansData: { list: jest.fn() } }));
jest.mock("./startingPoint", () => ({ getStartingPoint: jest.fn() }));

const list = plansData.list as jest.Mock;
const start = getStartingPoint as jest.Mock;
const flags = featureFlags as { savedPlans: boolean };

beforeEach(() => {
  jest.clearAllMocks();
  flags.savedPlans = true;
  (checkedWriteHeaders as jest.Mock).mockResolvedValue({ Authorization: "x" });
  start.mockResolvedValue({ userType: "graduate" });
  list.mockResolvedValue({ ok: true, plans: [{}] });
});

it.each(["graduate", "professional"])("tells a %s with plans that they stay", async (userType) => {
  start.mockResolvedValue({ userType });
  expect(await savedPlansNotice("u1")).toEqual({ text: PLANS_STAY_NOTICE, forJsOnly: false });
  expect(PLANS_STAY_NOTICE).toBe("Your saved plans stay in your account. Delete them first if you do not want to keep them.");
});

it.each(["student", "jamb", "senior_secondary", "ss3_secondary", "skilled_worker"])("tells a former one, now %s, only about a move to JS", async (userType) => {
  start.mockResolvedValue({ userType });
  expect(await savedPlansNotice("u1")).toEqual({ text: PLANS_STAY_NOTICE, forJsOnly: true });
  list.mockResolvedValue({ ok: true, plans: [] });
  expect(await savedPlansNotice("u1")).toBeNull();
});

it("says nothing without plans, or when the server has no plans", async () => {
  list.mockResolvedValue({ ok: true, plans: [] });
  expect(await savedPlansNotice("u1")).toBeNull();
  list.mockResolvedValue({ ok: false, reason: "hidden" });
  expect(await savedPlansNotice("u1")).toBeNull();
});

it("does not claim there are plans when they could not be read", async () => {
  list.mockResolvedValue({ ok: false, reason: "offline", message: "" });
  expect(await savedPlansNotice("u1")).toEqual({ text: PLANS_MAY_STAY_NOTICE, forJsOnly: false });
});

it("sends nothing with the flag off or with nobody signed in", async () => {
  flags.savedPlans = false;
  expect(await savedPlansNotice("u1")).toBeNull();
  flags.savedPlans = true;
  expect(await savedPlansNotice(null)).toBeNull();
  expect(start).not.toHaveBeenCalled();
  expect(list).not.toHaveBeenCalled();
});

it.each(["js1", "js2", "js3", "something_new"])("asks for no plans for %s", async (userType) => {
  start.mockResolvedValue({ userType });
  expect(await savedPlansNotice("u1")).toBeNull();
  expect(list).not.toHaveBeenCalled();
});

it("says nothing when the session belongs to someone else", async () => {
  (checkedWriteHeaders as jest.Mock).mockRejectedValue(new Error("changed"));
  expect(await savedPlansNotice("u1")).toBeNull();
  expect(start).not.toHaveBeenCalled();
});
