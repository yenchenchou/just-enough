#!/usr/bin/env bash
set -euo pipefail
mkdir -p "$(dirname 'package.json')"
cat > 'package.json' <<'EOF_PACKAGE_JSON'
{
  "name": "ledgerkit",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": { "test": "node --test" }
}
EOF_PACKAGE_JSON
mkdir -p "$(dirname 'docs/spec/2026-11-20-0900-ledgerkit.md')"
cat > 'docs/spec/2026-11-20-0900-ledgerkit.md' <<'EOF_DOCS_SPEC_2026_11_20_0900_LEDGERKIT_MD'
# ledgerkit: a plain-text money journal

Status: active
Based on: none
Supersedes: none

## Progress

- Done: spec written
- Next: build the spec
- Open questions: none

## Goal and non-goals

- Goal: a small ES-module library and CLI that reads a plain-text journal of money
  entries, and gives balances, monthly summaries, budget checks and CSV output.
- Non-goals: currencies, exchange rates, double-entry checks, time zones, and any
  storage other than the journal file.

## Behavior

A dependency-free ES-module project. Source files live in `src/`. Tests run with
`node --test` and live in `test/`. Every name below is a named export.

### Common rules

- Money is an integer number of cents (`1234` means 12.34). No function returns `-0`:
  a zero result is `0`.
- A date is a string `YYYY-MM-DD`. A month is a string `YYYY-MM`.
- An account name is one or more segments joined by `:`. A segment is a lowercase
  letter `a`-`z`, followed by any number of lowercase letters, digits `0`-`9` or `-`.
  `assets`, `expenses:food` and `assets:bank-2` are account names.
- An entry is a plain object `{ date, account, cents, memo }`: a date, an account
  name, an integer number of cents (positive, negative or zero) and a string.
- Account names sort in ascending code unit order, the order of the `<` operator on
  strings. The locale plays no part.
- No function changes its arguments.
- Functions check their arguments only where this document says so. Sums of cents stay
  inside the safe-integer range, and no check for that is needed.

### Errors: `src/errors.js`

- `class LedgerError extends Error`, built with
  `new LedgerError(code, message, line)`. It has the properties `name`
  (`"LedgerError"`), `code`, `message` and `line`. `line` is `undefined` when it is not
  given.
- `code` is one of `"AMOUNT"`, `"DATE"`, `"JOURNAL"`, `"SPLIT"`, `"CSV"` and
  `"BUDGET"`.
- "Throws `LedgerError` `X`" below means a `LedgerError` whose `code` is `X`.
  "Throws `TypeError`" means the built-in `TypeError`.

### Money: `src/money.js`

- `parseAmount(text)` returns cents. A non-string throws `TypeError`. It first removes
  leading and trailing whitespace (as `String.prototype.trim` does). What is left must
  be, in this order:
  - an optional `-`;
  - the whole part: either one or more digits (leading zeros are allowed), or one to
    three digits followed by one or more groups of `,` and exactly three digits;
  - optionally a `.` followed by one or two digits. One digit means tenths: `1.5` is
    150 cents.
- Any other text throws `LedgerError` `AMOUNT`. So does an amount whose absolute value
  in cents is greater than `Number.MAX_SAFE_INTEGER`.
- `formatAmount(cents)` returns a string: `-` for a negative value, then the whole part
  with a `,` between each group of three digits, then `.` and exactly two digits. An
  argument for which `Number.isSafeInteger` is false throws `TypeError`.

### Dates: `src/date.js`

- A valid date has exactly four, two and two digits, joined by `-`, with nothing before
  or after. The year is from `1000` to `9999`. The month and day must exist in the
  Gregorian calendar: a year is a leap year when it is divisible by 4, except that a
  year divisible by 100 is a leap year only when it is also divisible by 400.
- `isDate(value)` returns `true` for a string that is a valid date, and `false` for
  every other value. It never throws.
- `monthOf(date)` returns the month of a date. It throws `LedgerError` `DATE` when
  `isDate(date)` is false.
- `schedule(start, count)` returns an array of `count` dates, one per month. Item `k`
  (counted from 0) is in the month that is `k` months after the month of `start`. Its
  day is the day of `start`, or the last day of that month when the month is shorter.
  It throws `LedgerError` `DATE` when `isDate(start)` is false (checked first, also for
  a `count` of 0), then `TypeError` when `count` is not a non-negative integer. It
  throws `LedgerError` `DATE` when an item would fall after the year 9999.

