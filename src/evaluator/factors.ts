import {
  isEvenInteger,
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
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Integer, Power } from "#lib/nodes";
import { lcm } from "#math/lcm";

import { getBaseAndExp } from "./ast";
import { isComplexSum } from "./complex";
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
    !(ctx.domain.isReal(base) && isEvenInteger(exp))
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
    if (!isDivide && isComplexSum(ctx, a.base)) return null;

    const bExp = isDivide ? negate(b.exp) : b.exp;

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

  if (
    isDivide &&
    isEqual(a.exp, b.exp) &&
    isFunction(a.base, "factorial") &&
    isFunction(b.base, "factorial")
  ) {
    const n = tryGetIntegerValue(a.base.arg);
    const m = tryGetIntegerValue(b.base.arg);
    if (n !== null && m !== null && n >= 0n && m >= 0n) {
      const diff = n > m ? n - m : m - n;
      if (diff <= 4000) {
        const [low, high] = n > m ? [m, n] : [n, m];
        let prod = 1n;
        for (let i = low + 1n; i <= high; i++) {
          prod *= i;
        }
        const exp = n > m ? a.exp : negate(a.exp);
        return [ctx.power(new Integer(prod), exp)];
      }
    }
  }

  if (
    isDivide &&
    isEqual(a.exp, b.exp) &&
    isFunction(a.base, "log") &&
    isFunction(b.base, "log")
  ) {
    const exact = tryRationalLog(a.base.arg, b.base.arg);
    if (exact) return [ctx.power(exact, a.exp)];
  }

  if (
    isNumerical(a.base) &&
    isNumerical(b.base) &&
    (!ctx.domain.isInteger(a.exp) || isOne(a.exp)) &&
    isEqual(a.exp, b.exp) &&
    !(isDivide && isZero(b.base)) &&
    (isOne(a.exp) || (!isNegativeNumber(a.base) && !isNegativeNumber(b.base)))
  ) {
    const combinedBase = isDivide
      ? evaluateNumericDivide(a.base, b.base)
      : evaluateNumericMultiply(a.base, b.base);
    if (!combinedBase) return null;
    return [ctx.power(combinedBase, a.exp)];
  }

  return null;
}
