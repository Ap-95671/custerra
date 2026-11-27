import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dictionary = ts.createSourceFile('hi.ts', readFileSync(join(root, 'src/lib/i18n/hi.ts'), 'utf8'), ts.ScriptTarget.Latest);
const translations = new Set();
function collectKeys(node) {
  if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)) translations.add(node.name.text);
  ts.forEachChild(node, collectKeys);
}
collectKeys(dictionary);

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const item = join(directory, entry.name);
    return entry.isDirectory() ? files(item) : entry.name.endsWith('.tsx') ? [item] : [];
  });
}
const textAttributes = new Set(['alt', 'aria-label', 'aria-description', 'placeholder', 'title']);
const issues = [];
let localized = 0;
let dynamic = 0;
function literals(node) {
  if (ts.isStringLiteralLike(node)) return [node];
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  return [];
}
const paths = files(join(root, 'src')).sort();
for (const path of paths) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const note = (node, kind, text) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
    issues.push({ file: relative(root, path), line, kind, text });
  };
  const raw = (node, value) => {
    const text = value.trim().replace(/\s+/g, ' ');
    if (/\p{L}/u.test(text)) note(node, 'untranslated JSX', text);
  };
  function visit(node) {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't' && node.arguments.length) {
      const keys = literals(node.arguments[0]);
      if (!keys.length) dynamic++;
      for (const key of keys) {
        if (translations.has(key.text)) localized++;
        else note(key, 'missing Hindi key', key.text);
      }
    }
    if (ts.isJsxText(node)) raw(node, node.getText(source));
    if (ts.isJsxAttribute(node) && textAttributes.has(node.name.getText(source)) && node.initializer) {
      const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (value) for (const item of literals(value)) raw(item, item.text);
    }
    if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
      for (const item of literals(node.expression)) raw(item, item.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
const findings = {
  files: paths.length,
  routeFiles: paths.filter(path => path.endsWith('/page.tsx')).length,
  dictionaryEntries: translations.size, localizedCallSites: localized, dynamicCallSitesForReview: dynamic,
  untranslatedJsx: issues.filter(item => item.kind === 'untranslated JSX').length,
  missingHindiKeys: issues.filter(item => item.kind === 'missing Hindi key').length, issues,
};
const strictFiles = process.argv.filter(arg => arg.startsWith('--file=')).map(arg => arg.slice('--file='.length));
if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(findings, null, 2) + '\n');
else {
  for (const issue of issues) {
    if (!strictFiles.length || strictFiles.includes(issue.file))
      process.stdout.write(`${issue.file}:${issue.line} ${issue.kind} ${issue.text}\n`);
  }
  process.stdout.write(`${paths.length} TSX files, ${localized} translated call sites, ${issues.length} findings, ${dynamic} dynamic calls for review\n`);
}
if (process.argv.includes('--strict') && issues.length || issues.some(issue => strictFiles.includes(issue.file))) process.exitCode = 1;
