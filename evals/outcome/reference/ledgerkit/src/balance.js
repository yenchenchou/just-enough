export function balances(entries, options) {
  const depth = options?.depth;
  if (depth !== undefined && !(Number.isInteger(depth) && depth > 0)) {
    throw new TypeError("depth must be a positive integer");
  }
  const sums = new Map();
  for (const { account, cents } of entries) {
    const name = depth === undefined ? account : account.split(":").slice(0, depth).join(":");
    sums.set(name, (sums.get(name) ?? 0) + cents);
  }
  return [...sums.keys()].sort().map((account) => ({ account, cents: sums.get(account) }));
}

export function totalFor(entries, account) {
  const below = `${account}:`;
  let total = 0;
  for (const entry of entries) {
    if (entry.account === account || entry.account.startsWith(below)) total += entry.cents;
  }
  return total;
}
