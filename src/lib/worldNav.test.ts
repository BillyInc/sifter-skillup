/** The saved area is "My World" to users in both flag states; the flag only changes its icon and strapline. */
const load = (myWorldLive: boolean) => {
  let nav: typeof import("./worldNav").WORLD_NAV;
  jest.isolateModules(() => {
    jest.doMock("./featureFlags", () => ({ featureFlags: { myWorldLive } }));
    nav = require("./worldNav").WORLD_NAV;
  });
  return nav!;
};

it.each([false, true])("is named My World when myWorldLive is %s", (live) => {
  expect(load(live)).toMatchObject({ label: "My World", eyebrow: "MY WORLD" });
});

it("keeps the flag's icon and strapline", () => {
  expect(load(false)).toMatchObject({ icon: "bookmark", sub: "Saved items & your notes" });
  expect(load(true)).toMatchObject({ icon: "book-open", sub: "Tracks · Portfolio · Guild" });
});
