const mockUpsert = jest.fn();
jest.mock("./careerData", () => ({ careerData: { upsertNote: (...a: unknown[]) => mockUpsert(...a) } }));
let mockAccount: { namespace: string } | null = { namespace: "u1" };
const mockQueue = jest.fn();
jest.mock("./careerCache", () => ({
  queueNote: (...a: unknown[]) => mockQueue(...a),
  careerAccount: () => mockAccount,
  isCurrentAccount: (account: { namespace: string } | null) => account?.namespace === mockAccount?.namespace,
}));

import { noteOnItsWay, onNoteSave, saveNote } from "./noteSaves";

const real = { status: "real", data: null };
const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
/** Every request waits for its own answer. */
let answers: { resolve: (value: unknown) => void; reject: (cause: Error) => void }[];

beforeEach(() => {
  mockAccount = { namespace: "u1" };
  answers = [];
  mockQueue.mockReset().mockResolvedValue({ id: "w1" });
  mockUpsert.mockReset().mockImplementation(() => new Promise((resolve, reject) => { answers.push({ resolve, reject }); }));
});
const sent = () => mockUpsert.mock.calls.map((call) => call[2]);

it.each([
  ["arrived", () => answers[0].resolve(real)],
  ["was kept to try again", () => answers[0].resolve({ status: "pending", data: null })],
  ["failed", () => answers[0].reject(new Error("no connection"))],
])("sends the newer text only after the older one %s", async (_name, answer) => {
  saveNote("role", "r1", "older");
  const newer = saveNote("role", "r1", "newer");
  await turn();
  expect(sent()).toEqual(["older"]);
  expect(noteOnItsWay("role", "r1")).toBe(newer);
  answer();
  await turn();
  expect(sent()).toEqual(["older", "newer"]);
  // The older one is done; the newer one is still the note on its way.
  expect(noteOnItsWay("role", "r1")).toBe(newer);
  answers[1].resolve(real);
  expect(await newer.answer).toEqual(real);
  await turn();
  expect(noteOnItsWay("role", "r1")).toBeUndefined();
});

it("does not make a note wait for another item's", async () => {
  saveNote("role", "r1", "one");
  saveNote("role", "r2", "two");
  expect(sent()).toEqual(["one", "two"]);
  answers.forEach((answer) => answer.resolve(real));
  await turn();
});

it("does not send a note that was waiting once somebody else is here", async () => {
  saveNote("role", "r1", "older");
  const newer = saveNote("role", "r1", "newer");
  mockAccount = { namespace: "u2" };
  expect(noteOnItsWay("role", "r1")).toBeUndefined();
  answers[0].resolve(real);
  expect((await newer.answer).status).toBe("coming_soon");
  expect(sent()).toEqual(["older"]);
});

it("tells the open pages of the same note only, until they close", async () => {
  const heard = jest.fn();
  const stop = onNoteSave("role", "r1", heard);
  const save = saveNote("role", "r1", "one");
  saveNote("role", "r2", "two");
  await turn();
  expect(heard.mock.calls).toEqual([[save]]);
  stop();
  saveNote("role", "r1", "three");
  await turn();
  expect(heard).toHaveBeenCalledTimes(1);
});

it("keeps a text that has to wait on this device, and sends it even if that fails", async () => {
  saveNote("role", "r3", "older");
  expect(mockQueue).not.toHaveBeenCalled();
  mockQueue.mockRejectedValue(new Error("no space"));
  const newer = saveNote("role", "r3", "newer");
  expect(mockQueue.mock.calls).toEqual([[{ entityType: "role", entityId: "r3", body: "newer" }, { namespace: "u1" }]]);
  answers[0].resolve(real);
  await turn();
  answers[1].resolve(real);
  expect(await newer.answer).toEqual(real);
  expect(sent()).toEqual(["older", "newer"]);
});
