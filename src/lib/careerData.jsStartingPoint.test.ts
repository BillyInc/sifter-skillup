/** The starting-point POST never carries a JS student's device-only interests. */
const mockRequest = jest.fn(async (..._a: unknown[]) => ({ status: "real", data: null }));
jest.mock("./api", () => ({ __esModule: true, request: (...a: unknown[]) => mockRequest(...a), API: {} }));

import { careerData } from "./careerData";
import type { StartingPointProfile } from "../types/onboarding";

const body = () => JSON.parse((mockRequest.mock.calls[0][1] as { body: string }).body);
beforeEach(() => mockRequest.mockClear());

it("removes interestAreas for js1-js3 and keeps the school", async () => {
  for (const userType of ["js1", "js2", "js3"]) {
    mockRequest.mockClear();
    await careerData.saveStartingPoint({ userType, secondarySchoolName: "S", interestAreas: ["Art"] } as unknown as StartingPointProfile);
    expect(body()).toEqual({ userType, secondarySchoolName: "S" });
  }
});
it("leaves every other profile's body as it was (grades still removed)", async () => {
  await careerData.saveStartingPoint({ userType: "senior_secondary", interestAreas: ["Sciences"], olevelGrades: { A: "A1" } } as unknown as StartingPointProfile);
  expect(body()).toEqual({ userType: "senior_secondary", interestAreas: ["Sciences"] });
});
