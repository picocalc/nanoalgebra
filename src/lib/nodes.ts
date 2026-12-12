import { isDecimal } from "./assertions";
import { formatRational } from "./printer";

export type BinaryOpType =
  | "ADD"
  | "SUBTRACT"
  | "MULTIPLY"
  | "DIVIDE"
  | "MOD"
  | "POWER";
export type DefinedNodeType =
  | "NUMERICAL"
  | "SYMBOL"
  | "FUNCTION"
  | BinaryOpType;

type NodeType = DefinedNodeType | "UNDEFINED";

abstract class BaseNode<T extends NodeType = NodeType> {
  constructor(readonly type: T) {}
  abstract toString(): string;
}

export class Undefined extends BaseNode<"UNDEFINED"> {
  constructor(readonly node: DefinedNode) {
    super("UNDEFINED");
  }

  toString(): string {
    return "undefined";
  }
}

export class NumericalNode extends BaseNode<"NUMERICAL"> {
  constructor(
    readonly numerator: bigint,
    readonly denominator: bigint,
    readonly exponent: bigint,
    readonly decimal: boolean = false,
  ) {
    super("NUMERICAL");
  }

  toString(): string {
    const s = formatRational(this);
    return this.numerator < 0n || !isDecimal(this) ? `(${s})` : s;
  }
}

export class Add extends BaseNode<"ADD"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("ADD");
  }

  toString(): string {
    return `(${this.left.toString()} + ${this.right.toString()})`;
  }
}

export class Subtract extends BaseNode<"SUBTRACT"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("SUBTRACT");
  }

  toString(): string {
    return `(${this.left.toString()} - ${this.right.toString()})`;
  }
}

export class Multiply extends BaseNode<"MULTIPLY"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("MULTIPLY");
  }

  toString(): string {
    return `(${this.left.toString()} * ${this.right.toString()})`;
  }
}

export class Divide extends BaseNode<"DIVIDE"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("DIVIDE");
  }

  toString(): string {
    return `(${this.left.toString()} / ${this.right.toString()})`;
  }
}

export class Modulo extends BaseNode<"MOD"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("MOD");
  }

  toString(): string {
    return `(${this.left.toString()} % ${this.right.toString()})`;
  }
}

export class Power extends BaseNode<"POWER"> {
  constructor(
    readonly left: TreeNode,
    readonly right: TreeNode,
  ) {
    super("POWER");
  }

  toString(): string {
    return `(${this.left.toString()} ^ ${this.right.toString()})`;
  }
}

export class SymbolNode<N extends string = string> extends BaseNode<"SYMBOL"> {
  constructor(readonly name: N) {
    super("SYMBOL");
  }

  toString(): string {
    return this.name;
  }
}

export class FunctionCall extends BaseNode<"FUNCTION"> {
  constructor(
    readonly name: string,
    readonly args: readonly [TreeNode, ...TreeNode[]],
  ) {
    super("FUNCTION");
  }

  get arg(): TreeNode {
    return this.args[0];
  }

  toString(): string {
    return `${this.name}(${this.args.map((n) => n.toString()).join(", ")})`;
  }
}

export type BinaryNode = Add | Subtract | Multiply | Divide | Modulo | Power;

export type SymbolicNode = SymbolNode | FunctionCall | BinaryNode;

export type DefinedNode = NumericalNode | SymbolicNode;

export type TreeNode = DefinedNode | Undefined;
