import { totalFor } from "./balance.js";
import { LedgerError } from "./errors.js";

const MONTH = /^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/;

// Rounds the size and then puts the sign back, so a half goes away from zero.
function percentOf(spent, limit) {
  const size = Math.round(Math.abs(spent * 100) / limit);
  return spent < 0 && size !== 0 ? -size : size;
}

function statusOf(spent, limit) {
  if (spent > limit) return "over";
  if (spent > 0 && spent * 5 >= limit * 4) return "warn";
  return "ok";
}

export function checkBudget(entries, limits, month) {
  if (typeof month !== "string" || !MONTH.test(month)) throw new LedgerError("BUDGET", "invalid month");
  if (typeof limits !== "object" || limits === null || Array.isArray(limits)) {
    throw new TypeError("limits must be an object");
  }
  if (!Object.values(limits).every((v) => Number.isSafeInteger(v) && v >= 0)) {
    throw new TypeError("every limit must be a non-negative safe integer");
  }
  const inMonth = entries.filter((entry) => entry.date.slice(0, 7) === month);
  return Object.keys(limits)
    .sort()
    .map((account) => {
      const limit = limits[account] + 0;
      const spent = totalFor(inMonth, account);
      const percent = limit === 0 ? null : percentOf(spent, limit);
      return { account, limit, spent, remaining: limit - spent, percent, status: statusOf(spent, limit) };
    });
}
