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
import { E, HALF, I, MINUS_ONE, ONE, TWO, ZERO } from "#lib/constants";
import {
  negate,
  normalizeDecimal,
  normalizeFraction,
  tryToFraction,
} from "#lib/convert";
import { isEqual, isNegateEqual } from "#lib/equality";
import type { DefinedNode, Modulo, TreeNode } from "#lib/nodes";
import {
  Add,
  Divide,
  FunctionCall,
  Integer,
  Multiply,
  Power,
  Subtract,
  Undefined,
} from "#lib/nodes";
import { lcm } from "#math/lcm";

import type { Term } from "./ast";
import {
  extractFactors,
  extractTerms,
  getBaseAndExp,
  hasRadical,
  rebuildBinary,
} from "./ast";
import type { DomainOptions } from "./domain";
import { Domain } from "./domain";
import { tryRationalLog } from "./log";
import {
  evaluateNumericBinary,
  evaluateNumericDivide,
  evaluateNumericFloorCeil,
  evaluateNumericMod,
  evaluateNumericMultiply,
  evaluateNumericPower,
  evaluatePowerMod,
} from "./numeric";
import { addTerms, factorial } from "./raw";
import { parseQuadraticSurd } from "./surds";

export { constants } from "./domain";
export type EvaluatorOptions = DomainOptions;

type ComplexPair = { re: TreeNode; im: TreeNode };

export class Evaluator {
  private readonly domain: Domain;

