import { isNegativeNumber } from "#lib/assertions";
import { negate } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { Add, Subtract } from "#lib/nodes";

import type { Term } from "./ast";
import type { Domain } from "./domain";

export interface EvalContext {
  readonly domain: Domain;

  simplify(node: TreeNode): TreeNode;

  add(left: TreeNode, right: TreeNode): TreeNode;
  subtract(left: TreeNode, right: TreeNode): TreeNode;
  multiply(left: TreeNode, right: TreeNode): TreeNode;
  divide(left: TreeNode, right: TreeNode): TreeNode;
  power(left: TreeNode, right: TreeNode): TreeNode;

  square(node: TreeNode): TreeNode;
  sqrt(node: TreeNode): TreeNode;

  multiplyAll(nodes: readonly TreeNode[]): TreeNode;
  buildSum(terms: readonly Term[]): TreeNode;
}

export function appendTerms(
  ctx: EvalContext,
  initial: TreeNode,
  terms: readonly Term[],
): TreeNode {
  let acc = initial;
  for (const term of terms) {
    if (isNegativeNumber(term.coeff)) {
      acc = new Subtract(acc, ctx.multiply(negate(term.coeff), term.body));
    } else {
      acc = new Add(acc, ctx.multiply(term.coeff, term.body));
    }
  }
  return acc;
}
