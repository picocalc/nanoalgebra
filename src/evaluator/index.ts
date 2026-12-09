import {
  isAddOrSubtract,
  isEvenRoot,
  isFunction,
  isI,
  isNegativeOne,
  isNumerical,
  isOne,
  isZero,
} from "#lib/assertions";
import { E, ONE, ZERO } from "#lib/constants";
import { normalizeDecimal, tryToFraction } from "#lib/convert";
import type { DefinedNode, TreeNode } from "#lib/nodes";
import {
  Add,
  Divide,
  FunctionCall,
  Integer,
  Modulo,
  Multiply,
  Power,
  Subtract,
  Undefined,
} from "#lib/nodes";

import { addTerms, extractFactors, extractTerms, getBaseAndExp } from "./ast";
import {
  evaluateConj,
  evaluateIm,
  evaluateRe,
  rationalizeComplexDenominator,
  toComplexParts,
  tryComplexPower,
  tryExpandComplexProduct,
} from "./complex";
import { EvalContext } from "./context";
import type { DomainOptions } from "./domain";
import { Domain } from "./domain";
import { factorial } from "./factorial";
import { combineFactors, tryDistributePower, unpackBase } from "./factors";
import {
  combineLogTerms,
  evaluateLog,
  tryAbsorbLogCoeff,
  trySimplifyLogPower,
} from "./logarithms";
import {
  evaluateNumericBinary,
  evaluateNumericDivide,
  evaluateNumericMod,
  evaluateNumericMultiply,
  evaluateNumericPower,
  evaluatePowerMod,
} from "./numeric";
import {
  expandRadicalProduct,
  hasRadical,
  rationalizeRadicalDenominator,
  tryDenestQuadraticSurd,
} from "./radicals";
import { evaluateFloorCeil } from "./rounding";
import { evaluateTrig } from "./trig";

export { constants } from "./domain";
export type EvaluatorOptions = DomainOptions;

export class Evaluator {
  private readonly domain: Domain;
  private readonly ctx: EvalContext;

  constructor(options: Readonly<EvaluatorOptions> = {}) {
    this.domain = new Domain(options);
    this.ctx = new EvalContext({
      domain: this.domain,
      add: (l, r) => this.add(l, r),
      subtract: (l, r) => this.add(l, r, true),
      multiply: (l, r) => this.multiply(l, r),
      divide: (l, r) => this.divide(l, r),
      power: (l, r) => this.power(l, r),
      abs: (node) => this.abs(node),
    });
  }

