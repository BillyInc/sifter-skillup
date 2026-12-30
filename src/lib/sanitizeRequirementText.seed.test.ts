/** Which stored subject texts are hidden as "not a rule", checked over every national and university text in the checked-in seed. */
import type { JambProgrammeRequirements, JambProgrammeSchool } from "./careerData";
import { canCompareUniversities } from "./jsUniversityStep";
import { programmeTrust } from "./programmeTrust";
import { isNotARule, sanitizeRequirementText } from "./sanitizeRequirementText";
import { displayRequirement, generalSourceRows, universityRequirementText } from "./universityRequirement";

const fs = require("fs") as { readFileSync: (path: string) => Uint8Array };
const path = require("path") as { join: (...parts: string[]) => string };
const zlib = require("zlib") as { gunzipSync: (data: Uint8Array) => Uint8Array };

const file = (name: string) => fs.readFileSync(path.join(__dirname, "../..", name));
const FIELDS = ["utme_subjects", "olevel_requirement", "direct_entry", "remarks", "requirement_text", "source_text", "condition_text"];

interface Stored { table: string; field: string; id: string; text: string; layer?: string }

function stored(): { names: Map<string, string>; texts: Stored[] } {
  const names = new Map<string, string>();
  const texts: Stored[] = [];
  let table = "";
  let columns: string[] = [];
  for (const line of String(zlib.gunzipSync(file("backend/seed_career_pilot.sql.gz"))).split(/\r?\n/)) {
    const insert = /^INSERT INTO (\w+) \(([^)]*)\) VALUES/.exec(line);
    if (insert) { table = insert[1]; columns = insert[2].split(", "); continue; }
    if (!line.startsWith("  (") || table.endsWith("option_items")) continue;
    const values = [...line.slice(3).matchAll(/'((?:[^']|'')*)'|NULL|true|false|-?[\d.]+/g)].map((match) => match[1]?.replace(/''/g, "'"));
    const row = Object.fromEntries(columns.map((column, index) => [column, values[index]]));
    if (table === "jamb_programmes") names.set(row.id!, row.jamb_name!);
    for (const field of FIELDS) if (row[field]) texts.push({ table, field, id: row.jamb_programme_id!, text: row[field]!, layer: row.layer });
  }
  return { names, texts };
}

const { names, texts } = stored();
const hidden = texts.filter(({ text }) => isNotARule(text));
const DAMAGED: [name: string, id: string][] = [
  ["Christian Studies", "827725e6-f5aa-5689-9903-55f3fedbc137"],
  ["Government and Public Administration", "0a362341-64db-55d8-8d0d-9a94358708ef"],
];
/** Programmes whose general UTME subjects are blank until their own brochure row is checked. */
const BLANK: [name: string, id: string][] = [
  ["Biotechnology", "55f56132-bba6-5a31-b47f-9f5c3ad3e46b"],
  ["Building", "ee6c4763-c0ae-5a38-90c8-a80b33b7da83"],
  ["Computer and Information Science", "241389e6-6bb7-5d4e-aefa-62d2e7f87cc7"],
  ["Crop Science", "126ff232-edab-52dc-a7d4-288d5139e186"],
  ["Library and Information Science", "c5b9b282-1e38-5454-ba42-2fe58f8caf04"],
  ["Technology Education", "23fb7c85-4481-5d70-92ca-3009cd261124"],
];
const UTME = "The UTME subjects for this programme are not clearly recorded yet. Check the current JAMB brochure or ask the university.";

it("reads the whole seed", () => {
  const count = (table: string, field: string) => texts.filter((row) => row.table === table && row.field === field).length;
  expect(count("programme_subject_requirements", "utme_subjects")).toBeGreaterThan(400);
  expect(count("school_programmes", "utme_subjects")).toBeGreaterThan(5000);
  expect(count("school_programmes", "olevel_requirement")).toBeGreaterThan(5000);
  expect(count("school_programme_requirement_exceptions", "requirement_text")).toBeGreaterThan(3000);
  expect(count("jamb_programme_requirement_sources", "requirement_text")).toBeGreaterThan(2000);
});

it("hides the UTME text of two programmes, one of them also at 13 universities, and no other text", () => {
  const national = hidden.filter((row) => row.table === "programme_subject_requirements");
  expect(national.map((row) => [names.get(row.id), row.id]).sort()).toEqual(DAMAGED);
  const university = hidden.filter((row) => row.table === "school_programmes");
  expect(university).toHaveLength(13);
  expect(new Set(university.map((row) => `${names.get(row.id)}: ${row.text}`))).toEqual(new Set(["Government and Public Administration: UTME SUBJECTS"]));
  expect(hidden).toHaveLength(15);
  expect(new Set(hidden.map((row) => row.field))).toEqual(new Set(["utme_subjects"]));
});

