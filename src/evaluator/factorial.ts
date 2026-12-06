import { tryGetIntegerValue } from "#lib/assertions";
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Integer, Undefined } from "#lib/nodes";

export function factorial(node: TreeNode): TreeNode {
  const original = new FunctionCall("factorial", [node]);
  const n = tryGetIntegerValue(node);
  if (n === null || n > 4000n) return original;
  if (n < 0n) return new Undefined(original);
  let result = 1n;
  for (let i = 2n; i <= n; i++) result *= i;
  return new Integer(result);
}
