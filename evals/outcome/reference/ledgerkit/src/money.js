import { LedgerError } from "./errors.js";

const AMOUNT = /^(-?)(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/;
const LIMIT = BigInt(Number.MAX_SAFE_INTEGER);

export function parseAmount(text) {
  if (typeof text !== "string") throw new TypeError("the amount must be a string");
  const match = AMOUNT.exec(text.trim());
  if (!match) throw new LedgerError("AMOUNT", `invalid amount ${JSON.stringify(text)}`);
  const [, sign, whole, fraction = ""] = match;
  const size = BigInt(whole.replaceAll(",", "")) * 100n + BigInt(fraction.padEnd(2, "0"));
  if (size > LIMIT) throw new LedgerError("AMOUNT", `amount out of range ${JSON.stringify(text)}`);
  const cents = Number(size);
  return sign && cents !== 0 ? -cents : cents;
}

export function formatAmount(cents) {
  if (!Number.isSafeInteger(cents)) throw new TypeError("cents must be a safe integer");
  const size = Math.abs(cents);
  const rest = size % 100;
  const whole = String((size - rest) / 100).replace(/\B(?=(\d{3})+$)/g, ",");
  return `${cents < 0 ? "-" : ""}${whole}.${String(rest).padStart(2, "0")}`;
}
