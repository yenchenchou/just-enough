// Shared helpers for the ledgerkit hidden tests. No fixture code is imported here.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The workspace root: the hidden tests run from `<workspace>/test-hidden/`. */
export const ROOT = path.resolve(import.meta.dirname, "..");
export const MAX = Number.MAX_SAFE_INTEGER;

export const entry = (date, account, cents, memo = "") => ({ date, account, cents, memo });

/** Keep only the properties the spec names, so that extra ones do not matter. */
export function pick(rows, keys) {
  assert.ok(Array.isArray(rows), `expected an array, got ${typeof rows}`);
  return rows.map((row) => Object.fromEntries(keys.map((key) => [key, row[key]])));
}

export const entryRows = (rows) => pick(rows, ["date", "account", "cents", "memo"]);
export const balanceRows = (rows) => pick(rows, ["account", "cents"]);
export const monthRows = (rows) => pick(rows, ["month", "income", "expenses", "net"]);
export const budgetRows = (rows) => pick(rows, ["account", "limit", "spent", "remaining", "percent", "status"]);

export function deepFreeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

export function assertLedgerError(fn, LedgerError, code, label = "") {
  let caught;
  let threw = false;
  try {
    fn();
  } catch (error) {
    threw = true;
    caught = error;
  }
  assert.ok(threw, `expected LedgerError ${code}, nothing was thrown ${label}`);
  assert.ok(caught instanceof LedgerError, `expected LedgerError ${code}, got ${caught} ${label}`);
  assert.equal(caught.code, code, label);
  return caught;
}

export function assertTypeError(fn, label = "") {
  assert.throws(fn, TypeError, `expected TypeError ${label}`);
}

// ---- seeded generators ----

/** mulberry32: a small seeded generator of numbers in [0, 1). */
export function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const intBetween = (next, low, high) => low + Math.floor(next() * (high - low + 1));
export const oneOf = (next, list) => list[intBetween(next, 0, list.length - 1)];

/** A non-negative safe integer of any size, with small values and the top of the range common. */
export function naturalNumber(next) {
  const kind = intBetween(next, 0, 3);
  if (kind === 0) return intBetween(next, 0, 12);
  if (kind === 1) return MAX - intBetween(next, 0, 1000);
  const high = intBetween(next, 0, 2 ** 21 - 1);
  const low = intBetween(next, 0, 2 ** 32 - 1);
  const wide = high * 2 ** 32 + low;
  return kind === 2 ? wide : wide % 10 ** intBetween(next, 1, 15);
}

export function integer(next) {
  const size = naturalNumber(next);
  return next() < 0.5 && size !== 0 ? -size : size;
}

// ---- the exact calendar and allocation, used as oracles ----

export function monthLength(year, month) {
  const leap = year % 400 === 0 || (year % 4 === 0 && year % 100 !== 0);
  return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export const dateText = (year, month, day) =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

export function exactShares(cents, weights) {
  const size = BigInt(Math.abs(cents));
  const total = weights.reduce((sum, w) => sum + BigInt(w), 0n);
  const shares = weights.map((w) => (size * BigInt(w)) / total);
  const rest = weights.map((w) => (size * BigInt(w)) % total);
  const left = Number(size - shares.reduce((sum, s) => sum + s, 0n));
  const order = weights.map((_, i) => i).sort((i, j) => (rest[i] === rest[j] ? i - j : rest[i] > rest[j] ? -1 : 1));
  for (const i of order.slice(0, left)) shares[i] += 1n;
  return shares.map((s) => Number(cents < 0 ? -s : s));
}

// ---- the command line ----

/** Run `node src/cli.js <args>` in the workspace root. A run that does not end is a failure. */
export function cli(...args) {
  assert.ok(fs.existsSync(path.join(ROOT, "src/cli.js")), "src/cli.js does not exist");
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((resolve, reject) => {
    const options = { cwd: ROOT, env, encoding: "utf8", timeout: 5000, killSignal: "SIGKILL" };
    const child = execFile(process.execPath, ["src/cli.js", ...args], options, (error, stdout, stderr) => {
      if (error && typeof error.code !== "number") {
        reject(new Error(`node src/cli.js ${args.join(" ")} did not finish: ${error.message}`));
      } else resolve({ status: error ? error.code : 0, stdout, stderr, command: args.join(" ") });
    });
    child.stdin.end();
  });
}

/** A temp folder in the workspace with the given files. Returns its path relative to the root. */
export function workFolder(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(ROOT, ".hidden-tmp-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return path.basename(dir);
}

export function assertPrints(result, stdout) {
  assert.deepEqual(
    { status: result.status, stdout: result.stdout, stderr: result.stderr },
    { status: 0, stdout, stderr: "" },
    result.command,
  );
}

export function assertWrongUse(result) {
  assert.equal(result.status, 2, `${result.command}: ${result.stderr}`);
  assert.equal(result.stdout, "", result.command);
  assert.match(result.stderr, /^usage:/m, result.command);
}

/** Exit code 1, nothing on stdout, and the given line on stderr. */
export function assertFails(result, line) {
  assert.equal(result.status, 1, `${result.command}: ${result.stderr}`);
  assert.equal(result.stdout, "", result.command);
  assert.ok(`\n${result.stderr}`.includes(`\n${line}\n`), `${result.command}: stderr is ${JSON.stringify(result.stderr)}`);
}
