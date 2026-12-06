import {
  isAbovePowThreshold,
  isOne,
  tryGetIntegerValue,
} from "#lib/assertions";
import { MINUS_ONE, ONE, ZERO } from "#lib/constants";
import {
  negate,
  normalizeDecimal,
  normalizeFraction,
  tryToFraction,
} from "#lib/convert";
import type { Fraction, NumericalNode } from "#lib/nodes";
import { Decimal, Multiply, FunctionCall, Integer, Power } from "#lib/nodes";
import { gcd } from "#math/gcd";
import { extractNthRoot, extractPerfectPower } from "#math/iroot";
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

export function evaluateNumericFloorCeil(
  node: NumericalNode,
  op: "floor" | "ceil",
): Integer | FunctionCall {
  if (node.type === "DECIMAL" && node.exponent < 0n) {
    if (node.whole === 0n) return ZERO;
    if (BigInt.bitLength(node.whole) <= -node.exponent) {
      if (op === "floor") return node.whole > 0n ? ZERO : MINUS_ONE;
      return node.whole > 0n ? ONE : ZERO;
    }
  }

  const frac = tryToFraction(node);
  if (!frac) return new FunctionCall(op, [node]);

  const { numerator, denominator } = frac;
  const q = numerator / denominator;
  const r = numerator % denominator;
  if (op === "floor") return new Integer(r < 0n ? q - 1n : q);
  return new Integer(r > 0n ? q + 1n : q);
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

function divideLargeDecimals(d1: Decimal, d2: Decimal): NumericalNode | null {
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
  if (mod === null || mod === 0n || exp === null || exp <= 0n) {
    return null;
  }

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

function evaluateIntegerPower(
  base: NumericalNode,
  exp: bigint,
): NumericalNode | Power {
  if (base.type !== "FRACTION") {
    let { whole, exponent } = toDecimal(base);
    while (whole !== 0n && whole % 10n === 0n) {
      whole /= 10n;
      exponent += 1n;
    }
    if (whole === 1n || whole === -1n) {
      const sign = whole === -1n && (exp & 1n) !== 0n ? -1n : 1n;
      return normalizeDecimal(sign, exponent * exp);
    }
  }

  if (exp > 0n) {
    if (base.type === "INTEGER") {
      return isAbovePowThreshold(base.value, exp)
        ? new Power(base, new Integer(exp))
        : new Integer(base.value ** exp);
    }
    if (base.type === "DECIMAL") {
      if (isAbovePowThreshold(base.whole, exp)) {
        return new Power(base, new Integer(exp));
      }
      return normalizeDecimal(base.whole ** exp, base.exponent * exp);
    }
  }

  const f = tryToFraction(base);
  if (!f) return new Power(base, new Integer(exp));

  const [num, den, e] =
    exp > 0n
      ? [f.numerator, f.denominator, exp]
      : [f.denominator, f.numerator, -exp];

  return isAbovePowThreshold(num, e) || isAbovePowThreshold(den, e)
    ? new Power(base, new Integer(exp))
    : normalizeFraction(num ** e, den ** e);
}

export function evaluateNumericPower(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | Multiply | Power | null {
  const exp = tryToFraction(right);
  if (!exp) return null;
  if (exp.denominator === 1n) {
    return evaluateIntegerPower(left, exp.numerator);
  }

  let baseNode: NumericalNode = left;
  let scale: NumericalNode = ONE;

  if (left.type === "DECIMAL") {
    const quo = left.exponent / exp.denominator;
    const rem = left.exponent % exp.denominator;
    if (
      isAbovePowThreshold(10n, rem) ||
      ((left.whole === 1n || left.whole === -1n) && rem !== 0n)
    ) {
      return null;
    }

    baseNode = normalizeDecimal(left.whole, rem);
    scale = normalizeDecimal(1n, quo * exp.numerator);
  }

  const base = tryToFraction(baseNode);
  if (!base) return null;

  const isNegBase = base.numerator < 0n;
  if (isNegBase && exp.denominator % 2n === 0n) return null;

  const isNegResult = isNegBase && (exp.numerator & 1n) !== 0n;

  let absNum = isNegBase ? -base.numerator : base.numerator;
  let den = base.denominator;
  let expNum = exp.numerator;
  let expDen = exp.denominator;
  let reducedBase = false;

  const numPow = extractPerfectPower(absNum);
  const denPow = extractPerfectPower(den);
  const k =
    absNum === 1n
      ? denPow.exp
      : den === 1n
        ? numPow.exp
        : gcd(numPow.exp, denPow.exp);

  if (k > 1n) {
    absNum = absNum === 1n ? 1n : numPow.base ** (numPow.exp / k);
    den = den === 1n ? 1n : denPow.base ** (denPow.exp / k);
    reducedBase = true;

    const reducedExp = normalizeFraction(expNum * k, expDen);
    if (reducedExp.type === "INTEGER") {
      const mag = evaluateIntegerPower(
        normalizeFraction(absNum, den),
        reducedExp.value,
      );
      if (mag.type === "POWER") return null;
      const signed = isNegResult ? negate(mag) : mag;
      if (isOne(scale)) return signed;
      return (
        evaluateNumericMultiply(signed, scale) ?? new Multiply(signed, scale)
      );
    }
    expNum = reducedExp.numerator;
    expDen = reducedExp.denominator;
  }

  const numRoot = extractNthRoot(absNum, expDen);
  const denRoot = extractNthRoot(den, expDen);

  if (numRoot.inside === 1n && denRoot.inside === 1n) {
    const root = normalizeFraction(numRoot.outside, denRoot.outside);
    const mag = expNum === 1n ? root : evaluateIntegerPower(root, expNum);
    if (mag.type === "POWER") return null;
    const signed = isNegResult ? negate(mag) : mag;
    if (isOne(scale)) return signed;
    return (
      evaluateNumericMultiply(signed, scale) ?? new Multiply(signed, scale)
    );
  }

  const remExp = floorMod(expNum, expDen);
  const wholeExp = (expNum - remExp) / expDen;

  if (
    !isNegBase &&
    !reducedBase &&
    numRoot.outside === 1n &&
    denRoot.outside === 1n &&
    denRoot.inside === 1n &&
    wholeExp === 0n &&
    isOne(scale)
  ) {
    return null;
  }

  const extracted = normalizeFraction(numRoot.outside, denRoot.outside);
  const outerFromRoot = isOne(extracted)
    ? ONE
    : evaluateIntegerPower(extracted, expNum);
  if (outerFromRoot.type === "POWER") return null;

  const innerBase = normalizeFraction(numRoot.inside, denRoot.inside);
  const outerFromWhole =
    wholeExp === 0n ? ONE : evaluateIntegerPower(innerBase, wholeExp);
  if (outerFromWhole.type === "POWER") return null;

  let outer = evaluateNumericMultiply(outerFromRoot, outerFromWhole);
  if (!outer) return null;

  if (!isOne(scale)) {
    const scaled = evaluateNumericMultiply(outer, scale);
    if (!scaled) return null;
    outer = scaled;
  }

  const complementExp = expDen - remExp;
  if (
    isAbovePowThreshold(numRoot.inside, remExp) ||
    isAbovePowThreshold(denRoot.inside, complementExp)
  ) {
    return null;
  }

  const radicand = numRoot.inside ** remExp * denRoot.inside ** complementExp;
  const radRoot = extractNthRoot(radicand, expDen);

  const radScale = normalizeFraction(radRoot.outside, denRoot.inside);
  if (!isOne(radScale)) {
    const scaled = evaluateNumericMultiply(outer, radScale);
    if (!scaled) return null;
    outer = scaled;
  }

  const radPow = extractPerfectPower(radRoot.inside);
  const innerPower = new Power(
    new Integer(radPow.base),
    normalizeFraction(radPow.exp, expDen),
  );

  if (isNegResult) outer = negate(outer);
  return isOne(outer) ? innerPower : new Multiply(outer, innerPower);
}
