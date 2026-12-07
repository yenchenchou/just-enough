import { totalFor } from "./balance.js";
import { toCsv } from "./csv.js";
import { formatAmount } from "./money.js";

const monthIndex = (date) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

function monthName(index) {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function summarize(entries) {
  if (entries.length === 0) return [];
  const byMonth = new Map();
  let first = Infinity;
  let last = -Infinity;
  for (const entry of entries) {
    const index = monthIndex(entry.date);
    first = Math.min(first, index);
    last = Math.max(last, index);
    if (!byMonth.has(index)) byMonth.set(index, []);
    byMonth.get(index).push(entry);
  }
  const rows = [];
  for (let index = first; index <= last; index += 1) {
    const inMonth = byMonth.get(index) ?? [];
    const income = totalFor(inMonth, "income");
    const expenses = totalFor(inMonth, "expenses");
    rows.push({ month: monthName(index), income, expenses, net: income - expenses });
  }
  return rows;
}

export function reportCsv(entries) {
  const rows = summarize(entries).map((row) => [
    row.month,
    formatAmount(row.income),
    formatAmount(row.expenses),
    formatAmount(row.net),
  ]);
  return toCsv([["month", "income", "expenses", "net"], ...rows]);
}
