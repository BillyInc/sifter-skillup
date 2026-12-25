import type { MetricDefinitionText } from "./kpiDenominators";

/**
 * A university has two programme counts, and they differ. Home, Domain reach
 * and "at a glance" count curriculum programmes; Peer benchmarks and Programme
 * skill coverage count JAMB courses. Every page says which one it shows.
 */
export const CURRICULUM_PROGRAMMES: MetricDefinitionText = {
  title: "Curriculum programmes",
  counts: "The national curriculum programmes that your JAMB courses are matched to.",
  notes: "Courses that share one count once, and a course without a match is not counted, so this can differ from your number of JAMB courses.",
};
export const CURRICULUM_PROGRAMMES_MEANING = `${CURRICULUM_PROGRAMMES.counts} ${CURRICULUM_PROGRAMMES.notes}`;
export const JAMB_COURSES = "JAMB courses are the courses JAMB lists for a university, once each.";
export const JAMB_COURSES_MEANING =
  `${JAMB_COURSES} Your home page and Domain reach count the national curriculum programmes that your courses are matched to, so that number can differ.`;
