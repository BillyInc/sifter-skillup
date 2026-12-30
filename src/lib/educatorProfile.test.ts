/** The organisation comes from the server; anything stored on the device loses. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearAllDeviceUserData } from "./localUserState";
import { ORGANIZATION_TIMEOUT_MS, clearEducatorProfile, getEducatorProfile, needsSecurityCode, saveEducatorProfile, typedOrganizationName } from "./educatorProfile";
import { SessionChangedError } from "./onboardingDraft";
import type { EducatorProfile } from "../types/institution";

const mockRequest = jest.fn();
const mockChecked = jest.fn();
jest.mock("./api", () => ({ API: {}, request: (...args: unknown[]) => mockRequest(...args) }));
jest.mock("./onboardingDraft", () => ({
  ...jest.requireActual("./onboardingDraft"),
  checkedWriteHeaders: (...args: unknown[]) => mockChecked(...args),
}));

const team = (type: string, role = "owner", userId = "u1", extra: object = {}) => ({
  organization: { id: `org-${type}`, type, name: "Short", officialName: `Official ${type}`, verificationStatus: "verified", ...extra },
  members: [{ userId: "someone-else", role: "owner" }, { userId, role }],
});
const KEY = "@levelup_educator_profile_v1:u1";

beforeEach(async () => {
  mockRequest.mockReset();
  mockChecked.mockReset().mockResolvedValue({ Authorization: "Bearer checked" });
  await AsyncStorage.clear();
  await clearEducatorProfile("u1");
});

it.each([
  ["secondary_school", "owner", "institution_admin", false],
  ["tutorial_centre", "owner", "institution_admin", true],
  ["jamb_cafe", "owner", "institution_admin", true],
  ["university", "dean", "institution_admin", false],
  ["secondary_school", "data_viewer", "educator", false],
])("rebuilds a %s %s seat with nothing stored", async (type, role, accountType, providerSessionOnly) => {
  mockRequest.mockResolvedValue(team(type, role));
  expect(await getEducatorProfile("u1")).toMatchObject({
    organizationType: type, organizationId: `org-${type}`, organizationName: `Official ${type}`, role, accountType, providerSessionOnly, verificationStatus: "verified",
  });
  expect(mockRequest).toHaveBeenCalledWith("/api/institutions/me/team", { headers: { Authorization: "Bearer checked" }, timeoutMs: ORGANIZATION_TIMEOUT_MS });
  expect(ORGANIZATION_TIMEOUT_MS).toBeLessThanOrEqual(20_000);
});

it("lets the server win over a stored profile", async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ organizationType: "secondary_school", role: "owner", organizationId: "org-tutorial_centre", organizationName: "Typed", verificationStatus: "unverified", registryCode: "RC-1" }));
  mockRequest.mockResolvedValue(team("tutorial_centre", "data_viewer"));
  expect(await getEducatorProfile("u1")).toMatchObject({ organizationType: "tutorial_centre", role: "data_viewer", organizationName: "Official tutorial_centre", verificationStatus: "verified", registryCode: "RC-1" });
});

it("does not carry a typed registry code over to another organisation", async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ organizationId: "org-other", registryCode: "RC-1" }));
  mockRequest.mockResolvedValue(team("university"));
  expect((await getEducatorProfile("u1"))?.registryCode).toBeUndefined();
});

it.each([
  ["the request fails", () => mockRequest.mockRejectedValue(new Error("offline"))],
  ["the type is not one we know", () => mockRequest.mockResolvedValue(team("polytechnic"))],
  ["the type is missing", () => mockRequest.mockResolvedValue(team(undefined as never))],
  ["there are members but no organisation", () => mockRequest.mockResolvedValue({ ...team("secondary_school"), organization: null })],
  ["the seat list could not be read", () => mockRequest.mockResolvedValue({ ...team("secondary_school"), members: [] })],
])("rejects, whatever is stored, when %s; then asks again", async (_name, fail) => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ organizationType: "secondary_school", role: "owner" }));
  fail();
  await expect(getEducatorProfile("u1")).rejects.toThrow();
  mockRequest.mockResolvedValue(team("university"));
  expect((await getEducatorProfile("u1"))?.organizationType).toBe("university");
});

it("answers null without an active seat, whatever is stored, and does not keep that answer", async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify({ organizationType: "secondary_school", role: "owner" }));
  mockRequest.mockResolvedValue({ organization: null, members: [] });
  expect(await getEducatorProfile("u1")).toBeNull();
  mockRequest.mockResolvedValue(team("university"));
  expect((await getEducatorProfile("u1"))?.organizationType).toBe("university");
});

it("leaves the role out when the seat is past the first page of a large team", async () => {
  mockRequest.mockResolvedValue({ ...team("secondary_school"), members: Array.from({ length: 200 }, (_, i) => ({ userId: `m${i}`, role: "owner" })) });
  const profile = await getEducatorProfile("u1");
  expect(profile?.role).toBeUndefined();
  expect(profile?.accountType).toBe("educator");
});

it("asks once for every screen, and again on refresh", async () => {
  mockRequest.mockResolvedValue(team("university"));
  await Promise.all([getEducatorProfile("u1"), getEducatorProfile("u1")]);
  await getEducatorProfile("u1");
  expect(mockRequest).toHaveBeenCalledTimes(1);
  mockRequest.mockResolvedValue(team("university", "data_viewer"));
  expect((await getEducatorProfile("u1", { refresh: true }))?.role).toBe("data_viewer");
  expect((await getEducatorProfile("u1"))?.role).toBe("data_viewer");
});

it("never gives one account another account's organisation", async () => {
  let answerFirst: (value: unknown) => void = () => undefined;
  mockRequest.mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve; }));
  const first = getEducatorProfile("u1");
  mockRequest.mockResolvedValue(team("tutorial_centre", "owner", "u2"));
  expect((await getEducatorProfile("u2"))?.organizationType).toBe("tutorial_centre");
  await Promise.resolve();
  answerFirst(team("university"));
  await first;
  expect((await getEducatorProfile("u2"))?.organizationType).toBe("tutorial_centre");
  expect(mockRequest).toHaveBeenCalledTimes(2);
});

it("asks nothing when the browser session belongs to another account", async () => {
  mockChecked.mockRejectedValue(new SessionChangedError());
  await expect(getEducatorProfile("u1")).rejects.toBeInstanceOf(SessionChangedError);
  expect(mockRequest).not.toHaveBeenCalled();
});

it("forgets the answer at sign-out, and after onboarding saves a new organisation", async () => {
  mockRequest.mockResolvedValue(team("university"));
  await getEducatorProfile("u1");
  await clearAllDeviceUserData("u1");
  mockRequest.mockResolvedValue(team("secondary_school"));
  expect((await getEducatorProfile("u1"))?.organizationType).toBe("secondary_school");
  await saveEducatorProfile({ organizationType: "secondary_school" } as EducatorProfile, "u1");
  mockRequest.mockResolvedValue(team("tutorial_centre"));
  expect((await getEducatorProfile("u1"))?.organizationType).toBe("tutorial_centre");
});

it("keeps the typed name for its own account only, until sign-out", async () => {
  await saveEducatorProfile({ organizationType: "secondary_school", organizationName: " My New School " } as EducatorProfile, "u1");
  await AsyncStorage.setItem("@levelup_educator_profile_v1", JSON.stringify({ organizationName: "Somebody else's" }));
  expect(await typedOrganizationName("u1")).toBe("My New School");
  expect(await typedOrganizationName("u2")).toBeNull();
  expect(await typedOrganizationName("")).toBeNull();
  await clearAllDeviceUserData("u1");
  expect(await typedOrganizationName("u1")).toBeNull();
});

it("tells a missing security code from every other failure", () => {
  expect(needsSecurityCode({ status: 428 })).toBe(true);
  for (const other of [{ status: 401 }, { status: 503 }, new Error("offline"), null]) expect(needsSecurityCode(other)).toBe(false);
});

it("asks nothing for nobody", async () => {
  expect(await getEducatorProfile(null)).toBeNull();
  expect(mockRequest).not.toHaveBeenCalled();
});
