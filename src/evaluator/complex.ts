import {
  isAddOrSubtract,
  isE,
  isFunction,
  isI,
  isNegativeNumber,
  isNegativeOne,
  isOne,
  isZero,
  tryGetIntegerValue,
} from "#lib/assertions";
import { I, MINUS_ONE, ONE, ZERO } from "#lib/constants";
import { negate } from "#lib/convert";
import { tryToFraction } from "#lib/fraction";
import type { Add, DefinedNode, Subtract, TreeNode } from "#lib/nodes";
import { FunctionCall, Power } from "#lib/nodes";

import type { Term } from "./ast";
import { extractFactors, extractTerms, getBaseAndExp } from "./ast";
import type { EvalContext } from "./context";
import { evaluateTrig } from "./trig";

export type ComplexPair = { re: TreeNode; im: TreeNode };

export function toComplexParts(
  ctx: EvalContext,
  node: TreeNode,
): ComplexPair | null {
  if (isI(node)) return { re: ZERO, im: ONE };
  if (ctx.domain.isReal(node)) return { re: node, im: ZERO };

  const real: Term[] = [];
  const imag: Term[] = [];

  for (const term of extractTerms(node)) {
    const { factors } = extractFactors(term.body);
    const i = factors.findIndex(isI);
    if (i !== -1) {
      const withoutI = factors.toSpliced(i, 1);
      imag.push({ coeff: term.coeff, body: ctx.multiplyAll(withoutI) });
    } else {
      real.push(term);
    }
  }

  if (imag.length === 0) return null;
  const re = ctx.buildSum(real);
  const im = ctx.buildSum(imag);
  return ctx.domain.isReal(re) && ctx.domain.isReal(im) ? { re, im } : null;
}

export function buildComplex(
  ctx: EvalContext,
  re: TreeNode,
  im: TreeNode,
): TreeNode {
  if (isZero(im)) return re;
  const imag = ctx.multiply(im, I);
  if (isZero(re)) return imag;
  return ctx.add(re, imag);
}

export function conjugateComplex(
  ctx: EvalContext,
  pair: ComplexPair,
): TreeNode {
  return buildComplex(ctx, pair.re, ctx.negate(pair.im));
}

function multiplyComplex(
  ctx: EvalContext,
  a: ComplexPair,
  b: ComplexPair,
): ComplexPair {
  const ac = ctx.multiply(a.re, b.re);
  const bd = ctx.multiply(a.im, b.im);
  const ad = ctx.multiply(a.re, b.im);
  const bc = ctx.multiply(a.im, b.re);

  return { re: ctx.subtract(ac, bd), im: ctx.add(ad, bc) };
}

export function tryExpandComplexProduct(
  ctx: EvalContext,
  factors: readonly TreeNode[],
): TreeNode | null {
  if (!ctx.domain.complex || !factors.some(isAddOrSubtract)) return null;

  const parts: ComplexPair[] = [];
  let hasComplexSum = false;

  for (const factor of factors) {
    const pair = toComplexParts(ctx, factor);
    if (!pair) return null;
    if (isAddOrSubtract(factor) && !isZero(pair.im)) hasComplexSum = true;
    parts.push(pair);
  }

  if (!hasComplexSum) return null;

  const product = parts.reduce((acc, p) => multiplyComplex(ctx, acc, p));
  return buildComplex(ctx, product.re, product.im);
}

export function rationalizeComplexDenominator(
  ctx: EvalContext,
  factor: TreeNode,
): { conj: TreeNode; norm: TreeNode } | null {
  if (!ctx.domain.complex) return null;

  const { base, exp } = getBaseAndExp(factor);
  if (isI(base) && ctx.domain.isInteger(exp)) {
    return { conj: ctx.power(base, negate(exp)), norm: ONE };
  }

  if (!isAddOrSubtract(factor)) return null;
  const parts = toComplexParts(ctx, factor);
  if (!parts || isZero(parts.im)) return null;

  const conj = conjugateComplex(ctx, parts);
  const norm = ctx.addSquares(parts.re, parts.im);
  return { conj, norm };
}

