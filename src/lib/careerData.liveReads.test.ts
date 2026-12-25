/** Lists that are read live: a failed read is an error to retry, an empty list stays "not published". */
const mockRequest = jest.fn();
jest.mock("./api", () => ({ ...jest.requireActual("./api"), request: (...a: unknown[]) => mockRequest(...a) }));

import { careerData } from "./careerData";

const reads: [string, () => Promise<{ status: string; meta?: { notice?: string } }>][] = [
  ["opportunities", () => careerData.getOpportunities()],
  ["one opportunity", () => careerData.getOpportunity("o-1")],
  ["scholarships", () => careerData.getScholarships()],
  ["application windows", () => careerData.getApplicationWindows()],
  ["one item's notes", () => careerData.getNotes("role", "r-1")],
  ["all notes", () => careerData.getAllNotes()],
  ["pivot suggestions", () => careerData.getPivot("D001")],
  ["programme search", () => careerData.searchProgrammes("law")],
];

describe.each(reads)("%s", (_name, read) => {
  it("is an error when the request fails or the server says it could not read", async () => {
    mockRequest.mockRejectedValueOnce(new Error("offline"));
    const offline = await read();
    expect(offline.status).toBe("error");
    expect(offline.meta?.notice).toMatch(/could not .*try again/i);
    mockRequest.mockResolvedValueOnce({ status: "coming_soon", data: null, meta: { notice: "Notes are temporarily unavailable." } });
    expect((await read()).status).toBe("error");
  });

  it("keeps what the server answers when nothing is published", async () => {
    const answer = { status: "coming_soon", data: null, meta: { notice: "Scholarships are coming soon." } };
    mockRequest.mockResolvedValueOnce(answer);
    expect(await read()).toMatchObject(answer);
  });
});

it("a programme search also gives the names that only JAMB lists", async () => {
  const programmes = [{ id: "p1", name: "Law" }, { id: "j1", name: "Civil Law" }];
  mockRequest.mockResolvedValueOnce({ status: "real", data: { domains: [], roles: [], programmes } });
  expect(await careerData.searchProgrammes("law & order")).toMatchObject({ status: "real", data: programmes });
  expect(mockRequest).toHaveBeenLastCalledWith("/api/career/search?q=law%20%26%20order");
});
