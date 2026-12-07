import {
  isAddOrSubtract,
  isE,
  isEvenInteger,
  isEvenRoot,
  isFunction,
  isI,
  isNegativeNumber,
  isNegativeOne,
  isNumerical,
  isOne,
  isZero,
  tryGetIntegerValue,
} from "#lib/assertions";
import { E, I, MINUS_ONE, ONE, ZERO } from "#lib/constants";
import {
  negate,
  normalizeDecimal,
  normalizeFraction,
  tryToFraction,
} from "#lib/convert";
import { isEqual } from "#lib/equality";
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
  buildComplex,
  conjugateComplex,
  evaluateConj,
  evaluateIm,
  evaluateRe,
  isComplexSum,
  multiplyComplex,
  toComplexParts,
} from "./complex";
import { EvalContext } from "./context";
import type { DomainOptions } from "./domain";
import { Domain } from "./domain";
import { factorial } from "./factorial";
import { combineFactors, tryDistributePower, unpackBase } from "./factors";
import { combineLogTerms, evaluateLog, extractLogFactor } from "./logarithms";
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
          return evaluateFloorCeil(this.ctx, args[0], name);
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
    const original = new Multiply(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }

    if (isZero(left) || isZero(right)) return ZERO;
    if (isOne(left)) return right;
    if (isOne(right)) return left;
    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericMultiply(left, right);
      if (evaluated) return evaluated;
    }
    return this.tryMultiplySymbolic(left, right) ?? original;
  }

  private divide(left: TreeNode, right: TreeNode): TreeNode {
    const original = new Divide(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }

    if (isZero(right)) return new Undefined(original);
    if (isOne(right)) return left;
    if (isZero(left)) return ZERO;
    if (isNumerical(left) && isNumerical(right)) {
      const evaluated = evaluateNumericDivide(left, right);
      if (evaluated) return evaluated;
    }
    return this.tryDivideSymbolic(left, right) ?? original;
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
      (isNegativeNumber(left) ||
        (left.type === "SYMBOL" && this.domain.of(left) === "negative"))
    ) {
      return new Undefined(original);
    }
    if (isNumerical(left) && isNumerical(right)) {
      if (this.domain.complex && isNegativeNumber(left)) {
        const exp = tryToFraction(right);
        if (exp && exp.denominator !== 1n) {
          const mag = this.power(negate(left), right);
          if (exp.denominator === 2n) {
            const c = (exp.numerator & 3n) === 3n ? this.ctx.negate(mag) : mag;
            return this.multiply(c, I);
          }
          if (isNegativeOne(left)) return original;
          return this.multiply(mag, new Power(MINUS_ONE, right));
        }
      }
      const evaluated = evaluateNumericPower(left, right);
      if (evaluated) return evaluated;
    }
    const [expNum, expDen] =
      right.type === "DIVIDE" ? [right.left, right.right] : [right];
    const hasBaseLog =
      expDen &&
      isFunction(expDen, "log") &&
      isEqual(left, expDen.arg) &&
      (this.domain.complex || this.domain.isPositive(left));

    if (isE(left) || hasBaseLog) {
      const { coeff, factors } = extractFactors(expNum);
      const extracted = extractLogFactor(this.domain, factors);
      if (extracted) {
        const rest = this.ctx.multiplyAll([coeff, ...extracted.rest]);
        return this.power(extracted.fn.arg, rest);
      }
    }
    const exp = tryGetIntegerValue(right);
    return this.tryExponentiateSymbolic(left, right, exp) ?? original;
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

    if (
      this.domain.complex &&
      allProductFactors.some((f) => isComplexSum(this.ctx, f))
    ) {
      const parts = allProductFactors.map((f) => toComplexParts(this.ctx, f));
      if (parts.every((p) => !!p)) {
        const product = parts.reduce((acc, p) =>
          multiplyComplex(this.ctx, acc, p),
        );
        return buildComplex(this.ctx, product.re, product.im);
      }
    }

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

    if (!isOne(coeff) && !isNegativeOne(coeff)) {
      const extracted = extractLogFactor(this.domain, allFactors);
      if (extracted && isNumerical(extracted.fn.arg)) {
        const arg = extracted.fn.arg;
        const base = tryToFraction(arg) ?? arg;
        const frac = tryToFraction(coeff);
        const sign = frac && frac.numerator < 0n ? -1n : 1n;
        const absNum = frac ? frac.numerator * sign : 0n;
        const split = frac && absNum !== 1n;
        const outer = split ? normalizeFraction(sign, frac.denominator) : ONE;
        const inner = split ? new Integer(absNum) : (frac ?? coeff);

        const powered = this.power(base, inner);
        if (isNumerical(powered)) {
          return this.ctx.multiplyAll([
            outer,
            ...extracted.rest,
            evaluateLog(this.ctx, powered),
          ]);
        }
      }
    }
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

    const num = extractFactors(left);
    const den = extractFactors(right);

    const iFactor = den.factors.find((f) => {
      const { base, exp } = getBaseAndExp(f);
      return isI(base) && tryGetIntegerValue(exp);
    });
    if (iFactor) {
      const { base, exp } = getBaseAndExp(iFactor);
      const invI = this.power(base, negate(exp));
      const restDen = den.factors.filter((f) => f !== iFactor);
      const newDen = this.ctx.multiplyAll([den.coeff, ...restDen]);
      return this.divide(this.multiply(left, invI), newDen);
    }

    const complexDenFactor = this.domain.complex
      ? den.factors.find((f) => isComplexSum(this.ctx, f))
      : undefined;
    if (complexDenFactor) {
      const parts = toComplexParts(this.ctx, complexDenFactor)!;
      const conj = conjugateComplex(this.ctx, parts);
      const norm = this.ctx.addSquares(parts.re, parts.im);
      const restDen = den.factors.filter((f) => f !== complexDenFactor);
      const newDen = this.ctx.multiplyAll([den.coeff, norm, ...restDen]);
      return this.divide(this.multiply(left, conj), newDen);
    }

    for (const factor of den.factors) {
      const rationalized = rationalizeRadicalDenominator(this.ctx, factor);
      if (rationalized) {
        const { conj, norm } = rationalized;
        const restDen = den.factors.filter((f) => f !== factor);
        const newDen = this.ctx.multiplyAll([den.coeff, norm, ...restDen]);
        return this.divide(this.multiply(left, conj), newDen);
      }
    }

    if (isAddOrSubtract(left) && (hasRadical(left) || hasRadical(right))) {
      const terms = extractTerms(left).map((term) => {
        const termNode = this.multiply(term.coeff, term.body);
        return this.divide(termNode, right);
      });
      return this.ctx.buildSum(addTerms(terms.flatMap((t) => extractTerms(t))));
    }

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
    exp: bigint | null,
  ): TreeNode | null {
    if (exp && isI(left)) {
      switch (exp & 3n) {
        case 0n:
          return ONE;
        case 1n:
          return left;
        case 2n:
          return MINUS_ONE;
        default:
          return negate(left);
      }
    }

    const distributed = tryDistributePower(this.ctx, left, right, exp);
    if (distributed) return distributed;

    if (
      isAddOrSubtract(left) &&
      isEvenInteger(right) &&
      this.domain.isNegative(left)
    ) {
      return this.power(this.ctx.negate(left), right);
    }

    if (isAddOrSubtract(left)) {
      const frac = tryToFraction(right);
      if (frac?.denominator === 2n) {
        const denested = tryDenestQuadraticSurd(this.ctx, left);
        if (denested) return this.power(denested, new Integer(frac.numerator));
      }
    }

    return null;
  }
}