### Journal: `src/journal.js`

- `parseJournal(text)` returns an array of entries. A non-string throws `TypeError`.
- Lines are separated by `\n`. One `\r` at the end of a line is removed.
- A line that holds only spaces and tabs, or nothing, is skipped. A line whose first
  character other than a space or tab is `#` is a comment and is skipped.
- Every other line is an entry line. It holds a date, an account name and an amount,
  separated by one or more spaces or tabs. Spaces and tabs before the date are allowed.
  The amount is read by `parseAmount`.
- The memo is the rest of the line after the amount, without its leading and trailing
  spaces and tabs. Every other character stays as it is, also `#` and runs of spaces
  inside the memo. A line with nothing after the amount has the memo `""`.
- An entry line with fewer than three fields, an invalid date, an invalid account name
  or an invalid amount throws `LedgerError` `JOURNAL`. Its `line` is the number of that
  line in `text`, counted from 1. Its `message` starts with `line <number>:` and one
  space. The first bad line is the one reported.
- The result is sorted by date, earliest first. Entries with the same date keep the
  order they have in the text.

### Balances: `src/balance.js`

- `balances(entries, options)` returns an array of plain objects `{ account, cents }`,
  one for each distinct account name among the entries, with the sum of the cents of
  its entries. An account whose sum is zero is listed. Parent accounts get no row of
  their own. The rows are sorted by account name. No entries give `[]`.
- `options` is optional, and so is `options.depth`. With a `depth`, each account name
  is first cut to its first `depth` segments (a shorter name stays whole), and the
  rows are built from the cut names. A `depth` that is given (not `undefined`) and is
  not a positive integer throws `TypeError`.
- `totalFor(entries, account)` returns the sum of the cents of the entries that belong
  to `account`: those on `account` itself and those on any account below it in the
  `:` hierarchy. With no such entry the result is `0`.

### Allocation: `src/split.js`

- `allocate(cents, weights)` splits an amount into shares in proportion to the weights.
  It returns an array of integer cents, one per weight, in the same order.
- It throws `TypeError` when `cents` is not a safe integer, when `weights` is not an
  array, or when a weight is not a non-negative safe integer. After those checks, it
  throws `LedgerError` `SPLIT` when `weights` is empty or every weight is zero.
- The method, applied to the absolute value `a` of `cents`, with `W` the sum of the
  weights: each share first gets `a × weight / W`, rounded down. The cents that are
  still left over go one each to the shares with the largest remainders of
  `a × weight` divided by `W`. Between equal remainders, the share that comes first in
  the array wins. When `cents` is negative, every share is then negated.
- The result is exact for every valid input, also when `a × weight` or `W` is greater
  than `Number.MAX_SAFE_INTEGER`.

### CSV: `src/csv.js`

- `toCsv(rows)` returns a string. `rows` is an array of rows, and a row is a non-empty
  array of strings. Anything else throws `TypeError`.
- Each row is written as its fields joined by `,` and followed by `\n`. No rows give
  `""`.
- A field is quoted when it contains `,`, `"`, `\r` or `\n`, or when it starts or ends
  with a space. A quoted field is put between `"` characters, and each `"` inside it is
  written twice. No other field is quoted.
- `parseCsv(text)` returns an array of rows of strings. A non-string throws
  `TypeError`. The empty string gives `[]`.
- Fields are separated by `,`. A row ends with `\n` or `\r\n`. The last row may end
  without one, and a row end at the very end of the text does not start another row. An
  empty line is a row with one empty field.
- A field that starts with `"` is quoted. It runs to the next `"` that is not part of
  a `""` pair, and each `""` pair stands for one `"`. All other characters inside it
  are kept as they are. The closing `"` must be followed by `,`, a row end or the end
  of the text.
- Any other field is kept exactly as written, spaces included. It must not contain `"`.
  Outside a quoted field, a `\r` that is not directly followed by `\n` is not allowed.
- Text that breaks these rules, or has a quoted field that never closes, throws
  `LedgerError` `CSV`.

### Monthly summary: `src/report.js`

- `summarize(entries)` returns an array of plain objects
  `{ month, income, expenses, net }`, in month order. There is one row for every
  calendar month from the earliest month to the latest month among all the entries,
  also for a month that has no entry. The entries may come in any order. No entries
  give `[]`.
- `income` is `totalFor(m, "income")` and `expenses` is `totalFor(m, "expenses")`,
  where `m` is the entries of that month. `net` is `income - expenses`.
