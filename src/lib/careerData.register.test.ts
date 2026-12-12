const mockRequest = jest.fn();
jest.mock("./api", () => ({ API_READ_TIMEOUT_MS: 1000, request: (...a: unknown[]) => mockRequest(...a) }));
jest.mock("./careerCache", () => ({
  getCached: jest.fn(async () => null), getCachedStale: jest.fn(async () => null), setCached: jest.fn(async () => undefined),
  queueWrite: jest.fn(), cancelQueuedSave: jest.fn(), flushQueue: jest.fn(),
}));
import { careerData } from "./careerData";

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
});
