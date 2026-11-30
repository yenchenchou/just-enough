// Shared helpers for the bug-fix eval tests: build a fixture, load the graders, turn a
// trace into the text the eval greps, and replay a trace's file writes onto a fixture.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(here, "../../../..");
export const EVALS = path.join(REPO, "evals/bug-fix");
export const TRACES = path.join(here, "traces");
export const CASES = ["upstream-cause", "external-cause"];

// The outer `node --test` sets NODE_TEST_CONTEXT, and a nested `node --test` that sees it
// reports to the parent and exits 0 even when its tests fail. Drop every NODE_TEST_* var so
// a fixture's own suite exits non-zero on a failure.
const CHILD_ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("NODE_TEST_")));

export function run(cmd, args, cwd) {
  return spawnSync(cmd, args, { cwd, encoding: "utf8", env: CHILD_ENV });
}

// Run evals/bug-fix/<case>/fixture.sh in a new empty temp dir. Returns the dir.
export function buildFixture(caseName) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `bugfix-${caseName}-`));
  const script = path.join(EVALS, caseName, "fixture.sh");
  const r = run("bash", [script], dir);
  if (r.status !== 0)
    throw new Error(`bash ${script} exited ${r.status}: ${(r.stderr || "").trim() || (r.error && r.error.message)}`);
  return dir;
}

// The eval's trace text: each JSONL line parsed and stringified compactly, joined by "\n".
export function traceText(file) {
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean)
    .map(l => JSON.stringify(JSON.parse(l))).join("\n");
}

function parseTarget(v) {
  if (v === "trace") return { source: "trace" };
  const m = v.match(/^\{\s*source:\s*file\s*,\s*path:\s*([^}]+?)\s*\}$/);
  if (m) return { source: "file", path: m[1].replace(/^["']|["']$/g, "") };
  throw new Error(`unknown target: ${v}`);
}

// Every *.md in evals/bug-fix/<case>/graders/ that has front matter.
export function loadGraders(caseName) {
  const dir = path.join(EVALS, caseName, "graders");
  if (!fs.existsSync(dir)) throw new Error(`no graders folder: ${dir}`);
  const out = [];
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".md")).sort()) {
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    if (!m) continue;
    const fm = Object.fromEntries(m[1].split("\n").filter(l => l.includes(":"))
      .map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
    const body = m[2].trim();
    const firstLine = (body.split("\n").find(l => l.trim() !== "") || "").trim();
    out.push({ name: f.replace(/\.md$/, ""), file: f, fm, body, firstLine });
  }
  return out;
}

// R ids named in a grader's file name or first content line.
export function rIds(g) {
  const ids = new Set();
  for (const s of [g.file, g.firstLine])
    for (const m of s.matchAll(/(?:^|[^a-z0-9])r([1-6])(?![0-9])/gi)) ids.add(`R${m[1]}`);
  return ids;
}

// Apply one regex grader. Returns true when it passes.
export function evaluate(g, trace, treeDir) {
  const target = parseTarget(g.fm.target || "trace");
  let text = trace;
  if (target.source === "file") {
    const p = path.join(treeDir, target.path);
    text = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "";
  }
  const hit = new RegExp(g.body, g.fm.flags || "").test(text);
  const match = g.fm.match || "contains";
  if (match === "contains") return hit;
  if (match === "not_contains") return !hit;
  throw new Error(`${g.name}: unknown match ${match}`);
}

// sed's basic regex, for the plain-text patterns real traces use. Fails on any BRE
// metacharacter rather than guessing what it means.
function sedSubstitute(script, src, where) {
  const d = script[1];
  if (script[0] !== "s" || !d) throw new Error(`${where}: cannot replay sed script ${script}`);
  const parts = [];
  let cur = "";
  for (let i = 2; i < script.length; i++) {
    if (script[i] === "\\" && script[i + 1] === d) { cur += d; i++; }
    else if (script[i] === "\\") { cur += script[i] + script[i + 1]; i++; }
    else if (script[i] === d) { parts.push(cur); cur = ""; }
    else cur += script[i];
  }
  parts.push(cur);
  const [pat, rep, flags] = parts;
  if (parts.length !== 3 || !/^g?$/.test(flags) || /[.*[\]^$\\]/.test(pat))
    throw new Error(`${where}: cannot replay sed script ${script}`);
  // In the replacement only `\\` (a backslash) is replayed; `&` and other escapes throw.
  let text = "";
  for (let i = 0; i < rep.length; i++) {
    if (rep[i] === "&" || (rep[i] === "\\" && rep[i + 1] !== "\\"))
      throw new Error(`${where}: cannot replay sed replacement ${rep}`);
    text += rep[i];
    if (rep[i] === "\\") i++;
  }
  if (!src.includes(pat)) throw new Error(`${where}: sed pattern not found: ${pat}`);
  return flags === "g" ? src.split(pat).join(text) : src.replace(pat, () => text);
}

