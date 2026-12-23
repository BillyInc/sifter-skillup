import { renderHook, act } from "@testing-library/react-native";
import { useRecordOpenedProgramme } from "./useRecordOpenedProgramme";
import { featureFlags } from "@/lib/featureFlags";
import { identifyProgrammes, recordOpenedProgramme } from "@/lib/schoolClasses";
import { getStartingPoint } from "@/lib/startingPoint";

let mockUser: { id: string } | null = { id: "u1" };
jest.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/lib/featureFlags", () => ({ featureFlags: { jsUserTypes: true } }));
jest.mock("@/lib/startingPoint", () => ({ getStartingPoint: jest.fn() }));
jest.mock("@/lib/schoolClasses", () => ({ ...jest.requireActual("@/lib/schoolClasses"), identifyProgrammes: jest.fn(), recordOpenedProgramme: jest.fn() }));

const lookup = identifyProgrammes as jest.Mock;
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
  lookup.mockResolvedValue([{ programmeId: "p1", jambProgrammeId: "j1", name: "Medicine", reason: null }]);
  record.mockResolvedValue(undefined);
});

it("keeps the id and name of a programme a JS3 student opened", async () => {
  await open();
  expect(lookup).toHaveBeenCalledWith("u1", ["p1"]);
  expect(record).toHaveBeenCalledWith("u1", { programmeId: "p1", name: "Medicine" });
});
it("keeps one that cannot be compared, so the student is told why", async () => {
  lookup.mockResolvedValue([{ programmeId: "p1", jambProgrammeId: null, name: "Accounting", reason: "several_programmes" }]);
  await open();
  expect(record).toHaveBeenCalledWith("u1", { programmeId: "p1", name: "Accounting" });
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
it("a programme Sifter does not know is not kept, and a failure is silent", async () => {
  lookup.mockResolvedValueOnce([{ programmeId: "p1", jambProgrammeId: null, name: null, reason: "no_jamb_programme" }]);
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
  await act(async () => answer([{ programmeId: "p1", jambProgrammeId: "j1", name: "Medicine", reason: null }]));
  expect(record).not.toHaveBeenCalled();
});
