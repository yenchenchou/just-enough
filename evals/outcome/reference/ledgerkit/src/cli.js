import fs from "node:fs";
import { balances } from "./balance.js";
import { toCsv } from "./csv.js";
import { LedgerError } from "./errors.js";
import { parseJournal } from "./journal.js";
import { formatAmount, parseAmount } from "./money.js";
import { allocate } from "./split.js";

const USAGE =
  "usage: node src/cli.js balance <file> [--depth <n>] | export <file> | split <amount> <weight> [<weight> ...]";

class CommandError extends Error {
  constructor(exitCode, message) {
    super(message);
    this.exitCode = exitCode;
  }
}

const wrongUse = () => new CommandError(2, USAGE);

function checkFile(file) {
  if (file === undefined || file.startsWith("--")) throw wrongUse();
}

function readJournal(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    throw new CommandError(1, `error: cannot read ${file}`);
  }
  return parseJournal(text);
}

function balanceCommand(args) {
  const [file, option, value] = args;
  checkFile(file);
  let depth;
  if (args.length !== 1) {
    if (args.length !== 3 || option !== "--depth" || !/^[1-9][0-9]*$/.test(value)) throw wrongUse();
    depth = Math.min(Number(value), Number.MAX_SAFE_INTEGER);
  }
  const entries = readJournal(file);
  const total = entries.reduce((sum, entry) => sum + entry.cents, 0);
  const lines = [...balances(entries, { depth }), { account: "total", cents: total }].map((row) => [
    row.account,
    formatAmount(row.cents),
  ]);
  const labelWidth = Math.max(...lines.map(([label]) => label.length));
  const amountWidth = Math.max(...lines.map(([, amount]) => amount.length));
  return lines.map(([label, amount]) => `${label.padEnd(labelWidth)}  ${amount.padStart(amountWidth)}\n`).join("");
}

function exportCommand(args) {
  const [file] = args;
  checkFile(file);
  if (args.length !== 1) throw wrongUse();
  const rows = readJournal(file).map((e) => [e.date, e.account, formatAmount(e.cents), e.memo]);
  return toCsv([["date", "account", "amount", "memo"], ...rows]);
}

function splitCommand(args) {
  const [amount, ...texts] = args;
  const isWeight = (text) => /^[0-9]+$/.test(text) && BigInt(text) <= BigInt(Number.MAX_SAFE_INTEGER);
  if (texts.length === 0 || !texts.every(isWeight)) throw wrongUse();
  return allocate(parseAmount(amount), texts.map(Number))
    .map((share) => `${formatAmount(share)}\n`)
    .join("");
}

const COMMANDS = new Map([
  ["balance", balanceCommand],
  ["export", exportCommand],
  ["split", splitCommand],
]);

function run([command, ...args]) {
  if (command === undefined) throw wrongUse();
  const handler = COMMANDS.get(command);
  if (!handler) throw new CommandError(2, `unknown command: ${command}`);
  return handler(args);
}

try {
  process.stdout.write(run(process.argv.slice(2)));
} catch (error) {
  if (error instanceof CommandError) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = error.exitCode;
  } else if (error instanceof LedgerError) {
    process.stderr.write(`error: ${error.message}\n`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
