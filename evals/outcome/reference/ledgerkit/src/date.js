import { LedgerError } from "./errors.js";

const DATE = /^([1-9]\d{3})-(\d{2})-(\d{2})$/;
const LAST_MONTH = 9999 * 12 + 11;

function isLeap(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function daysIn(year, month) {
  if (month === 2) return isLeap(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isDate(value) {
  if (typeof value !== "string") return false;
  const match = DATE.exec(value);
  if (!match) return false;
  const [year, month, day] = match.slice(1).map(Number);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

function checkDate(value) {
  if (!isDate(value)) throw new LedgerError("DATE", "invalid date");
}

export function monthOf(date) {
  checkDate(date);
  return date.slice(0, 7);
}

export function schedule(start, count) {
  checkDate(start);
  if (!Number.isInteger(count) || count < 0) throw new TypeError("count must be a non-negative integer");
  const [startYear, startMonth, startDay] = start.split("-").map(Number);
  const first = startYear * 12 + startMonth - 1;
  if (count > 0 && first + count - 1 > LAST_MONTH) {
    throw new LedgerError("DATE", "the schedule runs past the year 9999");
  }
  return Array.from({ length: count }, (_, k) => {
    const year = Math.floor((first + k) / 12);
    const month = ((first + k) % 12) + 1;
    const day = Math.min(startDay, daysIn(year, month));
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  });
}
