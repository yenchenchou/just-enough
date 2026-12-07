import { test } from "node:test";
import assert from "node:assert/strict";
import { deepFreeze, entry, monthRows } from "./helpers.mjs";

const row = (month, income, expenses, net) => ({ month, income, expenses, net });

test("AC-12 summarize fills every month across a year boundary, from entries in any order", async () => {
  const { summarize } = await import("../src/report.js");
  const entries = deepFreeze([
    entry("2027-02-01", "income:job", 500),
    entry("2026-11-30", "expenses:food", 30),
    entry("2027-02-28", "expenses", 20),
    entry("2026-11-01", "income", 100),
  ]);
  assert.deepEqual(monthRows(summarize(entries)), [
    row("2026-11", 100, 30, 70),
    row("2026-12", 0, 0, 0),
    row("2027-01", 0, 0, 0),
    row("2027-02", 500, 20, 480),
  ]);
});

test("AC-12 summarize takes the month range from all entries, also from other accounts", async () => {
  const { summarize } = await import("../src/report.js");
  const entries = [entry("2026-04-02", "income", 9), entry("2026-06-30", "assets:cash", 1), entry("2026-03-15", "liabilities", 2)];
  assert.deepEqual(monthRows(summarize(entries)), [
    row("2026-03", 0, 0, 0),
    row("2026-04", 9, 0, 9),
    row("2026-05", 0, 0, 0),
    row("2026-06", 0, 0, 0),
  ]);
  assert.deepEqual(summarize([]), []);
});

test("AC-12 summarize counts only income and expenses with their sub-accounts, and subtracts for net", async () => {
  const { summarize } = await import("../src/report.js");
  const day = (account, cents) => entry("2026-07-01", account, cents);
  const entries = [
    day("income", 1000), day("income:job:bonus", 200), day("incomes", 7), day("income-tax", 11),
    day("expenses:a", -300), day("expenses", 50), day("expensesx", 13), day("assets:income", 17),
  ];
  assert.deepEqual(monthRows(summarize(entries)), [row("2026-07", 1200, -250, 1450)]);
});

test("AC-13 reportCsv writes every month and quotes only the grouped amounts", async () => {
  const { reportCsv } = await import("../src/report.js");
  const entries = deepFreeze([
    entry("2026-03-09", "income", -5),
    entry("2026-01-09", "expenses:big", 123456789),
    entry("2026-03-10", "expenses", -100000),
  ]);
  assert.equal(
    reportCsv(entries),
    "month,income,expenses,net\n" +
      "2026-01,0.00,\"1,234,567.89\",\"-1,234,567.89\"\n" +
      "2026-02,0.00,0.00,0.00\n" +
      "2026-03,-0.05,\"-1,000.00\",999.95\n",
  );
});
