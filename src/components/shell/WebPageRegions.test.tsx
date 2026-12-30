import fs from "fs";
import path from "path";
import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import { TabPage, WebMainRegion } from "./WebPageRegions";
import { WebRouteFocus } from "./WebRouteFocus";

jest.mock("expo-router", () => ({ usePathname: () => "/home" }));

it("adds nothing to the tree on native", () => {
  const plain = render(<Text>Page</Text>).toJSON();
  expect(render(<TabPage><Text>Page</Text></TabPage>).toJSON()).toEqual(plain);
  expect(render(<WebMainRegion><Text>Page</Text></WebMainRegion>).toJSON()).toEqual(plain);
  expect(render(<WebRouteFocus />).toJSON()).toBeNull();
});

// The Expo export is the deployed website; #405 reached only the Vite shell because it was wired only there.
it("is wired into the Expo layouts", () => {
  const read = (file: string) => fs.readFileSync(path.join(__dirname, "../../../app", file), "utf8");
  expect(read("_layout.tsx")).toContain("<WebRouteFocus />");
  expect(read("(tabs)/_layout.tsx")).toContain("screenLayout={({ children }) => <TabPage>{children}</TabPage>}");
  expect(read("(tabs)/_layout.tsx")).toMatch(/hasSidebar \? null : <SkipToContent \/>[\s\S]*<ReferenceShell>/);
  expect(read("(auth)/_layout.tsx")).toContain("<WebMainRegion>");
  expect(fs.readFileSync(path.join(__dirname, "ReferenceShell.tsx"), "utf8")).toContain('<View role="main" nativeID={MAIN_CONTENT_ID}');
  // The welcome page is outside the (auth) layout: every page index.tsx draws needs the region.
  expect(read("index.tsx").match(/<(IntroCarousel|AuthScreen)\b/g)).toHaveLength(3);
  expect(read("index.tsx").match(/<WebMainRegion><(IntroCarousel|AuthScreen)\b/g)).toHaveLength(3);
});
