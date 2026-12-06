import { isAddOrSubtract, isI, isZero } from "#lib/assertions";
import { I, ONE, ZERO } from "#lib/constants";
import type { Add, Subtract, TreeNode } from "#lib/nodes";

import type { Term } from "./ast";
import { extractFactors, extractTerms } from "./ast";
import type { EvalContext } from "./context";

export type ComplexPair = { re: TreeNode; im: TreeNode };

export function toComplexParts(
  ctx: EvalContext,
  node: TreeNode,
): ComplexPair | null {
  if (isI(node)) return { re: ZERO, im: ONE };
  if (ctx.domain.isReal(node)) return { re: node, im: ZERO };

  if (!isAddOrSubtract(node)) return null;
  const real: Term[] = [];
  const imag: Term[] = [];

  for (const term of extractTerms(node)) {
    const { factors } = extractFactors(term.body);
    const iFactors = factors.filter(isI);
    if (iFactors.length === 1) {
      const nonIFactors = factors.filter((f) => !isI(f));
      imag.push({ coeff: term.coeff, body: ctx.multiplyAll(nonIFactors) });
    } else if (iFactors.length === 0) {
      real.push(term);
    }
  }

  if (imag.length === 0) return null;
  const re = ctx.buildSum(real);
  const im = ctx.buildSum(imag);
  return ctx.domain.isReal(re) && ctx.domain.isReal(im) ? { re, im } : null;
}

export function isComplexSum(
  ctx: EvalContext,
  node: TreeNode,
): node is Add | Subtract {
  return isAddOrSubtract(node) && toComplexParts(ctx, node) !== null;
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

export function multiplyComplex(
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
