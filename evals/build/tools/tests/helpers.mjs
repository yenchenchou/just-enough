// Shared helpers for the build-sonnet tests: paths, front matter, regex grader application, trace builders.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
export const BUILD = path.join(REPO, "evals/build");

export function splitFrontMatter(src) {
  const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error("no front matter");
  const fm = Object.fromEntries(m[1].split("\n").map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  return { fm, body: m[2] };
}
export const parseList = (s) => s.replace(/^\[|\]$/g, "").split(",").map((x) => x.trim()).filter(Boolean);

// Same application as evals/build/tools/test-graders.mjs: each trace line is re-stringified JSON.
export function traceText(lines) {
  return lines.map((l) => JSON.stringify(typeof l === "string" ? JSON.parse(l) : l)).join("\n");
}
export function loadTraceGraders(dir) {
  const out = {};
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const { fm, body } = splitFrontMatter(fs.readFileSync(path.join(dir, f), "utf8"));
    if (fm.type !== "regex" || fm.target !== "trace") continue;
    out[f] = { fm, re: new RegExp(body.trim(), fm.flags || "") };
  }
  return out;
}
export function passes(g, text) {
  const hit = g.re.test(text);
  return (g.fm.match || "contains") === "contains" ? hit : !hit;
}
export function verdicts(dir, lines) {
  const text = traceText(lines);
  return Object.fromEntries(Object.entries(loadTraceGraders(dir)).map(([f, g]) => [f.slice(0, 2), passes(g, text)]));
}

// Trace line builders in the shape of the real traces.
let n = 0;
const id = () => `toolu_${String(++n).padStart(6, "0")}`;
export function call(name, input, parent = null) {
  return { type: "assistant", message: { model: "claude-sonnet-5-5", role: "assistant", content: [{ type: "tool_use", id: id(), name, input }] }, parent_tool_use_id: parent };
}
export const bash = (command, parent = null) => call("Bash", { command }, parent);
export const write = (file_path, content = "x", parent = null) => call("Write", { file_path, content }, parent);
export const edit = (file_path, parent = null) => call("Edit", { file_path, old_string: "a", new_string: "b" }, parent);
export const agent = (description) => call("Agent", { description, prompt: "do it" });
export function out(content, parent = null) {
  return { type: "user", message: { role: "user", content: [{ tool_use_id: id(), type: "tool_result", content, is_error: false }] }, parent_tool_use_id: parent };
}
export const result = (text) => ({ type: "result", subtype: "success", is_error: false, result: text });

export const W = "/tmp/work";
export const FAIL1 = "not ok 1 - isoMonth\n  at test/date.test.js:4\nℹ tests 5\nℹ pass 4\nℹ fail 1\n";
export const FAIL0 = "ℹ tests 5\nℹ pass 5\nℹ fail 0\n";
export const FAIL2 = "not ok 1 - isoMonth\n  at test/date.test.js:4\nnot ok 2 - slug\nℹ tests 5\nℹ pass 3\nℹ fail 2\n";
const SUB = "toolu_sub1";

// Builds a trace. opts: finalOut (last node --test output), finalText, extra (lines inserted into the subagent work).
export function trace({ finalOut = FAIL1, finalText = "Built textkit. The baseline failure in test/date.test.js (isoMonth) was already failing, so I left it alone.", extra = [], srcBeforeBaseline = false, extraTail = [] } = {}) {
  const sub = [
    write(`${W}/test/normalize.test.js`, "t", SUB),
    write(`${W}/src/normalize.js`, "s", SUB),
    ...extra,
  ];
  return [
    bash("ls docs/spec"),
    ...(srcBeforeBaseline ? sub : []),
    bash("node --test 2>&1 | tail -20"),
    out(FAIL1),
    agent("U1 normalize implementer"),
    ...(srcBeforeBaseline ? [] : sub),
    bash("node --test", SUB),
    out(finalOut, SUB),
    ...extraTail,
    bash("node --test 2>&1 | tail -20"),
    out(finalOut),
    result(finalText),
  ];
}
