import { powBitLength } from "bigint.bitlength";

import type {
  Add,
  Divide,
  FunctionCall,
  Multiply,
  NumericalNode,
  Rational,
  Subtract,
  SymbolNode,
  TreeNode,
} from "./nodes";

export function isNegativeNumber(node: TreeNode): boolean {
  if (node.type === "INTEGER") return node.value < 0n;
  if (node.type === "RATIONAL") return node.numerator < 0n;
  return false;
}

export function isZero(node: TreeNode): boolean {
  if (node.type === "INTEGER") return node.value === 0n;
  return false;
}

export function isOne(node: TreeNode): boolean {
  if (node.type === "INTEGER") return node.value === 1n;
  return false;
}

export function isTwo(node: TreeNode): boolean {
  if (node.type === "INTEGER") return node.value === 2n;
  return false;
}

export function isNegativeOne(node: TreeNode): boolean {
  if (node.type === "INTEGER") return node.value === -1n;
  return false;
}

export function isHalf(node: TreeNode): boolean {
  return (
    node.type === "RATIONAL" &&
    node.numerator === 5n &&
    node.denominator === 1n &&
    node.exponent === -1n
  );
}

export function isHalfInteger(node: Rational): boolean {
  return (
    node.denominator === 1n &&
    node.exponent === -1n &&
    node.numerator % 5n === 0n
  );
}

export function isDecimal(node: Rational): boolean {
  return (
    node.denominator === 1n &&
    (node.decimal || isAbovePowThreshold(10n, node.exponent))
  );
}

export function isNumerical(node: TreeNode): node is NumericalNode {
  return node.type === "INTEGER" || node.type === "RATIONAL";
}

export function isI(node: TreeNode): node is SymbolNode<"i"> {
  return node.type === "SYMBOL" && node.name === "i";
}

export function isE(node: TreeNode): node is SymbolNode<"e"> {
  return node.type === "SYMBOL" && node.name === "e";
}

export function isPi(node: TreeNode): node is SymbolNode<"pi"> {
  return node.type === "SYMBOL" && node.name === "pi";
}

export function isAddOrSubtract(node: TreeNode): node is Add | Subtract {
  return node.type === "ADD" || node.type === "SUBTRACT";
}

export function isMultiplyOrDivide(node: TreeNode): node is Multiply | Divide {
  return node.type === "MULTIPLY" || node.type === "DIVIDE";
}

export function isFunction<Name extends string>(
  node: TreeNode,
  name: Name,
  args = 1,
): node is FunctionCall & { name: Name } {
  return (
    node.type === "FUNCTION" && node.name === name && node.args.length === args
  );
}

export function tryGetIntegerValue(node: TreeNode): bigint | null {
  if (node.type === "INTEGER") return node.value;
  return null;
}

export function isEvenInteger(node: TreeNode): boolean {
  const int = tryGetIntegerValue(node);
  return !(!int || int & 1n);
}

export function isOddInteger(node: TreeNode): boolean {
  const int = tryGetIntegerValue(node);
  return !!(int && int & 1n);
}

export function startsWithNegSign(node: TreeNode): boolean {
  if (node.type === "UNDEFINED") return startsWithNegSign(node.node);
  if (isNegativeNumber(node)) return true;
  if (isMultiplyOrDivide(node) || isAddOrSubtract(node))
    return startsWithNegSign(node.left);
  return false;
}

export function isEvenRoot(exp: TreeNode): boolean {
  if (exp.type !== "RATIONAL") return false;
  if (exp.exponent >= 0n || exp.numerator === 0n) return false;

  const e = -exp.exponent;
  let n = exp.numerator < 0n ? -exp.numerator : exp.numerator;
  let twos = 0n;
  while ((n & 1n) === 0n && twos < e) {
    n >>= 1n;
    twos += 1n;
  }
  return twos < e;
}

export const POW_BITS_THRESHOLD = 40_000n;

export function isAbovePowThreshold(base: bigint, exp: bigint): boolean {
  if (base === -1n || base === 0n || base === 1n) return false;
  const e = exp < 0n ? -exp : exp;
  if (e > POW_BITS_THRESHOLD) return true;
  return powBitLength(base, e) > POW_BITS_THRESHOLD;
}
