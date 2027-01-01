import AsyncStorage from "@react-native-async-storage/async-storage";
import { getRecentStudents, rememberStudent } from "./recentStudents";

beforeEach(() => AsyncStorage.clear());

it("keeps the last five, newest first, once each, for one admin only", async () => {
  for (const id of ["a", "b", "c", "d", "e", "f", "c"]) await rememberStudent(id, "admin-1");
  expect(await getRecentStudents("admin-1")).toEqual(["c", "f", "e", "d", "b"]);
  expect(await getRecentStudents("admin-2")).toEqual([]);
  expect(await getRecentStudents(null)).toEqual([]);
});

it("gives nothing for a damaged record", async () => {
  await AsyncStorage.setItem("@levelup_admin_recent_students_v1:admin-1", "{oops");
  expect(await getRecentStudents("admin-1")).toEqual([]);
});
