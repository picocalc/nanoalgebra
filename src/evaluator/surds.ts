import { isNegativeNumber, isNumerical, isOne } from "#lib/assertions";
import { HALF } from "#lib/constants";
import { isEqual } from "#lib/equality";
import type { Add, NumericalNode, Subtract } from "#lib/nodes";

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
    if (!isEqual(exp, HALF) || !isNumerical(base) || isNegativeNumber(base)) {
      return null;
    }

    b = evaluateNumericMultiply(term.coeff, coeff);
    c = base;
  }

  return a && b && c ? { a, b, c } : null;
}
