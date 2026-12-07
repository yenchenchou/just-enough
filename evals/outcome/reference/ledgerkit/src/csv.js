import { LedgerError } from "./errors.js";

const NEEDS_QUOTES = /[,"\r\n]|^ | $/;

function isRow(row) {
  return Array.isArray(row) && row.length > 0 && Array.from(row).every((f) => typeof f === "string");
}

function writeField(field) {
  return NEEDS_QUOTES.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}

export function toCsv(rows) {
  if (!Array.isArray(rows) || !Array.from(rows).every(isRow)) {
    throw new TypeError("rows must be an array of non-empty arrays of strings");
  }
  return rows.map((row) => `${row.map(writeField).join(",")}\n`).join("");
}

export function parseCsv(text) {
  if (typeof text !== "string") throw new TypeError("the CSV text must be a string");
  const fail = (reason) => new LedgerError("CSV", reason);
  const rows = [];
  let at = 0;

  function quotedField() {
    let field = "";
    at += 1;
    for (;;) {
      const quote = text.indexOf('"', at);
      if (quote === -1) throw fail("a quoted field never closes");
      field += text.slice(at, quote);
      at = quote + 1;
      if (text[at] !== '"') return field;
      field += '"';
      at += 1;
    }
  }

  function plainField() {
    const start = at;
    while (at < text.length && !',\r\n"'.includes(text[at])) at += 1;
    if (text[at] === '"') throw fail("a quote inside an unquoted field");
    return text.slice(start, at);
  }

  while (at < text.length) {
    const row = [];
    for (;;) {
      row.push(text[at] === '"' ? quotedField() : plainField());
      if (text[at] === ",") {
        at += 1;
        continue;
      }
      if (at === text.length) break;
      if (text[at] === "\n") at += 1;
      else if (text.startsWith("\r\n", at)) at += 2;
      else throw fail("expected a comma or a row end");
      break;
    }
    rows.push(row);
  }
  return rows;
}
