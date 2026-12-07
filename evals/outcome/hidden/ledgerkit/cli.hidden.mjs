import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MAX, ROOT, assertFails, assertPrints, assertWrongUse, cli, workFolder } from "./helpers.mjs";

const GOOD = "2026-01-02 b:x 2\n2026-01-01 a 1\n";

test("AC-15 balance pads labels and amounts when the total line is not the longest", async (t) => {
  const dir = workFolder(t, { "j.journal": "2026-01-01 a -1,000,000\n2026-01-02 savings:rainy-day 999,999.99\n" });
  assertPrints(
    await cli("balance", `${dir}/j.journal`),
    "a                  -1,000,000.00\n" +
      "savings:rainy-day     999,999.99\n" +
      "total                      -0.01\n",
  );
});

test("AC-15 balance lets the total line set the width of both columns", async (t) => {
  const dir = workFolder(t, { "j.journal": "2026-01-01 a 600\n2026-01-02 b 600\n2026-01-03 b 0\n" });
  assertPrints(await cli("balance", `${dir}/j.journal`), "a        600.00\nb        600.00\ntotal  1,200.00\n");
});

test("AC-15 balance of a journal with no entries prints only the total line", async (t) => {
  const dir = workFolder(t, { "j.journal": "# nothing yet\n\n" });
  assertPrints(await cli("balance", `${dir}/j.journal`), "total  0.00\n");
  assertPrints(await cli("balance", `${dir}/j.journal`, "--depth", "3"), "total  0.00\n");
});

test("AC-15 balance with --depth cuts the names and keeps the total", async (t) => {
  const dir = workFolder(t, { "j.journal": "2026-01-01 a:b:c 1\n2026-01-01 a:b:d 2\n2026-01-01 a:e 4\n2026-01-01 f -7\n" });
  assertPrints(await cli("balance", `${dir}/j.journal`, "--depth", "2"), "a:b     3.00\na:e     4.00\nf      -7.00\ntotal   0.00\n");
  assertPrints(
    await cli("balance", `${dir}/j.journal`, "--depth", "12"),
    "a:b:c   1.00\na:b:d   2.00\na:e     4.00\nf      -7.00\ntotal   0.00\n",
  );
});

test("AC-16 export prints the entries in date order and quotes only the fields that need it", async (t) => {
  const dir = workFolder(t, {
    "j.journal": "2026-03-02 b -1234.5 said \"hi\"\r\n# c\r\n2026-03-01 a 0 café ☕  # kept\r\n2026-03-02 a 7\r\n",
  });
  assertPrints(
    await cli("export", `${dir}/j.journal`),
    "date,account,amount,memo\n" +
      "2026-03-01,a,0.00,café ☕  # kept\n" +
      "2026-03-02,b,\"-1,234.50\",\"said \"\"hi\"\"\"\n" +
      "2026-03-02,a,7.00,\n",
  );
});

test("AC-16 export of a journal with no entries prints only the header row", async (t) => {
  const dir = workFolder(t, { "j.journal": "" });
  assertPrints(await cli("export", `${dir}/j.journal`), "date,account,amount,memo\n");
});

test("AC-16 split prints one formatted share per line", async () => {
  assertPrints(await cli("split", "1,000", "007", "0", "3"), "700.00\n0.00\n300.00\n");
  assertPrints(await cli("split", "-0.01", "1", "1"), "-0.01\n0.00\n");
  assertPrints(await cli("split", "0.03", String(MAX), String(MAX)), "0.02\n0.01\n");
  assertPrints(await cli("split", "5000", "1"), "5,000.00\n");
});

test("AC-16 a missing command or a wrong number of arguments exits 2 with a usage line", async (t) => {
  const dir = workFolder(t, { "j.journal": GOOD });
  const file = `${dir}/j.journal`;
  const calls = [
    [], ["balance"], ["balance", file, file], ["balance", file, "--depth"], ["balance", file, "--depth", "1", "x"],
    ["export"], ["export", file, file], ["split"], ["split", "5"],
  ];
  for (const result of await Promise.all(calls.map((args) => cli(...args)))) assertWrongUse(result);
});

