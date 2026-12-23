import { renderHook, act } from "@testing-library/react-native";
import { useRecordOpenedProgramme } from "./useRecordOpenedProgramme";
import { careerData } from "@/lib/careerData";
import { featureFlags } from "@/lib/featureFlags";
import { recordOpenedProgramme } from "@/lib/schoolClasses";
import { getStartingPoint } from "@/lib/startingPoint";

let mockUser: { id: string } | null = { id: "u1" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true } }));
jest.mock("@/lib/careerData", () => ({ careerData: { getJambProgramme: jest.fn() } }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn() }));
jest.mock("@/lib/schoolClasses", () => ({ ...jest.requireActual("@/lib/schoolClasses"), recordOpenedProgramme: jest.fn() }));

const lookup = careerData.getJambProgramme as jest.Mock;
const start = getStartingPoint as jest.Mock;
const record = recordOpenedProgramme as jest.Mock;
const open = async (id = "p1") => {
  const view = renderHook(() => useRecordOpenedProgramme(id));
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  return view;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { id: "u1" };
  (featureFlags as { jsUserTypes: boolean }).jsUserTypes = true;
  start.mockResolvedValue({ userType: "js3" });
  lookup.mockResolvedValue({ status: "real", data: { jambProgrammeId: "j1", jambName: "Medicine" } });
  record.mockResolvedValue(undefined);
});

it("keeps the JAMB id and name of a programme a JS3 student opened", async () => {
  await open();
  expect(lookup).toHaveBeenCalledWith("p1");
  expect(record).toHaveBeenCalledWith("u1", { jambProgrammeId: "j1", name: "Medicine" });
});
it.each(["js1", "js2", "senior_secondary", "professional"])("%s: nothing is looked up or kept", async (userType) => {
  start.mockResolvedValue({ userType });
  await open();
  expect(lookup).not.toHaveBeenCalled();
  expect(record).not.toHaveBeenCalled();
});
it("switch off or signed out: not even the profile is read", async () => {
  (featureFlags as { jsUserTypes: boolean }).jsUserTypes = false;
  await open();
  (featureFlags as { jsUserTypes: boolean }).jsUserTypes = true;
  mockUser = null;
  await open();
  expect(start).not.toHaveBeenCalled();
});
it("a programme without a JAMB record is not kept, and a failure is silent", async () => {
  lookup.mockResolvedValueOnce({ status: "real", data: null });
  await open();
  expect(record).not.toHaveBeenCalled();
  record.mockRejectedValueOnce(new Error("blocked"));
  await open();
  expect(record).toHaveBeenCalledTimes(1);
});
it("leaving before the name arrives keeps nothing", async () => {
  let answer: (value: unknown) => void = () => undefined;
  lookup.mockReturnValue(new Promise((resolve) => { answer = resolve; }));
  const view = await open();
  view.unmount();
  await act(async () => answer({ status: "real", data: { jambName: "Medicine" } }));
  expect(record).not.toHaveBeenCalled();
});
