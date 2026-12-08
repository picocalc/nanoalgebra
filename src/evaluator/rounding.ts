import {
  isAddOrSubtract,
  isNegativeNumber,
  isNumerical,
} from "#lib/assertions";
import { MINUS_ONE, ONE, ZERO } from "#lib/constants";
import { negate, tryToFraction } from "#lib/convert";
import type { NumericalNode, TreeNode } from "#lib/nodes";
import { Integer, FunctionCall } from "#lib/nodes";

import type { Term } from "./ast";
import { extractTerms } from "./ast";
import type { EvalContext } from "./context";

function evaluateNumericFloorCeil(
  node: NumericalNode,
  op: "floor" | "ceil",
): Integer | FunctionCall {
  if (node.type === "DECIMAL" && node.exponent < 0n) {
    if (node.whole === 0n) return ZERO;
    if (BigInt.bitLength(node.whole) <= -node.exponent) {
      if (op === "floor") return node.whole > 0n ? ZERO : MINUS_ONE;
      return node.whole > 0n ? ONE : ZERO;
    }
  }

  const frac = tryToFraction(node);
  if (!frac) return new FunctionCall(op, [node]);

  const { numerator, denominator } = frac;
  const q = numerator / denominator;
  const r = numerator % denominator;
  if (op === "floor") return new Integer(r < 0n ? q - 1n : q);
  return new Integer(r > 0n ? q + 1n : q);
}

export function evaluateFloorCeil(
  ctx: EvalContext,
  op: "floor" | "ceil",
  node: TreeNode,
): TreeNode {
  if (ctx.domain.isInteger(node)) return node;
  if (isNumerical(node)) return evaluateNumericFloorCeil(node, op);
  if (node.type === "MULTIPLY" && isNegativeNumber(node.left)) {
    return negate(
      new FunctionCall(op === "floor" ? "ceil" : "floor", [
        ctx.multiply(negate(node.left), node.right),
      ]),
    );
  }
  if (isAddOrSubtract(node)) {
    const terms = extractTerms(node);
    const nonIntTerms: Term[] = [];
    const intTerms: Term[] = [];

    for (const term of terms) {
      if (ctx.domain.isInteger(term.coeff) && ctx.domain.isInteger(term.body)) {
        intTerms.push(term);
      } else {
        nonIntTerms.push(term);
      }
    }

    if (intTerms.length > 0) {
      if (nonIntTerms.length === 0) return node;
      return ctx.addTerms(
        evaluateFloorCeil(ctx, op, ctx.buildSum(nonIntTerms)),
        intTerms,
      );
    }
  }
  return new FunctionCall(op, [node]);
}
