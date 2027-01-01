import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import * as ts from "typescript";
import { CONNECTION_WORDS, connectionLabel } from "./words";

const SRC = join(__dirname, "..");
/** Staff pages keep the technical names. The legal text is versioned. The rest is not about fields and jobs, or not text people read. */
const SKIPPED = /screens\/admin|components\/admin|LegalAcceptanceGate|InvitationJoin|InterviewMode|PortfolioHub|TrackSetup|simulators|\.test\.|testing\/|__|^(data|theme|types)\/|lib\/(admin|lab|simulator|legal|starknet|feedFallback|roster|provision|trackContext|routeFocus|studentExplanation|programmeIntelligenceExport|programmeCounts)/;
const OLD = /\b(domains?|roles?|sub-?groups?|areas? of speciali[sz]ation)\b/i;
const ALLOWED = [/^Not saved\. Your role cannot change/, /not part of this role's field/, /\/domain\//, /D078/, /\[role=/, /functional and adjacent/];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Text in a file that reads like a sentence or a label, not like a key. */
function readable(path: string): string[] {
  const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, false, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
    if (ts.isJsxText(node) || ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      const text = node.text.replace(/\s+/g, " ").trim();
      if (ts.isJsxText(node) || /[A-Z]|[a-z] [a-z]/.test(text)) found.push(text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

it("uses the agreed names in every text a learner reads", () => {
  const old = files(SRC)
    .filter((path) => !SKIPPED.test(relative(SRC, path)))
    .flatMap((path) => readable(path)
      .filter((text) => OLD.test(text) && !ALLOWED.some((ok) => ok.test(text)))
      .map((text) => `${relative(SRC, path)}: ${text.slice(0, 90)}`));
  expect(old).toEqual([]);
});

it("says how a field connects, also for a programme that is not the reader's own", () => {
  expect(connectionLabel("adjacent")).toBe(CONNECTION_WORDS.adjacent.label);
  expect(connectionLabel("direct")).toBe("Directly connected to your programme");
  expect(connectionLabel("direct", false)).toBe("Directly connected to this programme");
  expect(connectionLabel(undefined)).toBe("Connected field");
});
