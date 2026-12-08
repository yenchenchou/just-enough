#!/usr/bin/env node
// Sanitize a real eval trace for the public repo:
//   node sanitize-trace.mjs <in> <out> [--keep-length]
// Keeps the system init line (only type, subtype, cwd, session_id, tools, model) and the
// assistant, user and result lines. Kept lines stay byte-for-byte as they were (same key
// order), except that the home folder becomes /Users/user, the account name becomes
// "user", the session id becomes a fixed placeholder, email addresses are redacted, and
// request ids, message ids and the per-user macOS temp folder (/var/folders/xx/<hash>)
// are replaced with same-length placeholders. A message id maps to the same placeholder
// throughout the file, so the blocks of one message stay grouped.
// --keep-length replaces what was cut (dropped lines and init keys) with filler of the
// same length. Use it when a bug depends on the trace's length and is gone without it.
import fs from "node:fs";

const [inFile, outFile, flag] = process.argv.slice(2);
if (!inFile || !outFile || (flag && flag !== "--keep-length")) {
  console.error("usage: node sanitize-trace.mjs <in> <out> [--keep-length]");
  process.exit(2);
}

const SESSION = "00000000-0000-4000-8000-000000000000";
const INIT_KEYS = ["type", "subtype", "cwd", "session_id", "tools", "model"];
const KEEP = new Set(["assistant", "user", "result"]);

const lines = fs.readFileSync(inFile, "utf8").split("\n").filter(Boolean);
const sessions = new Set(lines.map(l => JSON.parse(l).session_id).filter(Boolean));

const pad = (prefix, n, length) => prefix + String(n).padStart(length - prefix.length, "0");
const msgIds = new Map();

function scrub(s) {
  for (const id of sessions) s = s.split(id).join(SESSION);
  return s
    .replaceAll("/Users/yenchenchou", "/Users/user")
    .replaceAll("yenchenchou", "user")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "email-redacted")
    .replace(/\breq_[A-Za-z0-9]+/g, m => pad("req_", 0, m.length))
    .replace(/\bmsg_[A-Za-z0-9]+/g, m => {
      if (!msgIds.has(m)) msgIds.set(m, pad("msg_", msgIds.size + 1, m.length));
      return msgIds.get(m);
    })
    .replace(/\/var\/folders\/[^/"\\]+\/[^/"\\]+/g, m => "/var/folders/" + "x".repeat(m.length - 13));
}

// A line that holds nothing but filler, `length` characters long where that is possible.
function filler(length) {
  const line = n => JSON.stringify({ type: "system", subtype: "filler", filler: "x".repeat(n) });
  return line(Math.max(0, length - line(0).length));
}

const out = [];
for (const raw of lines) {
  const j = JSON.parse(raw);
  if (j.type === "system" && j.subtype === "init") {
    const kept = scrub(JSON.stringify(Object.fromEntries(INIT_KEYS.filter(k => k in j).map(k => [k, j[k]]))));
    out.push(kept);
    if (flag) out.push(filler(JSON.stringify(j).length - kept.length - 1));
  } else if (KEEP.has(j.type)) {
    const s = scrub(raw);
    JSON.parse(s); // the replacements must keep the line valid JSON
    out.push(s);
  } else if (flag) {
    out.push(filler(JSON.stringify(j).length));
  }
}
fs.writeFileSync(outFile, out.join("\n") + "\n");
