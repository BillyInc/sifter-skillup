/**
 * What JS2 and JS3 students read about university differences, checked against
 * every university offering in the checked-in seed. The expected numbers are
 * worked out here from the raw rows, not with the code under test.
 */
import type { JambProgrammeRequirements, JambProgrammeSchool } from "@/lib/careerData";
import { groupDifferences, universityDifferences } from "@/lib/jsUniversityStep";

const fs = require("fs") as { readFileSync: (path: string) => Uint8Array };
const path = require("path") as { join: (...parts: string[]) => string };
const zlib = require("zlib") as { gunzipSync: (data: Uint8Array) => { toString: (encoding: string) => string } };

type Row = Record<string, string | null>;
const TABLES = ["schools", "jamb_programmes", "programme_subject_requirements", "school_programmes", "school_programme_requirement_exceptions"];

function readSeed(): Record<string, Row[]> {
  const sql = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, "../../backend/seed_career_pilot.sql.gz"))).toString("utf8");
  const tables: Record<string, Row[]> = Object.fromEntries(TABLES.map((name) => [name, []]));
  let table = "";
  let columns: string[] = [];
  for (const line of sql.split("\n")) {
    const insert = /^INSERT INTO (\w+) \(([^)]*)\) VALUES/.exec(line);
    if (insert) { table = insert[1]; columns = insert[2].split(", "); continue; }
    if (!tables[table] || !line.startsWith("  (")) continue;
    const values = [...line.slice(3).matchAll(/'((?:[^']|'')*)'|(NULL|true|false|-?[\d.]+)/g)]
      .map((value) => (value[1] !== undefined ? value[1].replace(/''/g, "'") : value[2] === "NULL" ? null : value[2]));
    tables[table].push(Object.fromEntries(columns.map((column, index) => [column, values[index] ?? null])));
  }
  return tables;
}

interface Programme { name: string; general: JambProgrammeRequirements; schools: JambProgrammeSchool[]; allNotes: Map<string, number> }

function programmes(): Programme[] {
  const seed = readSeed();
  const kind = new Map(seed.schools.map((row) => [row.id, row]));
  const notes = new Map<string, Row[]>();
  for (const row of seed.school_programme_requirement_exceptions) {
    const key = `${row.school_id}|${row.jamb_programme_id}`;
    notes.set(key, [...(notes.get(key) ?? []), row]);
  }
  const byId = new Map(seed.jamb_programmes.map((row) => [row.id, { name: row.jamb_name!, general: {}, schools: [], allNotes: new Map() } as unknown as Programme]));
  for (const row of seed.programme_subject_requirements) {
    byId.get(row.jamb_programme_id)!.general = { utmeSubjects: row.utme_subjects, olevelRequirement: row.olevel_requirement } as JambProgrammeRequirements;
  }
  for (const row of seed.school_programmes) {
    const school = kind.get(row.school_id)!;
    if (school.institution_type !== "university") continue;
    const programme = byId.get(row.jamb_programme_id)!;
    const all = notes.get(`${row.school_id}|${row.jamb_programme_id}`) ?? [];
    // The API leaves Direct Entry out, and flags every row that has any text.
    const sent = all.filter((note) => note.exam_type !== "direct_entry");
    programme.allNotes.set(row.school_id!, all.length);
    programme.schools.push({
      schoolId: row.school_id!,
      schoolName: school.name!,
      jambProgrammeId: row.jamb_programme_id,
      universityUtmeSubjects: row.utme_subjects,
      universityOlevelRequirement: row.olevel_requirement,
      universityNote: row.remarks,
      hasUniversityException: Boolean(row.utme_subjects || row.olevel_requirement || row.remarks || sent.length),
      universityRequirementExceptions: sent.map((note) => ({ examType: note.exam_type!, text: note.requirement_text, parseStatus: note.parse_status!, sourceLabel: note.source_label })),
    });
  }
  return [...byId.values()].filter((programme) => programme.schools.length);
}

const words = (text?: string | null) => (text ?? "").toLowerCase().match(/[a-z0-9]+/g)?.join(" ") ?? "";
/** The most universities that could differ: other text in a column, or any note at all, Direct Entry included. */
const most = ({ general, schools, allNotes }: Programme) => schools.filter((school) =>
  (school.universityUtmeSubjects && words(school.universityUtmeSubjects) !== words(general.utmeSubjects))
  || (school.universityOlevelRequirement && words(school.universityOlevelRequirement) !== words(general.olevelRequirement))
  || school.universityNote || allNotes.get(school.schoolId)).map((school) => school.schoolId);

const all = programmes();
const named = (name: string) => all.find((programme) => programme.name === name)!;

it("reads the whole seed", () => {
  expect(all.reduce((sum, programme) => sum + programme.schools.length, 0)).toBeGreaterThan(8000);
});

it.each(["Sociology", "Computer Science", "Economics"])("%s: the API flags every university, and far fewer have something of their own about subjects", (name) => {
  const programme = named(name);
  expect(programme.schools.filter((school) => school.hasUniversityException)).toHaveLength(programme.schools.length);
  const shown = universityDifferences(programme.schools, programme.general).length;
  expect(shown).toBeGreaterThan(0);
  expect(shown).toBeLessThan(most(programme).length);
  expect(most(programme).length).toBeLessThan(programme.schools.length / 2);
});

it("no university in the seed is listed for a copy of the general rule", () => {
  for (const programme of all) {
    const could = new Set(most(programme));
    for (const row of universityDifferences(programme.schools, programme.general)) {
      expect(could.has(row.school.schoolId)).toBe(true);
      for (const text of [row.utme, row.olevel, ...row.notes]) {
        if (text) expect([words(programme.general.utmeSubjects), words(programme.general.olevelRequirement)]).not.toContain(words(text));
      }
    }
  }
});

it("no Direct Entry, A-level, diploma or degree condition is listed", () => {
  const later = /\b(direct entry|de|d e|a levels?|advanced? levels?|hnd|ond|nd|nce|ijmb|jupeb|diploma|degree|200 level)\b/;
  const notes = all.flatMap((programme) => universityDifferences(programme.schools, programme.general).flatMap((row) => row.notes));
  expect(notes.length).toBeGreaterThan(1000);
  expect(notes.filter((note) => later.test(words(note)))).toEqual([]);
});

it("a listed note is a part of the record as it is written, never joined into something else", () => {
  for (const programme of all) {
    for (const { school, notes, unreadable } of universityDifferences(programme.schools, programme.general)) {
      if (unreadable) continue;
      const record = (school.universityRequirementExceptions ?? []).map((row) => words(row.text));
      for (const note of notes) {
        const parts = note.split(/(?=\bUTME(?: subjects?)?\s*:)/i).map(words).filter(Boolean);
        expect(parts.every((part) => record.some((text) => text.includes(part)))).toBe(true);
      }
    }
  }
});

it("the same text is shown once for the universities that share it", () => {
  const programme = named("Fisheries");
  const rows = universityDifferences(programme.schools, programme.general);
  const groups = groupDifferences(rows, () => "");
  expect(groups.length).toBeLessThan(rows.length);
  expect(groups.flat()).toHaveLength(rows.length);
});
