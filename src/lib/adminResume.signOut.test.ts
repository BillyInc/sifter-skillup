/** What an admin typed, and which of those rows were sent, leaves the device with the account. */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { clearAdminResume } from "./adminResume";
import { noteSentDrafts, readSentDrafts } from "./sentDrafts";

beforeEach(() => AsyncStorage.clear());

it("forgets this account's sent rows and no other's", async () => {
  await noteSentDrafts("a1", new Map([["local-1", "s1"]]));
  await noteSentDrafts("a2", new Map([["local-2", "s2"]]));
  await clearAdminResume("a1");
  expect(await readSentDrafts("a1")).toEqual({});
  expect(await readSentDrafts("a2")).toEqual({ "local-2": "s2" });
});
