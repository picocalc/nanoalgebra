import {
  isAbovePowThreshold,
  isOne,
  tryGetIntegerValue,
} from "#lib/assertions";
import { ZERO } from "#lib/constants";
import {
  normalizeDecimal,
  normalizeFraction,
  tryToFraction,
} from "#lib/convert";
import type { Fraction, NumericalNode, Power } from "#lib/nodes";
import { Decimal, Integer } from "#lib/nodes";
import { floorMod, modPow } from "#math/modulo";

function alignDecimals(
  d1: Decimal,
  d2: Decimal,
): { c1: bigint; c2: bigint; exp: bigint } | null {
  if (isAbovePowThreshold(10n, d1.exponent - d2.exponent)) return null;
  const exp = d1.exponent < d2.exponent ? d1.exponent : d2.exponent;
  return {
    c1: d1.whole * 10n ** (d1.exponent - exp),
    c2: d2.whole * 10n ** (d2.exponent - exp),
    exp,
  };
}

function toDecimal(node: Integer | Decimal): Decimal {
  return node.type === "INTEGER" ? new Decimal(node.value, 0n) : node;
}

export function evaluateNumericPair(
  left: NumericalNode,
  right: NumericalNode,
  fracOp: (a: Fraction, b: Fraction) => [bigint, bigint],
  decOp: (d1: Decimal, d2: Decimal) => [bigint, bigint] | null,
): NumericalNode | null {
  if (left.type === "FRACTION" || right.type === "FRACTION") {
    const f1 = tryToFraction(left);
    const f2 = tryToFraction(right);
    if (!f1 || !f2) return null;
    const [n, d] = fracOp(f1, f2);
    return normalizeFraction(n, d);
  }
  const res = decOp(toDecimal(left), toDecimal(right));
  if (!res) return null;
  return normalizeDecimal(res[0], res[1]);
}

export function evaluateNumericBinary(
  left: NumericalNode,
  right: NumericalNode,
  subtract = false,
): NumericalNode | null {
  return evaluateNumericPair(
    left,
    right,
    (a, b) => [
      subtract
        ? a.numerator * b.denominator - b.numerator * a.denominator
        : a.numerator * b.denominator + b.numerator * a.denominator,
      a.denominator * b.denominator,
    ],
    (a, b) => {
      const aligned = alignDecimals(a, b);
      if (!aligned) return null;
      const { c1, c2, exp } = aligned;
      return [subtract ? c1 - c2 : c1 + c2, exp];
    },
  );
}

export function evaluateNumericMultiply(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  if (left.type === "FRACTION" && right.type === "DECIMAL") {
    const dec = divideLargeDecimals(
      new Decimal(left.numerator * right.whole, right.exponent),
      new Decimal(left.denominator, 0n),
    );
    if (dec) return dec;
  }
  if (left.type === "DECIMAL" && right.type === "FRACTION") {
    const dec = divideLargeDecimals(
      new Decimal(left.whole * right.numerator, left.exponent),
      new Decimal(right.denominator, 0n),
    );
    if (dec) return dec;
  }

  return evaluateNumericPair(
    left,
    right,
    (a, b) => [a.numerator * b.numerator, a.denominator * b.denominator],
    (a, b) => [a.whole * b.whole, a.exponent + b.exponent],
  );
}

export function divideLargeDecimals(
  d1: Decimal,
  d2: Decimal,
): NumericalNode | null {
  const reduced = normalizeFraction(d1.whole, d2.whole);
  const exp = d1.exponent - d2.exponent;

  if (reduced.type === "INTEGER") {
    return normalizeDecimal(reduced.value, exp);
  }

  let den = reduced.denominator;
  let twos = 0n;
  let fives = 0n;

  while (den % 2n === 0n) {
    den /= 2n;
    twos++;
  }
  while (den % 5n === 0n) {
    den /= 5n;
    fives++;
  }

  if (den !== 1n) return null;

  const shift = twos > fives ? twos : fives;
  const scale = twos > fives ? 5n ** (twos - fives) : 2n ** (fives - twos);

  return normalizeDecimal(reduced.numerator * scale, exp - shift);
}

export function evaluateNumericDivide(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  if (isOne(right)) return left;
  if (left.type !== "FRACTION" && right.type !== "FRACTION") {
    const d1 = toDecimal(left);
    const d2 = toDecimal(right);
    const aligned = alignDecimals(d1, d2);
    if (!aligned) return divideLargeDecimals(d1, d2);
    return normalizeFraction(aligned.c1, aligned.c2);
  }

  const f1 = tryToFraction(left);
  const f2 = tryToFraction(right);
  if (!f1 || !f2) return null;
  return normalizeFraction(
    f1.numerator * f2.denominator,
    f1.denominator * f2.numerator,
  );
}

export function evaluateNumericMod(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  if (left.type !== "FRACTION" && right.type !== "FRACTION") {
    const d1 = toDecimal(left);
    const d2 = toDecimal(right);
    if (
      d1.exponent >= 0n &&
      d2.exponent >= 0n &&
      !isAbovePowThreshold(10n, d2.exponent)
    ) {
      const mod = d2.whole * 10n ** d2.exponent;
      const pow10 = modPow(10n, d1.exponent, mod < 0n ? -mod : mod);
      const rem = floorMod((d1.whole % mod) * pow10, mod);
      return new Integer(rem);
    }
  }

  return evaluateNumericPair(
    left,
    right,
    (a, b) => {
      const n1 = a.numerator * b.denominator;
      const n2 = b.numerator * a.denominator;
      return [floorMod(n1, n2), a.denominator * b.denominator];
    },
    (a, b) => {
      const aligned = alignDecimals(a, b);
      if (!aligned) return null;
      const { c1, c2, exp } = aligned;
      return [floorMod(c1, c2), exp];
    },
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
  } else if (power.left.type === "DECIMAL" && power.left.exponent >= 0n) {
    const pow10 = modPow(10n, power.left.exponent, m);
    b = floorMod((power.left.whole % m) * pow10, m);
  } else {
    return null;
  }

  const rem = modPow(b, exp, m);
  return new Integer(floorMod(rem, mod));
}
