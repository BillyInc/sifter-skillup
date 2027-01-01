import {
  D078_SOCIOLOGY_AREA_CURRICULUM_MAP,
  sociologyCurriculumConnectionForArea,
  type SociologyCourseLink,
} from "./d078SociologyAreaCurriculumMap";

const allLinks = Object.values(D078_SOCIOLOGY_AREA_CURRICULUM_MAP)
  .flatMap<SociologyCourseLink>((mapping) => mapping.courses)
  .flatMap((course) => course.outcomes);

const sociologyConnection = {
  programmeId: "programme:social-sciences:sociology",
  programmeCurriculumThemes: [{
    themeKey: "an_unrelated_theme_key",
    title: "Presentation-only grouping",
    summary: "Theme membership must not determine area transfer.",
    narration: "",
    courseAnchors: [],
    matchedCourseAnchors: [],
    programmeOutcomes: allLinks.map((link) => ({
      outcomeId: link.outcomeId,
      courseCode: link.courseCode,
      courseTitle: `${link.courseCode} title from the curriculum record`,
      studentText: `Recorded wording for ${link.outcomeId}`,
      courseSummary: `Source course content for ${link.courseCode}`,
    })),
  }],
} as any;

test("maps course content and exact outcomes to area tasks and additional learning", () => {
  for (const [areaId, mapping] of Object.entries(D078_SOCIOLOGY_AREA_CURRICULUM_MAP)) {
    const result = sociologyCurriculumConnectionForArea(areaId, sociologyConnection);
    expect(result?.courses.map((course) => course.courseCode)).toEqual(mapping.courses.map((course) => course.courseCode));
    expect(result?.application).toBeTruthy();
    for (const course of result?.courses ?? []) {
      expect(course.curriculumContext).toBeTruthy();
      expect(course.courseTitle).toContain(course.courseCode);
      for (const outcome of course.outcomes) {
        expect(outcome.outcome.outcomeId).toBe(outcome.outcomeId);
        expect(outcome.outcome.studentText).toContain(outcome.outcomeId);
        expect(outcome.connection).toBeTruthy();
        expect(outcome.taskFamilyIds.length + outcome.additionalLearningItemIds.length).toBeGreaterThan(0);
      }
    }
  }
});

test("maps source-backed outcome records without assigning them to a theme", () => {
  const sourceOutcomes = allLinks.map((link) => ({
    outcomeId: link.outcomeId,
    courseCode: link.courseCode,
    courseTitle: `${link.courseCode} source title`,
    studentText: `Source-backed wording for ${link.outcomeId}`,
  }));
  const sourceConnection = {
    programmeId: sociologyConnection.programmeId,
    programmeCurriculumThemes: [],
    curriculumOutcomes: sourceOutcomes,
  } as any;

  const result = sociologyCurriculumConnectionForArea("D078:human-geography-population", sourceConnection);
  const regionalEthnography = result?.courses.find((course) => course.courseCode === "SOC 403");

  expect(regionalEthnography?.outcomes[0].outcome.outcomeId).toBe("programme-outcome:sociology:SOC 403:2");
  expect(regionalEthnography?.outcomes[0].outcome.studentText).toContain("Source-backed wording");
});

test("does not infer links from theme membership or accept a mismatched course identity", () => {
  const noMappedOutcomes = {
    ...sociologyConnection,
    programmeCurriculumThemes: [{
      ...sociologyConnection.programmeCurriculumThemes[0],
      programmeOutcomes: [{
        outcomeId: "programme-outcome:sociology:SOC 206:5",
        courseCode: "SOC 103",
        courseTitle: "Mismatched course",
        studentText: "This must not be transferred.",
      }],
    }],
  };
  expect(sociologyCurriculumConnectionForArea("D078:human-geography-population", noMappedOutcomes)).toBeUndefined();
});

test("keeps population migration context distinct from demographic-analysis training", () => {
  const result = sociologyCurriculumConnectionForArea("D078:human-geography-population", sociologyConnection);
  const regionalEthnography = result?.courses.find((course) => course.courseCode === "SOC 403");
  const migrationOutcome = regionalEthnography?.outcomes.find((outcome) => outcome.outcomeId === "programme-outcome:sociology:SOC 403:2");

  expect(regionalEthnography?.curriculumContext).toContain("population migration in history");
  expect(migrationOutcome?.connection).toContain("not demographic analysis");
  expect(migrationOutcome?.additionalLearningItemIds).toContain("area_enrichment_item:d078-human-geography-population-demographic-estimation-projection");
  expect(migrationOutcome?.additionalLearningItemIds).toContain("area_enrichment_item:d078-human-geography-population-qgis-spatial-tool");
});

test("does not apply Sociology course mappings to other programmes", () => {
  expect(sociologyCurriculumConnectionForArea(
    "D078:human-geography-population",
    { ...sociologyConnection, programmeId: "programme:other" },
  )).toBeUndefined();
});
