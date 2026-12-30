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

test("uses the requested plural labels for common resource types", () => {
  const book = { mediaType: "book" } as const;
  const document = { mediaType: "document" } as const;
  const video = { mediaType: "video" } as const;

  expect(learningResourceMediaLabel(book)).toBe("Books");
  expect(learningResourceIcon(book)).toBe("book-open");
  expect(learningResourceMediaLabel(document)).toBe("Docs");
  expect(learningResourceIcon(document)).toBe("file-text");
  expect(learningResourceMediaLabel(video)).toBe("Videos");
  expect(learningResourceIcon(video)).toBe("play-circle");
});

test("labels tutorials and assigns a visible type icon", () => {
  const tutorial = { mediaType: "tutorial" } as const;

  expect(learningResourceMediaLabel(tutorial)).toBe("Tutorials");
  expect(learningResourceIcon(tutorial)).toBe("tool");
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
