/**
 * The website is the Expo web export. This walks the static imports Metro
 * follows for web from every route file and fails if any of them reaches the
 * D078 route data, which would put about 26 MB back into the first download.
 */
import fs from "fs";
import path from "path";
import ts from "typescript";

const root = path.resolve(__dirname, "../..");
const DATA = path.join(root, "src/data/d078MethodAwareUiData.json");
const RUNTIME = path.join(root, "src/lib/d078Runtime.ts");

const WEB = [".web.tsx", ".web.ts", ".web.js", ".tsx", ".ts", ".js", ".json", "/index.web.tsx", "/index.web.ts", "/index.tsx", "/index.ts", "/index.js", ""];
const NATIVE = [".native.tsx", ".native.ts", ".tsx", ".ts", ".js", ".json", "/index.tsx", "/index.ts", "/index.js", ""];

function resolve(from: string, request: string, suffixes: string[]): string | null {
  if (!request.startsWith(".") && !request.startsWith("@/")) return null;
  const base = request.startsWith("@/") ? path.join(root, "src", request.slice(2)) : path.resolve(path.dirname(from), request);
  for (const suffix of suffixes) {
    const file = base + suffix;
    if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  }
  return null;
}

function importsOf(file: string): { fixed: string[]; dynamic: string[] } {
  const fixed: string[] = [];
  const dynamic: string[] = [];
  if (file.endsWith(".json")) return { fixed, dynamic };
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      const names = node.importClause?.namedBindings;
      const onlyTypes = node.importClause?.isTypeOnly
        || (node.importClause && !node.importClause.name && names && ts.isNamedImports(names) && names.elements.length > 0 && names.elements.every((entry) => entry.isTypeOnly));
      if (!onlyTypes) fixed.push((node.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && !node.isTypeOnly) {
      fixed.push((node.moduleSpecifier as ts.StringLiteral).text);
    } else if (ts.isCallExpression(node) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword) dynamic.push(node.arguments[0].text);
      else if (ts.isIdentifier(node.expression) && node.expression.text === "require") fixed.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { fixed, dynamic };
}

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return routeFiles(file);
    return /\.(tsx?|jsx?)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [file] : [];
  });
}

/** Every module in the first load, with the module that first pulled it in. */
function firstLoad(suffixes: string[]) {
  const parent = new Map<string, string | null>(routeFiles(path.join(root, "app")).map((file) => [file, null]));
  const dynamic: Array<[string, string]> = [];
  for (const file of parent.keys()) {
    const found = importsOf(file);
    for (const request of found.fixed) {
      const target = resolve(file, request, suffixes);
      if (target && !parent.has(target)) parent.set(target, file);
    }
    for (const request of found.dynamic) {
      const target = resolve(file, request, suffixes);
      if (target) dynamic.push([file, target]);
    }
  }
  return { parent, dynamic };
}

function trail(parent: Map<string, string | null>, file: string): string[] {
  const steps: string[] = [];
  for (let at: string | null | undefined = file; at; at = parent.get(at)) steps.push(path.relative(root, at));
  return steps;
}

describe("D078 data and the first web download", () => {
  const web = firstLoad(WEB);

  it("walks the real app, including the screens that use D078", () => {
    const files = [...web.parent.keys()].map((file) => path.relative(root, file));
    expect(files).toEqual(expect.arrayContaining([
      "src/screens/MyWorldScreen.tsx",
      "src/screens/careerIntelligence/DomainDetailScreen.tsx",
      "src/screens/careerIntelligence/SubgroupDetailScreen.tsx",
      "src/screens/careerIntelligence/RoleDetailScreen.tsx",
      "src/screens/careerIntelligence/GuidedFieldSelectionScreen.tsx",
      "src/lib/d078RuntimeAccess.web.ts",
    ]));
  });

  it("does not include the D078 data on web", () => {
    expect(web.parent.has(DATA) ? trail(web.parent, DATA) : []).toEqual([]);
  });

  it("has one dynamic entry to it, so Metro cannot move it into the shared chunk", () => {
    const reachesData = new Set<string>();
    for (const [, target] of web.dynamic) {
      const seen = new Set([target]);
      for (const file of seen) {
        for (const request of importsOf(file).fixed) {
          const next = resolve(file, request, WEB);
          if (next) seen.add(next);
        }
      }
      if (seen.has(DATA)) reachesData.add(target);
    }
    expect([...reachesData]).toEqual([RUNTIME]);
  });

  it("still ships inside the native app, so it works offline", () => {
    expect(firstLoad(NATIVE).parent.has(DATA)).toBe(true);
  });
});
