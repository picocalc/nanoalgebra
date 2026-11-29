import { ONE, ZERO } from "#lib/constants";
import {
  alignDecimals,
  negate,
  normalizeDecimal,
  normalizeFraction,
  toDecimal,
  tryToFraction,
} from "#lib/convert";
import {
  Multiply,
  type Decimal,
  type Fraction,
  type NumericalNode,
} from "#lib/nodes";
import { FunctionCall, Integer, Power } from "#lib/nodes";
import { isAbovePowThreshold, tryGetIntegerValue } from "#lib/shared";
import { gcd } from "#math/gcd";
import { extractNthRoot, extractPerfectPower } from "#math/iroot";
import { floorMod, modPow } from "#math/modulo";

export function evaluateNumericFloorCeil(
  node: NumericalNode,
  op: "floor" | "ceil",
): Integer | FunctionCall {
  if (node.type === "DECIMAL" && node.exponent < 0n) {
    if (node.whole === 0n) return ZERO;
    if (BigInt.bitLength(node.whole) <= -node.exponent) {
      if (op === "floor") return node.whole > 0n ? ZERO : new Integer(-1n);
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
  op: "ADD" | "SUBTRACT",
): NumericalNode | null {
  return evaluateNumericPair(
    left,
    right,
    (a, b) => [
      op === "ADD"
        ? a.numerator * b.denominator + b.numerator * a.denominator
        : a.numerator * b.denominator - b.numerator * a.denominator,
      a.denominator * b.denominator,
    ],
    (a, b) => {
      const aligned = alignDecimals(a, b);
      if (!aligned) return null;
      const { c1, c2, exp } = aligned;
      return [op === "ADD" ? c1 + c2 : c1 - c2, exp];
    },
  );
}

export function evaluateNumericMultiply(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  return evaluateNumericPair(
    left,
    right,
    (a, b) => [a.numerator * b.numerator, a.denominator * b.denominator],
    (a, b) => [a.whole * b.whole, a.exponent + b.exponent],
  );
}

export function evaluateNumericDivide(
  left: NumericalNode,
  right: NumericalNode,
): NumericalNode | null {
  if (left.type !== "FRACTION" && right.type !== "FRACTION") {
    const d1 = toDecimal(left);
    const d2 = toDecimal(right);
    const diff = d1.exponent - d2.exponent;
    if (isAbovePowThreshold(10n, diff)) return null;
    return diff >= 0n
      ? normalizeFraction(d1.whole * 10n ** diff, d2.whole)
      : normalizeFraction(d1.whole, d2.whole * 10n ** -diff);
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
      const rem = ((((d1.whole % mod) * pow10) % mod) + mod) % mod;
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

  if (base.type === "DECIMAL" && (base.whole === 1n || base.whole === -1n)) {
    return normalizeDecimal(
      base.whole ** (exp < 0n ? -exp : exp),
      base.exponent * exp,
    );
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

  const base = tryToFraction(left);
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
      return isNegResult ? negate(mag) : mag;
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
    return isNegResult ? negate(mag) : mag;
  }

  const wholeExp = expNum / expDen;

  if (
    !isNegBase &&
    !reducedBase &&
    numRoot.outside === 1n &&
    denRoot.outside === 1n &&
    wholeExp === 0n
  ) {
    return null;
  }

  const extracted = normalizeFraction(numRoot.outside, denRoot.outside);
  const outerFromRoot =
    extracted.type === "INTEGER" && extracted.value === 1n
      ? ONE
      : evaluateIntegerPower(extracted, expNum);
  if (outerFromRoot.type === "POWER") return null;

  const innerBase = normalizeFraction(numRoot.inside, denRoot.inside);
  const outerFromWhole =
    wholeExp === 0n ? ONE : evaluateIntegerPower(innerBase, wholeExp);
  if (outerFromWhole.type === "POWER") return null;

  let outer = evaluateNumericMultiply(outerFromRoot, outerFromWhole);
  if (!outer) return null;
  if (isNegResult) outer = negate(outer);

  const innerPower = new Power(
    innerBase,
    normalizeFraction(expNum % expDen, expDen),
  );
  if (outer.type === "INTEGER" && outer.value === 1n) return innerPower;

  return new Multiply(outer, innerPower);
}
