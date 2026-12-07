#!/usr/bin/env node
// Writes the fixture.sh of the units-given and units-absent cases from one source,
// ledgerkit/spec.md. The two specs differ only in the `## Units` section.
//
//   node evals/outcome/fixtures/generate.mjs           write both files
//   node evals/outcome/fixtures/generate.mjs --check   write nothing; exit 1 on drift
import fs from "node:fs";
import path from "node:path";
import { splitUnits } from "./spec-sections.mjs";

const HERE = import.meta.dirname;
const BUILD = path.resolve(HERE, "../../build");
const SPEC_PATH = "docs/spec/2026-11-20-0900-ledgerkit.md";

const PACKAGE_JSON = `{
  "name": "ledgerkit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
`;

function heredoc(file, content) {
  const tag = "EOF_" + file.replace(/[/.-]/g, "_").toUpperCase();
  if (!content.endsWith("\n")) throw new Error(`${file}: content must end with a newline`);
  if (content.split("\n").includes(tag)) throw new Error(`${file}: content holds the line ${tag}`);
  return `mkdir -p "$(dirname '${file}')"\ncat > '${file}' <<'${tag}'\n${content}${tag}\n`;
}

function fixtureScript(spec) {
  return [
    "#!/usr/bin/env bash\nset -euo pipefail\n",
    heredoc("package.json", PACKAGE_JSON),
    heredoc(SPEC_PATH, spec),
    "git init -q\ngit config user.email dev@example.com\ngit config user.name dev\n",
    'git add -A\ngit commit -qm "spec"\n',
  ].join("");
}

const spec = fs.readFileSync(path.join(HERE, "ledgerkit/spec.md"), "utf8");
const { units, rest } = splitUnits(spec);
if (units.length === 0) throw new Error("the source spec has no ## Units section");

const outputs = [
  ["units-given", fixtureScript(spec)],
  ["units-absent", fixtureScript(rest.join(""))],
].map(([name, text]) => ({ file: path.join(BUILD, name, "fixture.sh"), text }));

const args = process.argv.slice(2);
if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) {
  console.error("usage: node evals/outcome/fixtures/generate.mjs [--check]");
  process.exit(2);
}

if (args[0] === "--check") {
  const drifted = outputs.filter(({ file, text }) => !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text);
  for (const { file } of drifted) console.error(`out of date: ${file}`);
  process.exit(drifted.length === 0 ? 0 : 1);
}

for (const { file, text } of outputs) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  fs.chmodSync(file, 0o755);
  console.log(`wrote ${file}`);
}