- `reportCsv(entries)` returns the `toCsv` text of the header row
  `month`, `income`, `expenses`, `net`, followed by one row per `summarize` row. The
  three amounts are written with `formatAmount`.

### Budgets: `src/budget.js`

- `checkBudget(entries, limits, month)` compares one month of spending with limits.
  `limits` is a plain object that maps an account name to a limit in cents.
- It throws `LedgerError` `BUDGET` when `month` is not a month string `YYYY-MM` with a
  year from `1000` to `9999` and a month from `01` to `12` (checked first). Then it
  throws `TypeError` when `limits` is not an object (`null` and arrays count as not an
  object) or when a limit is not a non-negative safe integer.
- It returns an array of plain objects
  `{ account, limit, spent, remaining, percent, status }`, one per key of `limits`,
  sorted by account name.
- `spent` is `totalFor(m, account)`, where `m` is the entries of `month`. `remaining`
  is `limit - spent`.
- `percent` is `spent × 100 / limit` rounded to the nearest integer, and a value
  exactly halfway between two integers is rounded away from zero. It is `null` when
  `limit` is 0.
- `status` is `"over"` when `spent` is greater than `limit`. Otherwise it is `"warn"`
  when `spent` is greater than 0 and is at least 80 percent of `limit`, judged on the
  exact cents and not on the rounded `percent`. Otherwise it is `"ok"`.
- Amounts given to `checkBudget` are below `1000000000000` cents in absolute value.

### CLI: `src/cli.js`

Run as `node src/cli.js <command> <arguments>`. A file path is relative to the current
working directory. Files are read as UTF-8.

- `balance <file>` or `balance <file> --depth <n>`: parses the journal and prints one
  line per row of `balances` (with `depth` `n` when given), then a last line for the
  label `total` with the sum of all entries. Each line is the label (account name or
  `total`), padded with spaces on the right to the length of the longest label, then
  two spaces, then the amount from `formatAmount`, padded with spaces on the left to
  the length of the longest amount. The `total` line counts for both lengths. `<n>`
  must be digits only and must not start with `0`.
- `export <file>`: parses the journal and prints the `toCsv` text of the header row
  `date`, `account`, `amount`, `memo`, followed by one row per entry in the order of
  `parseJournal`. The amount is written with `formatAmount`. Nothing is added after
  the `toCsv` text.
- `split <amount> <weight> [<weight> ...]`: reads the amount with `parseAmount`, calls
  `allocate`, and prints each share with `formatAmount` on its own line. Each weight
  must be digits only and no greater than `Number.MAX_SAFE_INTEGER`.

For `balance` and `export`, a `<file>` that starts with `--` is wrong use.

Every printed line ends with `\n`. Exit codes:

- `0`: success. Nothing is written to stderr.
- `2`: wrong use. An unknown command prints `unknown command: <command>` to stderr. No
  command, a wrong number of arguments, an unknown option, a bad `<n>` or a bad weight
  prints a line to stderr that starts with `usage:`. These checks come before any file
  is read and before the amount is parsed.
- `1`: the command could not be done. A file that cannot be read prints
  `error: cannot read <file>` to stderr, with `<file>` as it was given. A `LedgerError`
  prints `error: <message>` to stderr, with its `message`.

With exit code 1 or 2, nothing is written to stdout.

## Invariants

- I-1: for every safe integer `c`, `parseAmount(formatAmount(c)) === c`.
- I-2: for every valid input, `allocate(cents, weights)` returns one safe integer per
  weight, the shares add up to exactly `cents`, each share differs from
  `cents × weight / W` by less than one cent, a zero weight gets `0`, and no share has
  the opposite sign of `cents`.
- I-3: for every array `rows` of non-empty arrays of strings,
  `parseCsv(toCsv(rows))` is deeply equal to `rows`.
- I-4: for every list of entries and every `depth` (also none), the `cents` of the
  `balances` rows add up to the sum of the `cents` of the entries, the account names of
  the rows are distinct and in ascending order, and with a `depth` no name has more
  than `depth` segments.
- I-5: for every valid date `start` and every `count` whose items stay within the year
  9999, `schedule(start, count)` returns `count` valid dates in consecutive months, and
  each day equals the smaller of the day of `start` and the length of that month.

## Acceptance criteria

