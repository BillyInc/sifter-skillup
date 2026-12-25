const mockRequest = jest.fn();
jest.mock("./api", () => ({ API_READ_TIMEOUT_MS: 1000, request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("./careerCache", () => ({
  getCached: jest.fn(async () => null), getCachedStale: jest.fn(async () => null), setCached: jest.fn(async () => undefined),
  queueWrite: jest.fn(), cancelQueuedSave: jest.fn(), flushQueue: jest.fn(),
}));
import { getCached } from "./careerCache";
import { careerData } from "./careerData";
import { ApiError } from "./errors";

describe("careerData.registerAdmissionSchool", () => {
  beforeEach(() => { mockRequest.mockReset().mockResolvedValue({ status: "real", data: { id: "1" }, meta: {} }); });
  it("sends the given headers as-is on the POST", async () => {
    await careerData.registerAdmissionSchool("Name", "secondary_school", "12 Road", { Authorization: "Bearer t" });
    const [url, init] = mockRequest.mock.calls[0];
    expect(url).toBe("/api/student/schools/register");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ Authorization: "Bearer t" });
    expect(JSON.parse(init.body)).toEqual({ name: "Name", institutionType: "secondary_school", address: "12 Road" });
  });
  it("adds no headers option when none are given", async () => {
    await careerData.registerAdmissionSchool("Name", "secondary_school");
    expect(mockRequest.mock.calls[0][1]).not.toHaveProperty("headers");
  });
  it("passes on why the server refuses a name, and keeps other failures general", async () => {
    const said = "This is another spelling of Bayero University, Kano. Choose that name from the list.";
    const general = "We could not add that institution right now.";
    for (const [error, notice] of [
      [new ApiError(said, 409), said],
      [new ApiError("Enter a valid institution name and type.", 200), "Enter a valid institution name and type."],
      [new ApiError("", 409), general],
      [new ApiError("Internal error", 500), general],
      [new Error("Network request failed"), general],
    ] as const) {
      mockRequest.mockRejectedValueOnce(error);
      expect(await careerData.registerAdmissionSchool("BEYARO", "university")).toMatchObject({ status: "coming_soon", meta: { notice } });
    }
  });
});

it("does not use the university lists that an earlier version kept on the device", async () => {
  mockRequest.mockResolvedValue({ status: "real", data: [], meta: {} });
  await careerData.searchAdmissionSchools("Lagos");
  await careerData.getSchoolProgrammes("s", "Law", "Arts");
  await careerData.getSchoolFaculties("s");
  await careerData.getJambProgrammeSchools("j");
  expect((getCached as jest.Mock).mock.calls.map(([key]) => key)).toEqual([
    "admission-schools:v2:university:lagos", "school-programmes:v2:s:arts:law", "school-faculties:v2:s", "jamb-programme-schools:v2:j",
  ]);
});
