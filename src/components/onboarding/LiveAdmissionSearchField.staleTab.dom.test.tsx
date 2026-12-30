/**
 * @jest-environment jsdom
 *
 * Adding an institution is a write: in a stale tab (another account signed in
 * since this form opened) it must send nothing and show the session-changed
 * message; otherwise it sends exactly the checked token.
 */
import React from "react";

jest.mock("react-native", () => jest.requireActual("react-native-web"));
jest.mock("../careerIntelligence/ComingSoon", () => ({ LockedPill: () => null }));

const mockSearchSchools = jest.fn();
const mockRegister = jest.fn();
jest.mock("@/lib/careerData", () => ({
  careerData: {
    searchAdmissionSchools: (...a: unknown[]) => mockSearchSchools(...a),
    searchJambProgrammes: jest.fn(),
    registerAdmissionSchool: (...a: unknown[]) => mockRegister(...a),
    getSchoolProgrammes: jest.fn(),
  },
}));

import { API } from "@/lib/api";
import { FINISH_ERROR_SESSION_CHANGED } from "@/lib/onboardingDraft";
import { LiveAdmissionSearchField } from "./LiveAdmissionSearchField";
import { click, flush, mount, q, qa, type, type Mounted } from "./domTestHarness";

const jwt = (sub: string) => `h.${Buffer.from(JSON.stringify({ sub })).toString("base64")}.s`;
let m: Mounted | undefined;

function setup(props: Record<string, unknown>) {
  m = mount(
    <LiveAdmissionSearchField label="Your school" value="" onSelect={jest.fn()} placeholder="Search" kind="school" institutionType="secondary_school" allowRegister {...props} />,
  );
  return m;
}
async function addNowhere(mm: Mounted) {
  type(q(mm.container, "input") as HTMLInputElement, "nowhere");
  await flush(250);
  click(qa(mm.container, '[role="button"]').find((b) => b.getAttribute("aria-label") === "Add this school")!);
  await flush(10);
}

beforeEach(() => {
  mockSearchSchools.mockReset().mockResolvedValue({ status: "real", data: [], meta: {} });
  mockRegister.mockReset().mockResolvedValue({ status: "real", data: { id: "n1", name: "Nowhere" }, meta: {} });
});
afterEach(() => { m?.unmount(); m = undefined; jest.restoreAllMocks(); });

describe("registering an institution in a stale tab", () => {
  it("sends nothing and shows the session-changed message when the stored token is another user's", async () => {
    jest.spyOn(API, "getToken").mockResolvedValue(jwt("someone-else"));
    const mm = setup({ userId: "u1" });
    await addNowhere(mm);
    expect(mockRegister).not.toHaveBeenCalled();
    expect(q(mm.container, '[role="status"]')!.textContent).toBe(FINISH_ERROR_SESSION_CHANGED);
    expect(mm.container.textContent).toContain(FINISH_ERROR_SESSION_CHANGED);
  });
  it("sends exactly the checked Authorization header when the token is this user's", async () => {
    const token = jwt("u1");
    jest.spyOn(API, "getToken").mockResolvedValue(token);
    await addNowhere(setup({ userId: "u1" }));
    expect(mockRegister).toHaveBeenCalledWith("nowhere", "secondary_school", undefined, { Authorization: `Bearer ${token}` });
  });
  it("without a user id the call is unchanged (no headers argument)", async () => {
    jest.spyOn(API, "getToken").mockResolvedValue(jwt("someone-else"));
    await addNowhere(setup({}));
    expect(mockRegister).toHaveBeenCalledWith("nowhere", "secondary_school", undefined);
  });
});