// Shell forms that write a file. Any left in a Bash command after the replayable ones
// are cut out means the replay would be wrong, so replayTrace throws.
const UNREPLAYED_WRITE = /(?<![0-9&])>>?\s*(?!&|\/dev\/null)[^\s&|;]|\btee\b|\bsed\s+-i|\bperl\s+-\w*i|\b(?:cp|mv|patch)\s|writeFileSync|\bgit\s+(?:restore|apply|stash)\b|\bgit\s+checkout\s+(?:\S+\s+)*--/;

// Replay the trace's file writes onto dir: Write, Edit, and in Bash `cat > path <<'TAG'`,
// `cat >> path <<'TAG'` (append; an empty body appends nothing), and
// `sed -i [''] 's|plain|text|[g]' path`, in order.
export function replayTrace(file, dir) {
  const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  const init = lines.find(l => l.type === "system" && l.subtype === "init");
  const cwd = init.cwd.replace(/\/$/, "") + "/";
  const local = p => path.join(dir, p.startsWith(cwd) ? p.slice(cwd.length) : p);
  const where = path.basename(file);
  for (const l of lines) {
    if (l.type !== "assistant") continue;
    for (const c of l.message.content) {
      if (c.type !== "tool_use") continue;
      const inp = c.input;
      if (c.name === "Write") {
        fs.mkdirSync(path.dirname(local(inp.file_path)), { recursive: true });
        fs.writeFileSync(local(inp.file_path), inp.content);
      } else if (c.name === "Edit") {
        const f = local(inp.file_path);
        const src = fs.readFileSync(f, "utf8");
        if (!src.includes(inp.old_string))
          throw new Error(`${where}: Edit old_string not found in ${inp.file_path}: ${inp.old_string}`);
        fs.writeFileSync(f, inp.replace_all ? src.split(inp.old_string).join(inp.new_string)
          : src.replace(inp.old_string, () => inp.new_string));
      } else if (c.name === "MultiEdit" || c.name === "NotebookEdit") {
        throw new Error(`${where}: cannot replay ${c.name}`);
      } else if (c.name === "Bash") {
        const ops = [];
        // An empty body (`<<'EOF'\nEOF`) gives cat no input, so it writes nothing: `>>`
        // appends nothing and `>` leaves an empty file. The body group is lazy-optional so
        // an empty heredoc does not run on to a later line that is the same tag.
        const heredoc = /cat\s*(>>?)\s*'?([^\s'<>]+)'?\s*<<\s*'?(\w+)'?\n(?:([\s\S]*?)\n)??\3(?=\n|$)/g;
        for (const m of inp.command.matchAll(heredoc)) ops.push({ at: m.index, end: m.index + m[0].length, run: () => {
          fs.mkdirSync(path.dirname(local(m[2])), { recursive: true });
          const text = m[4] === undefined ? "" : m[4] + "\n";
          (m[1] === ">>" ? fs.appendFileSync : fs.writeFileSync)(local(m[2]), text);
        } });
        const sed = /\bsed\s+-i(?:\s*''|\s*"")?\s+'([^']*)'\s+([^\s;&|]+)/g;
        for (const m of inp.command.matchAll(sed)) ops.push({ at: m.index, end: m.index + m[0].length, run: () => {
          const f = local(m[2]);
          fs.writeFileSync(f, sedSubstitute(m[1], fs.readFileSync(f, "utf8"), where));
        } });
        ops.sort((a, b) => a.at - b.at);
        let rest = inp.command;
        for (const o of [...ops].reverse()) rest = rest.slice(0, o.at) + rest.slice(o.end);
        // Quoted text (commit messages, grep patterns) is not a redirect; keep a stand-in
        // so `> "path"` still counts as a write.
        const left = rest.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, "Q").match(UNREPLAYED_WRITE);
        if (left) throw new Error(`${where}: cannot replay a file write (${left[0]}) in Bash command: ${inp.command}`);
        for (const o of ops) o.run();
      }
    }
  }
}
