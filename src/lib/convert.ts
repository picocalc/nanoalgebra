import { gcd } from "#math/gcd";

import { isAbovePowThreshold, isNegativeOne, isNumerical } from "./assertions";
import { MINUS_ONE, ZERO } from "./constants";
import { EvaluatorError } from "./errors";
import type { DefinedNode, NumericalNode, TreeNode } from "./nodes";
import { Integer, Multiply, Rational, Undefined } from "./nodes";

export function negate(node: NumericalNode): NumericalNode;
export function negate(node: DefinedNode): Multiply;
export function negate(node: Undefined): Undefined;
export function negate(node: TreeNode): Multiply | Undefined;
export function negate(node: TreeNode) {
  if (node.type === "UNDEFINED") return node;
  if (node.type === "INTEGER") return new Integer(-node.value);
  if (node.type === "RATIONAL") {
    return new Rational(
      -node.numerator,
      node.denominator,
      node.exponent,
      node.decimal,
    );
  }
  if (node.type === "MULTIPLY") {
    if (node.right.type === "UNDEFINED") return node;
    if (isNegativeOne(node.left)) return node.right;
    if (isNumerical(node.left)) {
      return new Multiply(negate(node.left), node.right);
    }
  }
  return new Multiply(MINUS_ONE, node);
}

export function invert(node: Rational): NumericalNode {
  return normalizeRational(
    node.denominator,
    node.numerator,
    -node.exponent,
    node.decimal,
  );
}

function stripTrailingZeros(
  numerator: bigint,
  exponent: bigint,
): [bigint, bigint] {
  let n = numerator;
  let e = exponent;
  while (n !== 0n && n % 10n === 0n) {
    n /= 10n;
    e++;
  }
  return [n, e];
}

export function toRational(node: NumericalNode): Rational {
  if (node.type === "RATIONAL") return node;
  const [n, e] = stripTrailingZeros(node.value, 0n);
  return new Rational(n, 1n, e, true);
}

export function normalizeRational(
  numerator: bigint,
  denominator: bigint,
  exponent: bigint,
  decimal = false,
): NumericalNode {
  if (denominator === 0n) throw new EvaluatorError("Division by zero");
  if (numerator === 0n) return ZERO;

  let n = denominator < 0n ? -numerator : numerator;
  let d = denominator < 0n ? -denominator : denominator;
  let e = exponent;

  const g = gcd(n < 0n ? -n : n, d);
  n /= g;
  d /= g;

  let twos = 0n;
  let fives = 0n;
  while (d % 2n === 0n) {
    d /= 2n;
    twos++;
  }
  while (d % 5n === 0n) {
    d /= 5n;
    fives++;
  }
  if (twos > 0n || fives > 0n) {
    const shift = twos > fives ? twos : fives;
    const scale = twos > fives ? 5n ** (twos - fives) : 2n ** (fives - twos);
    n *= scale;
    e -= shift;
  }

  [n, e] = stripTrailingZeros(n, e);

  if (d === 1n && e >= 0n && !isAbovePowThreshold(10n, e)) {
    return new Integer(n * 10n ** e);
  }

  return new Rational(n, d, e, denominator === 1n && decimal);
}

export function fromFraction(
  numerator: bigint,
  denominator: bigint,
): Integer | Rational {
  return normalizeRational(numerator, denominator, 0n);
}

export function fromDecimal(
  whole: bigint,
  exponent: bigint,
): Integer | Rational {
  return normalizeRational(whole, 1n, exponent, true);
}
