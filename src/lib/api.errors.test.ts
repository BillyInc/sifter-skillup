/** request() must tell a server RESPONSE (ApiError with a status) from a transport failure. */
jest.mock("react-native", () => ({ Platform: { OS: "web" } }));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null), setItemAsync: jest.fn(), deleteItemAsync: jest.fn(),
}));
jest.mock("./deviceId", () => ({ getOrCreateDeviceId: jest.fn().mockResolvedValue("device-1") }));
jest.mock("./config", () => ({ API_BASE: "https://example.invalid" }));
jest.mock("./logger", () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  logApiCall: jest.fn(),
}));

import { request } from "./api";
import { ApiError } from "./errors";
import { friendlyLoginError } from "./authMessages";
import { CANNOT_REACH, isNetworkFailure } from "./networkFailure";
import { describeCodeRequestFailure, describeSignupFailure } from "./signupFeedback";

function respond(status: number, body: unknown) {
  global.fetch = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as Response) as typeof fetch;
}

describe("request() error typing", () => {
  it("throws an ApiError carrying the status for a 500", async () => {
    respond(500, { success: false, error: "boom" });
    const failure = (await request("/api/career/saved", { method: "POST" }).catch((e: unknown) => e)) as ApiError;
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure.status).toBe(500);
    expect(failure.message).toBe("boom");
  });

  it("keeps the 401 status and a plain-text error body", async () => {
    respond(401, "Unauthorized");
    const failure = (await request("/api/x").catch((e: unknown) => e)) as ApiError;
    expect(failure).toBeInstanceOf(ApiError);
    expect(failure.status).toBe(401);
    expect(failure.message).toBe("Unauthorized");
  });

  it.each(["<html>bad gateway</html>", "\n<!DOCTYPE html><html><body>502</body></html>", "error: <html><head></head></html>", "error: <h1>bad gateway</h1>", { detail: "<html>Forbidden</html>" }, { detail: { message: "<h1>No</h1>" } }, { error: "error: <!DOCTYPE html><html></html>" }])("never shows an HTML page as the message: %s", async (body) => {
    respond(502, body);
    const failure = (await request("/api/x").catch((e: unknown) => e)) as ApiError;
    expect([failure.status, failure.message]).toEqual([502, "Request failed (502)"]);
  });

  it.each(["< 5 attempts remain", { detail: "Use a class < SS3, or write to <help@example.test>." }, { detail: "Add a <i>class</i> first." }])("keeps readable text that has a < in it: %j", async (body) => {
    respond(403, body);
    const failure = (await request("/api/x").catch((e: unknown) => e)) as ApiError;
    expect(failure.message).toBe(typeof body === "string" ? body : body.detail);
  });

  it("does NOT wrap a transport failure (no response)", async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed")) as typeof fetch;
    const failure = (await request("/api/x").catch((e: unknown) => e)) as ApiError;
    expect(failure).not.toBeInstanceOf(ApiError);
    expect(failure).toBeInstanceOf(TypeError);
  });

  const failureOf = async (cause: unknown) => {
    global.fetch = jest.fn().mockRejectedValue(cause) as typeof fetch;
    return (await request("/api/x").catch((e: unknown) => e)) as Error;
  };

  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource.", "Network request failed"])(
    "says a dropped connection in the app's own words, not %s", async (words) => {
      const failure = await failureOf(new TypeError(words));
      expect(failure.message).toBe(CANNOT_REACH);
      expect(isNetworkFailure(failure)).toBe(true);
      expect((failure as { cause?: Error }).cause?.message).toBe(words); // kept for whoever looks into it
      // The forms that have words of their own for this still know it.
      expect(friendlyLoginError(failure)).toMatch(/could not reach the sign-in service/);
      expect(describeSignupFailure(failure).message).toMatch(/could not reach the service/);
      expect(describeCodeRequestFailure(failure)).toMatch(/could not reach the service/);
    });

  it("says so too when the connection drops in the middle of an answer", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => { throw new TypeError("network error"); } }) as typeof fetch;
    await expect(request("/api/x")).rejects.toThrow(CANNOT_REACH);
  });

  it("keeps the words for a request that took too long, and any other failure as it is", async () => {
    expect((await failureOf(Object.assign(new Error("aborted"), { name: "AbortError" }))).message).toBe("The request took too long. Please try again.");
    const other = new Error("Storage is full.");
    expect(await failureOf(other)).toBe(other);
  });

  it("keeps what the server says, even about a network", async () => {
    respond(502, { detail: "The exam service timed out. Your answers are kept." });
    await expect(request("/api/x")).rejects.toMatchObject({ status: 502, message: "The exam service timed out. Your answers are kept." });
  });

  it("returns data on success", async () => {
    respond(200, { success: true, data: { ok: 1 } });
    await expect(request("/api/x")).resolves.toEqual({ ok: 1 });
  });
});
