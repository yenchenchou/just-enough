import { test } from "node:test";
import assert from "node:assert/strict";
import { assertTypeError, balanceRows, deepFreeze, entry, generator, intBetween, oneOf } from "./helpers.mjs";

const on = (account, cents) => entry("2026-01-01", account, cents);

test("AC-7 balances sorts the rows by code unit order and lists zero sums", async () => {
  const { balances } = await import("../src/balance.js");
  const entries = [on("b", 1), on("aa", 2), on("a:b", 3), on("a0", 4), on("a-b", 5), on("a", 6), on("a:b", -3)];
  assert.deepEqual(balanceRows(balances(entries)), [
    { account: "a", cents: 6 },
    { account: "a-b", cents: 5 },
    { account: "a0", cents: 4 },
    { account: "a:b", cents: 0 },
    { account: "aa", cents: 2 },
    { account: "b", cents: 1 },
  ]);
});

test("AC-7 balances with a depth cuts the names before it builds the rows", async () => {
  const { balances } = await import("../src/balance.js");
  const entries = [on("g", 16), on("a:e:f", 8), on("a:b", 4), on("a:b:d", 2), on("a:b:c", 1), on("a-x:y:z", 32)];
  assert.deepEqual(balanceRows(balances(entries, { depth: 2 })), [
    { account: "a-x:y", cents: 32 },
    { account: "a:b", cents: 7 },
    { account: "a:e", cents: 8 },
    { account: "g", cents: 16 },
  ]);
  assert.deepEqual(balanceRows(balances(entries, { depth: 9 })), balanceRows(balances(entries)));
});

test("AC-7 balances throws TypeError for a given depth that is not a positive integer", async () => {
  const { balances } = await import("../src/balance.js");
  const entries = [on("a:b", 1)];
  for (const depth of [-1, 1.5, "1", null, NaN, Infinity]) {
    assertTypeError(() => balances(entries, { depth }), String(depth));
  }
  for (const options of [undefined, {}, { depth: undefined }]) {
    assert.deepEqual(balanceRows(balances(entries, options)), [{ account: "a:b", cents: 1 }]);
  }
});

test("AC-7 balances adds no parent rows, returns [] for no entries and leaves its input alone", async () => {
  const { balances } = await import("../src/balance.js");
  assert.deepEqual(balances([]), []);
  assert.deepEqual(balances([], { depth: 1 }), []);
  const entries = deepFreeze([on("z:y:x", 4), on("constructor", 2), on("z:y:x", 1)]);
  assert.deepEqual(balanceRows(balances(entries)), [
    { account: "constructor", cents: 2 },
    { account: "z:y:x", cents: 5 },
  ]);
  assert.deepEqual(balanceRows(balances(entries, { depth: 1 })), [
    { account: "constructor", cents: 2 },
    { account: "z", cents: 5 },
  ]);
});

test("AC-8 totalFor counts the account and its descendants and no look-alike names", async () => {
  const { totalFor } = await import("../src/balance.js");
  const entries = [on("a:b", 1), on("a:b:c", 2), on("a:b:c:d", 4), on("a:b-c", 8), on("a:bc", 16), on("a", 32), on("x:a:b", 64)];
  assert.equal(totalFor(entries, "a:b"), 7);
  assert.equal(totalFor(entries, "a:b:c"), 6);
  assert.equal(totalFor(entries, "a"), 63);
});

test("AC-8 totalFor returns 0 when nothing belongs to the account or the sum cancels", async () => {
  const { totalFor } = await import("../src/balance.js");
  assert.ok(Object.is(totalFor([], "a"), 0));
  assert.ok(Object.is(totalFor([on("a:b", 5)], "a:b:c"), 0));
  assert.ok(Object.is(totalFor(deepFreeze([on("a", -5), on("a:b", 5)]), "a"), 0));
});

test("I-4 balances keeps the total, returns distinct ascending names and respects the depth", async () => {
  const { balances } = await import("../src/balance.js");
  const next = generator(4004);
  const segment = () => oneOf(next, ["a", "b", "a-", "a0", "ab", "z9-x"]);
  const name = () => Array.from({ length: intBetween(next, 1, 4) }, segment).join(":");
  for (let run = 0; run < 500; run += 1) {
    const entries = Array.from({ length: intBetween(next, 0, 25) }, () => on(name(), intBetween(next, -1000000, 1000000)));
    const depth = next() < 0.3 ? undefined : intBetween(next, 1, 5);
    const rows = balances(entries, depth === undefined ? undefined : { depth });
    const label = `run ${run}, depth ${depth}`;
    assert.equal(
      rows.reduce((sum, row) => sum + row.cents, 0),
      entries.reduce((sum, e) => sum + e.cents, 0),
      label,
    );
    const names = rows.map((row) => row.account);
    assert.deepEqual(names, [...new Set(names)].sort(), label);
    if (depth !== undefined) assert.ok(names.every((n) => n.split(":").length <= depth), label);
  }
});
