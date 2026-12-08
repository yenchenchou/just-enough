// node test-graders.mjs <graders dir> <trace.jsonl>... : apply trace-target regex graders like the eval does
import fs from "fs"; import path from "path";
const [dir, ...traces] = process.argv.slice(2);
const texts = traces.map(t => fs.readFileSync(t, "utf8").split("\n").filter(Boolean).map(l => JSON.stringify(JSON.parse(l))).join("\n"));
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".md")).sort()) {
  const src = fs.readFileSync(path.join(dir, f), "utf8"); const m = src.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) continue;
  const fm = Object.fromEntries(m[1].split("\n").map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  if (fm.type !== "regex" || fm.target !== "trace") { console.log(f.padEnd(42), "(not a trace regex, skipped)"); continue; }
  const re = new RegExp(m[2].trim(), fm.flags || "");
  const res = texts.map(t => { const s = Date.now(); const hit = re.test(t); const ok = (fm.match || "contains") === "contains" ? hit : !hit; return `${ok ? "PASS" : "fail"} ${Date.now() - s}ms`; });
  console.log(f.padEnd(42), res.join("   "));
}
