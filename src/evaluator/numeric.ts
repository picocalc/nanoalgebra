import {
  isAbovePowThreshold,
  isOne,
  tryGetIntegerValue,
} from "#lib/assertions";
import { ZERO } from "#lib/constants";
import { normalizeRational, toRational } from "#lib/convert";
import type { NumericalNode, Power, Rational } from "#lib/nodes";
import { Integer } from "#lib/nodes";
import { floorMod, modPow } from "#math/modulo";

function alignExponents(
  a: Rational,
  b: Rational,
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
  const a = toRational(left);
  const b = toRational(right);
  const aligned = alignExponents(a, b);
  if (!aligned) return null;

  const { c1, c2, exp } = aligned;
  if (a.denominator === b.denominator) {
    return normalizeRational(
      subtract ? c1 - c2 : c1 + c2,
      a.denominator,
      exp,
      a.decimal && b.decimal,
    );
  }

  const num = subtract
    ? c1 * b.denominator - c2 * a.denominator
    : c1 * b.denominator + c2 * a.denominator;
  return normalizeRational(
    num,
    a.denominator * b.denominator,
    exp,
    a.decimal && b.decimal,
  );
}

export function evaluateNumericMultiply(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode {
  const a = toRational(left);
  const b = toRational(right);
  return normalizeRational(
    a.numerator * b.numerator,
    a.denominator * b.denominator,
    a.exponent + b.exponent,
    a.decimal && b.decimal,
  );
}

export function evaluateNumericDivide(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode {
  if (isOne(right)) return left;
  const a = toRational(left);
  const b = toRational(right);
  return normalizeRational(
    a.numerator * b.denominator,
    a.denominator * b.numerator,
    a.exponent - b.exponent,
  );
}

export function evaluateNumericMod(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  const a = toRational(left);
  const b = toRational(right);

  if (
    a.denominator === 1n &&
    b.denominator === 1n &&
    a.exponent >= 0n &&
    b.exponent >= 0n &&
    !isAbovePowThreshold(10n, b.exponent)
  ) {
    const mod = b.numerator * 10n ** b.exponent;
    const pow10 = modPow(10n, a.exponent, mod < 0n ? -mod : mod);
    const rem = floorMod((a.numerator % mod) * pow10, mod);
    return new Integer(rem);
  }

  const aligned = alignExponents(a, b);
  if (!aligned) return null;

  const { c1, c2, exp } = aligned;
  return normalizeRational(
    floorMod(c1 * b.denominator, c2 * a.denominator),
    a.denominator * b.denominator,
    exp,
    a.decimal && b.decimal,
  );
}

export function evaluatePowerMod(
  power: Power,
  right: NumericalNode,
): Integer | null {
  const mod = tryGetIntegerValue(right);
  const exp = tryGetIntegerValue(power.right);
  if (!mod || !exp || exp <= 0n) return null;

  const m = mod < 0n ? -mod : mod;
  if (m === 1n) return ZERO;

  let b: bigint;
  const base = tryGetIntegerValue(power.left);
  if (base !== null) {
    b = floorMod(base, m);
  } else if (
    power.left.type === "RATIONAL" &&
    power.left.denominator === 1n &&
    power.left.exponent >= 0n
  ) {
    const pow10 = modPow(10n, power.left.exponent, m);
    b = floorMod((power.left.numerator % m) * pow10, m);
  } else {
    return null;
  }

  const rem = modPow(b, exp, m);
  return new Integer(floorMod(rem, mod));
}