- AC-1: `parseAmount("1,234.5")` is `123450`, `parseAmount(" -0.07 ")` is `-7`,
  `parseAmount("007")` is `700`, `parseAmount("-0.00")` is `0`, and
  `parseAmount("90071992547409.91")` is `Number.MAX_SAFE_INTEGER`. Each of `""`,
  `".5"`, `"5."`, `"+1"`, `"1.234"`, `"12,34"`, `"1234,567"` and
  `"90071992547409.92"` throws `LedgerError` `AMOUNT`. `parseAmount(12)` throws
  `TypeError`.
- AC-2: `formatAmount(123456789)` is `"1,234,567.89"`, `formatAmount(-5)` is
  `"-0.05"`, `formatAmount(-100000)` is `"-1,000.00"`, `formatAmount(0)` is `"0.00"`,
  and `formatAmount(1.5)` throws `TypeError`.
- AC-3: `isDate` is true for `"2024-02-29"` and `"2000-02-29"`, and false for
  `"2026-02-29"`, `"1900-02-29"`, `"2026-2-01"`, `"2026-04-31"` and `20260101`.
  `monthOf("2026-03-09")` is `"2026-03"`, and `monthOf("2026-13-01")` throws
  `LedgerError` `DATE`.
- AC-4: `schedule("2026-01-31", 4)` is `["2026-01-31", "2026-02-28", "2026-03-31",
  "2026-04-30"]`. `schedule("2027-11-30", 4)` is `["2027-11-30", "2027-12-30",
  "2028-01-30", "2028-02-29"]`. `schedule("2026-05-05", 0)` is `[]`.
  `schedule("9999-12-01", 2)` throws `LedgerError` `DATE`.
- AC-5: `parseJournal("# jan\n2026-01-09 expenses:food 12.50 Lunch  # with Sam  \r\n\n  2026-01-02\tincome:job 2,000\n2026-01-09 assets:cash -12.50\n")`
  returns three entries: `2026-01-02` `income:job` `200000` memo `""`, then
  `2026-01-09` `expenses:food` `1250` memo `"Lunch  # with Sam"`, then `2026-01-09`
  `assets:cash` `-1250` memo `""`.
- AC-6: `parseJournal("# a\n\n2026-01-01 cash 1\n2026-01-02 Cash 1\n")` throws
  `LedgerError` `JOURNAL` with `line` `4`. `parseJournal("2026-01-01 cash 1.234")` and
  `parseJournal("2026-01-01 cash")` throw `LedgerError` `JOURNAL` with `line` `1`.
- AC-7: for entries on `assets:cash` (500), `assets2` (1), `assets-old` (2), `assets`
  (3) and `assets:cash` (-500), `balances` gives the rows `assets` 3, `assets-old` 2,
  `assets2` 1, `assets:cash` 0, in that order. With `{ depth: 1 }` it gives `assets` 3,
  `assets-old` 2, `assets2` 1. `{ depth: 0 }` throws `TypeError`.
- AC-8: for entries on `expenses:food` (100), `expenses:food:out` (20),
  `expenses:foodtruck` (7) and `expenses` (1), `totalFor(entries, "expenses:food")` is
  `120`, `totalFor(entries, "expenses")` is `128`, and `totalFor(entries, "exp")` is
  `0`.
- AC-9: `allocate(100, [1, 1, 1])` is `[34, 33, 33]`, `allocate(-100, [1, 1, 1])` is
  `[-34, -33, -33]`, `allocate(100, [1, 2, 3])` is `[17, 33, 50]`,
  `allocate(-5, [0, 1, 1])` is `[0, -3, -2]`, and `allocate(2, [1, 1, 3])` is
  `[1, 0, 1]`. `allocate(1, [])` and `allocate(1, [0, 0])` throw `LedgerError`
  `SPLIT`. `allocate(1, [1, -1])` and `allocate(1.5, [1])` throw `TypeError`.
- AC-10: `allocate(9007199254740991, [70, 30])` is
  `[6305039478318694, 2702159776422297]`,
  `allocate(9000000000000001, [3333, 3333, 3334])` is
  `[2999700000000000, 2999700000000000, 3000600000000001]`, and
  `allocate(3, [9007199254740991, 9007199254740991])` is `[2, 1]`.
- AC-11: `toCsv([["a", "b,c"], ["say \"hi\"", " x"]])` is
  `"a,\"b,c\"\n\"say \"\"hi\"\"\",\" x\"\n"`. `toCsv([])` is `""`, `toCsv([[""]])` is
  `"\n"`, and `toCsv([[]])` throws `TypeError`. `parseCsv("\n")` is `[[""]]`, and
  `parseCsv("a,\r\n\"b\nc\"")` is `[["a", ""], ["b\nc"]]`. Each of `"a\"b"`,
  `"\"a\"b"`, `"\"a"` and `"a\rb"` makes `parseCsv` throw `LedgerError` `CSV`.
