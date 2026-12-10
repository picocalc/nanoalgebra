import {
  isE,
  isFunction,
  isNegativeOne,
  isNumerical,
  isOne,
  isZero,
} from "#lib/assertions";
import { ONE, ZERO } from "#lib/constants";
import { fromDecimal, fromFraction, negate } from "#lib/convert";
import { isEqual } from "#lib/equality";
import { tryToFraction } from "#lib/fraction";
import type { DefinedNode, NumericalNode, TreeNode } from "#lib/nodes";
import { FunctionCall, Integer, Undefined } from "#lib/nodes";
import { log } from "#math/log";

import type { Term } from "./ast";
import { addTerms, extractFactors, extractTerms } from "./ast";
import type { EvalContext } from "./context";
import type { Domain } from "./domain";

export function tryRationalLog(
  xNode: TreeNode,
  baseNode: TreeNode,
): TreeNode | null {
  const x = tryToFraction(xNode);
  const b = tryToFraction(baseNode);
  if (!x || !b) return null;

  const result = log(x, b);
  if (!result) return null;

  return fromFraction(result.numerator, result.denominator);
}

export function combineLogTerms(ctx: EvalContext, terms: Term[]): TreeNode {
  const posArgs: TreeNode[] = [];
  const negArgs: TreeNode[] = [];
  const otherTerms: Term[] = [];

  for (const term of terms) {
    if (isFunction(term.body, "log") && ctx.domain.isPositive(term.body.arg)) {
      if (isOne(term.coeff)) {
        posArgs.push(term.body.arg);
        continue;
      }
      if (isNegativeOne(term.coeff)) {
        negArgs.push(term.body.arg);
        continue;
      }
    }
    otherTerms.push(term);
  }

  if (posArgs.length + negArgs.length < 2) {
    return ctx.buildSum(terms);
  }

  if (posArgs.length === 0) {
    const combined = evaluateLog(ctx, ctx.multiplyAll(negArgs));
    if (combined.type === "UNDEFINED") return combined;
    return ctx.buildSum(
      addTerms([...otherTerms, ...extractTerms(combined, true)]),
    );
  }

  const num = ctx.multiplyAll(posArgs);
  const arg =
    negArgs.length > 0 ? ctx.divide(num, ctx.multiplyAll(negArgs)) : num;

  const combined = evaluateLog(ctx, arg);
  if (combined.type === "UNDEFINED") return combined;

  return ctx.buildSum(addTerms([...otherTerms, ...extractTerms(combined)]));
}

export function evaluateLog(ctx: EvalContext, node: TreeNode): TreeNode {
  const original = new FunctionCall("log", [node]);
  if (isZero(node) || (ctx.domain.isNegative(node) && !ctx.domain.complex))
    return new Undefined(original);
  if (isOne(node)) return ZERO;
  if (isE(node)) return ONE;
  const frac = tryToFraction(node);
  if (frac) {
    if (frac.numerator === 1n && frac.denominator !== 1n) {
      return negate(evaluateLog(ctx, new Integer(frac.denominator)));
    }
  } else if (
    node.type === "RATIONAL" &&
    node.numerator === 1n &&
    node.exponent < 0n
  ) {
    return negate(
      evaluateLog(ctx, fromDecimal(node.denominator, -node.exponent)),
    );
  }
  if (node.type === "POWER") {
    if (ctx.domain.isPositive(node.left) && ctx.domain.isReal(node.right))
      return ctx.multiply(node.right, evaluateLog(ctx, node.left));
    if (ctx.domain.isReal(node.left) && ctx.domain.isEvenInteger(node.right))
      return ctx.multiply(node.right, evaluateLog(ctx, ctx.abs(node.left)));
  }
  if (node.type === "MULTIPLY") {
    const { parts } = extractFactors(node);
    if (parts.length > 1 && parts.every((p) => ctx.domain.isPositive(p))) {
      const terms = addTerms(
        parts.flatMap((p) => extractTerms(evaluateLog(ctx, p))),
      );
      if (
        terms.length < parts.length ||
        terms.some((t) => !isFunction(t.body, "log"))
      ) {
        return combineLogTerms(ctx, terms);
      }
    }
  }
  return original;
}

export function extractLogFactor(
  domain: Domain,
  factors: readonly TreeNode[],
): { fn: FunctionCall; rest: TreeNode[] } | null {
  const fn = factors.find(
    (f): f is FunctionCall =>
      isFunction(f, "log") && (domain.complex || domain.isPositive(f.arg)),
  );
  if (!fn) return null;
  return { fn, rest: factors.filter((f) => f !== fn) };
}

export function tryAbsorbLogCoeff(
  ctx: EvalContext,
  coeff: NumericalNode,
  factors: readonly TreeNode[],
): TreeNode | null {
  if (isOne(coeff) || isNegativeOne(coeff)) return null;

  const extracted = extractLogFactor(ctx.domain, factors);
  if (!extracted || !isNumerical(extracted.fn.arg)) return null;

  const arg = extracted.fn.arg;
  const frac = tryToFraction(coeff);
  const sign = frac && frac.numerator < 0n ? -1n : 1n;
  const absNum = frac ? frac.numerator * sign : 0n;
  const split = frac && absNum !== 1n;
  const outer = split ? fromFraction(sign, frac.denominator) : ONE;
  const inner = split ? new Integer(absNum) : coeff;

  const powered = ctx.power(arg, inner);
  if (!isNumerical(powered)) return null;

  return ctx.multiplyAll([outer, ...extracted.rest, evaluateLog(ctx, powered)]);
}

export function trySimplifyLogPower(
  ctx: EvalContext,
  base: DefinedNode,
  exp: DefinedNode,
): TreeNode | null {
  const [expNum, expDen] =
    exp.type === "DIVIDE" ? [exp.left, exp.right] : [exp];
  const hasBaseLog =
    expDen &&
    isFunction(expDen, "log") &&
    isEqual(base, expDen.arg) &&
    (ctx.domain.complex || ctx.domain.isPositive(base));

  if (!isE(base) && !hasBaseLog) return null;

  const { coeff, factors } = extractFactors(expNum);
  const extracted = extractLogFactor(ctx.domain, factors);
  if (!extracted) return null;

  const rest = ctx.multiplyAll([coeff, ...extracted.rest]);
  return ctx.power(extracted.fn.arg, rest);
}
