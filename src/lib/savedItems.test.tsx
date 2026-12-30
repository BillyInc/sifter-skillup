/** Which answer of the account the one list of saved items keeps, when several are on their way. */
import { act, renderHook } from "@testing-library/react-native";

const mockAnswers: ((ids: string[]) => void)[] = [];
let mockAccount: { namespace: string } | null = { namespace: "u1" };
const mockHere = jest.fn();
let mockChanged: () => void = () => undefined;
let mockWritten: (result: unknown) => void = () => undefined;
const mockWrite = () => new Promise((resolve) => { mockWritten = resolve; });
jest.mock("./careerCache", () => ({
  careerAccount: () => mockAccount,
  isCurrentAccount: (account: { namespace: string } | null) => account?.namespace === mockAccount?.namespace,
  onWaitingChanged: () => () => undefined,
  onSavesChanged: (listener: () => void) => { mockChanged = listener; return () => undefined; },
}));
jest.mock("./careerData", () => ({
  careerData: {
    getSavedItems: () => new Promise((resolve) => {
      mockAnswers.push((ids) => resolve({ status: "real", data: ids.map((id) => ({ id, entityType: "role", entityId: id })) }));
    }),
    savedItemsHere: async () => mockHere(),
    saveItem: () => mockWrite(),
    removeSavedItem: () => mockWrite(),
  },
}));

import { askSavedItems, removeSavedItem, saveItem, useSavedItems } from "./savedItems";

const answer = (index: number, ...ids: string[]) => act(async () => { mockAnswers[index](ids); });
const open = () => {
  const view = renderHook(() => useSavedItems());
  void askSavedItems();
  return { ...view, ids: () => view.result.current?.data?.map((item) => item.id) ?? null };
};

beforeEach(() => { mockAnswers.length = 0; mockHere.mockReset().mockReturnValue(null); mockAccount = { namespace: "u1" }; });

it("an older answer that arrives last does not replace the newer one", async () => {
  const { ids } = open();
  void askSavedItems();
  await answer(1, "newer");
  await answer(0, "older");
  expect(ids()).toEqual(["newer"]);
});

it("an answer for the last account is not shown once they are a guest", async () => {
  const { ids } = open();
  mockAccount = null;
  await act(async () => { mockChanged(); });
  await answer(0, "theirs");
  expect(ids()).toBeNull();
  expect(mockAnswers).toHaveLength(1);
});

it("the next account is asked for its own, and an answer for the last one is not shown", async () => {
  const { ids } = open();
  await answer(0, "first");
  void askSavedItems();
  mockAccount = { namespace: "u2" };
  await act(async () => { mockChanged(); });
  expect(ids()).toBeNull();
  await answer(1, "first");
  expect(ids()).toBeNull();
  await answer(2, "second");
  expect(ids()).toEqual(["second"]);
});

it("nothing is kept once no page shows it", async () => {
  const first = open();
  await answer(0, "first");
  first.unmount();
  expect(open().ids()).toBeNull();
});

it("waits for the first answer, and does not show this device's copy before it", async () => {
  const { ids } = open();
  mockHere.mockReturnValue({ status: "real", data: [] });
  await act(async () => { mockChanged(); });
  expect(ids()).toBeNull();
});

it("asks the account again for an item that was sent", async () => {
  const { ids } = open();
  await answer(0);
  mockHere.mockReturnValue({ status: "real", data: [{ id: "local_role_a", entityType: "role", entityId: "a", sent: true }] });
  await act(async () => { mockChanged(); });
  await answer(1, "row-1");
  expect(ids()).toEqual(["row-1"]);
});

const row = { id: "a", entityType: "role" as const, entityId: "a", createdAt: "" };
it.each([
  ["save", { namespace: "u2" }], ["save", null], ["removal", { namespace: "u2" }], ["removal", null],
])("a %s that is answered once %p is here changes nothing", async (kind, next) => {
  const { ids } = open();
  await answer(0);
  for (const during of ["the request", "the look at this device"]) {
    mockAccount = { namespace: "u1" };
    await act(async () => { mockChanged(); });
    const writing = kind === "save" ? saveItem("role", "a") : removeSavedItem(row);
    const leave = async () => {
      mockAccount = next;
      mockChanged();
      await Promise.resolve();
      if (next) mockAnswers.at(-1)!([kind === "save" ? "other" : "a"]);
    };
    if (during === "the request") await act(leave);
    mockHere.mockClear();
    if (during !== "the request") mockHere.mockImplementationOnce(() => { void leave(); return null; });
    await act(async () => { mockWritten({ status: "real", data: row }); await writing; });
    expect(ids()).toEqual(next ? [kind === "save" ? "other" : "a"] : null);
    if (during === "the request") expect(mockHere).not.toHaveBeenCalled();
  }
});
