import {
  learningResourceIcon,
  learningResourceMediaLabel,
  learningResourceMediaType,
  sortLearningResources,
} from "./learningResourcePresentation";

test("labels practice materials separately from books and documents", () => {
  const practice = { title: "Research design exercise", sourceProvenance: { media_type: "practice" } };

  expect(learningResourceMediaType(practice)).toBe("practice");
  expect(learningResourceMediaLabel(practice)).toBe("Practice");
  expect(learningResourceIcon(practice)).toBe("check-square");
});

test("orders resource bundles from beginner through expert", () => {
  const resources = [
    { title: "Advanced", learningLevel: "advanced", sequenceOrder: 1 },
    { title: "Expert", learningLevel: "expert", sequenceOrder: 1 },
    { title: "Beginner video", learningLevel: "beginner", sequenceOrder: 2 },
    { title: "Beginner reading", learningLevel: "beginner", sequenceOrder: 1 },
  ];

  expect(sortLearningResources(resources).map((resource) => resource.title)).toEqual([
    "Beginner reading",
    "Beginner video",
    "Advanced",
    "Expert",
  ]);
});
