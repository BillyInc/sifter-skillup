import type { EntrepreneurshipRole } from "@/types/entrepreneurship";

const mockRequest = jest.fn();
jest.mock("./api", () => ({ request: (...args: unknown[]) => mockRequest(...args) }));

import { entrepreneurshipData } from "./entrepreneurshipData";

const role = (id: string, over: Partial<EntrepreneurshipRole> = {}): EntrepreneurshipRole => ({
  id, title: id, roleType: "documented", summary: "", domainIds: ["D001"], ventureModes: ["service"], lenses: ["digitize"],
  entryModes: [], capabilityLayers: [], partnerRequirements: [], regulationNotes: [], nigeriaContext: "", globalContext: "",
  evidence: { status: "verified", sources: [] }, marketSignals: [], ...over,
});

beforeEach(() => mockRequest.mockReset());

describe("getOpportunityMap", () => {
  it("reports a failed request as an error with no data", async () => {
    mockRequest.mockRejectedValue(new Error("offline"));
    const state = await entrepreneurshipData.getOpportunityMap({ domainId: "D001" });
    expect(state.status).toBe("error");
    expect(state.data).toBeNull();
    expect(state.meta?.notice).toMatch(/could not load build ideas/i);
  });

  it("passes the API answer through unchanged", async () => {
    const answer = { status: "coming_soon", data: null };
    mockRequest.mockResolvedValue(answer);
    await expect(entrepreneurshipData.getOpportunityMap()).resolves.toBe(answer);
    expect(mockRequest).toHaveBeenCalledWith("/api/entrepreneurship/opportunity-map");
  });

  it("sends the chosen domain", async () => {
    mockRequest.mockResolvedValue({ status: "coming_soon", data: null });
    await entrepreneurshipData.getOpportunityMap({ domainId: "D001" });
    expect(mockRequest).toHaveBeenCalledWith("/api/entrepreneurship/opportunity-map?entry_mode=domain&domain_id=D001");
  });
});

describe("filters", () => {
  const rows = [role("a"), role("b", { domainIds: ["D002"], ventureModes: ["trade"], lenses: ["digitize"] })];

  it("narrows by domain, way of working and kind", () => {
    const ids = (f: Parameters<typeof entrepreneurshipData.filterRoles>[1]) => entrepreneurshipData.filterRoles(rows, f).map((r) => r.id);
    expect(ids({ domainId: null, ventureModes: [], lenses: [] })).toEqual(["a", "b"]);
    expect(ids({ domainId: "D002", ventureModes: [], lenses: [] })).toEqual(["b"]);
    expect(ids({ domainId: null, ventureModes: ["service"], lenses: [] })).toEqual(["a"]);
    expect(ids({ domainId: null, ventureModes: [], lenses: ["adapt"] })).toEqual([]);
  });

  it("offers only options found in the rows, and none when there is no choice to make", () => {
    expect(entrepreneurshipData.filterOptions(rows)).toEqual({ ventureModes: ["service", "trade"], lenses: [] });
    expect(entrepreneurshipData.filterOptions([])).toEqual({ ventureModes: [], lenses: [] });
  });
});
