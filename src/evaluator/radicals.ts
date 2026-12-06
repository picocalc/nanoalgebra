import {
  isAddOrSubtract,
  isHalf,
  isMultiplyOrDivide,
  isNegativeNumber,
  isNumerical,
  isOne,
  isZero,
} from "#lib/assertions";
import { HALF, I, ONE, TWO } from "#lib/constants";
import { tryToFraction } from "#lib/convert";
import type { Add, NumericalNode, Subtract, TreeNode } from "#lib/nodes";
import { Power, Undefined } from "#lib/nodes";

import type { Term } from "./ast";
import { addTerms, extractFactors, extractTerms, getBaseAndExp } from "./ast";
import type { EvalContext } from "./context";
import {
  evaluateIntegerPower,
  evaluateNumericBinary,
  evaluateNumericDivide,
  evaluateNumericMultiply,
  evaluateNumericPower,
} from "./numeric";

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

export function hasRadical(node: TreeNode): boolean {
  if (node.type === "POWER") {
    const exp = tryToFraction(node.right);
    if (exp !== null && exp.denominator !== 1n) return true;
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

export function tryDenestQuadraticSurd(
  ctx: EvalContext,
  node: Add | Subtract,
): TreeNode | null {
  const parsed = parseQuadraticSurd(node);
  if (!parsed) return null;
  const { a, b, c } = parsed;

  const aSq = evaluateIntegerPower(a, 2n);
  const bSq = evaluateIntegerPower(b, 2n);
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

  const d = evaluateNumericPower(disc, HALF);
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
