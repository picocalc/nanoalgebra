import {
  isAbovePowThreshold,
  isAddOrSubtract,
  isMultiplyOrDivide,
  isNumerical,
  isOne,
  isZero,
} from "#lib/assertions";
import { ONE } from "#lib/constants";
import { negate, normalizeDecimal, tryToFraction } from "#lib/convert";
import { isEqual, isNegateEqual } from "#lib/equality";
import type { NumericalNode, TreeNode } from "#lib/nodes";
import { Add, Divide, Integer, Modulo, Multiply, Subtract } from "#lib/nodes";

import { evaluateNumericBinary, evaluateNumericMultiply } from "./numeric";

export function rebuildBinary(
  type: "ADD" | "SUBTRACT" | "DIVIDE" | "MOD",
  left: TreeNode,
  right: TreeNode,
): Add | Subtract | Divide | Modulo {
  switch (type) {
    case "ADD":
      return new Add(left, right);
    case "SUBTRACT":
      return new Subtract(left, right);
    case "DIVIDE":
      return new Divide(left, right);
    case "MOD":
      return new Modulo(left, right);
  }
}

export function getBaseAndExp(node: TreeNode): {
  base: TreeNode;
  exp: TreeNode;
} {
  if (node.type === "POWER") return { base: node.left, exp: node.right };
  return { base: node, exp: ONE };
}

export type Term = { coeff: NumericalNode; body: TreeNode };
type Factors = Term & { factors: TreeNode[]; parts: TreeNode[] };

export function extractFactors(node: TreeNode): Factors {
  if (node.type === "DECIMAL" && isAbovePowThreshold(10n, node.exponent)) {
    const coeff = new Integer(node.whole);
    const scale = normalizeDecimal(1n, node.exponent);
    const parts = isOne(coeff) ? [scale] : [coeff, scale];
    return { coeff, factors: [scale], body: scale, parts };
  }
  if (isNumerical(node)) {
    const parts = isOne(node) ? [] : [node];
    return { coeff: node, factors: [], body: ONE, parts };
  }
  if (node.type === "MULTIPLY") {
    const left = extractFactors(node.left);
    const right = extractFactors(node.right);
    const coeff = isOne(left.coeff) ? right.coeff : left.coeff;
    const body = isOne(left.body)
      ? right.body
      : new Multiply(left.body, right.body);
    const factors = [...left.factors, ...right.factors];
    const parts = isOne(coeff) ? factors : [coeff, ...factors];
    return { coeff, factors, body, parts };
  }
  return { coeff: ONE, factors: [node], body: node, parts: [node] };
}

export function extractTerms(node: TreeNode, isSubtract = false): Term[] {
  if (node.type === "ADD") {
    return [
      ...extractTerms(node.left, isSubtract),
      ...extractTerms(node.right, isSubtract),
    ];
  }
  if (node.type === "SUBTRACT") {
    return [
      ...extractTerms(node.left, isSubtract),
      ...extractTerms(node.right, !isSubtract),
    ];
  }
  const { coeff, body } = extractFactors(node);
  return [{ coeff: isSubtract ? negate(coeff) : coeff, body }];
}

export function addTerms(terms: Term[]): Term[] {
  const output: Term[] = [];

  for (const term of terms) {
    if (isZero(term.coeff)) continue;
    let mergedWithExisting = false;

    for (let i = 0; i < output.length; i++) {
      const existing = output[i]!;

      const sameBody = isEqual(existing.body, term.body);
      const negBody = !sameBody && isNegateEqual(existing.body, term.body);

      if (sameBody || negBody) {
        const merged = evaluateNumericBinary(
          existing.coeff,
          term.coeff,
          sameBody ? "ADD" : "SUBTRACT",
        );
        if (!merged) continue;
        if (isZero(merged)) output.splice(i, 1);
        else existing.coeff = merged;
        mergedWithExisting = true;
        break;
      }

      if (existing.body.type === "DECIMAL" && term.body.type === "DECIMAL") {
        const a = evaluateNumericMultiply(existing.coeff, existing.body);
        const b = evaluateNumericMultiply(term.coeff, term.body);
        const merged = a && b ? evaluateNumericBinary(a, b, "ADD") : null;
        if (!merged) continue;
        output.splice(i, 1);
        if (!isZero(merged)) terms.push(extractFactors(merged));
        mergedWithExisting = true;
        break;
      }
    }

    if (!mergedWithExisting) output.push(term);
  }

  return output;
}

export function hasRadical(node: TreeNode): boolean {
  if (node.type === "POWER") {
    const exp = tryToFraction(node.right);
    if (exp !== null && exp.denominator !== 1n) return true;
    return hasRadical(node.left) || hasRadical(node.right);
  }
  if (isAddOrSubtract(node) || isMultiplyOrDivide(node)) {
    return hasRadical(node.left) || hasRadical(node.right);
  }
  return false;
}
