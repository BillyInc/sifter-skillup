import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * The students an admin opened last on this device, newest first. Only ids are
 * kept: names are read from the roster, which lists only the students the
 * organisation may see.
 */
const KEY = "@levelup_admin_recent_students_v1";
const KEPT = 5;

const keyFor = (adminId: string) => `${KEY}:${adminId}`;

export async function getRecentStudents(adminId?: string | null): Promise<string[]> {
  if (!adminId) return [];
  try {
    const value: unknown = JSON.parse((await AsyncStorage.getItem(keyFor(adminId))) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string").slice(0, KEPT) : [];
  } catch {
    return [];
  }
}

export async function rememberStudent(studentId?: string | null, adminId?: string | null): Promise<void> {
  if (!studentId || !adminId) return;
  try {
    const before = await getRecentStudents(adminId);
    await AsyncStorage.setItem(keyFor(adminId), JSON.stringify([studentId, ...before.filter((id) => id !== studentId)].slice(0, KEPT)));
  } catch {
    // A convenience: it never blocks opening the student.
  }
}
