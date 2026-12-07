import { LedgerError } from "./errors.js";

export function allocate(cents, weights) {
  if (!Number.isSafeInteger(cents)) throw new TypeError("cents must be a safe integer");
  if (!Array.isArray(weights)) throw new TypeError("weights must be an array");
  if (!Array.from(weights).every((w) => Number.isSafeInteger(w) && w >= 0)) {
    throw new TypeError("every weight must be a non-negative safe integer");
  }
  const total = weights.reduce((sum, w) => sum + BigInt(w), 0n);
  if (total === 0n) throw new LedgerError("SPLIT", "no weight is greater than zero");

  const size = BigInt(Math.abs(cents));
  const parts = weights.map((w, index) => ({
    index,
    share: (size * BigInt(w)) / total,
    remainder: (size * BigInt(w)) % total,
  }));
  const left = Number(size - parts.reduce((sum, p) => sum + p.share, 0n));
  const ranked = [...parts].sort((a, b) =>
    a.remainder > b.remainder ? -1 : a.remainder < b.remainder ? 1 : a.index - b.index,
  );
  for (const part of ranked.slice(0, left)) part.share += 1n;

  return parts.map(({ share }) => {
    const value = Number(share);
    return cents < 0 && value !== 0 ? -value : value;
  });
}
