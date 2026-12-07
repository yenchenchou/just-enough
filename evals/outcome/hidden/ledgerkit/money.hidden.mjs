import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX, assertLedgerError, assertTypeError, generator, integer } from "./helpers.mjs";

test("AC-1 parseAmount reads grouped and ungrouped whole parts with zero, one or two decimals", async () => {
  const { parseAmount } = await import("../src/money.js");
  const cases = [
    ["12,345,678.9", 1234567890],
    ["999", 99900],
    ["-1,000", -100000],
    ["0.5", 50],
    ["-3.04", -304],
    ["0000012.30", 1230],
    ["000000000000000000000001", 100],
    ["1000000", 100000000],
  ];
  for (const [text, cents] of cases) assert.equal(parseAmount(text), cents, text);
});

test("AC-1 parseAmount removes surrounding whitespace as String.prototype.trim does", async () => {
  const { parseAmount } = await import("../src/money.js");
  assert.equal(parseAmount("\t\n 12.5 \r\n"), 1250);
  assert.equal(parseAmount(" -2 "), -200);
  assert.equal(parseAmount("﻿7.01 "), 701);
});

test("AC-1 parseAmount rejects any other text with LedgerError AMOUNT", async () => {
  const { parseAmount } = await import("../src/money.js");
  const { LedgerError } = await import("../src/errors.js");
  const bad = [
    "   ", "-", "--1", "- 1", "1-", "1 000", "1,00", "1,0000", ",100", "100,", "1,000,00", "1000,000",
    "1,,000", "1.000,50", "1.2.3", "1.-2", "-.5", "5.000", "1e3", "0x10", "Infinity", "NaN", "$5", "1_000", "(5)",
  ];
  for (const text of bad) assertLedgerError(() => parseAmount(text), LedgerError, "AMOUNT", JSON.stringify(text));
});

test("AC-1 parseAmount applies the safe integer limit to the cents of both signs", async () => {
  const { parseAmount } = await import("../src/money.js");
  const { LedgerError } = await import("../src/errors.js");
  assert.equal(parseAmount("-90071992547409.91"), -MAX);
  assert.equal(parseAmount("90,071,992,547,409.91"), MAX);
  assert.equal(parseAmount("000090071992547409.91"), MAX);
  assert.equal(parseAmount("90071992547409.9"), 9007199254740990);
  const over = ["-90071992547409.92", "90,071,992,547,410", "90071992547410", "100000000000000000000", "9".repeat(400)];
  for (const text of over) assertLedgerError(() => parseAmount(text), LedgerError, "AMOUNT", text.slice(0, 30));
});

test("AC-1 parseAmount returns 0 and never -0 for a negative zero amount", async () => {
  const { parseAmount } = await import("../src/money.js");
  for (const text of ["-0", "-0.0", " -0,000.00 ", "-000"]) assert.ok(Object.is(parseAmount(text), 0), text);
});

test("AC-1 parseAmount throws TypeError for a value that is not a string", async () => {
  const { parseAmount } = await import("../src/money.js");
  for (const value of [undefined, null, 0, 12.5, 5n, true, ["1"], {}]) {
    assertTypeError(() => parseAmount(value), String(value));
  }
});

test("AC-2 formatAmount groups thousands, pads the decimals and signs only negative values", async () => {
  const { formatAmount } = await import("../src/money.js");
  const cases = [
    [7, "0.07"],
    [-50, "-0.50"],
    [-100, "-1.00"],
    [99999, "999.99"],
    [100000, "1,000.00"],
    [-99999999, "-999,999.99"],
    [100000000, "1,000,000.00"],
    [-0, "0.00"],
  ];
  for (const [cents, text] of cases) assert.equal(formatAmount(cents), text, String(cents));
});

test("AC-2 formatAmount is exact at the ends of the safe integer range", async () => {
  const { formatAmount } = await import("../src/money.js");
  assert.equal(formatAmount(MAX), "90,071,992,547,409.91");
  assert.equal(formatAmount(-MAX), "-90,071,992,547,409.91");
  assert.equal(formatAmount(9007199254740899), "90,071,992,547,408.99");
});

test("AC-2 formatAmount throws TypeError for anything that is not a safe integer", async () => {
  const { formatAmount } = await import("../src/money.js");
  for (const value of [NaN, Infinity, -Infinity, 2 ** 53, -(2 ** 53), 0.1, -1.5, "5", null, undefined, 5n]) {
    assertTypeError(() => formatAmount(value), String(value));
  }
});

test("I-1 parseAmount inverts formatAmount for generated safe integers", async () => {
  const { parseAmount, formatAmount } = await import("../src/money.js");
  const next = generator(1001);
  const values = [0, 1, -1, 99, -100, 100000, MAX, -MAX, MAX - 1];
  for (let i = 0; i < 2000; i += 1) values.push(integer(next));
  for (const cents of values) assert.equal(parseAmount(formatAmount(cents)), cents, String(cents));
});
