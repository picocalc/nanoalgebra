import {
  isAddOrSubtract,
  isHalf,
  isMultiplyOrDivide,
  isNegativeNumber,
  isNumerical,
  isOne,
} from "#lib/assertions";
import { tryToFraction } from "#lib/convert";
import type { Add, NumericalNode, Subtract, TreeNode } from "#lib/nodes";

import { extractFactors, extractTerms, getBaseAndExp } from "./ast";
import { evaluateNumericMultiply } from "./numeric";

type QuadraticSurd = { a: NumericalNode; b: NumericalNode; c: NumericalNode };

export function parseQuadraticSurd(node: Add | Subtract): QuadraticSurd | null {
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
