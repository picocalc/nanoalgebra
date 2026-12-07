import { isNegativeNumber } from "#lib/assertions";
import { HALF, MINUS_ONE, ONE, TWO, ZERO } from "#lib/constants";
import { negate } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { Add, Subtract } from "#lib/nodes";

import type { Term } from "./ast";
import type { Domain } from "./domain";

type ContextOptions = Pick<
  EvalContext,
  "domain" | "add" | "subtract" | "multiply" | "divide" | "power" | "abs"
>;

export class EvalContext {
  public readonly domain: Domain;

  public readonly add: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly subtract: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly multiply: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly divide: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly power: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly abs: (node: TreeNode) => TreeNode;

  constructor(ops: ContextOptions) {
    this.domain = ops.domain;
    this.add = ops.add;
    this.subtract = ops.subtract;
    this.multiply = ops.multiply;
    this.divide = ops.divide;
    this.power = ops.power;
    this.abs = ops.abs;
  }

  public negate(node: TreeNode): TreeNode {
    return this.multiply(MINUS_ONE, node);
  }

  public square(node: TreeNode): TreeNode {
    return this.power(node, TWO);
  }

  public sqrt(node: TreeNode): TreeNode {
    return this.power(node, HALF);
  }

  public addSquares(left: TreeNode, right: TreeNode): TreeNode {
    return this.add(this.square(left), this.square(right));
  }

  public multiplyAll(nodes: readonly TreeNode[]): TreeNode {
    return nodes.reduce((acc, f) => this.multiply(acc, f), ONE);
  }

  public buildSum(terms: readonly Term[]): TreeNode {
    const [first, ...rest] = terms;
    if (!first) return ZERO;
    let acc = this.multiply(first.coeff, first.body);
    for (const term of rest) {
      acc = isNegativeNumber(term.coeff)
        ? new Subtract(acc, this.multiply(negate(term.coeff), term.body))
        : new Add(acc, this.multiply(term.coeff, term.body));
    }
    return acc;
  }

  public addTerms(initial: TreeNode, terms: readonly Term[]): TreeNode {
    let acc = initial;
    for (const term of terms) {
      acc = isNegativeNumber(term.coeff)
        ? this.subtract(acc, this.multiply(negate(term.coeff), term.body))
        : this.add(acc, this.multiply(term.coeff, term.body));
    }
    return acc;
  }
}
