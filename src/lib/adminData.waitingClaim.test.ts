/** The proof endpoint answers only for a seat or a claim, so it tells a waiting claim from no claim. */
import { adminData } from "./adminData";

const mockRequest = jest.fn();
jest.mock("./api", () => ({ API: {}, request: (...args: unknown[]) => mockRequest(...args) }));

const proof = (status: string) => ({ id: "p1", status, fileName: "letter.pdf", uploadedAt: "2026-12-01" });

it.each([
  ["needs-proof", () => Promise.resolve(null)],
  ["proof-sent", () => Promise.resolve(proof("pending"))],
  ["proof-rejected", () => Promise.resolve(proof("rejected"))],
  ["none", () => Promise.reject(Object.assign(new Error("Link your organisation"), { status: 409 }))],
  ["unknown", () => Promise.reject(Object.assign(new Error("x"), { status: 503 }))],
  ["unknown", () => Promise.reject(new Error("offline"))],
])("reports %s", async (expected, answer) => {
  mockRequest.mockReset().mockImplementation(answer);
  expect(await adminData.getWaitingClaim()).toBe(expected);
  expect(mockRequest).toHaveBeenCalledWith("/api/institutions/verification-proof");
});
