import type { Fraction } from "#math/fraction";
import { gcd } from "#math/gcd";

import { isAbovePowThreshold } from "./assertions";
import type { TreeNode } from "./nodes";

export function tryToFraction(node: TreeNode): Fraction | null {
  if (node.type === "INTEGER") {
    return { numerator: node.value, denominator: 1n };
  }
  if (node.type !== "RATIONAL") return null;
  const { numerator, denominator, exponent } = node;
  if (exponent === 0n) return { numerator, denominator };
  if (isAbovePowThreshold(10n, exponent)) return null;
  if (exponent > 0n) {
    return { numerator: numerator * 10n ** exponent, denominator };
  }
  const pow10 = 10n ** -exponent;
  const g = gcd(numerator < 0n ? -numerator : numerator, pow10);
  return { numerator: numerator / g, denominator: (denominator * pow10) / g };
}
