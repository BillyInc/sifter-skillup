/**
 * The names of the seven Social Sciences areas, for places that hold only an
 * area's id. The route data has them too, but it is about 26 MB, so it stays
 * out of the first download. d078AreaNames.test.ts keeps the two the same.
 */
export const D078_AREA_NAMES: ReadonlyMap<string, string> = new Map([
  ["D078:computational-digital-social-science", "Computational and Digital Social Science"],
  ["D078:economics-applied-analysis", "Economics and Applied Economic Analysis"],
  ["D078:human-geography-population", "Human Geography and Population Studies"],
  ["D078:politics-governance-public-policy", "Politics, Governance and Public Policy"],
  ["D078:psychology-social-behaviour", "Social Behaviour and Interaction"],
  ["D078:social-research-evaluation", "Social Research and Evaluation"],
  ["D078:sociology-social-anthropology", "Sociology and Social Anthropology"],
]);
