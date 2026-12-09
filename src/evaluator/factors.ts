import {
  isEvenRoot,
  isFunction,
  isNegativeNumber,
  isNumerical,
  isOne,
  isZero,
  tryGetIntegerValue,
} from "#lib/assertions";
import { MINUS_ONE, ONE } from "#lib/constants";
import { negate, normalizeFraction, tryToFraction } from "#lib/convert";
import { isEqual, isNegateEqual } from "#lib/equality";
import type { DefinedNode, TreeNode } from "#lib/nodes";
import { FunctionCall, Integer, Power } from "#lib/nodes";
import { factorialQuotient } from "#math/factorial";
import { lcm } from "#math/lcm";

import { extractFactors, getBaseAndExp } from "./ast";
import type { EvalContext } from "./context";
import { tryRationalLog } from "./logarithms";
import { evaluateNumericDivide, evaluateNumericMultiply } from "./numeric";

export function unpackBase(
  ctx: EvalContext,
  node: TreeNode,
): { base: TreeNode; exp: TreeNode; abs: boolean } {
  const { base, exp } = getBaseAndExp(node);
  const abs = isFunction(base, "abs") && ctx.domain.isReal(base.arg);
  return { base: abs ? base.arg : base, exp, abs };
}

function packBase(
  ctx: EvalContext,
  base: TreeNode,
  exp: TreeNode,
  abs: boolean,
): TreeNode {
  if (isZero(exp)) return ONE;
  const target =
    abs &&
    !ctx.domain.isPositive(base) &&
    !(ctx.domain.isReal(base) && ctx.domain.isEvenInteger(exp))
      ? new FunctionCall("abs", [base])
      : base;
  return ctx.power(target, exp);
}

export function combineFactors(
  ctx: EvalContext,
  leftFactors: readonly TreeNode[],
  rightFactors: readonly TreeNode[],
  isDivide = false,
): { factors: TreeNode[]; remainingDen: TreeNode[]; changed: boolean } {
  const used = Array.from<boolean>({ length: rightFactors.length }).fill(false);
  const factors: TreeNode[] = [];
  let changed = false;

  for (const leftFactor of leftFactors) {
    let matched = false;
    for (const [j, rightFactor] of rightFactors.entries()) {
      if (used[j]) continue;
      const merged = tryMergeFactorPair(ctx, leftFactor, rightFactor, isDivide);
      if (!merged) continue;
      used[j] = true;
      factors.push(...merged);
      changed = matched = true;
      break;
    }
    if (!matched) factors.push(leftFactor);
  }

  const remainingDen: TreeNode[] = [];
  for (const [j, rightFactor] of rightFactors.entries()) {
    if (!used[j]) (isDivide ? remainingDen : factors).push(rightFactor);
  }
  return { factors, remainingDen, changed };
}

