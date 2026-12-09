import {
  isAbovePowThreshold,
  isAddOrSubtract,
  isEvenRoot,
  isHalf,
  isNegativeNumber,
  isNumerical,
  isOne,
} from "#lib/assertions";
import { HALF, I, ONE, TWO } from "#lib/constants";
import {
  negate,
  normalizeDecimal,
  normalizeFraction,
  tryToFraction,
} from "#lib/convert";
import { isEqual } from "#lib/equality";
import type {
  Add,
  DefinedNode,
  NumericalNode,
  Subtract,
  TreeNode,
} from "#lib/nodes";
import { Decimal, Integer, Multiply, Power, Undefined } from "#lib/nodes";
import { gcd } from "#math/gcd";
import { extractNthRoot, extractPerfectPower } from "#math/iroot";
import { floorMod } from "#math/modulo";

import { extractFactors, extractTerms, getBaseAndExp } from "./ast";
import type { EvalContext } from "./context";
import {
  divideLargeDecimals,
  evaluateNumericBinary,
  evaluateNumericDivide,
  evaluateNumericMultiply,
} from "./numeric";

export function evaluateIntegerPower(
  ctx: EvalContext,
  base: NumericalNode,
  exp: bigint,
): TreeNode {
  const original = new Power(base, new Integer(exp));

  if (base.type === "INTEGER") {
    let whole = base.value;
    let exponent = 0n;
    while (whole !== 0n && whole % 10n === 0n) {
      whole /= 10n;
      exponent += 1n;
    }
    if (whole === 1n || whole === -1n) {
      const sign = whole === -1n && (exp & 1n) !== 0n ? -1n : 1n;
      return normalizeDecimal(sign, exponent * exp);
    }
    if (exp > 0n) {
      return isAbovePowThreshold(base.value, exp)
        ? original
        : new Integer(base.value ** exp);
    }
  }

  if (base.type === "DECIMAL") {
    const absExp = exp > 0n ? exp : -exp;
    if (isAbovePowThreshold(base.whole, absExp)) return original;
    const wholePow = base.whole ** absExp;
    const expPow = base.exponent * absExp;
    if (exp > 0n) return normalizeDecimal(wholePow, expPow);
    const dec = divideLargeDecimals(
      new Decimal(1n, 0n),
      new Decimal(wholePow, expPow),
    );
    if (dec) return dec;
    const frac = normalizeFraction(1n, wholePow);
    const scale = normalizeDecimal(1n, -expPow);
    return ctx.multiply(frac, scale);
  }

  const f = tryToFraction(base);
  if (!f) return original;

  const [num, den, e] =
    exp > 0n
      ? [f.numerator, f.denominator, exp]
      : [f.denominator, f.numerator, -exp];

  return isAbovePowThreshold(num, e) || isAbovePowThreshold(den, e)
    ? original
    : normalizeFraction(num ** e, den ** e);
}

