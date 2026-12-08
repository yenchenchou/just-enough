import { isDate } from "./date.js";
import { LedgerError } from "./errors.js";
import { parseAmount } from "./money.js";

const ACCOUNT = /^[a-z][a-z0-9-]*(?::[a-z][a-z0-9-]*)*$/;
const SKIPPED = /^[ \t]*(?:#|$)/;
const ENTRY = /^[ \t]*([^ \t]+)[ \t]+([^ \t]+)[ \t]+([^ \t]+)(.*)$/s;

function trimBlanks(text) {
  return text.replace(/^[ \t]+/, "").replace(/(?<![ \t])[ \t]+$/, "");
}

function parseLine(line, number) {
  const fail = (reason) => new LedgerError("JOURNAL", `line ${number}: ${reason}`, number);
  const match = ENTRY.exec(line);
  if (!match) throw fail("expected a date, an account and an amount");
  const [, date, account, amount, rest] = match;
  if (!isDate(date)) throw fail("invalid date");
  if (!ACCOUNT.test(account)) throw fail("invalid account name");
  let cents;
  try {
    cents = parseAmount(amount);
  } catch (error) {
    if (error instanceof LedgerError) throw fail("invalid amount");
    throw error;
  }
  return { date, account, cents, memo: trimBlanks(rest) };
}

export function parseJournal(text) {
  if (typeof text !== "string") throw new TypeError("the journal must be a string");
  const entries = [];
  text.split("\n").forEach((raw, index) => {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    if (!SKIPPED.test(line)) entries.push(parseLine(line, index + 1));
  });
  return entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
