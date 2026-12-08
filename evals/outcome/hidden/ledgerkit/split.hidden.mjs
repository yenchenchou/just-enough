import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX, assertLedgerError, assertTypeError, deepFreeze, exactShares, generator, intBetween, integer, naturalNumber,
} from "./helpers.mjs";

test("AC-9 allocate gives the left over cents to the largest remainders", async () => {
  const { allocate } = await import("../src/split.js");
  assert.deepEqual(allocate(7, deepFreeze([3, 3, 4])), [2, 2, 3]);
  assert.deepEqual(allocate(13, deepFreeze([1, 4, 9])), [1, 4, 8]);
  assert.deepEqual(allocate(11, deepFreeze([4, 2, 1])), [6, 3, 2]);
  assert.deepEqual(allocate(10, deepFreeze([2, 3, 5])), [2, 3, 5]);
});

test("AC-9 allocate gives equal remainders to the earlier share first", async () => {
  const { allocate } = await import("../src/split.js");
  assert.deepEqual(allocate(2, [1, 1, 1, 1]), [1, 1, 0, 0]);
  assert.deepEqual(allocate(5, [0, 1, 0, 1, 1]), [0, 2, 0, 2, 1]);
  assert.deepEqual(allocate(2, [1, 3]), [1, 1]);
  assert.deepEqual(allocate(2, [3, 1]), [2, 0]);
});

test("AC-9 allocate splits a negative amount as the negated split of its absolute value", async () => {
  const { allocate } = await import("../src/split.js");
  assert.deepEqual(allocate(-7, [3, 3, 4]), [-2, -2, -3]);
  assert.deepEqual(allocate(-2, [1, 3]), [-1, -1]);
  assert.deepEqual(allocate(-10, [1, 1, 1, 1]), [-3, -3, -2, -2]);
});

test("AC-9 allocate returns 0 and never -0 for an empty share", async () => {
  const { allocate } = await import("../src/split.js");
  for (const [cents, weights, expected] of [[-1, [1, 1, 0], [-1, 0, 0]], [-3, [0, 5], [0, -3]], [0, [1, 2], [0, 0]]]) {
    const shares = allocate(cents, weights);
    assert.equal(shares.length, expected.length);
    shares.forEach((share, i) => assert.ok(Object.is(share, expected[i]), `allocate(${cents}, [${weights}]) item ${i}: ${share}`));
  }
});

test("AC-9 allocate throws TypeError for a bad argument, also when the weights would be a SPLIT error", async () => {
  const { allocate } = await import("../src/split.js");
  const bad = [
    [1.5, []], [NaN, [0]], [2 ** 53, [1]], ["1", [1]], [undefined, [1]], [1, "11"], [1, undefined], [1, { 0: 1, length: 1 }],
    [1, [0, -1]], [1, [1.5]], [1, ["1"]], [1, [2 ** 53]], [1, [NaN]], [1, [Infinity]], [1, [0, null]],
  ];
  bad.forEach(([cents, weights], i) => assertTypeError(() => allocate(cents, weights), `case ${i}`));
});

test("AC-9 allocate throws LedgerError SPLIT for empty or all zero weights, also for an amount of 0", async () => {
  const { allocate } = await import("../src/split.js");
  const { LedgerError } = await import("../src/errors.js");
  for (const [cents, weights] of [[0, []], [0, [0, 0, 0]], [-5, [0]], [MAX, []]]) {
    assertLedgerError(() => allocate(cents, weights), LedgerError, "SPLIT", `allocate(${cents}, [${weights}])`);
  }
});

test("AC-10 allocate is exact when a product or the weight sum exceeds the safe integer range", async () => {
  const { allocate } = await import("../src/split.js");
  assert.deepEqual(allocate(MAX, [MAX, MAX, MAX]), [3002399751580331, 3002399751580330, 3002399751580330]);
  assert.deepEqual(allocate(-MAX, [1, MAX]), [-1, -(MAX - 1)]);
  assert.deepEqual(allocate(5, [MAX, MAX - 1, MAX]), [2, 1, 2]);
  assert.deepEqual(allocate(MAX - 2, [333333333333, 666666666667]), exactShares(MAX - 2, [333333333333, 666666666667]));
});

test("AC-10 allocate matches exact largest remainder arithmetic on generated large inputs", async () => {
  const { allocate } = await import("../src/split.js");
  const next = generator(1010);
  for (let run = 0; run < 500; run += 1) {
    const cents = integer(next);
    const weights = Array.from({ length: intBetween(next, 1, 8) }, () => naturalNumber(next));
    if (weights.every((w) => w === 0)) weights[0] = MAX;
    assert.deepEqual(allocate(cents, weights), exactShares(cents, weights), `allocate(${cents}, [${weights}])`);
  }
});

test("I-2 allocate shares add up to the amount, stay within one cent and keep zero weights and the sign", async () => {
  const { allocate } = await import("../src/split.js");
  const next = generator(2002);
  for (let run = 0; run < 1000; run += 1) {
    const small = run % 2 === 0;
    const cents = small ? intBetween(next, -500, 500) : integer(next);
    const weights = Array.from({ length: intBetween(next, 1, 12) }, () =>
      small ? intBetween(next, 0, 9) : naturalNumber(next),
    );
    if (weights.every((w) => w === 0)) weights[weights.length - 1] = 1;
    const label = `allocate(${cents}, [${weights}])`;
    const shares = allocate(cents, weights);
    assert.equal(shares.length, weights.length, label);
    assert.ok(shares.every((s) => Number.isSafeInteger(s)), label);
    assert.equal(shares.reduce((sum, s) => sum + BigInt(s), 0n), BigInt(cents), label);
    const total = weights.reduce((sum, w) => sum + BigInt(w), 0n);
    shares.forEach((share, i) => {
      const gap = BigInt(share) * total - BigInt(cents) * BigInt(weights[i]);
      assert.ok(gap < total && -gap < total, `${label}: share ${i} is off by a cent or more`);
      if (weights[i] === 0) assert.ok(share === 0, `${label}: zero weight ${i}`);
      assert.ok(cents >= 0 ? share >= 0 : share <= 0, `${label}: sign of share ${i}`);
    });
  }
});