it.each(BLANK)("records no general UTME text for %s", (name, id) => {
  expect(names.get(id)).toBe(name);
  expect(texts.filter((row) => row.table === "programme_subject_requirements" && row.id === id)).toEqual([]);
});

it("says the subjects are not clearly recorded and names no source or status for them", () => {
  for (const { text } of hidden) {
    expect(displayRequirement("utme_subjects", text)).toBe(UTME);
    expect(universityRequirementText({ universityUtmeSubjects: text } as JambProgrammeSchool, "utme_subjects")).toBe(UTME);
    const general = {
      utmeSubjects: text, olevelRequirement: null, requirementStatus: "complete",
      sourceEvidence: [{ layer: "utme", sourceLabel: "JAMB brochure, Education, page 4 of the file" }],
    } as unknown as JambProgrammeRequirements;
    expect(programmeTrust(general)).toMatchObject({ status: "needs_confirmation", sourceLabel: undefined });
    expect(canCompareUniversities(general)).toBe(false);
  }
  expect(displayRequirement("olevel_requirement", "UTME SUBJECTS")).toBe(UTME.replace("UTME", "O-Level"));
});

// Holds for the seed as it is and for one that leaves the unclear texts out: neither has a recorded rule.
it("lists brochure rows only for general subjects that are recorded", () => {
  const national = (id: string, field: string) => texts.find((row) => row.table === "programme_subject_requirements" && row.id === id && row.field === field)?.text ?? null;
  const without = { utme: new Set<string>(), olevel: new Set<string>() };
  let kept = 0;
  for (const [id, name] of names) {
    const utme = national(id, "utme_subjects");
    const olevel = national(id, "olevel_requirement");
    const sourceEvidence = texts.filter((row) => row.table === "jamb_programme_requirement_sources" && row.id === id).map(({ layer, text }) => ({ layer, text }));
    const shown = generalSourceRows({ utmeSubjects: utme, olevelRequirement: olevel, sourceEvidence } as unknown as JambProgrammeRequirements);
    for (const [layer, text] of [["utme", utme], ["olevel", olevel]] as const) {
      const [found, listed] = [sourceEvidence, shown].map((rows) => rows.filter((row) => row.layer === layer).length);
      const recorded = sanitizeRequirementText(text).displayable;
      expect([name, layer, listed]).toEqual([name, layer, recorded ? found : 0]);
      if (found && !recorded) without[layer].add(name);
      kept += listed;
    }
  }
  expect([...without.utme]).toEqual(expect.arrayContaining([
    "Actuarial Science", "Criminology and Security Studies", "International Studies and Diplomacy", "FORENSIC SCIENCE",
    "Technology Education", "Library and Information Science", "Biotechnology", "Crop Science", "Building",
  ]));
  expect(without.olevel.size).toBeGreaterThan(30);
  expect(kept).toBeGreaterThan(1000);
});

it("leaves every other text as it was", () => {
  for (const { text } of texts) if (!isNotARule(text)) expect(sanitizeRequirementText(text).issue).not.toBe("not_a_rule");
  expect(displayRequirement("utme_subjects", null)).toMatch(/^No verified subject requirement/);
  expect(displayRequirement("utme_subjects", "Physicsand Chemistryand MathematicsOr")).toMatch(/^No verified subject requirement/);
});

it.each([
  "1. English 2. Mathematics 3. Physics 4. Chemistry",
  "Education, Mathematics and one other subject.",
  "Agriculture or Biology, Chemistry and one of Mathematics or Physics.",
  "UTME SUBJECTS: English, Mathematics, Physics and Chemistry.",
  "Two of Arts (Hons.)] subjects.",
])("keeps a real rule on screen: %s", (rule) => {
  expect(displayRequirement("utme_subjects", rule)).toBe(rule);
});

it("the printed report uses the same pattern", () => {
  const app = /NOT_A_RULE_PATTERN =\s*\/(.+)\/;/.exec(String(file("src/lib/sanitizeRequirementText.ts")))?.[1];
  const report = /_NOT_A_RULE = re\.compile\(\s*r"(.+)"\s*\)/.exec(String(file("backend/services/requirement_text.py")))?.[1];
  expect(app).toBeTruthy();
  expect(report).toBe(app);
});
