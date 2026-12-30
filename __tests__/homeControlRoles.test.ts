/** Every control on Home, the landing pages and Profile tells a screen reader that it can be pressed. */
import fs from "fs";
import path from "path";
import ts from "typescript";

const CONTROLS = ["TouchableOpacity", "Pressable"];
const FILES = [
  "src/screens/CareerHomeScreen.tsx", "src/screens/CareerProfileScreen.tsx", "src/screens/AuthScreen.tsx",
  "src/components/brand/IntroCarousel.tsx",
];

it.each(FILES)("%s has no control without a role", (file) => {
  const source = ts.createSourceFile(file, fs.readFileSync(path.join(__dirname, "..", file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bare: number[] = [];
  let controls = 0;
  const visit = (node: ts.Node) => {
    if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && CONTROLS.includes(node.tagName.getText())) {
      controls += 1;
      const props = node.attributes.properties;
      if (!props.some((prop) => ts.isJsxAttribute(prop) && ["accessibilityRole", "role"].includes(prop.name.getText()))) {
        bare.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  expect(controls).toBeGreaterThan(0);
  expect(bare).toEqual([]);
});
