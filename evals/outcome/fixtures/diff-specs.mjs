#!/usr/bin/env node
// Prints the lines that differ between two specs. Exit 0 when every changed line is in
// a `## Units` section, 1 when one is not, 2 on wrong use or a failed fixture.
//
//   node evals/outcome/fixtures/diff-specs.mjs                 run both fixture.sh files
//   node evals/outcome/fixtures/diff-specs.mjs <a.md> <b.md>   compare two spec files
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { splitUnits } from "./spec-sections.mjs";

const BUILD = path.resolve(import.meta.dirname, "../../build");
const SPEC_PATH = "docs/spec/2026-11-20-0900-ledgerkit.md";

function fixtureSpec(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `lh-spec-${name}-`));
  try {
    // The fixture runs git. Keep the caller's repository and git settings out of it.
    const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
    for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[k];
    execFileSync("bash", [path.join(BUILD, name, "fixture.sh")], { cwd: dir, env, stdio: ["ignore", "ignore", "inherit"] });
    return fs.readFileSync(path.join(dir, SPEC_PATH), "utf8");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/** Changed lines between two line lists, by longest common subsequence. */
function changedLines(a, b) {
  const lcs = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && lcs[i + 1][j] >= lcs[i][j + 1])) {
      out.push(`- ${a[i++].replace(/\n$/, "")}`);
    } else {
      out.push(`+ ${b[j++].replace(/\n$/, "")}`);
    }
  }
  return out;
}

const args = process.argv.slice(2);
if (args.length !== 0 && args.length !== 2) {
  console.error("usage: node evals/outcome/fixtures/diff-specs.mjs [<a.md> <b.md>]");
  process.exit(2);
}

let left;
let right;
try {
  [left, right] = args.length === 2
    ? args.map((f) => fs.readFileSync(f, "utf8"))
    : ["units-given", "units-absent"].map(fixtureSpec);
} catch (err) {
  console.error(err.message);
  process.exit(2);
}

// The two parts are diffed apart, so a blank line next to the section cannot be
// matched across its border.
const a = splitUnits(left);
const b = splitUnits(right);
const inside = changedLines(a.units, b.units);
const outside = changedLines(a.rest, b.rest);

if (inside.length) console.log(["Changed in ## Units:", ...inside].join("\n"));
if (outside.length) console.log(["Changed outside ## Units:", ...outside].join("\n"));
process.exitCode = outside.length === 0 ? 0 : 1;
