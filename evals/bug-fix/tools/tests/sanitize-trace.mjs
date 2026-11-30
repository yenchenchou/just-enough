#!/usr/bin/env node
// Sanitize a real eval trace for the public repo: node sanitize-trace.mjs <in> <out>
// Keeps the system init line (only type, subtype, cwd, session_id, tools, model) and the
// assistant, user and result lines. Kept lines stay byte-for-byte as they were (same key
// order), except that the home folder becomes /Users/user, the account name becomes
// "user", the session id becomes a fixed placeholder, and email addresses are redacted.
import fs from "node:fs";

const [inFile, outFile] = process.argv.slice(2);
if (!inFile || !outFile) {
  console.error("usage: node sanitize-trace.mjs <in> <out>");
  process.exit(2);
}

const SESSION = "00000000-0000-4000-8000-000000000000";
const INIT_KEYS = ["type", "subtype", "cwd", "session_id", "tools", "model"];
const KEEP = new Set(["assistant", "user", "result"]);

const lines = fs.readFileSync(inFile, "utf8").split("\n").filter(Boolean);
const sessions = new Set(lines.map(l => JSON.parse(l).session_id).filter(Boolean));

function scrub(s) {
  for (const id of sessions) s = s.split(id).join(SESSION);
  return s
    .replaceAll("/Users/yenchenchou", "/Users/user")
    .replaceAll("yenchenchou", "user")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "email-redacted");
}

const out = [];
for (const raw of lines) {
  const j = JSON.parse(raw);
  if (j.type === "system" && j.subtype === "init") {
    out.push(scrub(JSON.stringify(Object.fromEntries(INIT_KEYS.filter(k => k in j).map(k => [k, j[k]])))));
  } else if (KEEP.has(j.type)) {
    const s = scrub(raw);
    JSON.parse(s); // the replacements must keep the line valid JSON
    out.push(s);
  }
}
fs.writeFileSync(outFile, out.join("\n") + "\n");
