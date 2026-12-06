import { isNegativeNumber } from "#lib/assertions";
import { HALF, ONE, TWO, ZERO } from "#lib/constants";
import { negate } from "#lib/convert";
import type { TreeNode } from "#lib/nodes";
import { Add, Subtract } from "#lib/nodes";

import type { Term } from "./ast";
import type { Domain } from "./domain";

type ContextOptions = Pick<
  EvalContext,
  "domain" | "simplify" | "add" | "subtract" | "multiply" | "divide" | "power"
>;

export class EvalContext {
  public readonly domain: Domain;

  public readonly simplify: (node: TreeNode) => TreeNode;
  public readonly add: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly subtract: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly multiply: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly divide: (left: TreeNode, right: TreeNode) => TreeNode;
  public readonly power: (left: TreeNode, right: TreeNode) => TreeNode;

  constructor(ops: ContextOptions) {
    this.domain = ops.domain;
    this.simplify = ops.simplify;
    this.add = ops.add;
    this.subtract = ops.subtract;
    this.multiply = ops.multiply;
    this.divide = ops.divide;
    this.power = ops.power;
  }

  public square(node: TreeNode): TreeNode {
    return this.power(node, TWO);
  }

  public sqrt(node: TreeNode): TreeNode {
    return this.power(node, HALF);
  }

  public addSqaures(left: TreeNode, right: TreeNode): TreeNode {
    return this.add(this.square(left), this.square(right));
  }

  public multiplyAll(nodes: readonly TreeNode[]): TreeNode {
    return nodes.reduce((acc, f) => this.multiply(acc, f), ONE);
  }

  public buildSum(terms: readonly Term[]): TreeNode {
    const [first, ...rest] = terms;
    if (!first) return ZERO;
    return this.appendTerms(this.multiply(first.coeff, first.body), rest);
  }

  public appendTerms(initial: TreeNode, terms: readonly Term[]): TreeNode {
    let acc = initial;
    for (const term of terms) {
      acc = isNegativeNumber(term.coeff)
        ? new Subtract(acc, this.multiply(negate(term.coeff), term.body))
        : new Add(acc, this.multiply(term.coeff, term.body));
    }
    return acc;
  }
}
