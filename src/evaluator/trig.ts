import { isPi, isZero } from "#lib/assertions";
import { MINUS_ONE, ONE, ZERO } from "#lib/constants";
import { tryToFraction } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Undefined } from "#lib/nodes";
import { floorMod } from "#math/modulo";

import { extractFactors } from "./ast";
import type { EvalContext } from "./context";

export type TrigFunction = "sin" | "cos" | "tan";

export function evaluateTrig(
  ctx: EvalContext,
  fn: TrigFunction,
  node: TreeNode,
): TreeNode {
  const original = new FunctionCall(fn, [node]);
  if (isZero(node)) return fn === "cos" ? ONE : ZERO;
  if (ctx.domain.isNegative(node)) {
    const call = evaluateTrig(ctx, fn, ctx.negate(node));
    return fn === "cos" ? call : ctx.negate(call);
  }
  const { coeff, body } = extractFactors(node);
  if (!isPi(body)) return original;
  const f = tryToFraction(coeff);
  if (!f) return original;
  if (f.denominator === 1n) {
    if (fn === "cos") return f.numerator % 2n ? MINUS_ONE : ONE;
    return ZERO;
  }
  if (f.denominator === 2n) {
    if (fn === "cos") return ZERO;
    if (fn === "tan") return new Undefined(original);
    return floorMod(f.numerator, 4n) === 1n ? ONE : MINUS_ONE;
  }
  return original;
}
