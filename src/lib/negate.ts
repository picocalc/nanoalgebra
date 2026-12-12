import { isNegativeOne, isNumerical } from "./assertions";
import { MINUS_ONE } from "./constants";
import type { DefinedNode, TreeNode, Undefined } from "./nodes";
import { NumericalNode, Multiply } from "./nodes";

export function negate(node: NumericalNode): NumericalNode;
export function negate(node: DefinedNode): Multiply;
export function negate(node: Undefined): Undefined;
export function negate(node: TreeNode): Multiply | Undefined;
export function negate(node: TreeNode) {
  if (node.type === "UNDEFINED") return node;
  if (node.type === "NUMERICAL") {
    return new NumericalNode(
      -node.numerator,
      node.denominator,
      node.exponent,
      node.decimal,
    );
  }
  if (node.type === "MULTIPLY") {
    if (node.right.type === "UNDEFINED") return node;
    if (isNegativeOne(node.left)) return node.right;
    if (isNumerical(node.left)) {
      return new Multiply(negate(node.left), node.right);
    }
  }
  return new Multiply(MINUS_ONE, node);
}