  constructor(options: Readonly<EvaluatorOptions> = {}) {
    this.domain = new Domain(options);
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
          return this.simplify(
            new Divide(this.log(args[0]), this.log(args[1]!)),
          );
        }
        if (args.length !== 1) return simplified;
        if (name === "ln" || name === "log") return this.log(args[0]);
        if (name === "abs") return this.abs(args[0]);
        if (name === "sqrt") return this.power(args[0], HALF);
        if (name === "exp") return this.power(E, args[0]);
        if (name === "floor" || name === "ceil") {
          return this.evaluateFloorCeil(args[0], name);
        }
        if (name === "factorial") return factorial(args[0]);
        return simplified;
      }

      case "MULTIPLY":
        return this.multiply(
          this.simplify(node.left),
          this.simplify(node.right),
        );

      case "POWER":
        return this.power(this.simplify(node.left), this.simplify(node.right));

      default:
        return this.simplifyBinary(node);
    }
  }

  private simplifyBinary(node: Add | Subtract | Divide | Modulo): TreeNode {
    const left = this.simplify(node.left);
    const right = this.simplify(node.right);
    const simplified = rebuildBinary(node.type, left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(simplified);
    }

    switch (node.type) {
      case "ADD":
      case "SUBTRACT": {
        if (isNumerical(left) && isNumerical(right)) {
          const evaluated = evaluateNumericBinary(left, right, node.type);
          if (evaluated) return evaluated;
        }
        return this.tryAddSubtractSymbolic(left, right, node.type);
      }

      case "DIVIDE": {
        if (isZero(right)) return new Undefined(simplified);
        if (isOne(right)) return left;
        if (isZero(left)) return ZERO;
        if (isNumerical(left) && isNumerical(right)) {
          const evaluated = evaluateNumericDivide(left, right);
          if (evaluated) return evaluated;
        }
        return this.tryDivideSymbolic(left, right) ?? simplified;
      }

      case "MOD": {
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

  private power(left: TreeNode, right: TreeNode): TreeNode {
    if (isOne(right)) return left;
    const original = new Power(left, right);

    if (left.type === "UNDEFINED" || right.type === "UNDEFINED") {
      return new Undefined(original);
    }
    const unpacked = this.unpackBase(left);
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
      (isNegativeNumber(left) || this.domain.of(left) === "negative")
    ) {
      return new Undefined(original);
    }
    if (isNumerical(left) && isNumerical(right)) {
      if (this.domain.complex && isNegativeNumber(left)) {
        const exp = tryToFraction(right);
        if (exp && exp.denominator !== 1n) {
          const mag = this.power(negate(left), right);
          if (exp.denominator === 2n) {
            const c =
              (exp.numerator & 3n) === 3n ? this.simplify(negate(mag)) : mag;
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
      const extracted = this.extractLogFactor(factors);
      if (extracted) {
        const rest = this.multiplyAll([coeff, ...extracted.rest]);
        return this.power(extracted.fn.arg, rest);
      }
    }
    const exp = tryGetIntegerValue(right);
    return this.tryExponentiateSymbolic(left, right, exp) ?? original;
  }

  private extractLogFactor(
    factors: readonly TreeNode[],
  ): { fn: FunctionCall; rest: TreeNode[] } | null {
    const fn = factors.find(
      (f): f is FunctionCall =>
        isFunction(f, "log") &&
        (this.domain.complex || this.domain.isPositive(f.arg)),
    );
    if (!fn) return null;
    return { fn, rest: factors.filter((f) => f !== fn) };
  }

  private abs(node: TreeNode): TreeNode {
    if (isNumerical(node)) return isNegativeNumber(node) ? negate(node) : node;
    if (isI(node)) return ONE;
    if (this.domain.isPositive(node)) return node;
    if (this.domain.isNegative(node)) return this.simplify(negate(node));
    if (node.type === "POWER" && this.domain.isReal(node.right)) {
      return this.power(this.abs(node.left), node.right);
    }
    if (node.type === "MULTIPLY") {
      const { coeff, factors } = extractFactors(node);
      return this.multiplyAll([coeff, ...factors].map((f) => this.abs(f)));
    }
    if (node.type === "DIVIDE") {
      return this.simplify(
        new Divide(this.abs(node.left), this.abs(node.right)),
      );
    }
    if (this.domain.complex && isAddOrSubtract(node)) {
      const parts = this.toComplexParts(node);
      if (parts) return this.power(this.complexSquareSum(parts), HALF);
    }
    return new FunctionCall("abs", [node]);
  }

  private log(node: TreeNode): TreeNode {
    const original = new FunctionCall("log", [node]);
    if (isZero(node) || (this.domain.isNegative(node) && !this.domain.complex))
      return new Undefined(original);
    if (isOne(node)) return ZERO;
    if (isE(node)) return ONE;
    if (node.type === "FRACTION" && node.numerator === 1n) {
      return negate(this.log(new Integer(node.denominator)));
    }
    if (node.type === "POWER") {
      if (this.domain.isPositive(node.left) && this.domain.isReal(node.right))
        return this.multiply(node.right, this.log(node.left));
      if (this.domain.isReal(node.left) && isEvenInteger(node.right))
        return this.multiply(node.right, this.log(this.abs(node.left)));
    }
    if (node.type === "MULTIPLY") {
      const { coeff, factors } = extractFactors(node);
      const parts = [coeff, ...factors];
      if (parts.length > 1 && parts.every((p) => this.domain.isPositive(p))) {
        const terms = addTerms(parts.flatMap((p) => extractTerms(this.log(p))));
        if (
          terms.length < parts.length ||
          terms.some((t) => !isFunction(t.body, "log"))
        ) {
          return this.buildSum(terms);
        }
      }
    }
    return original;
  }

  private evaluateFloorCeil(node: TreeNode, op: "floor" | "ceil"): TreeNode {
    if (this.domain.isInteger(node)) return node;
    if (isNumerical(node)) return evaluateNumericFloorCeil(node, op);
    if (node.type === "MULTIPLY" && isNegativeNumber(node.left)) {
      return negate(
        new FunctionCall(op === "floor" ? "ceil" : "floor", [
          this.multiply(negate(node.left), node.right),
        ]),
      );
    }
    if (isAddOrSubtract(node)) {
      const terms = extractTerms(node);
      const nonIntTerms: Term[] = [];
      const intTerms: Term[] = [];

      for (const term of terms) {
        if (
          this.domain.isInteger(term.coeff) &&
          this.domain.isInteger(term.body)
        ) {
          intTerms.push(term);
        } else {
          nonIntTerms.push(term);
        }
      }

      if (intTerms.length > 0) {
        if (nonIntTerms.length === 0) return node;
        return this.simplify(
          this.appendTerms(
            new FunctionCall(op, [this.buildSum(nonIntTerms)]),
            intTerms,
          ),
        );
      }
    }
    return new FunctionCall(op, [node]);
  }

  private buildSum(terms: readonly Term[]): TreeNode {
    const [first, ...rest] = terms;
    if (!first) return ZERO;
    return this.appendTerms(this.multiply(first.coeff, first.body), rest);
  }

  private appendTerms(initial: TreeNode, terms: readonly Term[]): TreeNode {
    let acc = initial;
    for (const term of terms) {
      if (isNegativeNumber(term.coeff)) {
        acc = new Subtract(acc, this.multiply(negate(term.coeff), term.body));
      } else {
        acc = new Add(acc, this.multiply(term.coeff, term.body));
      }
    }
    return acc;
  }

  private tryAddSubtractSymbolic(
    left: TreeNode,
    right: TreeNode,
    op: "ADD" | "SUBTRACT",
  ): TreeNode {
    const terms = addTerms([
      ...extractTerms(left),
      ...extractTerms(right, op === "SUBTRACT"),
    ]);

    return this.combineLogTerms(terms);
  }

  private combineLogTerms(terms: Term[]): TreeNode {
    const posArgs: TreeNode[] = [];
    const negArgs: TreeNode[] = [];
    const otherTerms: Term[] = [];

    for (const term of terms) {
      if (
        isFunction(term.body, "log") &&
        this.domain.isPositive(term.body.arg)
      ) {
        if (isOne(term.coeff)) {
          posArgs.push(term.body.arg);
          continue;
        }
        if (isNegativeOne(term.coeff)) {
          negArgs.push(term.body.arg);
          continue;
        }
      }
      otherTerms.push(term);
    }

    if (posArgs.length + negArgs.length < 2) {
      return this.buildSum(terms);
    }

    if (posArgs.length === 0) {
      const combined = this.log(this.multiplyAll(negArgs));
      if (combined.type === "UNDEFINED") return combined;
      return this.buildSum(
        addTerms([...otherTerms, ...extractTerms(combined, true)]),
      );
    }

    const num = this.multiplyAll(posArgs);
    const arg =
      negArgs.length > 0
        ? this.simplify(new Divide(num, this.multiplyAll(negArgs)))
        : num;

    const combined = this.log(arg);
    if (combined.type === "UNDEFINED") return combined;

    return this.buildSum(addTerms([...otherTerms, ...extractTerms(combined)]));
  }

  private multiplyAll(nodes: readonly TreeNode[]): TreeNode {
    return nodes.reduce((acc, f) => this.multiply(acc, f), ONE);
  }

  private unpackBase(node: TreeNode) {
    const { base, exp } = getBaseAndExp(node);
    const abs = isFunction(base, "abs") && this.domain.isReal(base.arg);
    return { base: abs ? base.arg : base, exp, abs };
  }

  private packBase(base: TreeNode, exp: TreeNode, abs: boolean): TreeNode {
    if (isZero(exp)) return ONE;
    const target =
      abs &&
      !this.domain.isPositive(base) &&
      !(this.domain.isReal(base) && isEvenInteger(exp))
        ? new FunctionCall("abs", [base])
        : base;
    return this.power(target, exp);
  }

  private combineFactors(
    leftFactors: readonly TreeNode[],
    rightFactors: readonly TreeNode[],
    isDivide = false,
  ): { factors: TreeNode[]; remainingDen: TreeNode[]; changed: boolean } {
    const used = Array.from<boolean>({ length: rightFactors.length }).fill(
      false,
    );
    const factors: TreeNode[] = [];
    let changed = false;

    for (const leftFactor of leftFactors) {
      let matched = false;
      for (const [j, rightFactor] of rightFactors.entries()) {
        if (used[j]) continue;
        const merged = this.tryMergeFactorPair(
          leftFactor,
          rightFactor,
          isDivide,
        );
        if (!merged) continue;
        used[j] = true;
        factors.push(...merged);
        changed = matched = true;
        break;
      }
      if (!matched) factors.push(leftFactor);
    }

    const remainingDen: TreeNode[] = [];
    for (const [j, rightFactor] of rightFactors.entries()) {
      if (!used[j]) (isDivide ? remainingDen : factors).push(rightFactor);
    }
    return { factors, remainingDen, changed };
  }

  private tryMergeFactorPair(
    leftFactor: TreeNode,
    rightFactor: TreeNode,
    isDivide: boolean,
  ): TreeNode[] | null {
    const a = this.unpackBase(leftFactor);
    const b = this.unpackBase(rightFactor);

    const sameBase = isEqual(a.base, b.base);
    const negBase = !sameBase && isNegateEqual(a.base, b.base);

    if (sameBase || negBase) {
      if (!isDivide && this.isComplexSum(a.base)) return null;

      const bExp = isDivide ? negate(b.exp) : b.exp;

      if (a.abs === b.abs) {
        let negateResult = false;
        if (negBase && !a.abs) {
          const bIntExp = tryGetIntegerValue(b.exp);
          if (bIntExp === null) return null;
          negateResult = (bIntExp & 1n) !== 0n;
        }
        if (
          !a.abs &&
          (isZero(a.base) ||
            (!this.domain.complex &&
              !this.domain.isPositive(a.base) &&
              (!isNumerical(a.exp) || !isNumerical(b.exp))))
        ) {
          return null;
        }
        const totalExp = this.simplify(new Add(a.exp, bExp));
        if (isZero(totalExp)) return negateResult ? [MINUS_ONE] : [];
        if (
          !a.abs &&
          this.domain.losesEvenRoot(a.base, totalExp, a.exp, b.exp)
        ) {
          const f1 = tryToFraction(a.exp);
          const f2 = tryToFraction(b.exp);
          const fTotal = tryToFraction(totalExp);
          if (!f1 || !f2 || !fTotal) return null;
          const rootDenom = lcm(f1.denominator, f2.denominator);
          const outerExp = (fTotal.numerator * rootDenom) / fTotal.denominator;
          const rootNode = this.power(a.base, normalizeFraction(1n, rootDenom));
          const res = new Power(rootNode, new Integer(outerExp));
          return negateResult ? [MINUS_ONE, res] : [res];
        }
        const packed = this.packBase(a.base, totalExp, a.abs);
        if (
          !isDivide &&
          !negateResult &&
          packed.type === "MULTIPLY" &&
          isEqual(packed.left, leftFactor) &&
          isEqual(packed.right, rightFactor)
        ) {
          return null;
        }
        return negateResult ? [MINUS_ONE, packed] : [packed];
      }

      const [uExp, absExp] = a.abs ? [bExp, a.exp] : [a.exp, bExp];
      const n = tryGetIntegerValue(uExp);
      const rem = n !== null ? n % 2n : 0n;
      const even = n !== null ? n - rem : 0n;
      if (even === 0n || (negBase && rem !== 0n)) return null;

      const totalAbs = this.simplify(new Add(new Integer(even), absExp));
      const merged: TreeNode[] = [];
      if (rem !== 0n) {
        merged.push(this.packBase(a.base, new Integer(rem), false));
      }
      if (!isZero(totalAbs)) {
        merged.push(this.packBase(a.base, totalAbs, true));
      }
      return merged;
    }

    if (
      isDivide &&
      isEqual(a.exp, b.exp) &&
      isFunction(a.base, "factorial") &&
      isFunction(b.base, "factorial")
    ) {
      const n = tryGetIntegerValue(a.base.arg);
      const m = tryGetIntegerValue(b.base.arg);
      if (n !== null && m !== null && n >= 0n && m >= 0n) {
        const diff = n > m ? n - m : m - n;
        if (diff <= 4000) {
          const [low, high] = n > m ? [m, n] : [n, m];
          let prod = 1n;
          for (let i = low + 1n; i <= high; i++) {
            prod *= i;
          }
          const exp = n > m ? a.exp : negate(a.exp);
          return [this.power(new Integer(prod), exp)];
        }
      }
    }

    if (
      isDivide &&
      isEqual(a.exp, b.exp) &&
      isFunction(a.base, "log") &&
      isFunction(b.base, "log")
    ) {
      const exact = tryRationalLog(a.base.arg, b.base.arg);
      if (exact) return [this.power(exact, a.exp)];
    }

    if (
      isNumerical(a.base) &&
      isNumerical(b.base) &&
      (!this.domain.isInteger(a.exp) || isOne(a.exp)) &&
      isEqual(a.exp, b.exp) &&
      !(isDivide && isZero(b.base)) &&
      (isOne(a.exp) || (!isNegativeNumber(a.base) && !isNegativeNumber(b.base)))
    ) {
      const combinedBase = isDivide
        ? evaluateNumericDivide(a.base, b.base)
        : evaluateNumericMultiply(a.base, b.base);
      if (!combinedBase) return null;
      return [this.power(combinedBase, a.exp)];
    }

    return null;
  }

  private tryMultiplySymbolic(
    left: DefinedNode,
    right: DefinedNode,
  ): TreeNode | null {
    if (left.type === "DIVIDE" || right.type === "DIVIDE") {
      const [n1, d1] =
        left.type === "DIVIDE" ? [left.left, left.right] : [left];
      const [n2, d2] =
        right.type === "DIVIDE" ? [right.left, right.right] : [right];
      const den = d1 && d2 ? new Multiply(d1, d2) : (d1 ?? d2)!;
      return this.simplify(new Divide(new Multiply(n1, n2), den));
    }

    const t1 = extractFactors(left);
    const t2 = extractFactors(right);

    const { factors, changed } = this.combineFactors(
      isOne(t1.coeff) ? t1.factors : [t1.coeff, ...t1.factors],
      isOne(t2.coeff) ? t2.factors : [t2.coeff, ...t2.factors],
    );
    if (changed) return this.multiplyAll(factors);

    if (this.domain.complex) {
      const allFactors = [t1.coeff, ...t1.factors, t2.coeff, ...t2.factors];
      if (allFactors.some((f) => this.isComplexSum(f))) {
        const parts = allFactors.map((f) => this.toComplexParts(f));
        if (parts.every((p) => !!p)) {
          const product = parts.reduce((acc, p) =>
            this.multiplyComplex(acc, p),
          );
          return this.buildComplex(product.re, product.im);
        }
      }
    }

    const allProductFactors = [
      t1.coeff,
      ...t1.factors,
      t2.coeff,
      ...t2.factors,
    ];
    if (
      allProductFactors.some(isAddOrSubtract) &&
      allProductFactors.some(hasRadical)
    ) {
      return this.expandRadicalProduct(allProductFactors);
    }

    const coeff = evaluateNumericMultiply(t1.coeff, t2.coeff);
    if (!coeff) return null;

    const allFactors = [...t1.factors, ...t2.factors];

    if (!isOne(coeff) && !isNegativeOne(coeff)) {
      const extracted = this.extractLogFactor(allFactors);
      if (extracted) {
        const arg = extracted.fn.arg;
        const base = tryToFraction(arg) ?? arg;
        const frac = tryToFraction(coeff);
        const split = frac && frac.numerator !== 1n && frac.numerator !== -1n;
        const outer = split ? normalizeFraction(1n, frac.denominator) : ONE;
        const inner = split
          ? new Integer(frac.numerator)
          : (tryToFraction(coeff) ?? coeff);

        const powered = this.power(base, inner);
        if (
          powered.type !== "POWER" &&
          (powered.type !== "MULTIPLY" || !isNegativeNumber(inner))
        ) {
          return this.multiplyAll([
            outer,
            ...extracted.rest,
            this.log(powered),
          ]);
        }
      }
    }
    if (t1.factors.length > 0 && isOne(t2.coeff)) return null;

    if (allFactors.length === 1) {
      const body = allFactors[0]!;
      if (isNegativeOne(coeff) && isAddOrSubtract(body)) {
        return this.buildSum(extractTerms(body, true));
      }
      return new Multiply(coeff, body);
    }

    return this.multiplyAll([coeff, ...allFactors]);
  }

  private toComplexParts(node: TreeNode): ComplexPair | null {
    if (isI(node)) return { re: ZERO, im: ONE };
    if (this.domain.isReal(node)) return { re: node, im: ZERO };

    if (!isAddOrSubtract(node)) return null;
    const real: Term[] = [];
    const imag: Term[] = [];

    for (const term of extractTerms(node)) {
      const { factors } = extractFactors(term.body);
      const iFactors = factors.filter(isI);
      if (iFactors.length === 1) {
        const nonIFactors = factors.filter((f) => !isI(f));
        imag.push({ coeff: term.coeff, body: this.multiplyAll(nonIFactors) });
      } else if (iFactors.length === 0) {
        real.push(term);
      }
    }

    if (imag.length === 0) return null;
    const re = this.buildSum(real);
    const im = this.buildSum(imag);
    return this.domain.isReal(re) && this.domain.isReal(im) ? { re, im } : null;
  }

  private isComplexSum(node: TreeNode): node is Add | Subtract {
    return isAddOrSubtract(node) && this.toComplexParts(node) !== null;
  }

  private buildComplex(re: TreeNode, im: TreeNode): TreeNode {
    if (isZero(im)) return re;
    const imag = this.multiply(im, I);
    if (isZero(re)) return imag;
    return this.tryAddSubtractSymbolic(re, imag, "ADD");
  }

  private multiplyComplex(a: ComplexPair, b: ComplexPair): ComplexPair {
    const ac = this.multiply(a.re, b.re);
    const bd = this.multiply(a.im, b.im);
    const ad = this.multiply(a.re, b.im);
    const bc = this.multiply(a.im, b.re);

    return {
      re: this.simplify(new Subtract(ac, bd)),
      im: this.simplify(new Add(ad, bc)),
    };
  }

  private complexSquareSum({ re, im }: ComplexPair) {
    return this.simplify(new Add(new Power(re, TWO), new Power(im, TWO)));
  }

  private expandRadicalProduct(factors: readonly TreeNode[]): TreeNode {
    let terms: Term[] = [{ coeff: ONE, body: ONE }];

    for (const factor of factors) {
      const factorTerms = isAddOrSubtract(factor)
        ? extractTerms(factor)
        : [{ coeff: ONE, body: factor }];
      const nextTerms: Term[] = [];

      for (const a of terms) {
        const aNode = this.multiply(a.coeff, a.body);
        for (const b of factorTerms) {
          const product = this.multiply(aNode, this.multiply(b.coeff, b.body));
          nextTerms.push(...extractTerms(product));
        }
      }

      terms = addTerms(nextTerms);
    }

    return this.buildSum(terms);
  }

  private rationalizeRadicalDenominator(
    factor: TreeNode,
  ): { conj: TreeNode; norm: TreeNode } | null {
    if (!isAddOrSubtract(factor) || !hasRadical(factor)) return null;
    const terms = extractTerms(factor);
    if (terms.length !== 2) return null;

    const u = this.multiply(terms[0]!.coeff, terms[0]!.body);
    const v = this.multiply(terms[1]!.coeff, terms[1]!.body);
    const norm = this.simplify(
      new Subtract(new Power(u, TWO), new Power(v, TWO)),
    );
    if (isZero(norm) || hasRadical(norm)) return null;

    const conj = this.simplify(new Subtract(u, v));
    return { conj, norm };
  }

  private tryDenestQuadraticSurd(node: Add | Subtract): TreeNode | null {
    const parsed = parseQuadraticSurd(node);
    if (!parsed) return null;
    const { a, b, c } = parsed;

    const aSq = evaluateNumericPower(a, TWO);
    const bSq = evaluateNumericPower(b, TWO);
    if (!aSq || !bSq || !isNumerical(aSq) || !isNumerical(bSq)) return null;

    const bSqC = evaluateNumericMultiply(bSq, c);
    if (!bSqC) return null;

    const disc = evaluateNumericBinary(aSq, bSqC, "SUBTRACT");
    if (!disc || isNegativeNumber(disc)) return null;

    if (isNegativeNumber(a)) {
      if (!this.domain.complex) return new Undefined(new Power(node, HALF));
      const sum = this.buildSum(extractTerms(node, true));
      if (!isAddOrSubtract(sum)) return null;
      const inner = this.tryDenestQuadraticSurd(sum);
      return inner ? this.multiply(inner, I) : null;
    }

    const d = evaluateNumericPower(disc, HALF);
    if (!d || !isNumerical(d)) return null;

    const sum = evaluateNumericBinary(a, d, "ADD");
    const diff = evaluateNumericBinary(a, d, "SUBTRACT");
    if (!sum || !diff) return null;

    const x = evaluateNumericDivide(sum, TWO);
    const y = evaluateNumericDivide(diff, TWO);
    if (!x || !y) return null;

    const sqrtX = this.power(x, HALF);
    const sqrtY = this.power(y, HALF);

    return isNegativeNumber(b)
      ? this.simplify(new Subtract(sqrtX, sqrtY))
      : this.simplify(new Add(sqrtX, sqrtY));
  }

  private tryDivideSymbolic(
    left: DefinedNode,
    right: DefinedNode,
  ): TreeNode | null {
    if (left.type === "DIVIDE") {
      return this.simplify(
        new Divide(left.left, new Multiply(left.right, right)),
      );
    }
    if (right.type === "DIVIDE") {
      return this.simplify(
        new Divide(new Multiply(left, right.right), right.left),
      );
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
      const newDen = this.multiply(den.coeff, this.multiplyAll(restDen));
      return this.simplify(new Divide(this.multiply(left, invI), newDen));
    }

    const complexDenFactor = this.domain.complex
      ? den.factors.find((f) => this.isComplexSum(f))
      : undefined;
    if (complexDenFactor) {
      const parts = this.toComplexParts(complexDenFactor)!;
      const conj = this.buildComplex(parts.re, negate(parts.im));
      const normSq = this.complexSquareSum(parts);
      const restDen = den.factors.filter((f) => f !== complexDenFactor);
      const newDen = this.multiplyAll([den.coeff, normSq, ...restDen]);
      return this.simplify(new Divide(this.multiply(left, conj), newDen));
    }

    for (const factor of den.factors) {
      const rationalized = this.rationalizeRadicalDenominator(factor);
      if (rationalized) {
        const { conj, norm } = rationalized;
        const restDen = den.factors.filter((f) => f !== factor);
        const newDen = this.multiplyAll([den.coeff, norm, ...restDen]);
        return this.simplify(new Divide(this.multiply(left, conj), newDen));
      }
    }

    if (isAddOrSubtract(left) && (hasRadical(left) || hasRadical(right))) {
      const terms = extractTerms(left).map((term) => {
        const termNode = this.multiply(term.coeff, term.body);
        return this.simplify(new Divide(termNode, right));
      });
      return this.buildSum(addTerms(terms.flatMap((t) => extractTerms(t))));
    }

    if (num.factors.length === 0) {
      const factor = den.factors.length === 1 ? den.factors[0] : undefined;
      if (!factor) return null;

      const coeff = evaluateNumericDivide(num.coeff, den.coeff);
      if (!coeff) return null;

      const { base, exp } = getBaseAndExp(factor);
      return this.multiply(coeff, this.power(base, this.simplify(negate(exp))));
    }

    const { factors, remainingDen, changed } = this.combineFactors(
      num.factors,
      den.factors,
      true,
    );
    if (!changed && isOne(den.coeff)) return null;

    const combined = evaluateNumericDivide(num.coeff, den.coeff);
    if (!combined) return null;
    if (isZero(combined)) return ZERO;

    const numNode = this.multiply(combined, this.multiplyAll(factors));
    return this.simplify(new Divide(numNode, this.multiplyAll(remainingDen)));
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

    if (left.type === "POWER") {
      const innerBase = left.left;
      const innerExp = left.right;
      const newExp = this.multiply(innerExp, right);

      if (
        this.domain.isReal(innerBase) &&
        isEvenInteger(innerExp) &&
        isEvenRoot(right)
      ) {
        const base = this.domain.isPositive(innerBase)
          ? innerBase
          : this.abs(innerBase);
        return this.power(base, newExp);
      }

      if (
        (this.domain.complex && !this.domain.isPositive(innerBase) && !exp) ||
        this.domain.losesEvenRoot(innerBase, newExp, innerExp)
      ) {
        return null;
      }

      return this.power(innerBase, newExp);
    }

    if (left.type === "MULTIPLY" && isNumerical(right)) {
      const { coeff, factors } = extractFactors(left);
      const isUnrestricted =
        exp !== null || (!this.domain.complex && !isEvenRoot(right));

      const allFactors = isOne(coeff) ? factors : [coeff, ...factors];
      const splittable: TreeNode[] = [];
      const remaining: TreeNode[] = [];

      for (const factor of allFactors) {
        const canSplit = isUnrestricted || this.domain.isPositive(factor);
        if (canSplit) {
          splittable.push(factor);
        } else {
          remaining.push(factor);
        }
      }

      // At most one non-positive factor can still be split safely (e.g. (4x)^(1/2) -> 2x^(1/2))
      if (remaining.length === 1) {
        splittable.push(remaining.pop()!);
      }

      if (splittable.length > 0) {
        const positiveCount = splittable.filter((f) =>
          this.domain.isPositive(f),
        ).length;
        let simplifiedAny =
          exp !== null ||
          (splittable.length > 1 && positiveCount >= splittable.length - 1);
        const powered = splittable.map((f) => {
          const raw = new Power(f, right);
          const res = this.power(f, right);
          if (!isEqual(res, raw)) simplifiedAny = true;
          return res;
        });

        if (simplifiedAny) {
          if (remaining.length > 0) {
            powered.push(this.power(this.multiplyAll(remaining), right));
          }
          return this.multiplyAll(powered);
        }
      }
    }

    if (isAddOrSubtract(left)) {
      const frac = tryToFraction(right);
      if (frac?.denominator === 2n) {
        const denested = this.tryDenestQuadraticSurd(left);
        if (denested) return this.power(denested, new Integer(frac.numerator));
      }
    }

    return null;
  }
}
