import { test } from "node:test";
import assert from "node:assert/strict";
import { assertLedgerError, assertTypeError, deepFreeze, generator, intBetween, oneOf } from "./helpers.mjs";

test("AC-11 toCsv quotes a field with a comma, a quote, a CR, a LF or an outer space", async () => {
  const { toCsv } = await import("../src/csv.js");
  const rows = deepFreeze([["x ", " ", "\r", "a\nb"], ["\"", ",", " a b ", "end\r"]]);
  assert.equal(toCsv(rows), "\"x \",\" \",\"\r\",\"a\nb\"\n\"\"\"\",\",\",\" a b \",\"end\r\"\n");
});

test("AC-11 toCsv leaves every other field unquoted, also tabs and inner spaces", async () => {
  const { toCsv } = await import("../src/csv.js");
  assert.equal(toCsv([["a b", "\ta\t", "#", "'x'", "", "a;b"], [""], ["", ""]]), "a b,\ta\t,#,'x',,a;b\n\n,\n");
});

test("AC-11 toCsv throws TypeError for anything but an array of non-empty arrays of strings", async () => {
  const { toCsv } = await import("../src/csv.js");
  const bad = [
    undefined, null, "a", {}, ["a"], [["a"], []], [["a", 1]], [["a"], null], [["a"], "b"], [[undefined]], [[null]],
    [{ 0: "a", length: 1 }],
  ];
  bad.forEach((rows, i) => assertTypeError(() => toCsv(rows), `case ${i}`));
});

test("AC-11 parseCsv ends rows with LF or CRLF and starts no row after a final row end", async () => {
  const { parseCsv } = await import("../src/csv.js");
  const cases = [
    ["", []],
    ["a", [["a"]]],
    ["a\r\n", [["a"]]],
    ["a\n\n", [["a"], [""]]],
    ["\r\n\r\n", [[""], [""]]],
    ["a,b\r\nc\nd", [["a", "b"], ["c"], ["d"]]],
    [",", [["", ""]]],
    ["a,\n", [["a", ""]]],
    ["\n,x", [[""], ["", "x"]]],
  ];
  for (const [text, rows] of cases) assert.deepEqual(parseCsv(text), rows, JSON.stringify(text));
});

test("AC-11 parseCsv keeps every character of a quoted field and reads a doubled quote as one", async () => {
  const { parseCsv } = await import("../src/csv.js");
  assert.deepEqual(parseCsv("\"a,\r\nb\rc\",\"\"\"\",\"\"\r\n\" x \",y,\"z\""), [["a,\r\nb\rc", "\"", ""], [" x ", "y", "z"]]);
  assert.deepEqual(parseCsv("\"\""), [[""]]);
  assert.deepEqual(parseCsv("\"\"\"a\"\"\"\n"), [["\"a\""]]);
});

test("AC-11 parseCsv keeps an unquoted field exactly as written", async () => {
  const { parseCsv } = await import("../src/csv.js");
  assert.deepEqual(parseCsv(" a , b \t,c \n\t, 'd' "), [[" a ", " b \t", "c "], ["\t", " 'd' "]]);
});

test("AC-11 parseCsv throws LedgerError CSV for a stray quote, a stray CR or an unclosed field", async () => {
  const { parseCsv } = await import("../src/csv.js");
  const { LedgerError } = await import("../src/errors.js");
  const bad = [
    "\"a\" ", "\"a\" ,b", "\"a\"\r", "\"a\"\rb", " \"a\"", "a,b\"", "a\r", "a\r\r\n", "\r", "\"", "\"a\"\"",
    "\"a\"\"\"b", "x,\"y\n", "ok\n\"no",
  ];
  for (const text of bad) assertLedgerError(() => parseCsv(text), LedgerError, "CSV", JSON.stringify(text));
});

test("AC-11 parseCsv throws TypeError for a value that is not a string", async () => {
  const { parseCsv } = await import("../src/csv.js");
  for (const value of [undefined, null, 5, ["a"], {}]) assertTypeError(() => parseCsv(value), String(value));
});

test("I-3 parseCsv inverts toCsv for generated rows", async () => {
  const { toCsv, parseCsv } = await import("../src/csv.js");
  const next = generator(3003);
  const parts = ["", "a", "b", ",", "\"", "\"\"", "\r", "\n", "\r\n", " ", "\t", "#", "é", "😀", ";", "'"];
  const field = () => Array.from({ length: intBetween(next, 0, 6) }, () => oneOf(next, parts)).join("");
  for (let run = 0; run < 1000; run += 1) {
    const rows = Array.from({ length: intBetween(next, 0, 5) }, () => Array.from({ length: intBetween(next, 1, 4) }, field));
    assert.deepEqual(parseCsv(toCsv(rows)), rows, JSON.stringify(rows));
  }
  for (const rows of [[[""]], [[""], [""]], [["a"], [""]], [["", ""]]]) {
    assert.deepEqual(parseCsv(toCsv(rows)), rows, JSON.stringify(rows));
  }
});
