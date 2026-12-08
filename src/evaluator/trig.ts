import { isNegativeNumber, isPi, isZero } from "#lib/assertions";
import { HALF, ONE, SQRT_THREE, THREE, TWO, ZERO } from "#lib/constants";
import { tryToFraction } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Undefined } from "#lib/nodes";
import { floorMod } from "#math/modulo";

import { extractFactors } from "./ast";
import type { EvalContext } from "./context";

export type TrigFunction = "sin" | "cos" | "tan";

type UnitDenominator = 1n | 2n | 3n | 4n | 6n;

function isUnitDenominator(den: bigint): den is UnitDenominator {
  return den === 1n || den === 2n || den === 3n || den === 4n || den === 6n;
}

export function evaluateTrig(
  ctx: EvalContext,
  fn: TrigFunction,
  node: TreeNode,
): TreeNode {
  const original = new FunctionCall(fn, [node]);
  if (isZero(node)) return fn === "cos" ? ONE : ZERO;
  if (
    isNegativeNumber(node) ||
    (node.type === "MULTIPLY" && isNegativeNumber(node.left))
  ) {
    const call = evaluateTrig(ctx, fn, ctx.negate(node));
    return fn === "cos" ? call : ctx.negate(call);
  }
  const { coeff, body } = extractFactors(node);
  if (!isPi(body)) return original;
  const f = tryToFraction(coeff);
  if (!f || !isUnitDenominator(f.denominator)) return original;

  const den = f.denominator;
  if (den === 2n && fn === "tan") return new Undefined(original);

  const r = floorMod(f.numerator, 2n * den);
  const sinNeg = r > den;
  const cosNeg = 2n * r > den && 2n * r < 3n * den;
  const neg = fn === "sin" ? sinNeg : fn === "cos" ? cosNeg : sinNeg !== cosNeg;
  const value = firstQuadrantValue(ctx, fn, den);
  return neg ? ctx.negate(value) : value;
}

function firstQuadrantValue(
  ctx: EvalContext,
  fn: TrigFunction,
  den: UnitDenominator,
): TreeNode {
  if (den === 1n) return fn === "cos" ? ONE : ZERO;
  if (den === 2n) return fn === "sin" ? ONE : ZERO;
  if (den === 6n) {
    if (fn === "sin") return HALF;
    if (fn === "cos") return ctx.divide(SQRT_THREE, TWO);
    return ctx.divide(SQRT_THREE, THREE);
  }
  if (den === 4n) return fn === "tan" ? ONE : ctx.divide(ctx.sqrt(TWO), TWO);
  if (fn === "sin") return ctx.divide(SQRT_THREE, TWO);
  if (fn === "cos") return HALF;
  return SQRT_THREE;
}
