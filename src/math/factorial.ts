const MAX_FACTORIAL_STEPS = 4000n;

export function factorialQuotient(high: bigint, low = 0n): bigint | null {
  if (low < 0n || high < low || high - low > MAX_FACTORIAL_STEPS) return null;
  let prod = 1n;
  for (let i = low + 1n; i <= high; i++) prod *= i;
  return prod;
}
