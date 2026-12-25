import { endAtSentence } from "./careerLabels";

const full = "Stage managers coordinate the preparation of the show. They work with the director, the artistic team and the technical staff so that the scenic image and the actions on stage comply with the artistic vision.";

it("ends a text cut in mid-sentence at its last full sentence", () => {
  const cut = `${full} They identify needs, monitor the technical and artistic processes during rehearsals and perform`.slice(0, 300);
  expect(endAtSentence(cut)).toBe(full);
});

it.each([
  ["a short text without a full stop", "Plans and runs events"],
  ["a long text that is complete", `${full} They identify needs and monitor the technical and artistic processes during rehearsals and shows.`],
  ["a long text that ends in a quoted sentence", `${full} They follow the technical and artistic processes during each show and tell everyone “stand by.”`],
])("leaves %s as it is", (_name, text) => expect(endAtSentence(text)).toBe(text));

it("keeps a cut text without any full sentence, with an ellipsis", () => {
  const cut = `Mobility services managers develop programmes (e.g. bike sharing) for ${"customers, employees and the community as a whole, ".repeat(5)}vs. DHL`.slice(0, 300);
  expect(cut.length).toBeGreaterThan(280);
  expect(endAtSentence(cut)).toBe(`${cut}…`);
});

it("does not take the dot of e.g., Dr. or 3.5 for the end of a sentence", () => {
  const cut = `${full} They may also support museums (e.g. 3 galleries), work for Dr. Bello or lift 3.5 tonnes of scenery with the rest of the crew`;
  expect(endAtSentence(cut)).toBe(full);
});

it.each([null, undefined, "  "])("gives nothing for %j", (text) => expect(endAtSentence(text)).toBeUndefined());
