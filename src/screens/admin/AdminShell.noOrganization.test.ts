/** The menu without a confirmed organisation lists only what is the same for every type. */
import type { EducatorProfile } from "@/types/institution";
import { navGroupsFor } from "./AdminShell";

jest.mock("expo-router", () => ({}));
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({}) }));

const keys = (profile: EducatorProfile | null, staff = false) => navGroupsFor(profile, staff).flatMap((group) => group.items.map((item) => item.key));

it("shows no student, session, home, peer or report row, and no empty heading", () => {
  expect(keys(null).sort()).toEqual(["explore", "feedback", "market-intelligence", "profile", "verify"]);
  expect(navGroupsFor(null, false).every((group) => group.items.length > 0)).toBe(true);
});

it("shows the full menu again once the organisation is confirmed", () => {
  expect(keys({ organizationType: "secondary_school", role: "owner" } as EducatorProfile)).toEqual(expect.arrayContaining(["guidance", "students"]));
  expect(keys({ organizationType: "tutorial_centre", role: "owner", providerSessionOnly: true } as EducatorProfile)).toEqual(expect.arrayContaining(["session", "jamb-accounts"]));
  expect(keys({ organizationType: "university", role: "owner" } as EducatorProfile)).toContain("dashboard");
});

it("lists for staff without a seat only the pages that work without an organisation", () => {
  expect(keys(null, true).sort()).toEqual(["account-settings", "explore", "feedback", "learning-interest", "market-intelligence", "organisation-reviews"]);
  expect(keys({ organizationType: "secondary_school", role: "owner" } as EducatorProfile, true)).toEqual(expect.arrayContaining(["guidance", "students", "verify"]));
});
