import {
  isAbovePowThreshold,
  isNegativeNumber,
  isNegativeOne,
  isNumerical,
} from "./assertions";
import { MINUS_ONE, ZERO } from "./constants";
import type { DefinedNode, NumericalNode, TreeNode } from "./nodes";
import { Undefined, Decimal, Fraction, Integer, Multiply } from "./nodes";

export function negate(node: NumericalNode): NumericalNode;
export function negate(node: DefinedNode): Multiply;
export function negate(node: Undefined): Undefined;
export function negate(node: TreeNode): Multiply | Undefined;
export function negate(node: TreeNode) {
  if (node.type === "UNDEFINED") return node;
  if (node.type === "INTEGER") return new Integer(-node.value);
  if (node.type === "DECIMAL") return new Decimal(-node.whole, node.exponent);
  if (node.type === "FRACTION")
    return new Fraction(-node.numerator, node.denominator);
  if (node.type === "MULTIPLY") {
    if (node.right.type === "UNDEFINED") return node;
    if (isNegativeOne(node.left)) return node.right;
    if (isNegativeNumber(node.left))
      return new Multiply(negate(node.left), node.right);
  }
  return new Multiply(MINUS_ONE, node);
}

export function tryToFraction(node: TreeNode): Fraction | null {
  if (!isNumerical(node)) return null;
  if (node.type === "FRACTION") return node;
  if (node.type === "INTEGER") return new Fraction(node.value, 1n);
  if (node.whole && isAbovePowThreshold(10n, node.exponent)) return null;
  return new Fraction(node.whole, 10n ** -node.exponent);
}

export function normalizeDecimal(
  coeff: bigint,
  exp: bigint,
): Decimal | Integer {
  if (coeff === 0n) return ZERO;
  if (exp > 0n && !isAbovePowThreshold(10n, exp)) {
    return new Integer(coeff * 10n ** exp);
  }
  while (coeff % 10n === 0n) {
    coeff /= 10n;
    exp += 1n;
  }
  if (exp === 0n) return new Integer(coeff);
  if (exp > 0n && !isAbovePowThreshold(10n, exp)) {
    return new Integer(coeff * 10n ** exp);
  }
  return new Decimal(coeff, exp);
}

export function normalizeFraction(n: bigint, d: bigint): Integer | Fraction {
  const frac = new Fraction(n, d);
  return frac.denominator === 1n ? new Integer(frac.numerator) : frac;
}
