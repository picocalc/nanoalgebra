import {
  isAbovePowThreshold,
  isAddOrSubtract,
  isNegativeNumber,
  isNumerical,
} from "./assertions";
import type { BinaryNode, Decimal, DefinedNodeType, TreeNode } from "./nodes";

const PRECEDENCE = {
  INTEGER: 4,
  DECIMAL: 4,
  SYMBOL: 4,
  FUNCTION: 4,
  POWER: 3,
  MULTIPLY: 2,
  FRACTION: 2,
  DIVIDE: 2,
  MOD: 2,
  ADD: 1,
  SUBTRACT: 1,
} as const satisfies Record<DefinedNodeType, number>;

function getPrecedence(node: TreeNode) {
  if (node.type === "UNDEFINED") return getPrecedence(node.node);
  return PRECEDENCE[node.type];
}

function isRightAssociative(node: BinaryNode) {
  return node.type === "POWER";
}

function startsWithNegSign(node: TreeNode): boolean {
  if (node.type === "UNDEFINED") return startsWithNegSign(node.node);
  if (isNegativeNumber(node)) return true;
  if (node.type === "MULTIPLY" || node.type === "DIVIDE") {
    return startsWithNegSign(node.left);
  }
  return false;
}

function startsWithDigit(node: TreeNode): boolean {
  if (node.type === "UNDEFINED") return startsWithDigit(node.node);
  if (node.type === "INTEGER") return node.value >= 0n;
  if (node.type === "DECIMAL") return node.whole >= 0n;
  if (node.type === "FUNCTION" && node.name === "factorial") {
    return startsWithDigit(node.args[0]);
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

    case "DECIMAL":
      return formatDecimal(node);

    case "FRACTION":
      return `${node.numerator}/${node.denominator}`;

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
        right.type !== "DECIMAL" &&
        right.type !== "UNDEFINED" &&
        !startsWithNegSign(right)
      ) {
        const needsParens =
          isAddOrSubtract(right) ||
          right.type === "DIVIDE" ||
          right.type === "MOD" ||
          (right.type === "MULTIPLY" &&
            !(
              isNumerical(right.left) &&
              (right.right.type === "SYMBOL" ||
                (right.right.type === "FUNCTION" &&
                  !startsWithDigit(right.right)) ||
                (right.right.type === "POWER" &&
                  right.right.left.type === "SYMBOL"))
            ));
        const r = needsParens
          ? `(${printNode(right, u)})`
          : printNode(right, u);
        return `-${r}`;
      }
      if (
        right.type === "SYMBOL" ||
        (right.type === "FUNCTION" && !startsWithDigit(right)) ||
        (right.type === "POWER" && right.left.type === "SYMBOL")
      ) {
        if (left.type === "INTEGER" || left.type === "DECIMAL") {
          return `${printNode(left, u)}${printNode(right, u)}`;
        }
        if (left.type === "FRACTION") {
          const coeff =
            left.numerator === 1n
              ? ""
              : left.numerator === -1n
                ? "-"
                : `${left.numerator}`;
          return `${coeff}${printNode(right, u)}/${left.denominator}`;
        }
      }
      if (
        left.type === "FRACTION" &&
        (left.numerator === 1n || left.numerator === -1n) &&
        right.type === "FUNCTION" &&
        startsWithDigit(right)
      ) {
        const sign = left.numerator === -1n ? "-" : "";
        return `${sign}${printNode(right, u)}/${left.denominator}`;
      }
      return printBinary(node, " * ", u);
    }

    case "DIVIDE":
      return printBinary(node, " / ", u);

    case "MOD":
      return printBinary(node, " % ", u);

    case "POWER":
      return printBinary(node, "^", u);

    case "SYMBOL":
      return node.name;

    case "FUNCTION": {
      if (node.name === "factorial" && node.args.length === 1) {
        const arg = node.args[0];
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

function formatDecimal({ whole, exponent }: Decimal): string {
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

export { printNode, formatDecimal };