export function evaluateNumericPower(
  ctx: EvalContext,
  left: NumericalNode,
  right: NumericalNode,
): TreeNode | null {
  const exp = tryToFraction(right);
  if (!exp) return null;
  if (exp.denominator === 1n) {
    return evaluateIntegerPower(ctx, left, exp.numerator);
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
        ctx,
        normalizeFraction(absNum, den),
        reducedExp.value,
      );
      if (mag.type === "POWER") return null;
      const signed = isNegResult ? negate(mag) : mag;
      if (isOne(scale)) return signed;
      return ctx.multiply(signed, scale);
    }
    expNum = reducedExp.numerator;
    expDen = reducedExp.denominator;
  }

  const numRoot = extractNthRoot(absNum, expDen);
  const denRoot = extractNthRoot(den, expDen);

  if (numRoot.inside === 1n && denRoot.inside === 1n) {
    const root = normalizeFraction(numRoot.outside, denRoot.outside);
    const mag = expNum === 1n ? root : evaluateIntegerPower(ctx, root, expNum);
    if (mag.type === "POWER") return null;
    const signed = isNegResult ? negate(mag) : mag;
    return ctx.multiply(signed, scale);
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
    : evaluateIntegerPower(ctx, extracted, expNum);
  if (outerFromRoot.type === "POWER") return null;

  const innerBase = normalizeFraction(numRoot.inside, denRoot.inside);
  const outerFromWhole =
    wholeExp === 0n ? ONE : evaluateIntegerPower(ctx, innerBase, wholeExp);
  if (outerFromWhole.type === "POWER") return null;

  let outer = ctx.multiply(outerFromRoot, outerFromWhole);
  if (!outer) return null;

  if (!isOne(scale)) {
    const scaled = ctx.multiply(outer, scale);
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
    const scaled = ctx.multiply(outer, radScale);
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

export function tryExponentiateSymbolic(
  ctx: EvalContext,
  left: DefinedNode,
  right: DefinedNode,
): TreeNode | null {
  if (isAddOrSubtract(left)) {
    if (ctx.domain.isEvenInteger(right) && ctx.domain.isNegative(left)) {
      return ctx.power(ctx.negate(left), right);
    }

    const frac = tryToFraction(right);
    if (frac?.denominator === 2n) {
      const denested = tryDenestQuadraticSurd(ctx, left);
      if (denested) return ctx.power(denested, new Integer(frac.numerator));
    }
  }

  return tryDistributePower(ctx, left, right);
}

export function tryDistributePower(
  ctx: EvalContext,
  left: DefinedNode,
  right: DefinedNode,
): TreeNode | null {
  const isExpInteger = ctx.domain.isInteger(right);

  if (left.type === "POWER") {
    const base = left.left;
    const innerExp = left.right;
    const newExp = ctx.multiply(innerExp, right);

    if (
      ctx.domain.isReal(base) &&
      ctx.domain.isEvenInteger(innerExp) &&
      isEvenRoot(right)
    ) {
      return ctx.power(ctx.abs(base), newExp);
    }

    if (ctx.domain.losesEvenRoot(base, newExp, innerExp)) return null;
    if (ctx.domain.complex && !ctx.domain.isPositive(base) && !isExpInteger)
      return null;

    return ctx.power(base, newExp);
  }

  if (left.type === "MULTIPLY" && isNumerical(right)) {
    const isUnrestricted =
      isExpInteger || (!ctx.domain.complex && !isEvenRoot(right));

    const splittable: TreeNode[] = [];
    const remaining: TreeNode[] = [];

    for (const factor of extractFactors(left).parts) {
      if (isUnrestricted || ctx.domain.isPositive(factor)) {
        splittable.push(factor);
      } else {
        remaining.push(factor);
      }
    }

    // At most one non-positive factor can still be split safely (e.g. (4x)^(1/2) -> 2x^(1/2))
    if (remaining.length === 1) {
      splittable.push(remaining.pop()!);
    }

    if (splittable.length > 0) {
      const positiveCount = splittable.filter((f) =>
        ctx.domain.isPositive(f),
      ).length;
      let simplifiedAny =
        isExpInteger ||
        (splittable.length > 1 && positiveCount >= splittable.length - 1);

      const powered = splittable.map((f) => {
        const raw = new Power(f, right);
        const res = ctx.power(f, right);
        if (!isEqual(res, raw)) simplifiedAny = true;
        return res;
      });

      if (simplifiedAny) {
        if (remaining.length > 0) {
          powered.push(ctx.power(ctx.multiplyAll(remaining), right));
        }
        return ctx.multiplyAll(powered);
      }
    }
  }

  return null;
}

type QuadraticSurd = { a: NumericalNode; b: NumericalNode; c: NumericalNode };

function parseQuadraticSurd(node: Add | Subtract): QuadraticSurd | null {
  const terms = extractTerms(node);
  if (terms.length !== 2) return null;

  let a: NumericalNode | undefined;
  let b: NumericalNode | undefined | null;
  let c: NumericalNode | undefined;

  for (const term of terms) {
    if (!isNumerical(term.coeff)) return null;

    if (isOne(term.body)) {
      a = term.coeff;
      continue;
    }

    const { coeff, factors } = extractFactors(term.body);
    if (!isNumerical(coeff) || factors.length !== 1) return null;

    const { base, exp } = getBaseAndExp(factors[0]!);
    if (!isHalf(exp) || !isNumerical(base) || isNegativeNumber(base)) {
      return null;
    }

    b = evaluateNumericMultiply(term.coeff, coeff);
    c = base;
  }

  return a && b && c ? { a, b, c } : null;
}

export function tryDenestQuadraticSurd(
  ctx: EvalContext,
  node: Add | Subtract,
): TreeNode | null {
  const parsed = parseQuadraticSurd(node);
  if (!parsed) return null;
  const { a, b, c } = parsed;

  const aSq = evaluateIntegerPower(ctx, a, 2n);
  const bSq = evaluateIntegerPower(ctx, b, 2n);
  if (!isNumerical(aSq) || !isNumerical(bSq)) return null;

  const bSqC = evaluateNumericMultiply(bSq, c);
  if (!bSqC) return null;

  const disc = evaluateNumericBinary(aSq, bSqC, true);
  if (!disc || isNegativeNumber(disc)) return null;

  if (isNegativeNumber(a)) {
    if (!ctx.domain.complex) return new Undefined(new Power(node, HALF));
    const sum = ctx.buildSum(extractTerms(node, true));
    if (!isAddOrSubtract(sum)) return null;
    const inner = tryDenestQuadraticSurd(ctx, sum);
    return inner ? ctx.multiply(inner, I) : null;
  }

  const d = evaluateNumericPower(ctx, disc, HALF);
  if (!d || !isNumerical(d)) return null;

  const sum = evaluateNumericBinary(a, d);
  const diff = evaluateNumericBinary(a, d, true);
  if (!sum || !diff) return null;

  const x = evaluateNumericDivide(sum, TWO);
  const y = evaluateNumericDivide(diff, TWO);
  if (!x || !y) return null;

  const sqrtX = ctx.sqrt(x);
  const sqrtY = ctx.sqrt(y);

  return isNegativeNumber(b)
    ? ctx.subtract(sqrtX, sqrtY)
    : ctx.add(sqrtX, sqrtY);
}
