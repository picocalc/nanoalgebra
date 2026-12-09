import { isAddOrSubtract, isEvenInteger, isOddInteger } from "./assertions";
import { negate, tryToFraction } from "./convert";
import type { TreeNode } from "./nodes";

function flattenAdditive(
  node: TreeNode,
  neg = false,
  out: TreeNode[] = [],
): TreeNode[] {
  if (node.type === "ADD") {
    flattenAdditive(node.left, neg, out);
    flattenAdditive(node.right, neg, out);
    return out;
  }
  if (node.type === "SUBTRACT") {
    flattenAdditive(node.left, neg, out);
    flattenAdditive(node.right, !neg, out);
    return out;
  }
  out.push(neg ? negate(node) : node);
  return out;
}

function flattenMultiply(node: TreeNode, out: TreeNode[] = []): TreeNode[] {
  if (node.type !== "MULTIPLY") {
    out.push(node);
    return out;
  }
  flattenMultiply(node.left, out);
  flattenMultiply(node.right, out);
  return out;
}

function areOperandListsEqual(left: TreeNode[], right: TreeNode[]): boolean {
  if (left.length !== right.length) return false;

  const matched = Array.from<boolean>({ length: right.length }).fill(false);
  return left.every((l) => {
    const i = right.findIndex((r, i) => !matched[i] && isEqual(l, r));
    if (i === -1) return false;
    matched[i] = true;
    return true;
  });
}

const ODD_FUNCTIONS = new Set(["sin", "tan"]);
const EVEN_FUNCTIONS = new Set(["abs", "cos"]);

export function isNegateEqual(left: TreeNode, right: TreeNode): boolean {
  if (
    left.type === "FUNCTION" &&
    right.type === "FUNCTION" &&
    left.args.length === 1 &&
    right.args.length === 1
  ) {
    if (
      (left.name === "floor" && right.name === "ceil") ||
      (left.name === "ceil" && right.name === "floor")
    ) {
      return isNegateEqual(left.arg, right.arg);
    }
    if (left.name === right.name && ODD_FUNCTIONS.has(left.name)) {
      return isNegateEqual(left.arg, right.arg);
    }
  }
  if (
    left.type === "POWER" &&
    right.type === "POWER" &&
    isEqual(left.right, right.right) &&
    isOddInteger(left.right)
  ) {
    return isNegateEqual(left.left, right.left);
  }
  return areOperandListsEqual(
    flattenAdditive(left),
    flattenAdditive(right, true),
  );
}

export function isEqual(left: TreeNode, right: TreeNode): boolean {
  if (left.type === "SYMBOL" && right.type === "SYMBOL") {
    return left.name === right.name;
  }
  if (left.type === "INTEGER" && right.type === "INTEGER") {
    return left.value === right.value;
  }
  if (left.type === "DECIMAL" && right.type === "DECIMAL") {
    return left.whole === right.whole && left.exponent === right.exponent;
  }
  if (left.type === "FRACTION" && right.type === "FRACTION") {
    return (
      left.numerator === right.numerator &&
      left.denominator === right.denominator
    );
  }
  if (left.type === "DECIMAL" && right.type === "FRACTION") {
    const f = tryToFraction(left);
    return !!f && isEqual(f, right);
  }
  if (left.type === "FRACTION" && right.type === "DECIMAL") {
    const f = tryToFraction(right);
    return !!f && isEqual(left, f);
  }
  if (left.type === "POWER" && right.type === "POWER") {
    if (!isEqual(left.right, right.right)) return false;
    if (isEqual(left.left, right.left)) return true;
    return isEvenInteger(left.right) && isNegateEqual(left.left, right.left);
  }
  if (left.type === "MULTIPLY" && right.type === "MULTIPLY") {
    return areOperandListsEqual(flattenMultiply(left), flattenMultiply(right));
  }
  if (isAddOrSubtract(left) && isAddOrSubtract(right)) {
    return areOperandListsEqual(flattenAdditive(left), flattenAdditive(right));
  }
  if (
    (left.type === "DIVIDE" && right.type === "DIVIDE") ||
    (left.type === "MOD" && right.type === "MOD")
  ) {
    return isEqual(left.left, right.left) && isEqual(left.right, right.right);
  }
  if (left.type === "FUNCTION" && right.type === "FUNCTION") {
    if (left.name !== right.name || left.args.length !== right.args.length) {
      return false;
    }
    if (EVEN_FUNCTIONS.has(left.name) && left.args.length === 1) {
      const [l] = left.args;
      const [r] = right.args;
      return isEqual(l, r) || isNegateEqual(l, r);
    }
    return left.args.every(
      (val, i) => right.args[i] && isEqual(val, right.args[i]),
    );
  }
  return false;
}