function mapSumTerms(
  ctx: EvalContext,
  node: Add | Subtract,
  fn: (ctx: EvalContext, term: TreeNode) => TreeNode,
): TreeNode {
  return extractTerms(node)
    .map((t) => fn(ctx, ctx.multiply(t.coeff, t.body)))
    .reduce((acc, term) => ctx.add(acc, term));
}

export function evaluateRe(ctx: EvalContext, node: TreeNode): TreeNode {
  if (isFunction(node, "conj")) return evaluateRe(ctx, node.arg);
  if (isAddOrSubtract(node)) return mapSumTerms(ctx, node, evaluateRe);
  if (node.type === "MULTIPLY") {
    const { coeff, factors } = extractFactors(node);
    const i = factors.findIndex(isI);
    if (i !== -1) {
      const withoutI = factors.toSpliced(i, 1);
      const rest = ctx.multiply(coeff, ctx.multiplyAll(withoutI));
      return ctx.negate(evaluateIm(ctx, rest));
    }
    if (!isOne(coeff)) {
      return ctx.multiply(coeff, evaluateRe(ctx, ctx.multiplyAll(factors)));
    }
  }
  return toComplexParts(ctx, node)?.re ?? new FunctionCall("re", [node]);
}

export function evaluateIm(ctx: EvalContext, node: TreeNode): TreeNode {
  if (isFunction(node, "conj")) return ctx.negate(evaluateIm(ctx, node.arg));
  if (isAddOrSubtract(node)) return mapSumTerms(ctx, node, evaluateIm);
  if (node.type === "MULTIPLY") {
    const { coeff, factors } = extractFactors(node);
    const i = factors.findIndex(isI);
    if (i !== -1) {
      const withoutI = factors.toSpliced(i, 1);
      const rest = ctx.multiply(coeff, ctx.multiplyAll(withoutI));
      return evaluateRe(ctx, rest);
    }
    if (!isOne(coeff)) {
      return ctx.multiply(coeff, evaluateIm(ctx, ctx.multiplyAll(factors)));
    }
  }
  return toComplexParts(ctx, node)?.im ?? new FunctionCall("im", [node]);
}

export function evaluateConj(ctx: EvalContext, node: TreeNode): TreeNode {
  if (isFunction(node, "conj")) return node.arg;
  if (isAddOrSubtract(node)) return mapSumTerms(ctx, node, evaluateConj);
  if (node.type === "MULTIPLY") {
    const { parts } = extractFactors(node);
    return ctx.multiplyAll(parts.map((f) => evaluateConj(ctx, f)));
  }
  const parts = toComplexParts(ctx, node);
  if (parts) return conjugateComplex(ctx, parts);
  return new FunctionCall("conj", [node]);
}

export function tryComplexPower(
  ctx: EvalContext,
  left: DefinedNode,
  right: DefinedNode,
): TreeNode | null {
  if (isI(left)) {
    if (
      right.type === "RATIONAL" &&
      right.denominator === 1n &&
      right.exponent >= 2n
    ) {
      return ONE;
    }

    const expInt = tryGetIntegerValue(right);
    if (expInt) {
      switch (expInt & 3n) {
        case 0n:
          return ONE;
        case 1n:
          return left;
        case 2n:
          return MINUS_ONE;
        default:
          return negate(left);
      }
    }
  }

  if (!ctx.domain.complex) return null;

  if (isE(left)) {
    const parts = toComplexParts(ctx, right);
    if (!parts || isZero(parts.im)) return null;

    const cosIm = evaluateTrig(ctx, "cos", parts.im);
    const sinIm = evaluateTrig(ctx, "sin", parts.im);
    if (cosIm.type === "FUNCTION" || sinIm.type === "FUNCTION") return null;

    const trig = buildComplex(ctx, cosIm, sinIm);
    return ctx.multiply(ctx.power(left, parts.re), trig);
  }

  if (!isNegativeNumber(left)) return null;

  const exp = tryToFraction(right);
  if (!exp || exp.denominator === 1n) return null;

  const mag = ctx.power(negate(left), right);
  if (exp.denominator === 2n) {
    const c = (exp.numerator & 3n) === 3n ? ctx.negate(mag) : mag;
    return ctx.multiply(c, I);
  }
  if (isNegativeOne(left)) return new Power(left, right);
  return ctx.multiply(mag, ctx.power(MINUS_ONE, right));
}