test("AC-16 an unknown option or a file name that starts with -- exits 2 with a usage line", async (t) => {
  const dir = workFolder(t, { "j.journal": GOOD });
  const file = `${dir}/j.journal`;
  const calls = [
    ["balance", file, "--verbose"], ["balance", file, "--deep", "1"], ["balance", file, "--depth=1"],
    ["balance", "--depth", "1", file], ["balance", "--depth"], ["export", file, "--depth", "1"], ["export", "--all"],
    ["balance", "--all"],
  ];
  for (const result of await Promise.all(calls.map((args) => cli(...args)))) assertWrongUse(result);
});

test("AC-16 a --depth that is not digits or starts with 0 exits 2 with a usage line", async (t) => {
  const dir = workFolder(t, { "j.journal": GOOD });
  const depths = ["01", "00", "-1", "1.5", "1.0", "1e1", "0x1", "+1", " 1", "", "two"];
  for (const result of await Promise.all(depths.map((n) => cli("balance", `${dir}/j.journal`, "--depth", n)))) {
    assertWrongUse(result);
  }
});

test("AC-16 a weight that is not digits or is above the safe integer limit exits 2 with a usage line", async () => {
  const weights = ["-1", "+1", "1.5", "1.0", "1e3", "0x1", " 1", "", "x", "1,000", "9007199254740992"];
  for (const result of await Promise.all(weights.map((w) => cli("split", "1", "1", w)))) assertWrongUse(result);
});

test("AC-16 usage checks come before the file is read and before the amount is parsed", async (t) => {
  const dir = workFolder(t, { "bad.journal": "not a journal\n" });
  const calls = [
    ["balance", `${dir}/none`, "--depth", "0"], ["balance", `${dir}/bad.journal`, "--depth", "x"],
    ["export", `${dir}/none`, "extra"], ["split", "abc"], ["split", "abc", "-1"], ["split", "1.234", "1", "x"],
  ];
  for (const result of await Promise.all(calls.map((args) => cli(...args)))) assertWrongUse(result);
});

test("AC-16 an unknown command exits 2 and is named on stderr", async () => {
  for (const args of [["frob"], ["BALANCE", "x"], ["exports", "a", "b", "c"]]) {
    const result = await cli(...args);
    assert.equal(result.status, 2, result.command);
    assert.equal(result.stdout, "", result.command);
    assert.ok(`\n${result.stderr}`.includes(`\nunknown command: ${args[0]}\n`), JSON.stringify(result.stderr));
  }
});

test("AC-16 a file that cannot be read exits 1 and is named as it was given", async (t) => {
  const dir = workFolder(t);
  fs.mkdirSync(path.join(ROOT, dir, "folder"));
  for (const file of [`./${dir}/../${dir}/nope.journal`, `${dir}/folder`]) {
    assertFails(await cli("balance", file), `error: cannot read ${file}`);
    assertFails(await cli("export", file), `error: cannot read ${file}`);
  }
});

test("AC-16 a bad journal line makes balance and export exit 1 with the LedgerError message", async (t) => {
  const { parseJournal } = await import("../src/journal.js");
  const text = "2026-01-01 a 1\n# x\n2026-01-02 a one\n2026-01-03 a 1\n";
  const dir = workFolder(t, { "j.journal": text });
  let message;
  try {
    parseJournal(text);
  } catch (error) {
    message = error.message;
  }
  assert.ok(message?.startsWith("line 3: "), `parseJournal message: ${message}`);
  assertFails(await cli("balance", `${dir}/j.journal`), `error: ${message}`);
  assertFails(await cli("export", `${dir}/j.journal`), `error: ${message}`);
});

test("AC-16 a bad amount or all zero weights make split exit 1 with the LedgerError message", async () => {
  const { parseAmount } = await import("../src/money.js");
  const { allocate } = await import("../src/split.js");
  const messageOf = (fn) => {
    try {
      fn();
    } catch (error) {
      return error.message;
    }
    return assert.fail("nothing was thrown");
  };
  assertFails(await cli("split", "12,34", "1"), `error: ${messageOf(() => parseAmount("12,34"))}`);
  assertFails(await cli("split", "1.00", "0", "00"), `error: ${messageOf(() => allocate(100, [0, 0]))}`);
});
