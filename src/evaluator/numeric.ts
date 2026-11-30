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
  Decimal,
  Multiply,
  type Fraction,
  type NumericalNode,
} from "#lib/nodes";
import { FunctionCall, Integer, Power } from "#lib/nodes";
import { isAbovePowThreshold, isOne, tryGetIntegerValue } from "#lib/shared";
import { gcd } from "#math/gcd";
import { extractNthRoot, extractPerfectPower, iNthRoot } from "#math/iroot";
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
      const totalExp = exponent * exp;
      if (totalExp > 0n && !isAbovePowThreshold(10n, totalExp)) {
        return new Integer(sign * 10n ** totalExp);
      }
      return normalizeDecimal(sign, totalExp);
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

function evaluateDecimalPower(base: Decimal, exp: Fraction) {
  const { numerator: p, denominator: q } = exp;
  const absP = p < 0n ? -p : p;
  const isNeg = base.whole < 0n && (absP & 1n) === 1n;

  if ((!isNeg || (q & 1n) === 1n) && !isAbovePowThreshold(base.whole, absP)) {
    const absWhole = base.whole < 0n ? -base.whole : base.whole;
    const powWhole = absWhole ** absP;
    const scaledExp = base.exponent * p;
    const rem = ((scaledExp % q) + q) % q;
    const alignedExp = (scaledExp - rem) / q;

    let shiftedWhole: bigint | null = null;
    if (rem === 0n) {
      shiftedWhole = powWhole;
    } else if (p > 0n && !isAbovePowThreshold(10n, rem)) {
      shiftedWhole = powWhole * 10n ** rem;
    } else if (p < 0n && !isAbovePowThreshold(10n, rem)) {
      const scale = 10n ** rem;
      if (powWhole % scale === 0n) shiftedWhole = powWhole / scale;
    }

    if (shiftedWhole === null) return;

    const mag = iNthRoot(shiftedWhole, q);
    if (mag === null) return;
    const root = isNeg ? -mag : mag;
    if (p < 0n) {
      if (isAbovePowThreshold(10n, alignedExp)) {
        return divideLargeDecimals(
          new Decimal(1n, 0n),
          new Decimal(root, -alignedExp),
        );
      }
      return alignedExp >= 0n
        ? normalizeFraction(10n ** alignedExp, root)
        : normalizeFraction(1n, root * 10n ** -alignedExp);
    }
    if (alignedExp > 0n && !isAbovePowThreshold(10n, alignedExp)) {
      return new Integer(root * 10n ** alignedExp);
    }
    return normalizeDecimal(root, alignedExp);
  }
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

  if (left.type === "DECIMAL") {
    const res = evaluateDecimalPower(left, exp);
    if (res !== undefined) return res;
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

  const remExp = floorMod(expNum, expDen);
  const wholeExp = (expNum - remExp) / expDen;

  if (
    !isNegBase &&
    !reducedBase &&
    numRoot.outside === 1n &&
    denRoot.outside === 1n &&
    denRoot.inside === 1n &&
    wholeExp === 0n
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

  let innerPower: Power;
  if (denRoot.inside > 1n) {
    const complementExp = expDen - remExp;

    if (
      isAbovePowThreshold(numRoot.inside, remExp) ||
      isAbovePowThreshold(denRoot.inside, complementExp)
    ) {
      return null;
    }

    const radicand = numRoot.inside ** remExp * denRoot.inside ** complementExp;
    const radRoot = extractNthRoot(radicand, expDen);
    outer = evaluateNumericMultiply(
      outer,
      normalizeFraction(radRoot.outside, denRoot.inside),
    );
    if (!outer) return null;

    const radPow = extractPerfectPower(radRoot.inside);
    innerPower = new Power(
      new Integer(radPow.base),
      normalizeFraction(radPow.exp, expDen),
    );
  } else {
    innerPower = new Power(innerBase, normalizeFraction(remExp, expDen));
  }

  if (isNegResult) outer = negate(outer);
  if (isOne(outer)) return innerPower;

  return new Multiply(outer, innerPower);
}
