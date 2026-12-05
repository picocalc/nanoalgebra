import { normalizeFraction, tryToFraction } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { log } from "#math/log";

export function tryRationalLog(
  xNode: TreeNode,
  baseNode: TreeNode,
): TreeNode | null {
  const x = tryToFraction(xNode);
  const b = tryToFraction(baseNode);
  if (!x || !b) return null;

  const result = log(x, b);
  if (!result) return null;

  return normalizeFraction(result.numerator, result.denominator);
}
