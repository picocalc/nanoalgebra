import { tryGetIntegerValue } from "#lib/assertions";
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Integer, Undefined } from "#lib/nodes";
import { factorialQuotient } from "#math/factorial";

export function factorial(node: TreeNode): TreeNode {
  const original = new FunctionCall("factorial", [node]);
  const n = tryGetIntegerValue(node);
  if (n === null) return original;
  if (n < 0n) return new Undefined(original);
  const result = factorialQuotient(n);
  return result !== null ? new Integer(result) : original;
}
