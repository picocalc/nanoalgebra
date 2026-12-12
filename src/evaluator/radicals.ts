import { isAddOrSubtract, isMultiplyOrDivide, isZero } from "#lib/assertions";
import { ONE } from "#lib/constants";
import type { TreeNode } from "#lib/nodes";

import type { Term } from "./ast";
import { addTerms, extractTerms } from "./ast";
import type { EvalContext } from "./context";

export function hasRadical(node: TreeNode): boolean {
  if (node.type === "POWER") {
    if (
      node.right.type === "NUMERICAL" &&
      (node.right.denominator !== 1n || node.right.exponent < 0n)
    ) {
      return true;
    }
    return hasRadical(node.left) || hasRadical(node.right);
  }
  if (isAddOrSubtract(node) || isMultiplyOrDivide(node)) {
    return hasRadical(node.left) || hasRadical(node.right);
  }
  return false;
}

export function expandRadicalProduct(
  ctx: EvalContext,
  factors: readonly TreeNode[],
): TreeNode {
  let terms: Term[] = [{ coeff: ONE, body: ONE }];

  for (const factor of factors) {
    const factorTerms = isAddOrSubtract(factor)
      ? extractTerms(factor)
      : [{ coeff: ONE, body: factor }];
    const nextTerms: Term[] = [];

    for (const a of terms) {
      const aNode = ctx.multiply(a.coeff, a.body);
      for (const b of factorTerms) {
        const product = ctx.multiply(aNode, ctx.multiply(b.coeff, b.body));
        nextTerms.push(...extractTerms(product));
      }
    }

    terms = addTerms(nextTerms);
  }

  return ctx.buildSum(terms);
}

export function rationalizeRadicalDenominator(
  ctx: EvalContext,
  factor: TreeNode,
): { conj: TreeNode; norm: TreeNode } | null {
  if (!isAddOrSubtract(factor) || !hasRadical(factor)) return null;
  const terms = extractTerms(factor);
  if (terms.length !== 2) return null;

  const u = ctx.multiply(terms[0]!.coeff, terms[0]!.body);
  const v = ctx.multiply(terms[1]!.coeff, terms[1]!.body);
  const norm = ctx.subtract(ctx.square(u), ctx.square(v));
  if (isZero(norm) || hasRadical(norm)) return null;

  const conj = ctx.subtract(u, v);
  return { conj, norm };
}