function tryMergeFactorPair(
  ctx: EvalContext,
  leftFactor: TreeNode,
  rightFactor: TreeNode,
  isDivide: boolean,
): TreeNode[] | null {
  const a = unpackBase(ctx, leftFactor);
  const b = unpackBase(ctx, rightFactor);

  const sameBase = isEqual(a.base, b.base);
  const negBase = !sameBase && isNegateEqual(a.base, b.base);

  if (sameBase || negBase) {
    const bExp = isDivide ? ctx.negate(b.exp) : b.exp;

    if (a.abs === b.abs) {
      let negateResult = false;
      if (negBase && !a.abs) {
        const bIntExp = tryGetIntegerValue(b.exp);
        if (bIntExp === null) return null;
        negateResult = (bIntExp & 1n) !== 0n;
      }
      if (
        !a.abs &&
        (isZero(a.base) ||
          (!ctx.domain.complex &&
            !ctx.domain.isPositive(a.base) &&
            (!isNumerical(a.exp) || !isNumerical(b.exp))))
      ) {
        return null;
      }
      const totalExp = ctx.add(a.exp, bExp);
      if (isZero(totalExp)) return negateResult ? [MINUS_ONE] : [];
      if (!a.abs && ctx.domain.losesEvenRoot(a.base, totalExp, a.exp, b.exp)) {
        const f1 = tryToFraction(a.exp);
        const f2 = tryToFraction(b.exp);
        const fTotal = tryToFraction(totalExp);
        if (!f1 || !f2 || !fTotal) return null;
        const rootDenom = lcm(f1.denominator, f2.denominator);
        const outerExp = (fTotal.numerator * rootDenom) / fTotal.denominator;
        const rootNode = ctx.power(a.base, normalizeFraction(1n, rootDenom));
        const res = new Power(rootNode, new Integer(outerExp));
        return negateResult ? [MINUS_ONE, res] : [res];
      }
      const packed = packBase(ctx, a.base, totalExp, a.abs);
      if (
        !isDivide &&
        !negateResult &&
        packed.type === "MULTIPLY" &&
        isEqual(packed.left, leftFactor) &&
        isEqual(packed.right, rightFactor)
      ) {
        return null;
      }
      return negateResult ? [MINUS_ONE, packed] : [packed];
    }

    const [uExp, absExp] = a.abs ? [bExp, a.exp] : [a.exp, bExp];
    const n = tryGetIntegerValue(uExp);
    const rem = n !== null ? n % 2n : 0n;
    const even = n !== null ? n - rem : 0n;
    if (even === 0n || (negBase && rem !== 0n)) return null;

    const totalAbs = ctx.add(new Integer(even), absExp);
    const merged: TreeNode[] = [];
    if (rem !== 0n) {
      merged.push(packBase(ctx, a.base, new Integer(rem), false));
    }
    if (!isZero(totalAbs)) {
      merged.push(packBase(ctx, a.base, totalAbs, true));
    }
    return merged;
  }

  const sameExp = isEqual(a.exp, b.exp);
  const negExp = !sameExp && isNegateEqual(a.exp, b.exp);
  if (!sameExp && !negExp) return null;

  const useDivide = isDivide !== negExp;
  if (
    isNumerical(a.base) &&
    isNumerical(b.base) &&
    (!ctx.domain.isInteger(a.exp) || isOne(a.exp)) &&
    !(useDivide && isZero(b.base)) &&
    (isOne(a.exp) || (!isNegativeNumber(a.base) && !isNegativeNumber(b.base)))
  ) {
    const combinedBase = useDivide
      ? evaluateNumericDivide(a.base, b.base)
      : evaluateNumericMultiply(a.base, b.base);
    if (!combinedBase) return null;
    return [ctx.power(combinedBase, a.exp)];
  }

  if (!sameExp) return null;

  if (a.base.type !== "FUNCTION" || b.base.type !== "FUNCTION") return null;

  const eq = isEqual(a.base.arg, b.base.arg);
  const eqNeg = !eq && isNegateEqual(a.base.arg, b.base.arg);

  if (a.abs === b.abs && (eq || eqNeg)) {
    const fn = tryMergeTrigBase(a.base, b.base, isDivide);
    if (fn) {
      const res = packBase(
        ctx,
        new FunctionCall(fn, [a.base.arg]),
        a.exp,
        a.abs,
      );
      return eqNeg && b.base.name === "tan" ? [ctx.negate(res)] : [res];
    }
  }

  if (!isDivide) return null;

  if (a.base.name === "factorial" && b.base.name === "factorial") {
    const n = tryGetIntegerValue(a.base.arg);
    const m = tryGetIntegerValue(b.base.arg);
    if (n === null || m === null || n < 0n || m < 0n) return null;
    const [low, high] = n > m ? [m, n] : [n, m];
    const quotient = factorialQuotient(high, low);
    if (quotient === null) return null;
    return [ctx.power(new Integer(quotient), n > m ? a.exp : negate(a.exp))];
  }

  if (a.base.name === "log" && b.base.name === "log") {
    const exact = tryRationalLog(a.base.arg, b.base.arg);
    if (exact) return [ctx.power(exact, a.exp)];
  }

  return null;
}

function tryMergeTrigBase(
  a: FunctionCall,
  b: FunctionCall,
  isDivide: boolean,
): "sin" | "cos" | "tan" | null {
  if (isDivide) {
    if (a.name === "sin" && b.name === "cos") return "tan";
    if (a.name === "sin" && b.name === "tan") return "cos";
    return null;
  }

  if (
    (a.name === "cos" && b.name === "tan") ||
    (a.name === "tan" && b.name === "cos")
  ) {
    return "sin";
  }

  return null;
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
