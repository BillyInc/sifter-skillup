/**
 * The onboarding bar's Sign out is an explicit, full sign-out (the same call as
 * the shell sidebar): it must remove the same-account setup draft, the device
 * owner and the other per-learner state, because students may be minors on a
 * shared school device. Only the leave dialog's "Continue later" keeps them.
 *
 * WebApp wires the bar to `signOut()` with no options (pinned in
 * webOnboardingFocusedLayout.test.ts); web/src/webAuth.tsx then runs exactly
 * beginSignOut(options) + completeSignOut({ userId, ...options }), which is
 * what is exercised here with the real storage helpers.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

import { beginSignOut, completeSignOut } from "../src/lib/sessionLifecycle";
import { saveOnboardingDraft, getOnboardingDraft } from "../src/lib/onboardingDraft";
import { DEVICE_OWNER_KEY, recordDeviceOwner } from "../src/lib/deviceOwner";
import { saveSessionProfile } from "../src/lib/sessionProfile";
import * as api from "../src/lib/api";
import * as offlineStorage from "../src/lib/offlineStorage";

jest.mock("@react-native-community/netinfo", () => ({
  __esModule: true,
  default: { fetch: jest.fn(), addEventListener: jest.fn(() => () => undefined) },
}));
jest.mock("../src/lib/api", () => ({
  __esModule: true,
  API_BASE: "http://test",
  request: jest.fn(async () => null),
}));

const DRAFT_KEY = (id: string) => `@levelup_onboarding_draft_v1:${id}`;
const mockRequest = api.request as unknown as jest.Mock;
const switchLocalUser = jest.spyOn(offlineStorage, "switchLocalUser");

async function seed(userId: string) {
  await saveSessionProfile({ id: userId, auth_provider: "email" });
  await recordDeviceOwner(userId);
  await saveOnboardingDraft({
    userId,
    mode: "student",
    choice: "ss3",
    step: 2,
    studentProfile: { schoolName: "Example Secondary School" } as never,
  });
}

// The two real sign-out shapes, as web/src/webAuth.tsx runs them.
async function signOut(userId: string, options: { preserveLocalUserState?: boolean } = {}) {
  await beginSignOut(options);
  await completeSignOut({ userId, preserveLocalUserState: options.preserveLocalUserState });
}

beforeEach(async () => {
  await AsyncStorage.clear();
  mockRequest.mockClear();
  switchLocalUser.mockClear();
});

describe("onboarding bar Sign out (explicit full sign-out)", () => {
  it("removes the onboarding draft and the device-owner marker for that user", async () => {
    await seed("u1");
    expect(await AsyncStorage.getItem(DRAFT_KEY("u1"))).not.toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u1");

    await signOut("u1"); // what signOut() with no options does

    expect(await AsyncStorage.getItem(DRAFT_KEY("u1"))).toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBeNull();
    expect(await getOnboardingDraft("u1")).toBeNull();
    // The server copy is deleted too, as on main's /onboarding sidebar Sign out.
    expect(mockRequest).toHaveBeenCalledWith("/api/users/onboarding-draft", expect.objectContaining({ method: "DELETE" }));
  });

  it("switches local progress to the signed-out user, so the next account starts clean", async () => {
    await seed("u1");
    await signOut("u1");
    expect(switchLocalUser).toHaveBeenCalledTimes(1);
    expect(switchLocalUser).toHaveBeenCalledWith("__signed_out__");
  });

  it("leaves no AsyncStorage key that mentions the user's draft", async () => {
    await seed("u1");
    await signOut("u1");
    const keys = await AsyncStorage.getAllKeys();
    expect(keys.filter((k) => k.includes("onboarding_draft") || k === DEVICE_OWNER_KEY)).toEqual([]);
  });
});

describe("Continue later (preserveLocalUserState)", () => {
  it("keeps the same-account draft and device owner", async () => {
    await seed("u1");
    await signOut("u1", { preserveLocalUserState: true });

    expect(await AsyncStorage.getItem(DRAFT_KEY("u1"))).not.toBeNull();
    expect(await AsyncStorage.getItem(DEVICE_OWNER_KEY)).toBe("u1");
    expect(mockRequest).not.toHaveBeenCalledWith("/api/users/onboarding-draft", expect.objectContaining({ method: "DELETE" }));
    // The signed-out-user switch belongs to the full wipe only.
    expect(switchLocalUser).not.toHaveBeenCalled();
  });
});