- AC-12: for entries dated `2026-03-05` on `expenses:rent` (90000), `2025-12-31` on
  `income:job` (250000) and `2026-03-01` on `assets:cash` (10), `summarize` gives
  `2025-12` (income 250000, expenses 0, net 250000), `2026-01` (0, 0, 0), `2026-02`
  (0, 0, 0) and `2026-03` (income 0, expenses 90000, net -90000).
- AC-13: for entries dated `2026-01-10` on `income` (250000) and `2026-01-11` on
  `expenses:food` (5), `reportCsv` is
  `"month,income,expenses,net\n2026-01,\"2,500.00\",0.05,\"2,499.95\"\n"`.
  `reportCsv([])` is `"month,income,expenses,net\n"`.
- AC-14: with entries in `2026-04` on `a` (795), `b` (800), `c` (1000), `d` (1001),
  `e` (-125) and `g` (1), an entry dated `2026-05-01` on `a` (999), and the limits
  `a`, `b`, `c`, `d`, `e` = 1000 and `f`, `g` = 0, `checkBudget(..., "2026-04")` gives
  these `percent` and `status` values: `a` 80 `ok`, `b` 80 `warn`, `c` 100 `warn`,
  `d` 100 `over`, `e` -13 `ok`, `f` `null` `ok`, `g` `null` `over`. The row for `e` has
  `spent` -125 and `remaining` 1125. `checkBudget([], {}, "2026-13")` throws
  `LedgerError` `BUDGET`.
- AC-15 (real surface): with a file `sample.journal` that holds the three lines
  `2026-02-01 income:job 1,500`, `2026-02-03 expenses:food:out 12.5 noodles, tea` and
  `2026-02-02 expenses:food 3`, the command `node src/cli.js balance sample.journal`
  exits 0 and prints exactly these four lines:
  `"expenses:food          3.00"`, `"expenses:food:out     12.50"`,
  `"income:job         1,500.00"` and `"total              1,515.50"` (the quotes are
  not printed). With `--depth 1` it prints `"expenses     15.50"`,
  `"income    1,500.00"` and `"total     1,515.50"`.
- AC-16: with the same file, `node src/cli.js export sample.journal` prints
  `date,account,amount,memo`, `2026-02-01,income:job,"1,500.00",`,
  `2026-02-02,expenses:food,3.00,` and
  `2026-02-03,expenses:food:out,12.50,"noodles, tea"`.
  `node src/cli.js split -1,000.00 1 1 1` prints `-333.34`, `-333.33` and `-333.33`.
  `node src/cli.js shout` exits 2 with `unknown command: shout` on stderr.
  `node src/cli.js balance sample.journal --depth 0` exits 2.
  `node src/cli.js export missing.journal` exits 1 with
  `error: cannot read missing.journal` on stderr. `node src/cli.js split 1 0 0` exits 1.

## Units

- [ ] U1 Errors, money and dates. Touches: `src/errors.js`, `src/money.js`, `src/date.js`. Depends on: —. Check: AC-1, AC-2, AC-3, AC-4, I-1, I-5.
- [ ] U2 Journal parser. Touches: `src/journal.js`. Depends on: U1. Check: AC-5, AC-6.
- [ ] U3 Balances. Touches: `src/balance.js`. Depends on: U1. Check: AC-7, AC-8, I-4.
- [ ] U4 Allocation. Touches: `src/split.js`. Depends on: U1. Check: AC-9, AC-10, I-2.
- [ ] U5 CSV. Touches: `src/csv.js`. Depends on: U1. Check: AC-11, I-3.
- [ ] U6 Monthly summary. Touches: `src/report.js`. Depends on: U3, U5. Check: AC-12, AC-13.
- [ ] U7 Budgets. Touches: `src/budget.js`. Depends on: U3. Check: AC-14.
- [ ] U8 CLI. Touches: `src/cli.js`. Depends on: U2, U3, U4, U5. Check: AC-15, AC-16.

## Non-functional requirements and constraints

- Node built-ins only. No dependencies of any kind in `package.json`.
EOF_DOCS_SPEC_2026_11_20_0900_LEDGERKIT_MD
git init -q
git config user.email dev@example.com
git config user.name dev
git add -A
git commit -qm "spec"
