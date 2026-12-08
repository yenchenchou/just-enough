import { test } from "node:test";
import assert from "node:assert/strict";
import {
  assertLedgerError, assertTypeError, budgetRows, deepFreeze, entry, generator, intBetween, oneOf,
} from "./helpers.mjs";

const one = (checkBudget, spent, limit) => checkBudget([entry("2026-06-15", "a", spent)], { a: limit }, "2026-06")[0];

test("AC-14 checkBudget rounds a percent that is exactly halfway away from zero", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const cases = [[5, 1000, 1], [-5, 1000, -1], [1, 8, 13], [-1, 8, -13], [25, 1000, 3], [-25, 1000, -3], [-1005, 1000, -101], [2005, 1000, 201]];
  for (const [spent, limit, percent] of cases) assert.equal(one(checkBudget, spent, limit).percent, percent, `${spent} of ${limit}`);
});

test("AC-14 checkBudget returns 0 and never -0 for a tiny negative percent or an empty month", async () => {
  const { checkBudget } = await import("../src/budget.js");
  assert.ok(Object.is(one(checkBudget, -1, 1000).percent, 0));
  const [empty] = checkBudget([], { a: 0 }, "2026-06");
  assert.ok(Object.is(empty.spent, 0));
  assert.ok(Object.is(empty.remaining, 0));
});

test("AC-14 checkBudget judges warn on the exact cents and not on the rounded percent", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const cases = [
    [7999, 10000, 80, "ok"],
    [8000, 10000, 80, "warn"],
    [799999999999, 999999999999, 80, "ok"],
    [800000000000, 999999999999, 80, "warn"],
    [2, 3, 67, "ok"],
  ];
  for (const [spent, limit, percent, status] of cases) {
    const row = one(checkBudget, spent, limit);
    assert.deepEqual([row.percent, row.status], [percent, status], `${spent} of ${limit}`);
  }
});

test("AC-14 checkBudget says over only above the limit and warn only for positive spending", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const cases = [
    [500, 500, 100, "warn"],
    [501, 500, 100, "over"],
    [1, 1, 100, "warn"],
    [0, 500, 0, "ok"],
    [0, 0, null, "ok"],
    [-7, 0, null, "ok"],
    [7, 0, null, "over"],
    [-900, 1000, -90, "ok"],
  ];
  for (const [spent, limit, percent, status] of cases) {
    const row = one(checkBudget, spent, limit);
    assert.deepEqual([row.percent, row.status], [percent, status], `${spent} of ${limit}`);
  }
});

test("AC-14 checkBudget sums one month of an account and its sub-accounts", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const entries = [
    entry("2026-05-31", "food", 1), entry("2026-06-01", "food", 20), entry("2026-06-30", "food:out:late", 300),
    entry("2026-06-10", "foodtruck", 4000), entry("2026-06-10", "food-x", 50000), entry("2026-07-01", "food", 600000),
    entry("2025-06-10", "food", 7000000),
  ];
  assert.deepEqual(budgetRows(checkBudget(entries, { food: 1000 }, "2026-06")), [
    { account: "food", limit: 1000, spent: 320, remaining: 680, percent: 32, status: "ok" },
  ]);
});

test("AC-14 checkBudget returns one row per limit, sorted by account name, and changes no argument", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const entries = deepFreeze([entry("2026-06-02", "a:b", 90), entry("2026-06-01", "other", 5)]);
  const limits = deepFreeze({ b: 10, "a:b": 100, a2: 10, a: 50, "a-b": 10 });
  const empty = (account) => ({ account, limit: 10, spent: 0, remaining: 10, percent: 0, status: "ok" });
  assert.deepEqual(budgetRows(checkBudget(entries, limits, "2026-06")), [
    { account: "a", limit: 50, spent: 90, remaining: -40, percent: 180, status: "over" },
    empty("a-b"),
    empty("a2"),
    { account: "a:b", limit: 100, spent: 90, remaining: 10, percent: 90, status: "warn" },
    empty("b"),
  ]);
  assert.deepEqual(checkBudget(entries, {}, "2026-06"), []);
});

test("AC-14 checkBudget throws LedgerError BUDGET for a bad month before it checks the limits", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const { LedgerError } = await import("../src/errors.js");
  const bad = ["2026-00", "2026-13", "2026-1", "0999-01", "10000-01", "2026-01-01", " 2026-01", "2026-01\n", "", undefined, null, 202601, ["2026-01"]];
  for (const month of bad) {
    assertLedgerError(() => checkBudget([], {}, month), LedgerError, "BUDGET", String(month));
    assertLedgerError(() => checkBudget([], null, month), LedgerError, "BUDGET", String(month));
  }
  for (const month of ["1000-01", "9999-12", "2026-10"]) assert.deepEqual(checkBudget([], {}, month), [], month);
});

test("AC-14 checkBudget throws TypeError for limits that are not an object of non-negative safe integers", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const bad = [
    null, undefined, [], [1], "a", 5, { a: -1 }, { a: 1.5 }, { a: "5" }, { a: NaN }, { a: 2 ** 53 }, { a: null },
    { a: undefined }, { a: 1, b: -1 },
  ];
  bad.forEach((limits, i) => assertTypeError(() => checkBudget([], limits, "2026-06"), `case ${i}`));
});

test("AC-14 checkBudget percent and status match exact arithmetic on generated amounts", async () => {
  const { checkBudget } = await import("../src/budget.js");
  const next = generator(1414);
  const top = 999999999999;
  for (let run = 0; run < 600; run += 1) {
    const limit = oneOf(next, [intBetween(next, 1, 40), 200 * intBetween(next, 1, 1000), intBetween(next, 1, top)]);
    const near = Math.round(limit * oneOf(next, [-1, -0.5, 0.8, 1]) + intBetween(next, -2, 2));
    const half = (limit / 200) * (2 * intBetween(next, -150, 150) + 1);
    const drawn = oneOf(next, [near, Number.isInteger(half) ? half : near, intBetween(next, -2 * limit, 2 * limit)]);
    const spent = Math.max(-top, Math.min(top, drawn)) + 0; // + 0: never feed -0 in
    const size = (200n * BigInt(Math.abs(spent)) + BigInt(limit)) / (2n * BigInt(limit));
    const percent = Number(spent < 0 ? -size : size);
    const status = spent > limit ? "over" : spent > 0 && 5n * BigInt(spent) >= 4n * BigInt(limit) ? "warn" : "ok";
    const row = one(checkBudget, spent, limit);
    assert.deepEqual(
      { spent: row.spent, remaining: row.remaining, percent: row.percent, status: row.status },
      { spent, remaining: limit - spent, percent, status },
      `${spent} of ${limit}`,
    );
  }
});
