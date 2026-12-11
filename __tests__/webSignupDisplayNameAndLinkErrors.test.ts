import fs from "fs";
import path from "path";
import { checkDisplayName, describeLinkFailure, describeSignupFailure } from "../src/lib/signupFeedback";
import { TERMS_VERSION, PRIVACY_VERSION } from "../src/lib/legal";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, "..", rel), "utf8");

class Api extends Error { constructor(message: string, public status: number) { super(message); } }

describe("web sign-up: optional Name to show", () => {
  it("treats a blank field as valid and sends nothing", () => {
    expect(checkDisplayName("   ")).toEqual({ ok: true, value: undefined });
  });
  it("accepts a nickname and collapses spaces", () => {
    expect(checkDisplayName("  Ada   O'Neil-Smith ")).toEqual({ ok: true, value: "Ada O'Neil-Smith" });
  });
  it.each([
    ["a", /2 to 30/],
    ["x".repeat(31), /2 to 30/],
    ["me@example.com", /contact details/],
    ["www.site", /contact details/],
    ["Ada 08012345678", /digits/],
    ["Ada <3", /letters, numbers/],
    ["12", /at least one letter/],
  ])("rejects %s", (input, message) => {
    const result = checkDisplayName(input);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(message);
  });

  it("is wired into the web signup form and request body, as the optional API field display_name", () => {
    const app = read("web/src/WebApp.tsx");
    expect(app).toContain('id="signup-display-name" label="Name to show" optional');
    expect(app).toContain("display_name: name.ok ? name.value : undefined");
    expect(app).toContain('"signup-last-name", "signup-display-name"');
    expect(app).toContain("maxLength={DISPLAY_NAME_MAX * 2}");
  });
  it("sends the server's current legal versions rather than a stale copy", () => {
    expect(read("web/src/WebApp.tsx")).not.toMatch(/const (TERMS|PRIVACY)_VERSION = "/);
    expect(TERMS_VERSION).toBe("2026-10-29.1");
    expect(PRIVACY_VERSION).toBe("2026-10-29.1");
  });
});

describe("client display-name checks follow the API's character rules", () => {
  const ok = (input: string) => checkDisplayName(input).ok;
  it("counts code points, so astral letters are not falsely blocked", () => {
    expect(ok("\u{10400}".repeat(30))).toBe(true);
    expect(ok("\u{10400}".repeat(31))).toBe(false);
    expect(ok("\u{10400}")).toBe(false);
    expect(ok("\u{10400}\u{10401}")).toBe(true);
  });
  it("allows 4 digits and blocks 5, in any script", () => {
    expect(ok("Ada 1234")).toBe(true);
    expect(ok("Ada 12345")).toBe(false);
    expect(ok("Ada 1 2 3 4 5")).toBe(false);
    expect(ok("Ada \u0661\u0662\u0663\u0664")).toBe(true);
    expect(ok("Ada \u0661\u0662\u0663\u0664\u0665")).toBe(false);
  });
  it("judges a dot-then-letters like the API's Unicode word boundary", () => {
    expect(ok("A.bc\u00e9")).toBe(true);
    expect(ok("A.bc")).toBe(false);
    expect(ok("A.bc d")).toBe(false);
    expect(ok("Mr.ab")).toBe(false);
  });
  it("still allows names with tone marks and apostrophes", () => {
    expect(ok("\u1ecc\u0300l\u00e1d\u00e9j\u00ec")).toBe(true);
    expect(ok("O\u2019Neil-Smith")).toBe(true);
  });
});

describe("web sign-up failures are shown without raw server text", () => {
  it("puts a rejected name on the name field with our own copy", () => {
    const failure = describeSignupFailure(new Api("Please choose a different name.", 400));
    expect(failure.field).toBe("signup-display-name");
    expect(failure.message).toMatch(/different name/);
  });
  it("maps code failures to the code field", () => {
    expect(describeSignupFailure(new Api("Invalid verification code.", 400)).field).toBe("signup-code");
    expect(describeSignupFailure(new Api("Verification code expired. Request a new code.", 400)).field).toBe("signup-code");
  });
  it("never echoes unknown or internal text", () => {
    const failure = describeSignupFailure(new Api('relation "skillup_dev.users" does not exist', 500));
    expect(failure.message).not.toMatch(/relation|skillup_dev/);
    expect(failure.field).toBeUndefined();
  });
  it("only says what the API already says about an existing account", () => {
    expect(describeSignupFailure(new Api("Email already registered. Try Log in instead.", 409)).message).toMatch(/may already exist/);
  });
});

describe("school and claim code failures after sign-up are reported", () => {
  it("is not swallowed in the signup handler", () => {
    const app = read("web/src/WebApp.tsx");
    expect(app).not.toContain(".catch(() => undefined)");
    expect(app).toContain('addSignupLinkNotice(describeLinkFailure("school", e))');
    expect(app).toContain('addSignupLinkNotice(describeLinkFailure("claim", e))');
    expect(app).toContain("<SignupLinkNotice userId={user.id} onOpenMySchool");
  });
  it("renders as an alert with a way to retry", () => {
    const notice = read("web/src/signupLinkNotice.tsx");
    expect(notice).toContain('role="alert"');
    expect(notice).toContain("Open My school");
  });
  it("gives one message for any rejected code and never includes the code or server text", () => {
    const a = describeLinkFailure("claim", new Api("No school matches that code.", 404)).message;
    const b = describeLinkFailure("claim", new Api("Claim code is required.", 400)).message;
    expect(a).toBe(b);
    expect(a).not.toMatch(/No school|required/);
    expect(a).toMatch(/My school/);
  });
  it("distinguishes throttling and service failures", () => {
    expect(describeLinkFailure("school", new Api("Too many incorrect codes.", 429)).message).toMatch(/Too many/);
    expect(describeLinkFailure("school", new Api("Could not affiliate.", 500)).message).toMatch(/just now/);
    expect(describeLinkFailure("school", new Error("Failed to fetch")).message).toMatch(/just now/);
  });
});
