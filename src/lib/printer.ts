import {
  isAbovePowThreshold,
  isAddOrSubtract,
  isHalf,
  isNumerical,
  startsWithNegSign,
} from "./assertions";
import { tryToFraction } from "./fraction";
import type { BinaryNode, DefinedNodeType, Rational, TreeNode } from "./nodes";

const PRECEDENCE = {
  INTEGER: 4,
  RATIONAL: 4,
  SYMBOL: 4,
  FUNCTION: 4,
  POWER: 3,
  MULTIPLY: 2,
  DIVIDE: 2,
  MOD: 2,
  ADD: 1,
  SUBTRACT: 1,
} as const satisfies Record<DefinedNodeType, number>;

function getPrecedence(node: TreeNode): number {
  if (node.type === "UNDEFINED") return getPrecedence(node.node);
  if (node.type === "RATIONAL" && node.denominator > 1n) return 2;
  if (isSqrtPower(node)) return PRECEDENCE.FUNCTION;
  return PRECEDENCE[node.type];
}

function isRightAssociative(node: BinaryNode) {
  return node.type === "POWER";
}

function isSqrtPower(node: TreeNode): node is BinaryNode & { type: "POWER" } {
  return node.type === "POWER" && isHalf(node.right);
}

function canJuxtaposeAfterNumber(node: TreeNode): boolean {
  return (
    node.type === "SYMBOL" ||
    (node.type === "FUNCTION" && !startsWithDigit(node)) ||
    (node.type === "POWER" && node.left.type === "SYMBOL") ||
    isSqrtPower(node)
  );
}

function startsWithDigit(node: TreeNode): boolean {
  if (node.type === "UNDEFINED") return startsWithDigit(node.node);
  if (node.type === "INTEGER") return node.value >= 0n;
  if (node.type === "RATIONAL") {
    return node.numerator >= 0n && node.denominator === 1n;
  }
  if (node.type === "FUNCTION" && node.name === "factorial") {
    return startsWithDigit(node.arg);
  }
  return false;
}

function printBinary(self: BinaryNode, operator: string, u: boolean): string {
  const { left, right } = self;
  const p = PRECEDENCE[self.type];

  const [needParenthesesLeft, needParenthesesRight] = isRightAssociative(self)
    ? [
        startsWithNegSign(left) || getPrecedence(left) <= p,
        getPrecedence(right) < p,
      ]
    : [getPrecedence(left) < p, getPrecedence(right) <= p];

  const l = needParenthesesLeft
    ? `(${printNode(left, u)})`
    : printNode(left, u);
  const r = needParenthesesRight
    ? `(${printNode(right, u)})`
    : printNode(right, u);
  return `${l}${operator}${r}`;
}

function printNode(node: TreeNode, u = false): string {
  switch (node.type) {
    case "UNDEFINED":
      return u ? printNode(node.node, true) : node.toString();

    case "INTEGER":
      return node.value.toString();

    case "RATIONAL":
      return formatRational(node);

    case "ADD":
      return printBinary(node, " + ", u);

    case "SUBTRACT":
      return printBinary(node, " - ", u);

    case "MULTIPLY": {
      const { left, right } = node;
      if (
        left.type === "INTEGER" &&
        left.value === -1n &&
        right.type !== "INTEGER" &&
        !(right.type === "RATIONAL" && right.denominator === 1n) &&
        right.type !== "UNDEFINED" &&
        !startsWithNegSign(right)
      ) {
        const needsParens =
          isAddOrSubtract(right) ||
          right.type === "DIVIDE" ||
          right.type === "MOD" ||
          (right.type === "MULTIPLY" && !isNumerical(right.left));
        const r = needsParens
          ? `(${printNode(right, u)})`
          : printNode(right, u);
        return `-${r}`;
      }
      if (canJuxtaposeAfterNumber(right)) {
        if (
          left.type === "INTEGER" ||
          (left.type === "RATIONAL" && left.denominator === 1n)
        ) {
          return `${printNode(left, u)}${printNode(right, u)}`;
        }
        if (left.type === "RATIONAL") {
          const frac = tryToFraction(left);
          if (frac) {
            const coeff =
              frac.numerator === 1n
                ? ""
                : frac.numerator === -1n
                  ? "-"
                  : `${frac.numerator}`;
            return `${coeff}${printNode(right, u)}/${frac.denominator}`;
          }
        }
      }
      if (
        left.type === "RATIONAL" &&
        right.type === "FUNCTION" &&
        startsWithDigit(right)
      ) {
        const frac = tryToFraction(left);
        if (frac && (frac.numerator === 1n || frac.numerator === -1n)) {
          const sign = frac.numerator === -1n ? "-" : "";
          return `${sign}${printNode(right, u)}/${frac.denominator}`;
        }
      }
      return printBinary(node, " * ", u);
    }

    case "DIVIDE":
      return printBinary(node, " / ", u);

    case "MOD":
      return printBinary(node, " % ", u);

    case "POWER":
      if (isSqrtPower(node)) return `sqrt(${printNode(node.left, u)})`;
      return printBinary(node, "^", u);

    case "SYMBOL":
      return node.name;

    case "FUNCTION": {
      if (node.name === "factorial" && node.args.length === 1) {
        const arg = node.arg;
        const needsParens =
          getPrecedence(arg) < PRECEDENCE.FUNCTION || startsWithNegSign(arg);
        return needsParens
          ? `(${printNode(arg, u)})!`
          : `${printNode(arg, u)}!`;
      }
      return `${node.name}(${node.args.map((n) => printNode(n, u)).join(", ")})`;
    }
  }
}

function formatDecimal(whole: bigint, exponent: bigint): string {
  if (whole === 0n) return "0";
  const isNegative = whole < 0n;
  const s = (isNegative ? -whole : whole).toString();
  if (isAbovePowThreshold(10n, exponent)) {
    const exp = exponent + BigInt(s.length - 1);
    const trimmed = s.replace(/0+$/, "");
    const mantissa =
      trimmed.length > 1 ? `${trimmed[0]}.${trimmed.slice(1)}` : trimmed;
    const result = `${mantissa}e${exp}`;
    return isNegative ? `-${result}` : result;
  }
  const exp = Number(exponent);
  if (exp >= 0) return whole.toString() + "0".repeat(exp);
  const padded = s.padStart(1 - exp, "0");
  const cut = padded.length + exp;
  const result = `${padded.slice(0, cut)}.${padded.slice(cut)}`;
  return isNegative ? `-${result}` : result;
}

function formatRational(node: Rational): string {
  const { numerator, denominator, exponent } = node;
  if (denominator === 1n) return formatDecimal(numerator, exponent);
  const frac = tryToFraction(node);
  if (frac) return `${frac.numerator}/${frac.denominator}`;
  return `${numerator}/${denominator} * 1e${exponent}`;
}

export { printNode, formatRational };
