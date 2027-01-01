import { useEffect, useState } from "react";
import { careerData } from "@/lib/careerData";
import { listedSchoolId } from "@/lib/listedSchoolId";
import { lookupSavedName } from "@/lib/savedItemNames";

/** The records a guidance address points at. Only ids are in the address. */
export interface GuidancePathIds {
  programmeId?: string;
  jambProgrammeId?: string;
  schoolId?: string;
  domainId?: string;
  subgroupId?: string;
  roleId?: string;
}

async function universityName(schoolId: string, jambProgrammeId?: string): Promise<string | null> {
  if (!jambProgrammeId) return null;
  try {
    const schools = (await careerData.getJambProgrammeSchools(jambProgrammeId)).data ?? [];
    const listed = await listedSchoolId(schoolId, schools);
    return schools.find((school) => school.schoolId === listed)?.schoolName ?? null;
  } catch {
    return null;
  }
}

/** The path in names, in route order. A name that cannot be found is left out; an id is never shown. */
export async function guidancePathNames(ids: GuidancePathIds): Promise<string> {
  const programme = ids.jambProgrammeId ?? ids.programmeId;
  const steps: [string, Promise<string | null> | null][] = [
    ["Programme", programme ? lookupSavedName({ entityType: "programme", entityId: programme }) : null],
    ["University", ids.schoolId ? universityName(ids.schoolId, ids.jambProgrammeId) : null],
    ["Field", ids.domainId ? lookupSavedName({ entityType: "domain", entityId: ids.domainId }) : null],
    ["Specialisation", ids.subgroupId ? lookupSavedName({ entityType: "subgroup", entityId: ids.subgroupId }) : null],
    ["Job", ids.roleId ? lookupSavedName({ entityType: "role", entityId: ids.roleId }) : null],
  ];
  const named = await Promise.all(steps.map(async ([label, name]) => {
    const value = name && (await name);
    return value ? `${label}: ${value}` : null;
  }));
  return named.filter(Boolean).join(" → ");
}

/** guidancePathNames for the current address; empty until the names are known. */
export function useGuidancePathNames(ids: GuidancePathIds, enabled: boolean): string {
  const key = enabled ? JSON.stringify(ids) : "{}";
  const [found, setFound] = useState<{ key: string; label: string } | null>(null);
  useEffect(() => {
    if (key === "{}") return undefined;
    let active = true;
    void guidancePathNames(JSON.parse(key) as GuidancePathIds).then((label) => { if (active) setFound({ key, label }); });
    return () => { active = false; };
  }, [key]);
  return found?.key === key ? found.label : "";
}
