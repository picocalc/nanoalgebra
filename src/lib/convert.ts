import { gcd } from "#math/gcd";

import { EvaluatorError } from "./errors";
import { NumericalNode } from "./nodes";

export function invert(node: NumericalNode): NumericalNode {
  return rational(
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

export function rational(
  numerator: bigint,
  denominator: bigint,
  exponent: bigint,
  decimal = false,
): NumericalNode {
  if (denominator === 0n) throw new EvaluatorError("Division by zero");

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

  return new NumericalNode(n, d, e, denominator === 1n && decimal);
}

export function fraction(
  numerator: bigint,
  denominator: bigint,
): NumericalNode {
  return rational(numerator, denominator, 0n, denominator === 1n);
}

export function decimal(whole: bigint, exponent: bigint): NumericalNode {
  return rational(whole, 1n, exponent, true);
}

export function int(n: bigint): NumericalNode {
  return rational(n, 1n, 0n, true);
}
