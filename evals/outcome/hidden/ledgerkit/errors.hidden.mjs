import { test } from "node:test";
import assert from "node:assert/strict";

test("AC-6 LedgerError is an Error with name, code, message and an optional line", async () => {
  const { LedgerError } = await import("../src/errors.js");
  const bare = new LedgerError("CSV", "broken text");
  assert.ok(bare instanceof Error);
  assert.ok(bare instanceof LedgerError);
  assert.deepEqual([bare.name, bare.code, bare.message, bare.line], ["LedgerError", "CSV", "broken text", undefined]);
  const placed = new LedgerError("JOURNAL", "line 9: bad", 9);
  assert.deepEqual([placed.name, placed.code, placed.message, placed.line], ["LedgerError", "JOURNAL", "line 9: bad", 9]);
});
