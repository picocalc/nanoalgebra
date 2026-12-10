import {
  isAddOrSubtract,
  isEvenInteger,
  isEvenRoot,
  isMultiplyOrDivide,
  isNegativeNumber,
  isNumerical,
  isZero,
} from "#lib/assertions";
import type { SymbolNode, TreeNode } from "#lib/nodes";
import { mergeMapWithDefaults } from "#utils/merge";

export type SymbolDomain = "positive" | "negative" | "real" | "complex";

export interface DomainOptions {
  constants?: ReadonlyMap<string, SymbolDomain>;
  complex?: boolean;
}

export const constants: ReadonlyMap<string, SymbolDomain> = new Map([
  ["pi", "positive"],
  ["e", "positive"],
  ["i", "complex"],
]);

export class Domain {
  private readonly constants: ReadonlyMap<string, SymbolDomain>;
  public readonly complex: boolean;

  constructor(options: Readonly<DomainOptions> = {}) {
    this.complex = options.complex ?? false;
    this.constants = mergeMapWithDefaults(constants, options.constants);
  }

  public of(node: SymbolNode): SymbolDomain {
    return this.constants.get(node.name) ?? (this.complex ? "complex" : "real");
  }

  public isReal(node: TreeNode): boolean {
    if (isNumerical(node)) return true;
    if (node.type === "SYMBOL") return this.of(node) !== "complex";
    if (node.type === "FUNCTION") {
      if (node.name === "log") return this.isPositive(node.arg);
      if (
        node.name === "sin" ||
        node.name === "cos" ||
        node.name === "tan" ||
        node.name === "factorial" ||
        node.name === "floor" ||
        node.name === "ceil"
      ) {
        return this.isReal(node.arg);
      }
      return node.name === "abs" || node.name === "re" || node.name === "im";
    }
    if (isAddOrSubtract(node) || node.type === "MULTIPLY") {
      return this.isReal(node.left) && this.isReal(node.right);
    }
    if (node.type === "POWER") {
      return (
        (this.isReal(node.left) && this.isInteger(node.right)) ||
        (this.isPositive(node.left) && this.isReal(node.right))
      );
    }
    return false;
  }

  public isPositive(node: TreeNode): boolean {
    if (isNumerical(node)) return !isNegativeNumber(node) && !isZero(node);
    if (node.type === "SYMBOL") return this.of(node) === "positive";
    if (node.type === "FUNCTION") {
      if (node.name === "abs") return true;
      if (
        node.name === "floor" ||
        node.name === "ceil" ||
        node.name === "factorial"
      ) {
        return this.isPositive(node.arg);
      }
    }
    if (node.type === "POWER") {
      if (!this.isReal(node.left)) return false;
      if (
        this.isEvenInteger(node.right) ||
        (isEvenRoot(node.right) && !this.isNegative(node.left))
      ) {
        return true;
      }
      return this.isPositive(node.left) && this.isReal(node.right);
    }
    if (node.type === "ADD") {
      return this.isPositive(node.left) && this.isPositive(node.right);
    }
    if (node.type === "SUBTRACT") {
      return this.isPositive(node.left) && this.isNegative(node.right);
    }
    if (isMultiplyOrDivide(node)) {
      return (
        (this.isPositive(node.left) && this.isPositive(node.right)) ||
        (this.isNegative(node.left) && this.isNegative(node.right))
      );
    }
    return false;
  }

  public isNegative(node: TreeNode): boolean {
    if (isNegativeNumber(node)) return true;
    if (node.type === "SYMBOL") return this.of(node) === "negative";
    if (node.type === "ADD") {
      return this.isNegative(node.left) && this.isNegative(node.right);
    }
    if (node.type === "SUBTRACT") {
      return this.isNegative(node.left) && this.isPositive(node.right);
    }
    if (isMultiplyOrDivide(node)) {
      return (
        (this.isPositive(node.left) && this.isNegative(node.right)) ||
        (this.isNegative(node.left) && this.isPositive(node.right))
      );
    }
    return false;
  }

  public isInteger(node: TreeNode): boolean {
    if (node.type === "INTEGER") return true;
    if (node.type === "RATIONAL") {
      return node.denominator === 1n && node.exponent >= 0n;
    }
    if (node.type === "FUNCTION" && node.args.length === 1) {
      if (node.name === "floor" || node.name === "ceil") return true;
      if (node.name === "abs" || node.name === "factorial") {
        return this.isInteger(node.arg);
      }
    }
    if (isAddOrSubtract(node) || node.type === "MULTIPLY") {
      return this.isInteger(node.left) && this.isInteger(node.right);
    }
    if (node.type === "POWER") {
      return (
        this.isInteger(node.left) &&
        this.isInteger(node.right) &&
        this.isPositive(node.right)
      );
    }
    return false;
  }

  public isEvenInteger(node: TreeNode): boolean {
    if (isEvenInteger(node)) return true;
    if (node.type === "MULTIPLY") {
      return this.isEvenInteger(node.left) && this.isInteger(node.right);
    }
    return false;
  }

  public losesEvenRoot(
    base: TreeNode,
    newExp: TreeNode,
    exp1: TreeNode,
    exp2?: TreeNode,
  ): boolean {
    return (
      !this.complex &&
      !this.isPositive(base) &&
      (isEvenRoot(exp1) || (!!exp2 && isEvenRoot(exp2))) &&
      !isEvenRoot(newExp)
    );
  }
}
