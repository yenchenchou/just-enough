import { test } from "node:test";
import assert from "node:assert/strict";
import { assertLedgerError, assertTypeError, dateText, entry, entryRows, generator, intBetween } from "./helpers.mjs";

test("AC-5 parseJournal separates the fields by any run of spaces and tabs", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const rows = parseJournal(" \t2026-03-01 \t assets:bank-2\t\t-1,234.5 \t two words\t \n2026-03-02\ta\t7\tx");
  assert.deepEqual(entryRows(rows), [
    entry("2026-03-01", "assets:bank-2", -123450, "two words"),
    entry("2026-03-02", "a", 700, "x"),
  ]);
});

test("AC-5 parseJournal trims only spaces and tabs around the memo and keeps the rest", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const rows = parseJournal("2026-03-01 cash 1  hi \t  there  \t\n2026-03-02 cash 2\t# not a comment #\n");
  assert.deepEqual(
    rows.map((row) => row.memo),
    [" hi \t  there ", "# not a comment #"],
  );
});

test("AC-5 parseJournal removes exactly one carriage return at the end of a line", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const rows = parseJournal("2026-03-01 cash 1 x\r\r\n\r\n# note\r\n2026-03-02 cash 2\r\n2026-03-03 cash 3 a\rb\r");
  assert.deepEqual(entryRows(rows), [
    entry("2026-03-01", "cash", 100, "x\r"),
    entry("2026-03-02", "cash", 200, ""),
    entry("2026-03-03", "cash", 300, "a\rb"),
  ]);
});

test("AC-5 parseJournal skips blank lines and indented comment lines", async () => {
  const { parseJournal } = await import("../src/journal.js");
  assert.deepEqual(parseJournal(""), []);
  assert.deepEqual(parseJournal("\n\n \t \n\t# x\n  #2026-01-01 a 1\n#\n\t\t"), []);
  assert.deepEqual(entryRows(parseJournal("   # head\n\t\n2026-01-01 a 1\n \t# tail")), [entry("2026-01-01", "a", 100)]);
});

test("AC-5 parseJournal sorts by date and keeps the text order within one date", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const next = generator(505);
  const written = Array.from({ length: 80 }, (_, i) =>
    entry(dateText(2026, intBetween(next, 1, 3), intBetween(next, 1, 3)), "cash", (80 - i) * 100, `n${i}`),
  );
  const text = written.map((e) => `${e.date} cash ${e.cents / 100} ${e.memo}\n`).join("");
  const days = [...new Set(written.map((e) => e.date))].sort();
  const expected = days.flatMap((day) => written.filter((e) => e.date === day));
  assert.deepEqual(entryRows(parseJournal(text)), expected);
});

test("AC-5 parseJournal throws TypeError for a value that is not a string", async () => {
  const { parseJournal } = await import("../src/journal.js");
  for (const value of [undefined, null, 5, ["2026-01-01 a 1"], {}]) assertTypeError(() => parseJournal(value), String(value));
});

test("AC-6 parseJournal reports an invalid date as JOURNAL with the line number in line and message", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const { LedgerError } = await import("../src/errors.js");
  const text = "# head\r\n\r\n2026-01-01 cash 1\r\n \t\r\n  # more\r\n2026-02-29 cash 1\r\n";
  const error = assertLedgerError(() => parseJournal(text), LedgerError, "JOURNAL");
  assert.equal(error.line, 6);
  assert.ok(error.message.startsWith("line 6: "), error.message);
});

test("AC-6 parseJournal accepts only well formed account names", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const { LedgerError } = await import("../src/errors.js");
  for (const name of ["a", "a-", "x9--", "a:b:c:d", "assets:bank-2:z-"]) {
    assert.equal(parseJournal(`2026-01-01 ${name} 1`)[0].account, name);
  }
  const bad = ["Assets", "aB", "assets:", ":assets", "a::b", "2a", "-a", "a_b", "a:2024", "a:-b", "a.b", "café", "a/b"];
  for (const name of bad) {
    const error = assertLedgerError(() => parseJournal(`\n2026-01-01 ${name} 1\n`), LedgerError, "JOURNAL", name);
    assert.equal(error.line, 2, name);
  }
});

test("AC-6 parseJournal turns a bad amount or a missing field into JOURNAL", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const { LedgerError } = await import("../src/errors.js");
  const bad = [
    "2026-01-01 cash 1,00", "2026-01-01 cash x", "2026-01-01 cash 90071992547409.92", "2026-01-01 cash 5#",
    "2026-01-01", "cash 5", "2026-01-01 cash \t ", "  nonsense",
  ];
  for (const line of bad) {
    const error = assertLedgerError(() => parseJournal(`2026-01-01 a 1\n${line}`), LedgerError, "JOURNAL", line);
    assert.equal(error.line, 2, line);
    assert.ok(error.message.startsWith("line 2: "), error.message);
  }
});

test("AC-6 parseJournal reports the first bad line of the text, not of the date order", async () => {
  const { parseJournal } = await import("../src/journal.js");
  const { LedgerError } = await import("../src/errors.js");
  const text = "2026-09-09 a 1\n2026-12-01 Bad 1\n2026-01-01 a nope\n";
  const error = assertLedgerError(() => parseJournal(text), LedgerError, "JOURNAL");
  assert.equal(error.line, 2);
});
