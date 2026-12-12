import { tryToInteger } from "#lib/assertions";
import { int } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { FunctionCall, Undefined } from "#lib/nodes";
import { factorialQuotient } from "#math/factorial";

export function factorial(node: TreeNode): TreeNode {
  const original = new FunctionCall("factorial", [node]);
  const n = tryToInteger(node);
  if (n === null) return original;
  if (n < 0n) return new Undefined(original);
  const result = factorialQuotient(n);
  return result ? int(result) : original;
}
