import { useCallback, useEffect, useState } from "react";
import { careerData } from "@/lib/careerData";

/**
 * The id a university is listed under now. A choice saved earlier can hold the id of another
 * record of the same university; its course list answers with the id of the main one.
 */
export async function listedSchoolId(schoolId: string, schools: { schoolId: string }[]): Promise<string> {
  if (!schools.length || schools.some((school) => school.schoolId === schoolId)) return schoolId;
  try {
    return (await careerData.getSchoolProgrammes(schoolId)).data?.[0]?.schoolId ?? schoolId;
  } catch {
    return schoolId;
  }
}

/** listedSchoolId for the ids that are not among `schools`; an id is itself until it is known. */
export function useListedSchoolIds(schoolIds: string[], schools: { schoolId: string }[]): (schoolId: string) => string {
  const [found, setFound] = useState<Record<string, string>>({});
  const missing = schools.length ? schoolIds.filter((id) => !schools.some((school) => school.schoolId === id)).join(",") : "";
  useEffect(() => {
    if (!missing) return undefined;
    let active = true;
    void Promise.all(missing.split(",").map(async (id) => [id, await listedSchoolId(id, schools)] as const))
      .then((pairs) => { if (active) setFound(Object.fromEntries(pairs)); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `missing` already follows `schools`
  }, [missing]);
  return useCallback((schoolId: string) => found[schoolId] ?? schoolId, [found]);
}
