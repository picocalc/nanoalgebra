import { isAbovePowThreshold, isOne, tryToInteger } from "#lib/assertions";
import { ZERO } from "#lib/constants";
import { int, rational } from "#lib/convert";
import type { NumericalNode, Power } from "#lib/nodes";
import { floorMod, modPow } from "#math/modulo";

function alignExponents(
  a: NumericalNode,
  b: NumericalNode,
): { c1: bigint; c2: bigint; exp: bigint } | null {
  if (isAbovePowThreshold(10n, a.exponent - b.exponent)) return null;
  const exp = a.exponent < b.exponent ? a.exponent : b.exponent;
  return {
    c1: a.numerator * 10n ** (a.exponent - exp),
    c2: b.numerator * 10n ** (b.exponent - exp),
    exp,
  };
}

export function evaluateNumericBinary(
  left: NumericalNode,
  right: NumericalNode,
  subtract = false,
): NumericalNode | null {
  const aligned = alignExponents(left, right);
  if (!aligned) return null;

  const { c1, c2, exp } = aligned;
  if (left.denominator === right.denominator) {
    return rational(
      subtract ? c1 - c2 : c1 + c2,
      left.denominator,
      exp,
      left.decimal && right.decimal,
    );
  }

  const num = subtract
    ? c1 * right.denominator - c2 * left.denominator
    : c1 * right.denominator + c2 * left.denominator;
  return rational(
    num,
    left.denominator * right.denominator,
    exp,
    left.decimal && right.decimal,
  );
}

export function evaluateNumericMultiply(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode {
  return rational(
    left.numerator * right.numerator,
    left.denominator * right.denominator,
    left.exponent + right.exponent,
    left.decimal && right.decimal,
  );
}

export function evaluateNumericDivide(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode {
  if (isOne(right)) return left;
  return rational(
    left.numerator * right.denominator,
    left.denominator * right.numerator,
    left.exponent - right.exponent,
  );
}

export function evaluateNumericMod(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  if (
    left.denominator === 1n &&
    right.denominator === 1n &&
    left.exponent >= 0n &&
    right.exponent >= 0n &&
    !isAbovePowThreshold(10n, right.exponent)
  ) {
    const mod = right.numerator * 10n ** right.exponent;
    const pow10 = modPow(10n, left.exponent, mod < 0n ? -mod : mod);
    const rem = floorMod((left.numerator % mod) * pow10, mod);
    return int(rem);
  }

  const aligned = alignExponents(left, right);
  if (!aligned) return null;

  const { c1, c2, exp } = aligned;
  return rational(
    floorMod(c1 * right.denominator, c2 * left.denominator),
    left.denominator * right.denominator,
    exp,
    left.decimal && right.decimal,
  );
}

export function evaluatePowerMod(
  power: Power,
  right: NumericalNode,
): NumericalNode | null {
  const mod = tryToInteger(right);
  const exp = tryToInteger(power.right);
  if (!mod || !exp || exp <= 0n) return null;

  const m = mod < 0n ? -mod : mod;
  if (m === 1n) return ZERO;

  let b: bigint;
  const base = tryToInteger(power.left);
  if (base !== null) {
    b = floorMod(base, m);
  } else if (
    power.left.type === "NUMERICAL" &&
    power.left.denominator === 1n &&
    power.left.exponent >= 0n
  ) {
    const pow10 = modPow(10n, power.left.exponent, m);
    b = floorMod((power.left.numerator % m) * pow10, m);
  } else {
    return null;
  }

  const rem = modPow(b, exp, m);
  return int(floorMod(rem, mod));
}
