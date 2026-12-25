/** A failed skill coverage request is a failure to try again, not data that is on its way. */
import { request } from "@/lib/api";
import { adminData } from "@/lib/adminData";
import { CANNOT_REACH } from "@/lib/networkFailure";

jest.mock("@/lib/api", () => ({ request: jest.fn(), API: { getToken: async () => null } }));

it.each([
  ["the server refuses", new Error("Internal detail"), "We could not load programme skill coverage. Please try again."],
  ["there is no connection", new TypeError("Failed to fetch"), CANNOT_REACH],
])("says so when %s", async (_when, failure, notice) => {
  (request as jest.Mock).mockRejectedValue(failure);
  expect(await adminData.getProgrammeSkillCoverage("j1")).toEqual({ status: "error", data: null, meta: { notice } });
});
