import { useEffect, useState } from "react";
import { provisioningData } from "@/lib/provisioningData";

/**
 * The name of a student this admin may see, or "" until it is known. It comes
 * from the roster, where the server lists only the students the admin's
 * organisation may see, so any other id gives no name. The name stays on the
 * page: never put it in an address, a page title or storage.
 */
export function useVisibleStudentName(studentId?: string | null, adminId?: string | null): string {
  const key = studentId && adminId ? `${adminId}:${studentId}` : "";
  const [found, setFound] = useState<{ key: string; name: string } | null>(null);
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    provisioningData.getRoster().then(({ students }) => {
      const student = students.find((row) => row.visible && row.userId === studentId);
      if (active) setFound({ key, name: student?.fullName?.trim() ?? "" });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [key, studentId]);
  // Tagged with the admin and the student: neither can show another's name.
  return found && found.key === key ? found.name : "";
}
