import { test } from "node:test";
import assert from "node:assert/strict";
import { assertLedgerError, assertTypeError, dateText, generator, intBetween, monthLength, oneOf } from "./helpers.mjs";

test("AC-3 isDate applies the Gregorian leap year rule to centuries", async () => {
  const { isDate } = await import("../src/date.js");
  for (const date of ["1600-02-29", "2400-02-29", "2028-02-29", "2100-02-28"]) assert.equal(isDate(date), true, date);
  for (const date of ["1700-02-29", "2100-02-29", "2200-02-29", "2027-02-29", "2400-02-30"]) {
    assert.equal(isDate(date), false, date);
  }
});

test("AC-3 isDate checks the year range, the month and the length of the month", async () => {
  const { isDate } = await import("../src/date.js");
  for (const date of ["1000-01-01", "9999-12-31", "2026-01-31", "2026-06-30", "2026-08-31"]) {
    assert.equal(isDate(date), true, date);
  }
  const bad = [
    "0999-12-31", "0000-01-01", "2026-06-31", "2026-09-31", "2026-11-31", "2026-00-10", "2026-13-01",
    "2026-01-00", "2026-01-32",
  ];
  for (const date of bad) assert.equal(isDate(date), false, date);
});

test("AC-3 isDate allows nothing before, after or instead of the three digit groups", async () => {
  const { isDate } = await import("../src/date.js");
  const bad = [
    "", " 2026-01-01", "2026-01-01 ", "2026-01-01\n", "x2026-01-01", "2026-01-01T00:00", "2026/01/01",
    "2026-01-1", "26-01-01", "12026-01-01", "-2026-01-01", "2026-001-01",
  ];
  for (const date of bad) assert.equal(isDate(date), false, JSON.stringify(date));
});

test("AC-3 isDate returns false and never throws for a value that is not a string", async () => {
  const { isDate } = await import("../src/date.js");
  const throwing = {
    toString() {
      throw new Error("not to be called");
    },
  };
  const values = [undefined, null, 0, {}, [], ["2026-01-01"], new Date(0), Symbol("2026-01-01"), 5n, throwing];
  values.forEach((value, i) => assert.equal(isDate(value), false, `value ${i}`));
});

test("AC-3 monthOf returns the month and throws LedgerError DATE for anything that is not a date", async () => {
  const { monthOf } = await import("../src/date.js");
  const { LedgerError } = await import("../src/errors.js");
  assert.equal(monthOf("1000-12-31"), "1000-12");
  assert.equal(monthOf("2000-02-29"), "2000-02");
  for (const value of ["2026-02-30", "2026-03", "", " 2026-03-01", undefined, null, 20260301]) {
    assertLedgerError(() => monthOf(value), LedgerError, "DATE", String(value));
  }
});

test("AC-4 schedule takes every day from the start date, not from the item before", async () => {
  const { schedule } = await import("../src/date.js");
  assert.deepEqual(schedule("2026-08-31", 6), [
    "2026-08-31", "2026-09-30", "2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31",
  ]);
  assert.deepEqual(schedule("2026-02-28", 3), ["2026-02-28", "2026-03-28", "2026-04-28"]);
});

test("AC-4 schedule clamps to the length of February in century years", async () => {
  const { schedule } = await import("../src/date.js");
  assert.deepEqual(schedule("2099-12-30", 3), ["2099-12-30", "2100-01-30", "2100-02-28"]);
  assert.deepEqual(schedule("2399-12-31", 3), ["2399-12-31", "2400-01-31", "2400-02-29"]);
});

test("AC-4 schedule checks the start date first and then the count", async () => {
  const { schedule } = await import("../src/date.js");
  const { LedgerError } = await import("../src/errors.js");
  for (const [start, count] of [["2026-02-30", 0], ["2026-02-30", -1], ["soon", 1.5], [undefined, 1], ["2026-1-01", "2"]]) {
    assertLedgerError(() => schedule(start, count), LedgerError, "DATE", `${start}, ${count}`);
  }
  for (const count of [-1, 1.5, "2", NaN, Infinity, null, undefined]) {
    assertTypeError(() => schedule("2026-01-01", count), String(count));
  }
});

test("AC-4 schedule reaches December 9999 and throws LedgerError DATE one month later", async () => {
  const { schedule } = await import("../src/date.js");
  const { LedgerError } = await import("../src/errors.js");
  assert.deepEqual(schedule("9999-12-31", 1), ["9999-12-31"]);
  assert.deepEqual(schedule("9999-10-15", 3), ["9999-10-15", "9999-11-15", "9999-12-15"]);
  assert.equal(schedule("9998-12-31", 13).at(-1), "9999-12-31");
  assert.deepEqual(schedule("9999-12-31", 0), []);
  for (const [start, count] of [["9999-10-15", 4], ["9998-12-31", 14], ["9999-12-31", 2]]) {
    assertLedgerError(() => schedule(start, count), LedgerError, "DATE", `${start}, ${count}`);
  }
});

test("I-5 schedule returns count dates in consecutive months with the clamped start day", async () => {
  const { schedule } = await import("../src/date.js");
  const next = generator(5005);
  for (let run = 0; run < 1000; run += 1) {
    const year = oneOf(next, [intBetween(next, 1000, 9999), 1899, 1999, 2099, 9998, 9999]);
    const month = intBetween(next, 1, 12);
    const length = monthLength(year, month);
    const day = oneOf(next, [intBetween(next, 1, length), length]);
    const room = (9999 - year) * 12 + (12 - month) + 1;
    const count = next() < 0.1 ? Math.min(room, 40) : intBetween(next, 0, Math.min(room, 40));
    const expected = Array.from({ length: count }, (_, k) => {
      const index = year * 12 + month - 1 + k;
      const y = Math.floor(index / 12);
      const m = (index % 12) + 1;
      return dateText(y, m, Math.min(day, monthLength(y, m)));
    });
    const start = dateText(year, month, day);
    assert.deepEqual(schedule(start, count), expected, `schedule(${start}, ${count})`);
  }
});