  public simplify(node: TreeNode): TreeNode {
    switch (node.type) {
      case "INTEGER":
      case "FRACTION":
      case "UNDEFINED":
        return node;

      case "DECIMAL":
        return normalizeDecimal(node.whole, node.exponent);

      case "SYMBOL": {
        if (this.domain.of(node) === "complex" && !this.domain.complex) {
          return new Undefined(node);
        }
        return node;
      }

      case "FUNCTION": {
        const {
          name,
          args: [first, ...rest],
        } = node;
        const args = [
          this.simplify(first),
          ...rest.map((n) => this.simplify(n)),
        ] as const;
        const simplified = new FunctionCall(name, args);
        if (args.some((arg) => arg.type === "UNDEFINED")) {
          return new Undefined(simplified);
        }
        if (name === "log" && args.length === 2) {
          return this.divide(
            evaluateLog(this.ctx, args[0]),
            evaluateLog(this.ctx, args[1]!),
          );
        }
        if (args.length !== 1) return simplified;
        if (name === "ln" || name === "log")
          return evaluateLog(this.ctx, args[0]);
        if (name === "abs") return this.abs(args[0]);
        if (name === "re") return evaluateRe(this.ctx, args[0]);
        if (name === "im") return evaluateIm(this.ctx, args[0]);
        if (name === "conj") return evaluateConj(this.ctx, args[0]);
        if (name === "sqrt") return this.ctx.sqrt(args[0]);
        if (name === "exp") return this.power(E, args[0]);
        if (name === "floor" || name === "ceil") {
          return evaluateFloorCeil(this.ctx, name, args[0]);
        }
        if (name === "sin" || name === "cos" || name === "tan") {
          return evaluateTrig(this.ctx, name, args[0]);
        }
        if (name === "factorial") return factorial(args[0]);
        return simplified;
      }

      case "ADD":
      case "SUBTRACT":
        return this.add(
          this.simplify(node.left),
          this.simplify(node.right),
          node.type === "SUBTRACT",
        );

      case "MULTIPLY":
        return this.multiply(
          this.simplify(node.left),
          this.simplify(node.right),
        );

      case "DIVIDE":
        return this.divide(this.simplify(node.left), this.simplify(node.right));

      case "POWER":
        return this.power(this.simplify(node.left), this.simplify(node.right));

      case "MOD": {
        const left = this.simplify(node.left);
        const right = this.simplify(node.right);
        const simplified = new Modulo(left, right);

        if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
          return new Undefined(simplified);
        }

        if (isZero(right)) return new Undefined(simplified);
        if (isZero(left)) return ZERO;
        if (isNumerical(left) && isNumerical(right)) {
          const evaluated = evaluateNumericMod(left, right);
          if (evaluated) return evaluated;
        }
        if (left.type === "POWER" && isNumerical(right)) {
          const evaluated = evaluatePowerMod(left, right);
          if (evaluated) return evaluated;
        }
        const quotient = this.divide(left, right);
        if (isNumerical(quotient)) {
          const rem = evaluateNumericMod(quotient, ONE);
          if (rem) return this.multiply(rem, right);
        }
        return simplified;
      }
    }
  }

  private add(left: TreeNode, right: TreeNode, subtract = false): TreeNode {
    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(
        subtract ? new Subtract(left, right) : new Add(left, right),
      );
    }

    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericBinary(left, right, subtract);
      if (evaluated) return evaluated;
    }

    const terms = addTerms([
      ...extractTerms(left),
      ...extractTerms(right, subtract),
    ]);

    return combineLogTerms(this.ctx, terms);
  }

  private multiply(left: TreeNode, right: TreeNode): TreeNode {
    if (isOne(left)) return right;
    if (isOne(right)) return left;
    const original = new Multiply(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }

    if (isZero(left) || isZero(right)) return ZERO;
    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericMultiply(left, right);
      if (evaluated) return evaluated;
    }
    return this.tryMultiplySymbolic(left, right) ?? original;
  }

  private divide(left: TreeNode, right: TreeNode): TreeNode {
    if (isOne(right)) return left;
    const original = new Divide(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }

    if (isZero(right)) return new Undefined(original);
    if (isZero(left)) return ZERO;
    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericDivide(left, right);
      if (evaluated) return evaluated;
    }
    return this.tryDivideSymbolic(left, right) ?? original;
    // TODO(Roman): use this
    // return this.multiply(left, this.power(right, MINUS_ONE));
  }

  private power(left: TreeNode, right: TreeNode): TreeNode {
    if (isOne(right)) return left;
    const original = new Power(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }
    const unpacked = unpackBase(this.ctx, left);
    if (
      unpacked.abs &&
      isOne(unpacked.exp) &&
      this.domain.isEvenInteger(right)
    ) {
      return this.power(unpacked.base, right);
    }
    if (isZero(right) || isOne(left)) return ONE;
    if (isZero(left)) {
      if (this.domain.isPositive(right)) return left;
      if (this.domain.isNegative(right)) return new Undefined(original);
      return original;
    }
    if (
      !this.domain.complex &&
      isEvenRoot(right) &&
      this.domain.isNegative(left)
    ) {
      return new Undefined(original);
    }
    const complex = tryComplexPower(this.ctx, left, right);
    if (complex) return complex;
    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericPower(left, right);
      if (evaluated) return evaluated;
    }
    return (
      trySimplifyLogPower(this.ctx, left, right) ??
      this.tryExponentiateSymbolic(left, right) ??
      original
    );
  }

  private abs(node: TreeNode): TreeNode {
    if (isZero(node)) return ZERO;
    if (isI(node)) return ONE;
    if (isFunction(node, "conj")) return this.abs(node.arg);
    if (this.domain.isPositive(node)) return node;
    if (this.domain.isNegative(node)) return this.ctx.negate(node);
    if (node.type === "POWER" && this.domain.isReal(node.right)) {
      return this.power(this.abs(node.left), node.right);
    }
    if (node.type === "MULTIPLY") {
      const { parts } = extractFactors(node);
      return this.ctx.multiplyAll(parts.map((f) => this.abs(f)));
    }
    if (node.type === "DIVIDE") {
      return this.divide(this.abs(node.left), this.abs(node.right));
    }
    if (this.domain.complex && isAddOrSubtract(node)) {
      const parts = toComplexParts(this.ctx, node);
      if (parts && !isZero(parts.im)) {
        return this.ctx.sqrt(this.ctx.addSquares(parts.re, parts.im));
      }
    }
    return new FunctionCall("abs", [node]);
  }

  private tryMultiplySymbolic(
    left: DefinedNode,
    right: DefinedNode,
  ): TreeNode | null {
    if (left.type === "DIVIDE") {
      return this.divide(this.multiply(left.left, right), left.right);
    }
    if (right.type === "DIVIDE") {
      return this.divide(this.multiply(left, right.left), right.right);
    }

    const t1 = extractFactors(left);
    const t2 = extractFactors(right);
    const allProductFactors = [...t1.parts, ...t2.parts];

    const complexProduct = tryExpandComplexProduct(this.ctx, allProductFactors);
    if (complexProduct) return complexProduct;

    if (
      allProductFactors.some(isAddOrSubtract) &&
      allProductFactors.some(hasRadical)
    ) {
      return expandRadicalProduct(this.ctx, allProductFactors);
    }

    const { factors, changed } = combineFactors(this.ctx, t1.parts, t2.parts);
    if (changed) return this.ctx.multiplyAll(factors);

    const coeff = evaluateNumericMultiply(t1.coeff, t2.coeff);
    if (!coeff) return null;

    const allFactors = [...t1.factors, ...t2.factors];

    const absorbedLog = tryAbsorbLogCoeff(this.ctx, coeff, allFactors);
    if (absorbedLog) return absorbedLog;

    if (t1.factors.length > 0 && isOne(t2.coeff)) return null;

    if (allFactors.length === 1) {
      const body = allFactors[0]!;
      if (isNegativeOne(coeff) && isAddOrSubtract(body)) {
        return this.ctx.buildSum(extractTerms(body, true));
      }
      return new Multiply(coeff, body);
    }

    return this.ctx.multiplyAll([coeff, ...allFactors]);
  }

  private tryDivideSymbolic(
    left: DefinedNode,
    right: DefinedNode,
  ): TreeNode | null {
    if (left.type === "DIVIDE") {
      return this.divide(left.left, this.multiply(left.right, right));
    }
    if (right.type === "DIVIDE") {
      return this.divide(this.multiply(left, right.right), right.left);
    }

    const den = extractFactors(right);

    for (const factor of den.factors) {
      const { base, exp } = getBaseAndExp(factor);
      const rationalized = this.domain.isNegative(exp)
        ? { conj: this.power(base, this.ctx.negate(exp)), norm: ONE }
        : (rationalizeComplexDenominator(this.ctx, factor) ??
          rationalizeRadicalDenominator(this.ctx, factor));
      if (!rationalized) continue;
      const { conj, norm } = rationalized;
      const restDen = den.factors.filter((f) => f !== factor);
      const newDen = this.ctx.multiplyAll([den.coeff, norm, ...restDen]);
      return this.divide(this.multiply(left, conj), newDen);
    }

    if (isAddOrSubtract(left) && (hasRadical(left) || hasRadical(right))) {
      const terms = extractTerms(left)
        .map((term) => this.divide(this.multiply(term.coeff, term.body), right))
        .flatMap((t) => extractTerms(t));
      return this.ctx.buildSum(addTerms(terms));
    }

    const num = extractFactors(left);

    if (num.factors.length === 0) {
      const factor = den.factors.length === 1 ? den.factors[0] : undefined;
      if (!factor) return null;

      const coeff = evaluateNumericDivide(num.coeff, den.coeff);
      if (!coeff) return null;

      const { base, exp } = getBaseAndExp(factor);
      return this.multiply(coeff, this.power(base, this.ctx.negate(exp)));
    }

    const { factors, remainingDen, changed } = combineFactors(
      this.ctx,
      num.factors,
      den.factors,
      true,
    );
    if (!changed && isOne(den.coeff)) return null;

    const combined = evaluateNumericDivide(num.coeff, den.coeff);
    if (!combined) return null;
    if (isZero(combined)) return ZERO;

    const numNode = this.multiply(combined, this.ctx.multiplyAll(factors));
    return this.divide(numNode, this.ctx.multiplyAll(remainingDen));
  }

  private tryExponentiateSymbolic(
    left: DefinedNode,
    right: DefinedNode,
  ): TreeNode | null {
    if (isAddOrSubtract(left)) {
      if (this.domain.isEvenInteger(right) && this.domain.isNegative(left)) {
        return this.power(this.ctx.negate(left), right);
      }

      const frac = tryToFraction(right);
      if (frac?.denominator === 2n) {
        const denested = tryDenestQuadraticSurd(this.ctx, left);
        if (denested) return this.power(denested, new Integer(frac.numerator));
      }
    }

    return tryDistributePower(this.ctx, left, right);
  }
}
