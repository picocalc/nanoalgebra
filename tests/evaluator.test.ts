import { describe, it, expect } from "bun:test";

import type { EvaluatorOptions } from "#evaluator";
import type { ParserOptions } from "#lib/parser";
import { printNode } from "#lib/printer";
import { simplify } from "#src";

function expectUndefined(
  expression: string,
  options?: ParserOptions & EvaluatorOptions,
) {
  const simplified = simplify(expression, options);
  expect(simplified.toString()).toBe("undefined");
  const printed = printNode(simplified, true);
  const doubleSimplified = simplify(printed, options);
  expect(doubleSimplified.toString()).toBe("undefined");
  expect(printNode(doubleSimplified, true)).toBe(printed);
  return expect(printed);
}

describe("simplify", () => {
  it("handles a number", () => {
    expect(printNode(simplify("1"))).toBe("1");
  });

  it("handles simple addition", () => {
    expect(printNode(simplify("1 + 1"))).toBe("2");
  });

  it("handles a simple positive number", () => {
    expect(printNode(simplify("+1"))).toBe("1");
    expect(printNode(simplify("+0"))).toBe("0");
  });

  it("handles simple negation", () => {
    expect(printNode(simplify("-1"))).toBe("-1");
    expect(printNode(simplify("-0"))).toBe("0");
  });

  it("handles double unary operator", () => {
    expect(printNode(simplify("--1"))).toBe("1");
    expect(printNode(simplify("-+1"))).toBe("-1");
    expect(printNode(simplify("+-1"))).toBe("-1");
    expect(printNode(simplify("++1"))).toBe("1");
  });

  it("handles simple subtraction", () => {
    expect(printNode(simplify("1 - 1"))).toBe("0");
  });

  it("handles addition and subtraction", () => {
    expect(printNode(simplify("2 + 2 - 1"))).toBe("3");
    expect(printNode(simplify("2 - 1 + 2"))).toBe("3");
    expect(printNode(simplify("5 - 1 - 2"))).toBe("2");
  });

  it("handles simple multiplication", () => {
    expect(printNode(simplify("3 * 4"))).toBe("12");
  });

  describe("operation precedence order", () => {
    it("handles operator precedence order", () => {
      expect(printNode(simplify("1 + 2 * 3"))).toBe("7");
      expect(printNode(simplify("2 * 3 + 1"))).toBe("7");
      expect(printNode(simplify("10 - 2 * 4"))).toBe("2");
      expect(printNode(simplify("10 * 2 - 4"))).toBe("16");
    });

    it("handles precedence order of implicit multiplication", () => {
      expect(printNode(simplify("2 + 2(1 + 1)"))).toBe("6");
      expect(printNode(simplify("8 - 2(1 + 2)"))).toBe("2");
      expect(printNode(simplify("2 * 2(1 + 2)"))).toBe("12");
      expect(printNode(simplify("6 / 2(1 + 2)"))).toBe("1");
      expect(printNode(simplify("1 + 5 % 3"))).toBe("3");
    });

    it("handles order of exponentiation", () => {
      expect(printNode(simplify("2^2^3"))).toBe("256");
      expect(printNode(simplify("2^3^2"))).toBe("512");
      expect(printNode(simplify("-2^2"))).toBe("-4");
      expect(printNode(simplify("-2^2^3"))).toBe("-256");
      expect(printNode(simplify("(2^3)^2"))).toBe("64");
      expect(printNode(simplify("2^(3^2)"))).toBe("512");
    });

    it("handles order of implicit multiplication with exponentiation", () => {
      expect(printNode(simplify("2 ^ 3(1+2)"))).toBe("512");
      expect(printNode(simplify("2 ^ 2(2)"))).toBe("16");
      expect(printNode(simplify("2(1+2)^3"))).toBe("54");
      expect(printNode(simplify("2(2)^2"))).toBe("8");
    });

    it("handles order of exponentiation with factorial", () => {
      expect(printNode(simplify("3!^3"))).toBe("216");
      expect(printNode(simplify("3^3!"))).toBe("729");
    });
  });

  it("handles unary operators with multiplication", () => {
    expect(printNode(simplify("-2 * 3"))).toBe("-6");
    expect(printNode(simplify("2 * -3"))).toBe("-6");
    expect(printNode(simplify("-2 * -3"))).toBe("6");
  });

  it("handles parentheses", () => {
    expect(printNode(simplify("(1 + 2) * 3"))).toBe("9");
    expect(printNode(simplify("2 * (3 + 4)"))).toBe("14");
  });

  it("handles nested parentheses", () => {
    expect(printNode(simplify("((1 + 1) * 2) + 1"))).toBe("5");
  });

  it("handles unary operators with parentheses", () => {
    expect(printNode(simplify("-(1 + 1)"))).toBe("-2");
  });

  it("handles implicit multiplication", () => {
    expect(printNode(simplify("2(2)"))).toBe("4");
    expect(printNode(simplify("(2)2"))).toBe("4");
    expect(printNode(simplify("(2)(2)"))).toBe("4");
    expect(printNode(simplify("2(3+4)"))).toBe("14");
    expect(printNode(simplify("(1+2)(3+4)"))).toBe("21");
  });

  describe("decimals", () => {
    it("handles a decimal", () => {
      expect(printNode(simplify("0.1"))).toBe("0.1");
      expect(printNode(simplify("0.01"))).toBe("0.01");
    });

    it("handles a negative decimal", () => {
      expect(printNode(simplify("-0.1"))).toBe("-0.1");
      expect(printNode(simplify("-0.01"))).toBe("-0.01");
    });

    it("handles a decimal with implicit whole part", () => {
      expect(printNode(simplify(".1"))).toBe("0.1");
      expect(printNode(simplify(".01"))).toBe("0.01");
    });

    it("handles a decimal with implicit decimal part", () => {
      expect(printNode(simplify("1."))).toBe("1");
      expect(printNode(simplify("0."))).toBe("0");
      expect(printNode(simplify("10."))).toBe("10");
    });

    it("handles a decimal with leading 0s", () => {
      expect(printNode(simplify("0.0"))).toBe("0");
      expect(printNode(simplify("0.00"))).toBe("0");
      expect(printNode(simplify("00.0"))).toBe("0");
      expect(printNode(simplify("00.00"))).toBe("0");
      expect(printNode(simplify("1.0"))).toBe("1");
      expect(printNode(simplify("1.00"))).toBe("1");
      expect(printNode(simplify("01.0"))).toBe("1");
      expect(printNode(simplify("01.00"))).toBe("1");

      expect(printNode(simplify("0e0"))).toBe("0");
      expect(printNode(simplify("0e1"))).toBe("0");
      expect(printNode(simplify("0e-1"))).toBe("0");
      expect(printNode(simplify("0.0e0"))).toBe("0");
      expect(printNode(simplify("0.0e1"))).toBe("0");
      expect(printNode(simplify("0.0e-1"))).toBe("0");
      expect(printNode(simplify("1e0"))).toBe("1");
      expect(printNode(simplify("1.0e0"))).toBe("1");
    });

    it("handles addition of 2 decimals", () => {
      expect(printNode(simplify("0.1 + 0.1"))).toBe("0.2");
      expect(printNode(simplify("0.1 + 0.2"))).toBe("0.3");
      expect(printNode(simplify("0.1 + 0.01"))).toBe("0.11");
    });

    it("handles addition of a whole number with a decimal", () => {
      expect(printNode(simplify("1 + 0.2"))).toBe("1.2");
      expect(printNode(simplify("0.3 + 2"))).toBe("2.3");
    });

    it("handles multiplication of 2 decimals", () => {
      expect(printNode(simplify("0.5 * 0.5"))).toBe("0.25");
      expect(printNode(simplify("0.1 * 0.2"))).toBe("0.02");
    });

    it("handles multiplication of a whole number with a decimal", () => {
      expect(printNode(simplify("2 * 0.5"))).toBe("1");
      expect(printNode(simplify("0.3 * 7"))).toBe("2.1");
    });

    it("handles multiplication of a decimal with a fraction", () => {
      expect(printNode(simplify("2/3 * 2.5"))).toBe("5/3");
      expect(printNode(simplify("0.2 * 5/7"))).toBe("1/7");
    });

    it("handles division of decimals", () => {
      expect(printNode(simplify("0.25 / 1"))).toBe("0.25");
      expect(printNode(simplify("0.25 / 2"))).toBe("1/8");
      expect(printNode(simplify("0.005 / 0.2"))).toBe("1/40");
    });
  });

  it("handles scientific notation", () => {
    expect(printNode(simplify("1e0"))).toBe("1");
    expect(printNode(simplify("1e2"))).toBe("100");
    expect(printNode(simplify("1e-2"))).toBe("0.01");
    expect(printNode(simplify("1.2e3"))).toBe("1200");
    expect(printNode(simplify("1.2e-3"))).toBe("0.0012");
    expect(printNode(simplify("-1.2e3"))).toBe("-1200");
    expect(printNode(simplify("-1.2e-3"))).toBe("-0.0012");
  });

  describe("large numbers", () => {
    it("handles exponentiation of large numbers to a fractional power", () => {
      expect(printNode(simplify("sqrt(10 ^ 10^10)"))).toBe("1e5000000000");
      expect(printNode(simplify("(10^1e10)^1e-9"))).toBe("10000000000");
      expect(printNode(simplify("(10^1e10)^1e-10"))).toBe("10");
    });

    it("handles further operations with large numbers", () => {
      expect(printNode(simplify("0 * (10^1e10)"))).toBe("0");
      expect(printNode(simplify("-10^10^10"))).toBe("-1e10000000000");
      expect(printNode(simplify("abs(10^10^10)"))).toBe("1e10000000000");
      expect(printNode(simplify("ceil(10^10^10)"))).toBe("1e10000000000");
      expect(printNode(simplify("floor(10^10^10)"))).toBe("1e10000000000");
      expect(printNode(simplify("(10^10^10) + 1"))).toBe("1e10000000000 + 1");
      expect(printNode(simplify("(10^10^10) ^ 10"))).toBe("1e100000000000");
      expect(printNode(simplify("10 ^ (10^10^10)"))).toBe("10^1e10000000000");
      expect(printNode(simplify("10^10^10^10 % 9^9^9^9"))).toBe(
        "10^1e10000000000 % 9^9^387420489",
      );
    });

    it("handles exponentiation to a large exponent", () => {
      expect(printNode(simplify("2 ^ (5^10)"))).toBe("2^9765625");
      expect(printNode(simplify("5 ^ (5^10)"))).toBe("5^9765625");
      expect(printNode(simplify("10 ^ (10^10)"))).toBe("1e10000000000");

      expect(printNode(simplify("(10^2e4)^10"))).toBe("1e200000");
      expect(printNode(simplify("(10^1e5)^2"))).toBe("1e200000");
      expect(printNode(simplify("(10^2e5)"))).toBe("1e200000");
      expect(printNode(simplify("(10^5e4)^10"))).toBe("1e500000");
      expect(printNode(simplify("(10^2e5)^2"))).toBe("1e400000");
      expect(printNode(simplify("(10^2e5)^10"))).toBe("1e2000000");
      expect(printNode(simplify("(10^2e5)^1e3"))).toBe("1e200000000");

      expect(printNode(simplify("2.5 ^ (5^10)"))).toBe("2.5^9765625");

      expect(printNode(simplify("(1/10) ^ (5^10)"))).toBe("1e-9765625");

      expect(printNode(simplify("2.5 ^ ((-5) ^ 9)"))).toBe("2.5^-1953125");

      expect(printNode(simplify("(1/10)^(10^-10)"))).toBe(
        "(1/10)^0.0000000001",
      );
    });

    it("handles large decimals", () => {
      expect(printNode(simplify("1e1000000"))).toBe("1e1000000");
      expect(printNode(simplify("1e1000000 + 1"))).toBe("1e1000000 + 1");
      expect(printNode(simplify("1e1000000 + x + 1 + 2e1000000"))).toBe(
        "3e1000000 + x + 1",
      );
      expect(printNode(simplify("1/3 + 1e1000000"))).toBe("1/3 + 1e1000000");
      expect(printNode(simplify("1e1000000^(1/3)"))).toBe(
        "1e333333 * 10^(1/3)",
      );
    });

    it("handles operations with large decimals", () => {
      expect(printNode(simplify("1e1000000 + 2e1000000"))).toBe("3e1000000");
      expect(printNode(simplify("1e1000000 - 1e1000000"))).toBe("0");
      expect(printNode(simplify("1e1000000 * 3"))).toBe("3e1000000");
      expect(printNode(simplify("1e1000000 / 2e999999"))).toBe("5");
      expect(printNode(simplify("1e-1000000 / 2e-1000000"))).toBe("1/2");
      expect(printNode(simplify("3e1000000 / 2e100000"))).toBe("1.5e900000");
      expect(printNode(simplify("2e1000000 / 3e100000"))).toBe(
        "2/3 * 1e900000",
      );

      expect(printNode(simplify("1e1000000 + 5 - (1e1000000 + 2)"))).toBe("3");

      expect(printNode(simplify("1.5e1000000 + (1e1000000 + 1)"))).toBe(
        "2.5e1000000 + 1",
      );

      expect(printNode(simplify("1e1000000 / 2"))).toBe("5e999999");
      expect(printNode(simplify("1/2 * 1e1000000"))).toBe("5e999999");

      expect(printNode(simplify("1e1000000 / 3"))).toBe("1/3 * 1e1000000");
      expect(printNode(simplify("1/3 * 1e1000000"))).toBe("1/3 * 1e1000000");
      expect(printNode(simplify("1e1000000 / 3 - 1/3 * 1e1000000"))).toBe("0");
      expect(printNode(simplify("1/3 * 1e1000000 + 1"))).toBe(
        "1/3 * 1e1000000 + 1",
      );

      expect(printNode(simplify("1 / 1e1000000"))).toBe("1e-1000000");
      expect(printNode(simplify("1 / 1e-1000000"))).toBe("1e1000000");
      expect(printNode(simplify("2 / 1e1000000"))).toBe("2e-1000000");
      expect(printNode(simplify("2 / 1e-1000000"))).toBe("2e1000000");
      expect(printNode(simplify("2 / 2e1000000"))).toBe("1e-1000000");
      expect(printNode(simplify("2 / 2e-1000000"))).toBe("1e1000000");
      expect(printNode(simplify("1 / 2e1000000"))).toBe("5e-1000001");
      expect(printNode(simplify("1 / 2e-1000000"))).toBe("5e999999");
      expect(printNode(simplify("1 / 5e1000000"))).toBe("2e-1000001");
      expect(printNode(simplify("1 / 5e-1000000"))).toBe("2e999999");

      expect(printNode(simplify("1 / 3e1000000"))).toBe("1/3 * 1e-1000000");

      expect(printNode(simplify("1e-1000000 - 1/1e1000000"))).toBe("0");

      expect(printNode(simplify("10^100000 - 1e100000"))).toBe("0");

      expect(printNode(simplify("2 ^ (1e1000000 * 1e-999999)"))).toBe("1024");

      expect(printNode(simplify("1e1000000^1"))).toBe("1e1000000");
      expect(printNode(simplify("1e1000000^2"))).toBe("1e2000000");
      expect(printNode(simplify("1e1000000^3"))).toBe("1e3000000");

      expect(printNode(simplify("1e1000000^(-1)"))).toBe("1e-1000000");
      expect(printNode(simplify("1e1000000^(-2)"))).toBe("1e-2000000");
      expect(printNode(simplify("1e1000000^(-3)"))).toBe("1e-3000000");

      expect(printNode(simplify("2e1000000^(-1)"))).toBe("5e-1000001");
      expect(printNode(simplify("2e1000000^(-2)"))).toBe("2.5e-2000001");
      expect(printNode(simplify("2e1000000^(-3)"))).toBe("1.25e-3000001");

      expect(printNode(simplify("3e1000000^(-1)"))).toBe("1/3 * 1e-1000000");
      expect(printNode(simplify("3e1000000^(-2)"))).toBe("1/9 * 1e-2000000");
      expect(printNode(simplify("3e1000000^(-3)"))).toBe("1/27 * 1e-3000000");

      expect(printNode(simplify("sqrt(1e1000000)"))).toBe("1e500000");

      expect(printNode(simplify("sqrt(5e1000000)"))).toBe("1e500000sqrt(5)");
      expect(
        printNode(simplify("sqrt(5e1000000) - sqrt(1e1000000) * sqrt(5)")),
      ).toBe("0");

      expect(printNode(simplify("4e2000000^(-1/2)"))).toBe("5e-1000001");
      expect(printNode(simplify("4e-2000000^(-1/2)"))).toBe("5e999999");

      expect(printNode(simplify("(-2e1000000)^(-2)"))).toBe("2.5e-2000001");
      expect(printNode(simplify("(-2e-1000000)^(-2)"))).toBe("2.5e1999999");

      expect(printNode(simplify("sqrt(2^1e1000000)"))).toBe("2^5e999999");

      expect(printNode(simplify("2e999999^(1/5)"))).toBe("2e199999 * 5^(4/5)");

      expect(printNode(simplify("floor(1e1000000)"))).toBe("1e1000000");
      expect(printNode(simplify("floor(1e-1000000)"))).toBe("0");
      expect(printNode(simplify("ceil(1e-1000000)"))).toBe("1");
      expect(printNode(simplify("floor(-1e-1000000)"))).toBe("-1");
      expect(printNode(simplify("ceil(-1e-1000000)"))).toBe("0");

      expect(printNode(simplify("ln(1e-1000000)"))).toBe("-log(1e1000000)");

      expectUndefined("(-4)^(1e-1000000)").toMatchInlineSnapshot(
        `"(-4)^1e-1000000"`,
      );
    });
  });

  describe("division", () => {
    it("handles simple division", () => {
      expect(printNode(simplify("12 / 4"))).toBe("3");
      expect(printNode(simplify("12 / 3"))).toBe("4");
    });

    it("handles fractions", () => {
      expect(printNode(simplify("1/1"))).toBe("1");
      expect(printNode(simplify("1/2"))).toBe("1/2");
      expect(simplify("1/2").toString()).toBe("(1/2)");
      expect(printNode(simplify("1/3"))).toBe("1/3");
      expect(simplify("1/3").toString()).toBe("(1/3)");
      expect(printNode(simplify("1/2 + 1/3"))).toBe("5/6");
      expect(printNode(simplify("1/2 - 1/3"))).toBe("1/6");
      expect(printNode(simplify("1/2 + 0.5"))).toBe("1");
      expect(printNode(simplify("1/2 + 2e5"))).toBe("400001/2");
      expect(printNode(simplify("(1/3)(1/2)"))).toBe("1/6");
      expect(printNode(simplify("10/7"))).toBe("10/7");
    });

    it("handles division by 0", () => {
      expectUndefined("1/0").toMatchInlineSnapshot(`"1 / 0"`);
      expectUndefined("0(1/0)").toMatchInlineSnapshot(`"0 * (1 / 0)"`);
      expectUndefined("0/0").toMatchInlineSnapshot(`"0 / 0"`);
      expectUndefined("0(0/0)").toMatchInlineSnapshot(`"0 * (0 / 0)"`);
      expectUndefined("0 % (1 / 0)").toMatchInlineSnapshot(`"0 % (1 / 0)"`);
      expectUndefined("0 + 0/0").toMatchInlineSnapshot(`"0 + 0 / 0"`);
      expectUndefined("0 - 0/0").toMatchInlineSnapshot(`"0 - 0 / 0"`);
      expectUndefined("0 * 1/0").toMatchInlineSnapshot(`"0 / 0"`);
      expectUndefined("1/0 * 0").toMatchInlineSnapshot(`"1 / 0 * 0"`);
      expectUndefined("(1/0)^-1").toMatchInlineSnapshot(`"(1 / 0)^-1"`);
      expectUndefined("0^-1").toMatchInlineSnapshot(`"0^-1"`);
      expectUndefined("(1/0)^0").toMatchInlineSnapshot(`"(1 / 0)^0"`);
      expectUndefined("1^(1/0)").toMatchInlineSnapshot(`"1^(1 / 0)"`);
      expectUndefined("0^(1/0)").toMatchInlineSnapshot(`"0^(1 / 0)"`);
      expectUndefined("0(0^-1)").toMatchInlineSnapshot(`"0 * 0^-1"`);
      expectUndefined("0^(-2/3)").toMatchInlineSnapshot(`"0^(-2/3)"`);
      expectUndefined("1 % 0").toMatchInlineSnapshot(`"1 % 0"`);
      expectUndefined("0(1 % 0)").toMatchInlineSnapshot(`"0 * (1 % 0)"`);
      expectUndefined("0 % 0").toMatchInlineSnapshot(`"0 % 0"`);
      expectUndefined("0(0 % 0)").toMatchInlineSnapshot(`"0 * (0 % 0)"`);
      expectUndefined("1 / (0 * pi^2)").toMatchInlineSnapshot(`"1 / 0"`);
    });

    it("handles division of 0", () => {
      expect(printNode(simplify("0/1"))).toBe("0");
      expect(printNode(simplify("0/2"))).toBe("0");
      expect(printNode(simplify("0/-2"))).toBe("0");
    });

    it("handles double negatives", () => {
      expect(printNode(simplify("-(1/-1)"))).toBe("1");
      expect(printNode(simplify("0 - (1/-1)"))).toBe("1");
      expect(printNode(simplify("-1 - (2/-1)"))).toBe("1");
    });
  });

  describe("modulo", () => {
    it("handles simple modulo", () => {
      expect(printNode(simplify("5 % 3"))).toBe("2");
      expect(printNode(simplify("10 % 3"))).toBe("1");
      expect(printNode(simplify("-25 % 7"))).toBe("3");
      expect(printNode(simplify("-25 % -7"))).toBe("-4");
      expect(printNode(simplify("25 % -7"))).toBe("-3");
    });

    it("handles modulo with decimals", () => {
      expect(printNode(simplify("2.5 % 2"))).toBe("0.5");
      expect(printNode(simplify("9.5 % 2.5"))).toBe("2");
      expect(printNode(simplify("9 % 2.5"))).toBe("1.5");
    });

    it("handles modulo with fractions", () => {
      expect(printNode(simplify("(5/6) % (2/7)"))).toBe("11/42");
    });

    it("handles modulo with constants", () => {
      expect(printNode(simplify("0 % e"))).toBe("0");
      expect(printNode(simplify("0 % pi"))).toBe("0");

      expect(printNode(simplify("pi % pi"))).toBe("0");
      expect(printNode(simplify("2pi % pi"))).toBe("0");

      expect(printNode(simplify("2.5pi % pi"))).toBe("0.5pi");
      expect(printNode(simplify("7.5pi % 2pi"))).toBe("3pi/2");
      expect(printNode(simplify("3pi/2 % pi"))).toBe("pi/2");

      expect(printNode(simplify("(pi * e) % (pi * e)"))).toBe("0");
      expect(printNode(simplify("3(pi * e) % (pi * e)"))).toBe("0");

      expect(printNode(simplify("ln(8) % ln(2)"))).toBe("0");

      expect(printNode(simplify("pi % e"))).toBe("pi % e");
      expect(printNode(simplify("e % pi"))).toBe("e % pi");
      expect(printNode(simplify("e^pi % 7"))).toBe("e^pi % 7");
      expect(printNode(simplify("e^3 % 7"))).toBe("e^3 % 7");

      expect(printNode(simplify("pi % e - pi % e"))).toBe("0");
    });

    it("handles modulo with large numbers", () => {
      expect(printNode(simplify("1e1000000 % 3"))).toBe("1");
      expect(printNode(simplify("1e1000000 % 7"))).toBe("4");
      expect(printNode(simplify("1e1000000 % 11"))).toBe("1");

      expect(printNode(simplify("7^77777 % 5"))).toBe("2");

      expect(printNode(simplify("(3e100000)^100000 % 13"))).toBe("9");
    });
  });

  describe("exponentiation", () => {
    it("handles simple exponentiation", () => {
      expect(printNode(simplify("2^5"))).toBe("32");
      expect(printNode(simplify("3^3"))).toBe("27");
    });

    it("handles negative exponentiation", () => {
      expect(printNode(simplify("2^-1"))).toBe("1/2");
      expect(printNode(simplify("2^-2"))).toBe("1/4");
      expect(printNode(simplify("-1^-1^-1"))).toBe("-1");
    });

    it("handles exponentiation of fractions", () => {
      expect(printNode(simplify("(2/3)^3"))).toBe("8/27");
    });

    it("handles exponentiation of decimals", () => {
      expect(printNode(simplify("1.5^2"))).toBe("2.25");

      expect(printNode(simplify("1.5^-1"))).toBe("2/3");
      expect(printNode(simplify("1.5^-2"))).toBe("4/9");
    });

    it("handles exponentiation with parantheses", () => {
      expect(printNode(simplify("(1)^1"))).toBe("1");
      expect(printNode(simplify("1^(1)"))).toBe("1");
      expect(printNode(simplify("(1)^(1)"))).toBe("1");
      expect(printNode(simplify("(-1)^1"))).toBe("-1");
      expect(printNode(simplify("1^(-1)"))).toBe("1");
      expect(printNode(simplify("(-1)^(-1)"))).toBe("-1");
      expect(printNode(simplify("(-1)^(-1)^(-1)"))).toBe("-1");
      expect(printNode(simplify("(-1)^-1^(-1)"))).toBe("-1");
      expect(printNode(simplify("(-1)^(-1)^-1"))).toBe("-1");
    });

    it("handles exponentiation of 0", () => {
      expect(printNode(simplify("0^0"))).toBe("1");
      expect(printNode(simplify("0^1"))).toBe("0");
      expect(printNode(simplify("0^0.5"))).toBe("0");
      expect(printNode(simplify("0^(1/3)"))).toBe("0");
      expect(printNode(simplify("0^(2/3)"))).toBe("0");
      expect(printNode(simplify("0 ^ 1e100"))).toBe("0");
    });

    it("handles exponentiation of 1", () => {
      expect(printNode(simplify("1^0"))).toBe("1");
      expect(printNode(simplify("1^1"))).toBe("1");
      expect(printNode(simplify("1^0.5"))).toBe("1");
      expect(printNode(simplify("1^(1/3)"))).toBe("1");
      expect(printNode(simplify("1^(2/3)"))).toBe("1");
      expect(printNode(simplify("1^(-2/3)"))).toBe("1");
      expect(printNode(simplify("1 ^ 1e100"))).toBe("1");
      expect(printNode(simplify("1 ^ (10^1e10)"))).toBe("1");
    });

    it("handles exponentiation to 0th power", () => {
      expect(printNode(simplify("0.5^0"))).toBe("1");
      expect(printNode(simplify("(1/3)^0"))).toBe("1");
      expect(printNode(simplify("(2/3)^0"))).toBe("1");
      expect(printNode(simplify("1e100^0"))).toBe("1");
      expect(printNode(simplify("(10^1e10)^0"))).toBe("1");
    });

    it("handles exponentiation to 1st power", () => {
      expect(printNode(simplify("0.5^1"))).toBe("0.5");
      expect(printNode(simplify("2^1"))).toBe("2");
    });

    it("handles exponentiation of -1 to an integer exponent", () => {
      expect(printNode(simplify("(-1)^0"))).toBe("1");
      expect(printNode(simplify("(-1)^1"))).toBe("-1");
      expect(printNode(simplify("(-1)^2"))).toBe("1");
      expect(printNode(simplify("(-1)^3"))).toBe("-1");
    });

    it("handles combination of exponentiation to a fractional power, multiplication and division", () => {
      expect(printNode(simplify("5 ^ 2.5 * 5 ^ 0.5"))).toBe("125");
      expect(printNode(simplify("5 ^ 2.5 / 5 ^ 0.5"))).toBe("25");
      expect(printNode(simplify("(2 * 2^0.5) ^ (-2)^2"))).toBe("64");
    });

    it("handles exponentiation to a fractional power", () => {
      expect(printNode(simplify("4^(1/2)"))).toBe("2");
      expect(printNode(simplify("4^0.5"))).toBe("2");

      expect(printNode(simplify("(4pi^2)^(1/2)"))).toBe("2pi");
      expect(printNode(simplify("(4pi^2)^0.5"))).toBe("2pi");

      expect(printNode(simplify("sqrt(0)"))).toBe("0");
      expect(printNode(simplify("sqrt(1)"))).toBe("1");
      expect(printNode(simplify("sqrt(16)"))).toBe("4");

      expect(printNode(simplify("8^(1/3)"))).toBe("2");
      expect(printNode(simplify("8^(2/3)"))).toBe("4");
      expect(printNode(simplify("32^0.2"))).toBe("2");
      expect(printNode(simplify("343^(1/3)"))).toBe("7");
      expect(printNode(simplify("216^(4/3)"))).toBe("1296");

      expect(printNode(simplify("8^(-1/3)"))).toBe("1/2");
      expect(printNode(simplify("8^(-2/3)"))).toBe("1/4");
      expect(printNode(simplify("32^-0.2"))).toBe("1/2");

      expect(printNode(simplify("(-1)^(1/3)"))).toBe("-1");
      expect(printNode(simplify("(-8)^(1/3)"))).toBe("-2");
      expect(printNode(simplify("(-8)^(2/3)"))).toBe("4");
      expect(printNode(simplify("(-32)^0.2"))).toBe("-2");
      expect(printNode(simplify("(-343)^(1/3)"))).toBe("-7");
      expect(printNode(simplify("(-216)^(4/3)"))).toBe("1296");
      expect(printNode(simplify("(-1e-101)^(1/101)"))).toBe("-0.1");

      expect(printNode(simplify("sqrt(24) * sqrt(6)"))).toBe("12");
      expect(printNode(simplify("sqrt(24) / sqrt(6)"))).toBe("2");

      expect(printNode(simplify("sqrt(2) + sqrt(8)"))).toBe("3sqrt(2)");
      expect(printNode(simplify("sqrt(2) + sqrt(8) - 3sqrt(2)"))).toBe("0");
      expect(printNode(simplify("sqrt(2) * (sqrt(2) + sqrt(8))"))).toBe("6");
      expect(printNode(simplify("(sqrt(2) + sqrt(8))^2"))).toBe("18");

      expect(printNode(simplify("sqrt(20) + sqrt(45)"))).toBe("5sqrt(5)");
      expect(printNode(simplify("sqrt(50)"))).toBe("5sqrt(2)");
      expect(printNode(simplify("sqrt(128)"))).toBe("8sqrt(2)");
      expect(printNode(simplify("sqrt(539)"))).toBe("7sqrt(11)");

      expect(printNode(simplify("8^(1/4)"))).toBe("2^(3/4)");
      expect(printNode(simplify("4^(1/3)"))).toBe("2^(2/3)");
      expect(printNode(simplify("8^(1/4) - 2^(3/4)"))).toBe("0");

      expect(printNode(simplify("2^(-1/2)"))).toBe("sqrt(2)/2");

      expect(printNode(simplify("(-2)^(1/3)"))).toBe("-2^(1/3)");
      expect(printNode(simplify("(-2)^(1/3) + 2^(1/3)"))).toBe("0");
      expect(printNode(simplify("(-2)^(1/3) * (-4)^(1/3)"))).toBe("2");

      expect(printNode(simplify("((-2)^(1/3) * (-3)^(1/3))^3"))).toBe("6");
      expect(printNode(simplify("((-2)^(1/3) * 3^(1/3))^3"))).toBe("-6");

      expect(printNode(simplify("2^(-2/3)"))).toBe("1/2 * 2^(1/3)");
      expect(printNode(simplify("(1/2)^(2/3)"))).toBe("1/2 * 2^(1/3)");
      expect(printNode(simplify("2^(-2/3) - (1/2)^(2/3)"))).toBe("0");

      expect(printNode(simplify("2^(2/3)"))).toBe("2^(2/3)");
      expect(printNode(simplify("(1/2)^(-2/3)"))).toBe("2^(2/3)");
      expect(printNode(simplify("2^(2/3) - (1/2)^(-2/3)"))).toBe("0");

      expect(printNode(simplify("0.5^(2/3)"))).toBe("1/2 * 2^(1/3)");
      expect(printNode(simplify("0.5^(2/3) - (1/2)^(2/3)"))).toBe("0");

      expect(printNode(simplify("(2^7)^(1/4)"))).toBe("2 * 2^(3/4)");
      expect(printNode(simplify("2^(7/4)"))).toBe("2 * 2^(3/4)");
      expect(printNode(simplify("sqrt(sqrt(2^7))"))).toBe("2 * 2^(3/4)");

      expect(printNode(simplify("sqrt(4x)"))).toBe("2sqrt(x)");

      expect(printNode(simplify("sqrt(2a * 2b)"))).toBe("2sqrt(a * b)");
    });

    it("handles exponentiation of fractions to a fractional power", () => {
      expect(printNode(simplify("sqrt(1/4)"))).toBe("0.5");
      expect(printNode(simplify("sqrt(4/9)"))).toBe("2/3");
      expect(printNode(simplify("(4/9)^(-1/2)"))).toBe("3/2");
      expect(printNode(simplify("(8/27)^(1/3)"))).toBe("2/3");
      expect(printNode(simplify("(-8/27)^(1/3)"))).toBe("-2/3");
    });

    it("handles exponentiation of decimals to a fractional power", () => {
      expect(printNode(simplify("sqrt(0.25)"))).toBe("0.5");
    });

    it("handles multiplication of radical expression", () => {
      expect(printNode(simplify("sqrt(2) * (sqrt(2) + 1)"))).toBe(
        "2 + sqrt(2)",
      );
      expect(printNode(simplify("sqrt(2) * (sqrt(3) + sqrt(2))"))).toBe(
        "sqrt(6) + 2",
      );
      expect(
        printNode(simplify("(sqrt(7) - sqrt(5)) * (sqrt(7) + sqrt(5))")),
      ).toBe("2");
      expect(
        printNode(
          simplify("(sqrt(2) + sqrt(3) + 1) * (sqrt(2) + sqrt(3) + 1)"),
        ),
      ).toBe("6 + 2sqrt(6) + 2sqrt(2) + 2sqrt(3)");
    });

    it("handles division of radical expression", () => {
      expect(printNode(simplify("(2 + sqrt(2)) / 2"))).toBe("1 + sqrt(2)/2");
      expect(printNode(simplify("(sqrt(6) + sqrt(2)) / sqrt(2)"))).toBe(
        "sqrt(3) + 1",
      );
    });

    it("handles rationalisation of denominator", () => {
      expect(printNode(simplify("1 / (sqrt(2) + 1)"))).toBe("sqrt(2) - 1");
      expect(printNode(simplify("1 / (sqrt(2) - 1)"))).toBe("sqrt(2) + 1");
      expect(printNode(simplify("2/(sqrt(7) - sqrt(5))"))).toBe(
        "sqrt(7) + sqrt(5)",
      );
      expect(printNode(simplify("(sqrt(2) + 1) / (sqrt(2) - 1)"))).toBe(
        "3 + 2sqrt(2)",
      );
    });

    it("handles denesting surds", () => {
      expect(printNode(simplify("sqrt(3 + 2sqrt(2))"))).toBe("sqrt(2) + 1");
      expect(printNode(simplify("sqrt(5 + 2sqrt(6))"))).toBe(
        "sqrt(3) + sqrt(2)",
      );
      expect(printNode(simplify("(3 + 2sqrt(2))^(3/2)"))).not.toBe(
        "sqrt(2) + 1",
      );
      expect(printNode(simplify("sqrt(2sqrt(2) - 1)"))).toBe(
        "sqrt(2sqrt(2) - 1)",
      );
      expectUndefined("sqrt(2sqrt(2) - 3)").toMatchInlineSnapshot(
        `"sqrt(2sqrt(2) - 3)"`,
      );
    });

    it("handles exponentiation of negatives to a fractional power", () => {
      expectUndefined("sqrt(-1)").toMatchInlineSnapshot(`"sqrt(-1)"`);
      expectUndefined("sqrt(-1) * sqrt(-1)").toMatchInlineSnapshot(
        `"sqrt(-1) * sqrt(-1)"`,
      );
      expectUndefined("sqrt(-1)^2").toMatchInlineSnapshot(`"sqrt(-1)^2"`);
      expectUndefined("sqrt(-1)^3").toMatchInlineSnapshot(`"sqrt(-1)^3"`);
      expectUndefined("sqrt(-1) * sqrt(-1)^3").toMatchInlineSnapshot(
        `"sqrt(-1) * sqrt(-1)^3"`,
      );
      expectUndefined("sqrt(-1)^4").toMatchInlineSnapshot(`"sqrt(-1)^4"`);
      expectUndefined("(-1)^(-1/2)").toMatchInlineSnapshot(`"(-1)^(-1/2)"`);
      expectUndefined("abs(sqrt(-1))").toMatchInlineSnapshot(`"abs(sqrt(-1))"`);
      expectUndefined("sqrt(sqrt(-1))").toMatchInlineSnapshot(
        `"sqrt(sqrt(-1))"`,
      );
      expectUndefined("sqrt(x)", {
        constants: new Map([["x", "negative"]]),
      }).toMatchInlineSnapshot(`"sqrt(x)"`);
    });
  });

  describe("factorial", () => {
    it("handles factorial of non-negative integers", () => {
      expect(printNode(simplify("0!"))).toBe("1");
      expect(printNode(simplify("1!"))).toBe("1");
      expect(printNode(simplify("2!"))).toBe("2");
      expect(printNode(simplify("3!"))).toBe("6");
      expect(printNode(simplify("4!"))).toBe("24");
      expect(printNode(simplify("5!"))).toBe("120");
    });

    it("handles factorial of negative integers", () => {
      expectUndefined("(-1)!").toMatchInlineSnapshot(`"(-1)!"`);
      expectUndefined("(-2)!").toMatchInlineSnapshot(`"(-2)!"`);
      expectUndefined("(-3)!").toMatchInlineSnapshot(`"(-3)!"`);
    });

    it("handles negation of factorial", () => {
      expect(printNode(simplify("-5!"))).toBe("-120");
    });

    it("handles factorial of large numbers", () => {
      expect(printNode(simplify("4001!"))).toBe("4001!");
      expect(printNode(simplify("5000!"))).toBe("5000!");
    });

    it("handles division of factorials of large numbers", () => {
      expect(printNode(simplify("5000! / 4999!"))).toBe("5000");
      expect(printNode(simplify("10001! / 9999!"))).toBe("100010000");
      expect(printNode(simplify("5000! / 3"))).toBe("5000!/3");

      expect(printNode(simplify("sqrt(50000!) / sqrt(49999!)"))).toBe(
        "100sqrt(5)",
      );
    });
  });

  describe("constants", () => {
    it("handles a constant", () => {
      expect(printNode(simplify("pi"))).toBe("pi");
      expect(printNode(simplify("e"))).toBe("e");

      expect(printNode(simplify("1pi"))).toBe("pi");
      expect(printNode(simplify("1e"))).toBe("e");

      expect(printNode(simplify("3pi"))).toBe("3pi");
      expect(printNode(simplify("3e"))).toBe("3e");

      expect(printNode(simplify("2.5pi"))).toBe("2.5pi");
      expect(printNode(simplify("2.5e"))).toBe("2.5e");

      expect(printNode(simplify("+pi"))).toBe("pi");
      expect(printNode(simplify("+e"))).toBe("e");

      expect(printNode(simplify("-pi"))).toBe("-pi");
      expect(printNode(simplify("-e"))).toBe("-e");

      expect(printNode(simplify("0pi"))).toBe("0");
      expect(printNode(simplify("0e"))).toBe("0");

      expect(printNode(simplify("0pi^2"))).toBe("0");
      expect(printNode(simplify("0e^2"))).toBe("0");

      expect(printNode(simplify("0pi^-1"))).toBe("0");
      expect(printNode(simplify("0e^-1"))).toBe("0");
    });

    it("handles addition and subtraction of constants", () => {
      expect(printNode(simplify("pi + pi"))).toBe("2pi");
      expect(printNode(simplify("e + e"))).toBe("2e");
      expect(printNode(simplify("pi + 0"))).toBe("pi");
      expect(printNode(simplify("0 + pi"))).toBe("pi");
      expect(printNode(simplify("e + 0"))).toBe("e");
      expect(printNode(simplify("0 + e"))).toBe("e");

      expect(printNode(simplify("pi - pi"))).toBe("0");
      expect(printNode(simplify("e - e"))).toBe("0");
      expect(printNode(simplify("pi - 0"))).toBe("pi");
      expect(printNode(simplify("0 - pi"))).toBe("-pi");
      expect(printNode(simplify("e - 0"))).toBe("e");
      expect(printNode(simplify("0 - e"))).toBe("-e");

      expect(printNode(simplify("pi + e"))).toBe("pi + e");
      expect(printNode(simplify("e + pi"))).toBe("e + pi");
      expect(printNode(simplify("pi - e"))).toBe("pi - e");
      expect(printNode(simplify("e - pi"))).toBe("e - pi");
      expect(printNode(simplify("pi + 2"))).toBe("pi + 2");
      expect(printNode(simplify("e + 2"))).toBe("e + 2");
      expect(printNode(simplify("pi - 2"))).toBe("pi - 2");
      expect(printNode(simplify("e - 2"))).toBe("e - 2");
      expect(printNode(simplify("2 + e"))).toBe("2 + e");
      expect(printNode(simplify("2 + pi"))).toBe("2 + pi");
      expect(printNode(simplify("2 - e"))).toBe("2 - e");
      expect(printNode(simplify("2 - pi"))).toBe("2 - pi");

      expect(printNode(simplify("pi - (-e)"))).toBe("pi + e");
      expect(printNode(simplify("e - (-pi)"))).toBe("e + pi");

      expect(printNode(simplify("pi - pi + e"))).toBe("e");
      expect(printNode(simplify("e - e + pi"))).toBe("pi");

      expect(printNode(simplify("e + (pi - pi)"))).toBe("e");
      expect(printNode(simplify("pi + (e - e)"))).toBe("pi");

      expect(printNode(simplify("e + pi - pi"))).toBe("e");
      expect(printNode(simplify("e - pi + pi"))).toBe("e");
      expect(printNode(simplify("(e - pi) - (e - pi)"))).toBe("0");

      expect(printNode(simplify("e + pi + e"))).toBe("2e + pi");
      expect(printNode(simplify("e - pi + e"))).toBe("2e - pi");

      expect(printNode(simplify("2 + pi + 3"))).toBe("5 + pi");
      expect(printNode(simplify("1/2 + pi + 0.5"))).toBe("1 + pi");
      expect(printNode(simplify("2 + pi - 3"))).toBe("-1 + pi");

      expect(printNode(simplify("0pi + e"))).toBe("e");
      expect(printNode(simplify("0e + pi"))).toBe("pi");
      expect(printNode(simplify("0pi - e"))).toBe("-e");
      expect(printNode(simplify("0e - pi"))).toBe("-pi");

      expect(printNode(simplify("0/pi + e"))).toBe("e");
      expect(printNode(simplify("0/e + pi"))).toBe("pi");
      expect(printNode(simplify("0/pi - e"))).toBe("-e");
      expect(printNode(simplify("0/e - pi"))).toBe("-pi");

      expect(printNode(simplify("0 - (-pi)"))).toBe("pi");
      expect(printNode(simplify("0 - (-e)"))).toBe("e");
    });

    it("handles combination of multiplication, addition and subtraction of constants", () => {
      expect(printNode(simplify("2pi + 3pi"))).toBe("5pi");
      expect(printNode(simplify("2pi + pi"))).toBe("3pi");
      expect(printNode(simplify("(pi * 2) + pi"))).toBe("3pi");
      expect(printNode(simplify("(pi * 2) + 3pi"))).toBe("5pi");
      expect(printNode(simplify("(pi * 2) + (pi * 3)"))).toBe("5pi");
      expect(printNode(simplify("pi + 2pi"))).toBe("3pi");
      expect(printNode(simplify("pi + (pi * 2)"))).toBe("3pi");
      expect(printNode(simplify("5pi - 3pi"))).toBe("2pi");
      expect(printNode(simplify("2pi - pi"))).toBe("pi");
      expect(printNode(simplify("pi - 2pi"))).toBe("-pi");

      expect(printNode(simplify("2e + 3e"))).toBe("5e");
      expect(printNode(simplify("2e + e"))).toBe("3e");
      expect(printNode(simplify("(e * 2) + e"))).toBe("3e");
      expect(printNode(simplify("(e * 2) + 3e"))).toBe("5e");
      expect(printNode(simplify("(e * 2) + (e * 3)"))).toBe("5e");
      expect(printNode(simplify("e + 2e"))).toBe("3e");
      expect(printNode(simplify("e + (e * 2)"))).toBe("3e");
      expect(printNode(simplify("5e - 3e"))).toBe("2e");
      expect(printNode(simplify("2e - e"))).toBe("e");
      expect(printNode(simplify("e - 2e"))).toBe("-e");

      expect(printNode(simplify("e * pi - e * pi"))).toBe("0");
      expect(printNode(simplify("e * pi - pi * e"))).toBe("0");

      expect(printNode(simplify("(2 * (pi + 1)) * 3pi"))).toBe(
        "6 * (pi + 1) * pi",
      );

      expect(printNode(simplify("-(-pi - 1)"))).toBe("pi + 1");
      expect(printNode(simplify("0 - (-pi - 1)"))).toBe("pi + 1");

      expect(printNode(simplify("1 + 2pi * e"))).toBe("1 + 2pi * e");
    });

    it("handles combination of exponentiation, addition and subtraction of constants", () => {
      expect(printNode(simplify("0 + pi^2"))).toBe("pi^2");
      expect(printNode(simplify("pi^2 + 0"))).toBe("pi^2");
      expect(printNode(simplify("0 - pi^2"))).toBe("-pi^2");
      expect(printNode(simplify("pi^2 - 0"))).toBe("pi^2");
      expect(printNode(simplify("pi^2 + pi^2"))).toBe("2pi^2");
      expect(printNode(simplify("(-pi - e)^2"))).toBe("(pi + e)^2");
      expect(printNode(simplify("(pi - e)^2 - (e - pi)^2"))).toBe("0");
      expect(printNode(simplify("(pi - e)^3 + (e - pi)^3"))).toBe("0");
    });

    it("handles multiplication of constants", () => {
      expect(printNode(simplify("2 * pi"))).toBe("2pi");
      expect(printNode(simplify("2 * e"))).toBe("2e");
      expect(printNode(simplify("pi * 2"))).toBe("2pi");
      expect(printNode(simplify("e * 2"))).toBe("2e");
      expect(printNode(simplify("0 * pi"))).toBe("0");
      expect(printNode(simplify("0 * e"))).toBe("0");
      expect(printNode(simplify("pi * 0"))).toBe("0");
      expect(printNode(simplify("e * 0"))).toBe("0");

      expect(printNode(simplify("pi * e"))).toBe("pi * e");
      expect(printNode(simplify("e * pi"))).toBe("e * pi");
      expect(printNode(simplify("2pi * e"))).toBe("2pi * e");
      expect(printNode(simplify("2e * pi"))).toBe("2e * pi");
      expect(printNode(simplify("pi * (-e)"))).toBe("-pi * e");
      expect(printNode(simplify("e * (-pi)"))).toBe("-e * pi");

      expect(printNode(simplify("pi * pi"))).toBe("pi^2");
      expect(printNode(simplify("2 * pi * pi"))).toBe("2pi^2");
      expect(printNode(simplify("2pi * 3"))).toBe("6pi");
      expect(printNode(simplify("2 * 3pi"))).toBe("6pi");

      expect(printNode(simplify("2e * 3pi"))).toBe("6e * pi");

      expect(printNode(simplify("e * pi * e"))).toBe("e^2 * pi");
      expect(printNode(simplify("e * (e * pi)"))).toBe("e^2 * pi");
      expect(printNode(simplify("e * (pi * e)"))).toBe("e^2 * pi");
    });

    it("handles combination of division and multiplication of constants", () => {
      expect(printNode(simplify("1/2 * pi"))).toBe("pi/2");
      expect(printNode(simplify("-1/2 * pi"))).toBe("-pi/2");
      expect(printNode(simplify("2/3 * pi"))).toBe("2pi/3");
      expect(printNode(simplify("pi / 2 * pi"))).toBe("pi^2/2");

      expect(printNode(simplify("e * pi / pi"))).toBe("e");
      expect(printNode(simplify("e / pi * pi"))).toBe("e");
      expect(printNode(simplify("(e / pi) / (e / pi)"))).toBe("1");
      expect(printNode(simplify("(2e / pi) / (2e / pi)"))).toBe("1");
      expect(printNode(simplify("(2e / pi) / (e / 2pi)"))).toBe("4");
      expect(printNode(simplify("(e * pi) / (e * pi)"))).toBe("1");
      expect(printNode(simplify("(2e * pi) / (2e * pi)"))).toBe("1");
      expect(printNode(simplify("(2e * pi) / (e * 2pi)"))).toBe("1");
      expect(printNode(simplify("(2e * pi) / (2e * pi)"))).toBe("1");
      expect(printNode(simplify("(2e * pi) / (e * 2pi)"))).toBe("1");
      expect(printNode(simplify("(e / pi) * (pi / e)"))).toBe("1");
      expect(printNode(simplify("(2e / pi) * (2pi / e)"))).toBe("4");
      expect(printNode(simplify("(2e / pi) * (pi / 2e)"))).toBe("1");
      expect(printNode(simplify("(pi / e) * (pi / e)"))).toBe("pi^2 / e^2");

      expect(printNode(simplify("0 / -pi"))).toBe("0");
      expect(printNode(simplify("0 / 2pi"))).toBe("0");
      expect(printNode(simplify("0 / (pi / 2)"))).toBe("0");
    });

    it("handles combination of exponentiation and multiplication of constants", () => {
      expect(printNode(simplify("pi * pi^-1"))).toBe("1");
      expect(printNode(simplify("pi^-1 * pi"))).toBe("1");
      expect(printNode(simplify("pi * pi^-2"))).toBe("pi^-1");
      expect(printNode(simplify("pi^-2 * pi"))).toBe("pi^-1");
      expect(printNode(simplify("pi^2 * pi^-2"))).toBe("1");
      expect(printNode(simplify("pi^-2 * pi^2"))).toBe("1");
      expect(printNode(simplify("pi^3 * pi^-2"))).toBe("pi");
      expect(printNode(simplify("pi^-2 * pi^3"))).toBe("pi");
      expect(printNode(simplify("pi^1.5 * pi^1.5"))).toBe("pi^3");
      expect(printNode(simplify("pi^(-1/3) * pi^(2/3)"))).toBe("pi^(1/3)");
      expect(printNode(simplify("(2pi)^3"))).toBe("8pi^3");
      expect(printNode(simplify("(pi*2)^3"))).toBe("8pi^3");
      expect(printNode(simplify("(2pi^-1)^-1"))).toBe("pi/2");
      expect(printNode(simplify("2pi * 2^(-1/2)"))).toBe("pi * sqrt(2)");
    });

    it("handles division of constants", () => {
      expect(printNode(simplify("0/pi"))).toBe("0");
      expect(printNode(simplify("0/e"))).toBe("0");

      expect(printNode(simplify("pi / 1"))).toBe("pi");
      expect(printNode(simplify("e / 1"))).toBe("e");
      expect(printNode(simplify("2pi / 1"))).toBe("2pi");
      expect(printNode(simplify("2e / 1"))).toBe("2e");
      expect(printNode(simplify("2pi / 2"))).toBe("pi");
      expect(printNode(simplify("(pi * 2) / 2"))).toBe("pi");
      expect(printNode(simplify("2e / 2"))).toBe("e");
      expect(printNode(simplify("6pi / 2"))).toBe("3pi");
      expect(printNode(simplify("6e / 2"))).toBe("3e");
      expect(printNode(simplify("pi / 2"))).toBe("pi/2");
      expect(printNode(simplify("e / 2"))).toBe("e/2");
      expect(printNode(simplify("6pi / 9"))).toBe("2pi/3");
      expect(printNode(simplify("6e / 9"))).toBe("2e/3");

      expect(printNode(simplify("pi / pi"))).toBe("1");
      expect(printNode(simplify("e / e"))).toBe("1");
      expect(printNode(simplify("2pi / 2pi"))).toBe("1");
      expect(printNode(simplify("2e / 2e"))).toBe("1");
      expect(printNode(simplify("2pi / pi"))).toBe("2");
      expect(printNode(simplify("2e / e"))).toBe("2");
      expect(printNode(simplify("pi / 2pi"))).toBe("1/2");
      expect(printNode(simplify("e / 2e"))).toBe("1/2");
      expect(printNode(simplify("2.5pi / pi"))).toBe("2.5");
      expect(printNode(simplify("2.5e / e"))).toBe("2.5");

      expect(printNode(simplify("pi / e"))).toBe("pi / e");
      expect(printNode(simplify("e / pi"))).toBe("e / pi");
      expect(printNode(simplify("2pi / e"))).toBe("2pi / e");
      expect(printNode(simplify("2e / pi"))).toBe("2e / pi");

      expect(printNode(simplify("1 / pi"))).toBe("pi^-1");
      expect(printNode(simplify("pi / (1 / pi)"))).toBe("pi^2");
      expect(printNode(simplify("pi / (1 / e)"))).toBe("pi * e");
      expect(printNode(simplify("pi / (pi / e)"))).toBe("e");
      expect(printNode(simplify("e / (e / pi)"))).toBe("pi");
    });

    it("handles combination of exponentiation and division of constants", () => {
      expect(printNode(simplify("pi^2 / 2"))).toBe("pi^2/2");
      expect(printNode(simplify("2pi^2 / 2"))).toBe("pi^2");
      expect(printNode(simplify("pi^2 / pi"))).toBe("pi");
      expect(printNode(simplify("2pi^2 / pi"))).toBe("2pi");
      expect(printNode(simplify("pi^3 / pi"))).toBe("pi^2");
      expect(printNode(simplify("pi / pi^2"))).toBe("pi^-1");
      expect(printNode(simplify("2pi / pi^2"))).toBe("2pi^-1");
      expect(printNode(simplify("(1/pi)^-1"))).toBe("pi");
      expect(printNode(simplify("(2/pi)^-1"))).toBe("pi/2");
      expect(printNode(simplify("1 / pi^-1"))).toBe("pi");
      expect(printNode(simplify("2 / pi^-1"))).toBe("2pi");
      expect(printNode(simplify("1 / pi^-2"))).toBe("pi^2");
      expect(printNode(simplify("2 / pi^-2"))).toBe("2pi^2");
      expect(printNode(simplify("pi / pi^-1"))).toBe("pi^2");
      expect(printNode(simplify("2pi / pi^-1"))).toBe("2pi^2");
      expect(printNode(simplify("pi / pi^-2"))).toBe("pi^3");
      expect(printNode(simplify("2pi / pi^-2"))).toBe("2pi^3");
      expect(printNode(simplify("pi^-2 / pi^-3"))).toBe("pi");
      expect(printNode(simplify("pi^-2 / pi"))).toBe("pi^-3");
      expect(printNode(simplify("(pi/2)^3"))).toBe("pi^3/8");
    });

    it("handles combination of exponentiation, division, multiplication, addition and subtraction of constants", () => {
      expect(printNode(simplify("pi^-1 + 1/pi"))).toBe("2pi^-1");
      expect(printNode(simplify("1/pi + pi^-1"))).toBe("2pi^-1");
      expect(printNode(simplify("pi^-1 - 1/pi"))).toBe("0");
      expect(printNode(simplify("1/pi - pi^-1"))).toBe("0");
      expect(printNode(simplify("pi(pi / pi^2)"))).toBe("1");

      expect(printNode(simplify("e / pi^2"))).toBe("e / pi^2");
      expect(printNode(simplify("e / pi / pi"))).toBe("e / pi^2");
      expect(printNode(simplify("e^2 / pi"))).toBe("e^2 / pi");
      expect(printNode(simplify("e * (e / pi)"))).toBe("e^2 / pi");
      expect(printNode(simplify("pi(2pi / pi^2)"))).toBe("2");

      expect(printNode(simplify("(-pi - 1) / -1"))).toBe("pi + 1");

      expect(printNode(simplify("(e + pi) / (e + pi)"))).toBe("1");
      expect(printNode(simplify("(pi - e) / (-e + pi)"))).toBe("1");
      expect(printNode(simplify("(pi - e) / (e - pi)"))).toBe("-1");

      expect(printNode(simplify("pi / e - pi / e"))).toBe("0");
      expect(printNode(simplify("pi / e + pi / e"))).toBe("2pi / e");

      expect(printNode(simplify("(pi + 1) / (pi + 1)"))).toBe("1");
      expect(printNode(simplify("(pi + 1.5) / (pi + 1.5)"))).toBe("1");
      expect(printNode(simplify("(pi + 1/2) / (pi + 1/2)"))).toBe("1");

      expect(printNode(simplify("(1 + pi + e) / (pi + e + 1)"))).toBe("1");

      expect(printNode(simplify("2(pi - e) - 2(-e + pi)"))).toBe("0");

      expect(printNode(simplify("pi^e * pi^-e"))).toBe("1");
      expect(printNode(simplify("e^pi * e^-pi"))).toBe("1");

      expect(printNode(simplify("2^e * 2^-e"))).toBe("1");
      expect(printNode(simplify("2^pi * 2^-pi"))).toBe("1");

      expect(printNode(simplify("e / (e / e^pi)"))).toBe("e^pi");
    });

    it("handles exponentiation of constants", () => {
      expect(printNode(simplify("pi^0"))).toBe("1");
      expect(printNode(simplify("e^0"))).toBe("1");

      expect(printNode(simplify("pi^1"))).toBe("pi");
      expect(printNode(simplify("e^1"))).toBe("e");

      expect(printNode(simplify("pi^2"))).toBe("pi^2");
      expect(printNode(simplify("e^2"))).toBe("e^2");

      expect(printNode(simplify("pi^-1"))).toBe("pi^-1");
      expect(printNode(simplify("e^-1"))).toBe("e^-1");

      expect(printNode(simplify("pi^-2"))).toBe("pi^-2");
      expect(printNode(simplify("e^-2"))).toBe("e^-2");

      expect(printNode(simplify("pi^e"))).toBe("pi^e");
      expect(printNode(simplify("e^pi"))).toBe("e^pi");

      expect(printNode(simplify("2^e"))).toBe("2^e");
      expect(printNode(simplify("2^pi"))).toBe("2^pi");

      expect(printNode(simplify("2pi^2"))).toBe("2pi^2");
      expect(printNode(simplify("-pi^2"))).toBe("-pi^2");

      expect(printNode(simplify("pi^(1/2)"))).toBe("sqrt(pi)");
      expect(simplify("pi^(1/2)").toString()).toBe("(pi ^ (1/2))");
      expect(printNode(simplify("pi^(2/3)"))).toBe("pi^(2/3)");

      expect(printNode(simplify("pi^1.5"))).toBe("pi^1.5");

      expect(printNode(simplify("(pi^2)^3"))).toBe("pi^6");

      expect(printNode(simplify("(pi^4)^(1/2)"))).toBe("pi^2");

      expect(printNode(simplify("1e2 / (1e2^pi)"))).toBe("100^(1 - pi)");
    });
  });

  describe("variables", () => {
    it("handles exponentiation", () => {
      expect(printNode(simplify("(-x)^2"))).toBe("x^2");
      expect(printNode(simplify("(-x)^3"))).toBe("-x^3");
    });

    it("handles fractional exponents", () => {
      expect(printNode(simplify("(x^2)^(1/2)"))).toBe("abs(x)");
      expect(printNode(simplify("(x^3)^(1/3)"))).toBe("x");
      expect(printNode(simplify("(x^4)^(1/4)"))).toBe("abs(x)");
      expect(printNode(simplify("(x^2)^(1/4)"))).toBe("sqrt(abs(x))");
      expect(printNode(simplify("(x^2)^(1/6)"))).toBe("abs(x)^(1/3)");
      expect(printNode(simplify("(x^6)^(1/2)"))).toBe("abs(x)^3");
    });

    it("handles exponentiation with multiplication and division", () => {
      expect(printNode(simplify("x^2 * x^-2"))).toBe("1");
      expect(printNode(simplify("2^x * 2^-x"))).toBe("1");
      expect(printNode(simplify("e^x * e^-x"))).toBe("1");

      expect(printNode(simplify("2^x * 3^x"))).toBe("6^x");
      expect(printNode(simplify("2^x / 3^x"))).toBe("(2/3)^x");
      expect(printNode(simplify("2^x / 3^-x"))).toBe("6^x");
      expect(printNode(simplify("2^x * 3^-x"))).toBe("(2/3)^x");

      expect(printNode(simplify("x^x * x^-x"))).toBe("x^x * x^(-x)");
      expect(printNode(simplify("(-2)^x * (-2)^-x"))).toBe(
        "(-2)^x * (-2)^(-x)",
      );
      expect(printNode(simplify("0^x * 0^-x"))).toBe("0^x * 0^(-x)");
      expect("2^x / 0^x").toBe("2^x / 0^x");
    });

    it("handles fractional exponents with subtraction", () => {
      expect(printNode(simplify("x^1.5 - x^1.5"))).toBe("0");
      expect(printNode(simplify("x^(3/2) - x^(3/2)"))).toBe("0");
      expect(printNode(simplify("x^1.5 - x^(3/2)"))).toBe("0");
    });

    it("handles division with subtraction", () => {
      expect(printNode(simplify("(a - b) / (b - a)"))).toBe("-1");
      expect(printNode(simplify("(2a - b) / (-2a + b)"))).toBe("-1");
      expect(printNode(simplify("(-2a + b) / (2a - b)"))).toBe("-1");
    });

    it("handles division with multiplications", () => {
      expect(printNode(simplify("2^x / 3^x"))).toBe("(2/3)^x");
    });

    it("handles addition and subtraction with multiplications", () => {
      expect(printNode(simplify("1 + a * b * c"))).toBe("1 + a * b * c");
      expect(printNode(simplify("1 - a * b * c"))).toBe("1 - a * b * c");
    });

    it("handles addition and subtraction with exponentiation", () => {
      expect(printNode(simplify("1 / e^(a + b)"))).toBe("e^(-a - b)");
    });
  });

  describe("functions", () => {
    it("handles functions", () => {
      const functions = new Set(["fn"]);
      expect(printNode(simplify("fn(1 + 1)", { functions }))).toBe("fn(2)");
      expect(printNode(simplify("fn(2 * 2, 5-3)", { functions }))).toBe(
        "fn(4, 2)",
      );
    });

    it("handles sqrt function", () => {
      expect(printNode(simplify("sqrt(pi)"))).toBe("sqrt(pi)");
      expect(printNode(simplify("sqrt(pi^2)"))).toBe("pi");
      expect(printNode(simplify("sqrt(pi)^2"))).toBe("pi");
      expect(printNode(simplify("sqrt(pi) * pi"))).toBe("pi^(3/2)");

      expect(printNode(simplify("sqrt(2pi)"))).toBe("sqrt(2) * sqrt(pi)");
      expect(printNode(simplify("sqrt(2pi) - sqrt(2) * sqrt(pi)"))).toBe("0");

      expect(printNode(simplify("sqrt(pi * e)"))).toBe("sqrt(pi) * sqrt(e)");

      expect(printNode(simplify("sqrt(2) * sqrt(2)"))).toBe("2");
      expect(printNode(simplify("sqrt(2)^2"))).toBe("2");
      expect(printNode(simplify("sqrt(2)"))).toBe("sqrt(2)");
      expect(printNode(simplify("2 / sqrt(2)"))).toBe("sqrt(2)");
      expect(printNode(simplify("-2 / sqrt(2)"))).toBe("-sqrt(2)");

      expect(printNode(simplify("sqrt(x)"))).toBe("sqrt(x)");
      expect(printNode(simplify("sqrt(x^2)"))).toBe("abs(x)");
      expect(printNode(simplify("sqrt(x^4)"))).toBe("x^2");
      expect(printNode(simplify("sqrt(x)^2"))).toBe("sqrt(x)^2");
      expect(printNode(simplify("sqrt(sqrt(x)^2)"))).toBe("sqrt(x)");
      expect(printNode(simplify("sqrt(x)^-1"))).toBe("x^(-1/2)");
      expect(printNode(simplify("sqrt(x) * sqrt(x)^3"))).toBe("sqrt(x)^4");
      expect(printNode(simplify("sqrt(x) / sqrt(x)^-1"))).toBe("sqrt(x)^2");

      expect(printNode(simplify("sqrt(2x)"))).toBe("sqrt(2) * sqrt(x)");
      expect(printNode(simplify("sqrt(2x) - sqrt(2) * sqrt(x)"))).toBe("0");

      expect(printNode(simplify("(1 / sqrt(x)) * sqrt(x)"))).toBe("1");

      expect(printNode(simplify("sqrt(a * b)"))).toBe("sqrt(a * b)");
    });

    it("handles abs function", () => {
      expect(printNode(simplify("abs(0)"))).toBe("0");
      expect(printNode(simplify("abs(2)"))).toBe("2");
      expect(printNode(simplify("abs(-2)"))).toBe("2");
      expect(printNode(simplify("abs(-0.5)"))).toBe("0.5");
      expect(printNode(simplify("abs(-1/2)"))).toBe("1/2");

      expect(printNode(simplify("abs(pi)"))).toBe("pi");
      expect(printNode(simplify("abs(-pi)"))).toBe("pi");
      expect(printNode(simplify("abs(pi + 1)"))).toBe("pi + 1");
      expect(printNode(simplify("abs(pi^2)"))).toBe("pi^2");
      expect(printNode(simplify("abs(pi)^2"))).toBe("pi^2");
      expect(printNode(simplify("abs(e^pi)"))).toBe("e^pi");
      expect(printNode(simplify("abs(abs(pi))"))).toBe("pi");
      expect(printNode(simplify("abs(pi) * abs(pi)"))).toBe("pi^2");

      expect(printNode(simplify("abs((-pi - e)^2)"))).toBe("(pi + e)^2");
      expect(printNode(simplify("abs((-pi - e)^3)"))).toBe("(pi + e)^3");

      expect(printNode(simplify("abs(x)"))).toBe("abs(x)");
      expect(printNode(simplify("abs(-x)"))).toBe("abs(x)");
      expect(printNode(simplify("abs(x + 1)"))).toBe("abs(x + 1)");
      expect(printNode(simplify("abs(x^2)"))).toBe("x^2");
      expect(printNode(simplify("abs(x^1e2)"))).toBe("x^100");
      expect(printNode(simplify("abs(2^x)"))).toBe("2^x");
      expect(printNode(simplify("abs(e^x)"))).toBe("e^x");
      expect(printNode(simplify("abs(x)^2"))).toBe("x^2");
      expect(printNode(simplify("abs(x) * abs(x)"))).toBe("x^2");
      expect(printNode(simplify("abs(x^4)"))).toBe("x^4");
      expect(printNode(simplify("abs(x)^4"))).toBe("x^4");
      expect(printNode(simplify("abs(x^x)"))).toBe("abs(x)^x");
      expect(printNode(simplify("(abs(x)^3)^2"))).toBe("x^6");
      expect(printNode(simplify("(abs(x^3))^2"))).toBe("x^6");
      expect(printNode(simplify("abs(abs(x))"))).toBe("abs(x)");
      expect(printNode(simplify("abs(-abs(x))"))).toBe("abs(x)");
      expect(printNode(simplify("abs(abs(x) + 1)"))).toBe("abs(x) + 1");
      expect(printNode(simplify("abs(2x)"))).toBe("2abs(x)");
      expect(printNode(simplify("abs(pi * x)"))).toBe("pi * abs(x)");
      expect(printNode(simplify("pi * abs(x / pi)"))).toBe("abs(x)");
      expect(printNode(simplify("abs(x / abs(x))"))).toBe("1");
      expect(printNode(simplify("abs(abs(x) / x)"))).toBe("1");
      expect(printNode(simplify("x^2 / abs(x)"))).toBe("abs(x)");
      expect(printNode(simplify("x^3 / abs(x)"))).toBe("x * abs(x)");

      const negativeXoptions = {
        constants: new Map([["x", "negative" as const]]),
      };
      expect(printNode(simplify("abs(x)", negativeXoptions))).toBe("-x");
      expect(printNode(simplify("abs(-x)", negativeXoptions))).toBe("-x");
      expect(printNode(simplify("abs(pi - x)", negativeXoptions))).toBe(
        "pi - x",
      );
      expect(printNode(simplify("abs(x - pi)", negativeXoptions))).toBe(
        "-x + pi",
      );
      expect(printNode(simplify("abs(x^2)", negativeXoptions))).toBe("x^2");
      expect(printNode(simplify("abs(x^3)", negativeXoptions))).toBe("-x^3");

      expect(printNode(simplify("abs(a * b)"))).toBe("abs(a) * abs(b)");
      expect(printNode(simplify("abs(a - b) - abs(b - a)"))).toBe("0");
      expect(printNode(simplify("abs(a - b) + abs(b - a)"))).toBe(
        "2abs(a - b)",
      );
      expect(printNode(simplify("abs(a - b) / abs(b - a)"))).toBe("1");

      expect(printNode(simplify("abs(5000!)"))).toBe("5000!");
    });

    it("handles sqrt function with abs function", () => {
      expect(printNode(simplify("abs(sqrt(x))"))).toBe("sqrt(x)");
      expect(printNode(simplify("abs(sqrt(-x))"))).toBe("sqrt(-x)");
    });

    it("handles floor and ceil functions", () => {
      expect(printNode(simplify("floor(0)"))).toBe("0");
      expect(printNode(simplify("ceil(0)"))).toBe("0");

      expect(printNode(simplify("floor(1)"))).toBe("1");
      expect(printNode(simplify("ceil(1)"))).toBe("1");

      expect(printNode(simplify("floor(1.5)"))).toBe("1");
      expect(printNode(simplify("ceil(1.5)"))).toBe("2");
      expect(printNode(simplify("floor(1.2e2)"))).toBe("120");
      expect(printNode(simplify("ceil(1.2e2)"))).toBe("120");

      expect(printNode(simplify("floor(-1.5)"))).toBe("-2");
      expect(printNode(simplify("ceil(-1.5)"))).toBe("-1");
      expect(printNode(simplify("floor(-1.2e2)"))).toBe("-120");
      expect(printNode(simplify("ceil(-1.2e2)"))).toBe("-120");

      expect(printNode(simplify("floor(3/2)"))).toBe("1");
      expect(printNode(simplify("ceil(3/2)"))).toBe("2");

      expect(printNode(simplify("floor(-3/2)"))).toBe("-2");
      expect(printNode(simplify("ceil(-3/2)"))).toBe("-1");

      expect(printNode(simplify("floor(x)"))).toBe("floor(x)");
      expect(printNode(simplify("ceil(x)"))).toBe("ceil(x)");

      expect(printNode(simplify("floor(floor(x))"))).toBe("floor(x)");
      expect(printNode(simplify("ceil(ceil(x))"))).toBe("ceil(x)");

      expect(printNode(simplify("ceil(floor(x))"))).toBe("floor(x)");
      expect(printNode(simplify("floor(ceil(x))"))).toBe("ceil(x)");

      expect(printNode(simplify("floor(floor(x) + floor(x))"))).toBe(
        "2floor(x)",
      );
      expect(printNode(simplify("ceil(ceil(x) + ceil(x))"))).toBe("2ceil(x)");

      expect(printNode(simplify("ceil(floor(x)^2)"))).toBe("floor(x)^2");
      expect(printNode(simplify("floor(ceil(x)^2)"))).toBe("ceil(x)^2");

      expect(printNode(simplify("ceil(floor(x)^-1)"))).toBe(
        "ceil(floor(x)^-1)",
      );
      expect(printNode(simplify("floor(ceil(x)^-1)"))).toBe(
        "floor(ceil(x)^-1)",
      );

      expect(printNode(simplify("floor(x + 1)"))).toBe("floor(x) + 1");
      expect(printNode(simplify("ceil(x + 1)"))).toBe("ceil(x) + 1");

      expect(printNode(simplify("floor(x + floor(x))"))).toBe("2floor(x)");
      expect(printNode(simplify("ceil(x + ceil(x))"))).toBe("2ceil(x)");

      expect(printNode(simplify("floor(x - floor(x))"))).toBe("0");
      expect(printNode(simplify("floor(x + ceil(-x))"))).toBe("0");

      expect(printNode(simplify("floor(x + ceil(x))"))).toBe(
        "floor(x) + ceil(x)",
      );
      expect(printNode(simplify("ceil(x + floor(x))"))).toBe(
        "ceil(x) + floor(x)",
      );

      expect(printNode(simplify("floor(x) + ceil(-x)"))).toBe("0");
      expect(printNode(simplify("floor(-x) + ceil(x)"))).toBe("0");

      expect(printNode(simplify("floor(2x) + ceil(-2x)"))).toBe("0");
      expect(printNode(simplify("floor(-2x) + ceil(2x)"))).toBe("0");

      expect(printNode(simplify("floor(a - b) + ceil(b - a)"))).toBe("0");
      expect(printNode(simplify("floor(a - b) / ceil(b - a)"))).toBe("-1");

      expect(printNode(simplify("floor(a + b) + ceil(-a - b)"))).toBe("0");
      expect(printNode(simplify("floor(-a - b) + ceil(a + b)"))).toBe("0");

      expect(printNode(simplify("floor(1 - x)"))).toBe("-ceil(x) + 1");
      expect(printNode(simplify("floor(1 - a - b)"))).toBe("-ceil(a + b) + 1");
      expect(printNode(simplify("2 - floor(-x + 2)"))).toBe("ceil(x)");

      expect(printNode(simplify("floor(5000!)"))).toBe("5000!");
      expect(printNode(simplify("ceil(5000!)"))).toBe("5000!");
    });

    it("handles floor and ceil functions with abs function", () => {
      expect(printNode(simplify("floor(abs(floor(x)))"))).toBe("abs(floor(x))");
      expect(printNode(simplify("ceil(abs(floor(x)))"))).toBe("abs(floor(x))");
      expect(printNode(simplify("ceil(abs(ceil(x)))"))).toBe("abs(ceil(x))");
      expect(printNode(simplify("floor(abs(ceil(x)))"))).toBe("abs(ceil(x))");

      expect(printNode(simplify("abs(floor(abs(x)))"))).toBe("floor(abs(x))");
      expect(printNode(simplify("abs(ceil(abs(x)))"))).toBe("ceil(abs(x))");

      expect(printNode(simplify("floor(2^abs(floor(x)))"))).toBe(
        "2^abs(floor(x))",
      );

      expect(printNode(simplify("abs(x)^(2floor(x))"))).toBe("x^(2floor(x))");

      expect(printNode(simplify("abs(floor(a - b)) - abs(ceil(b - a))"))).toBe(
        "0",
      );
    });

    it("handles ln, log and exp functions", () => {
      expect(printNode(simplify("exp(0)"))).toBe("1");
      expect(printNode(simplify("exp(1)"))).toBe("e");
      expect(printNode(simplify("exp(2)"))).toBe("e^2");

      expect(printNode(simplify("ln(1)"))).toBe("0");
      expect(printNode(simplify("ln(e)"))).toBe("1");
      expect(printNode(simplify("ln(e^2)"))).toBe("2");

      expect(printNode(simplify("ln(2)"))).toBe("log(2)");

      expect(printNode(simplify("log(1)"))).toBe("0");
      expect(printNode(simplify("log(e)"))).toBe("1");
      expect(printNode(simplify("log(e^2)"))).toBe("2");

      expect(printNode(simplify("log(2)"))).toBe("log(2)");

      expectUndefined("ln(0)").toMatchInlineSnapshot(`"log(0)"`);
      expectUndefined("ln(-1)").toMatchInlineSnapshot(`"log(-1)"`);

      expect(printNode(simplify("ln(exp(0))"))).toBe("0");
      expect(printNode(simplify("ln(exp(1))"))).toBe("1");
      expect(printNode(simplify("ln(exp(2))"))).toBe("2");

      expect(printNode(simplify("ln(exp(-1))"))).toBe("-1");
      expect(printNode(simplify("ln(exp(-2))"))).toBe("-2");

      expect(printNode(simplify("exp(ln(1))"))).toBe("1");
      expect(printNode(simplify("exp(ln(2))"))).toBe("2");
      expect(printNode(simplify("exp(ln(3))"))).toBe("3");

      expect(printNode(simplify("exp(3ln(2))"))).toBe("8");
      expect(printNode(simplify("exp(2ln(3))"))).toBe("9");
      expect(printNode(simplify("e^(-ln(4))"))).toBe("1/4");

      expect(printNode(simplify("3ln(2)"))).toBe("log(8)");
      expect(printNode(simplify("2ln(3)"))).toBe("log(9)");

      expect(printNode(simplify("2/3 * ln(7)"))).toBe("log(49)/3");
      expect(printNode(simplify("3/2 * ln(7)"))).toBe("log(343)/2");

      expect(printNode(simplify("ln(1/2)"))).toBe("-log(2)");
      expect(printNode(simplify("ln(1/7)"))).toBe("-log(7)");
      expect(printNode(simplify("-ln(7)"))).toBe("-log(7)");

      expect(printNode(simplify("-3ln(2)"))).toBe("-log(8)");
      expect(printNode(simplify("-2ln(3)"))).toBe("-log(9)");

      expect(printNode(simplify("3ln(1/2)"))).toBe("-log(8)");
      expect(printNode(simplify("2ln(1/3)"))).toBe("-log(9)");

      expect(printNode(simplify("ln(2/3)"))).toBe("log(2/3)");
      expect(printNode(simplify("ln(3/2)"))).toBe("log(3/2)");

      expect(printNode(simplify("e^(ln(2) * x)"))).toBe("2^x");

      expect(printNode(simplify("pi^log(2, pi)"))).toBe("2");

      expect(printNode(simplify("exp(ln(x))"))).toBe("e^log(x)");
      expect(printNode(simplify("ln(exp(x))"))).toBe("x");

      expect(printNode(simplify("exp(ln(abs(x)))"))).toBe("abs(x)");

      expect(printNode(simplify("log(2^x, 2)"))).toBe("x");

      expect(printNode(simplify("ln(2) + ln(pi)"))).toBe("log(2pi)");
      expect(printNode(simplify("ln(2pi)"))).toBe("log(2pi)");
      expect(printNode(simplify("ln(2) - ln(pi)"))).toBe("log(2pi^-1)");
      expect(printNode(simplify("ln(1/2) - ln(pi)"))).toBe("-log(2pi)");
      expect(printNode(simplify("ln(1/2) + ln(pi)"))).toBe("log(pi/2)");

      expect(printNode(simplify("ln(2) + ln(x)"))).toBe("log(2) + log(x)");

      expect(printNode(simplify("ln(2) + ln(3)"))).toBe("log(6)");
      expect(printNode(simplify("ln(10) - ln(5)"))).toBe("log(2)");

      expect(printNode(simplify("ln(pi^2)"))).toBe("2log(pi)");
      expect(printNode(simplify("ln(pi^3)"))).toBe("3log(pi)");
      expect(printNode(simplify("ln(x^4) - ln(x^2)"))).toBe("2log(abs(x))");

      expect(printNode(simplify("log(100, 10)"))).toBe("2");
      expect(printNode(simplify("ln(100) / ln(10)"))).toBe("2");

      expect(printNode(simplify("ln(8) / 3"))).toBe("log(2)");
      expect(printNode(simplify("2ln(8) / 3"))).toBe("log(4)");

      expect(printNode(simplify("log(2, 8)"))).toBe("1/3");
      expect(printNode(simplify("log(2, 1/8)"))).toBe("-1/3");
      expect(printNode(simplify("log(8, 2)"))).toBe("3");
      expect(printNode(simplify("log(1/8, 2)"))).toBe("-3");

      expect(printNode(simplify("log(2)/2"))).toBe("log(2)/2");
      expect(printNode(simplify("log(sqrt(2))"))).toBe("log(2)/2");

      expect(printNode(simplify("log(sqrt(2)/2)"))).toBe("-log(2)/2");
      expect(printNode(simplify("log(1/sqrt(2))"))).toBe("-log(2)/2");
      expect(printNode(simplify("log(1/2)/2"))).toBe("-log(2)/2");
      expect(printNode(simplify("0.5log(0.5)"))).toBe("-0.5log(2)");

      expect(printNode(simplify("-log(sqrt(2)/2)"))).toBe("log(2)/2");
      expect(printNode(simplify("-log(1/sqrt(2))"))).toBe("log(2)/2");
      expect(printNode(simplify("-log(1/2)/2"))).toBe("log(2)/2");
      expect(printNode(simplify("-0.5log(0.5)"))).toBe("0.5log(2)");
      expect(printNode(simplify("log(0.5) * -0.5"))).toBe("0.5log(2)");

      expect(printNode(simplify("log(1, 2)"))).toBe("0");

      expect(printNode(simplify("ln(a) + ln(b)"))).toBe("log(a) + log(b)");

      expect(printNode(simplify("ln(pi) + ln(abs(x))"))).toBe(
        "log(pi * abs(x))",
      );
      expect(printNode(simplify("ln(pi * abs(x))"))).toBe("log(pi * abs(x))");

      expect(printNode(simplify("ln(2e)"))).toBe("log(2) + 1");
      expect(printNode(simplify("ln(2e * pi)"))).toBe("1 + log(2pi)");

      expectUndefined("log(8, -2)").toMatchInlineSnapshot(`"log(8) / log(-2)"`);
      expectUndefined("log(-8, 2)").toMatchInlineSnapshot(`"log(-8) / log(2)"`);

      expectUndefined("log(2, 1)").toMatchInlineSnapshot(`"log(2) / 0"`);
    });

    it("handles re, im and conj functions", () => {
      expect(printNode(simplify("re(0)"))).toBe("0");
      expect(printNode(simplify("re(3)"))).toBe("3");
      expect(printNode(simplify("re(x)"))).toBe("x");
      expect(printNode(simplify("re(a^b)"))).toBe("re(a^b)");

      expect(printNode(simplify("im(0)"))).toBe("0");
      expect(printNode(simplify("im(3)"))).toBe("0");
      expect(printNode(simplify("im(x)"))).toBe("0");
      expect(printNode(simplify("im(a^b)"))).toBe("im(a^b)");

      expect(printNode(simplify("conj(0)"))).toBe("0");
      expect(printNode(simplify("conj(3)"))).toBe("3");
      expect(printNode(simplify("conj(x)"))).toBe("x");
      expect(printNode(simplify("conj(x * y)"))).toBe("x * y");
      expect(printNode(simplify("conj(a^b)"))).toBe("conj(a^b)");
    });

    it("handles re, im and conj functions with abs function", () => {
      expect(printNode(simplify("re(abs(a)^b)"))).toBe("abs(a)^b");
      expect(printNode(simplify("im(abs(a)^b)"))).toBe("0");
    });

    it("handles sin, cos and tan functions", () => {
      expect(printNode(simplify("sin(0)"))).toBe("0");
      expect(printNode(simplify("cos(0)"))).toBe("1");
      expect(printNode(simplify("tan(0)"))).toBe("0");

      expect(printNode(simplify("sin(pi)"))).toBe("0");
      expect(printNode(simplify("cos(pi)"))).toBe("-1");
      expect(printNode(simplify("tan(pi)"))).toBe("0");

      expect(printNode(simplify("sin(-pi)"))).toBe("0");
      expect(printNode(simplify("cos(-pi)"))).toBe("-1");
      expect(printNode(simplify("tan(-pi)"))).toBe("0");

      expect(printNode(simplify("sin(2pi)"))).toBe("0");
      expect(printNode(simplify("cos(2pi)"))).toBe("1");
      expect(printNode(simplify("tan(2pi)"))).toBe("0");

      expect(printNode(simplify("sin(pi/2)"))).toBe("1");
      expect(printNode(simplify("cos(pi/2)"))).toBe("0");
      expect(printNode(simplify("tan(pi/2)"))).toBe("undefined");

      expect(printNode(simplify("sin(-pi/2)"))).toBe("-1");
      expect(printNode(simplify("cos(-pi/2)"))).toBe("0");
      expect(printNode(simplify("tan(-pi/2)"))).toBe("undefined");

      expect(printNode(simplify("sin(3pi/2)"))).toBe("-1");
      expect(printNode(simplify("cos(3pi/2)"))).toBe("0");
      expect(printNode(simplify("tan(3pi/2)"))).toBe("undefined");

      expect(printNode(simplify("sin(1e100pi)"))).toBe("0");
      expect(printNode(simplify("cos(1e100pi)"))).toBe("1");
      expect(printNode(simplify("tan(1e100pi)"))).toBe("0");

      expect(printNode(simplify("sin(pi/6)"))).toBe("1/2");
      expect(printNode(simplify("cos(pi/6)"))).toBe("sqrt(3)/2");
      expect(printNode(simplify("tan(pi/6)"))).toBe("sqrt(3)/3");

      expect(printNode(simplify("sin(pi/4)"))).toBe("sqrt(2)/2");
      expect(printNode(simplify("cos(pi/4)"))).toBe("sqrt(2)/2");
      expect(printNode(simplify("tan(pi/4)"))).toBe("1");

      expect(printNode(simplify("sin(pi/3)"))).toBe("sqrt(3)/2");
      expect(printNode(simplify("cos(pi/3)"))).toBe("1/2");
      expect(printNode(simplify("tan(pi/3)"))).toBe("sqrt(3)");

      expect(printNode(simplify("sin(2pi/3)"))).toBe("sqrt(3)/2");
      expect(printNode(simplify("cos(2pi/3)"))).toBe("-1/2");
      expect(printNode(simplify("tan(2pi/3)"))).toBe("-sqrt(3)");

      expect(printNode(simplify("sin(3pi/4)"))).toBe("sqrt(2)/2");
      expect(printNode(simplify("cos(3pi/4)"))).toBe("-sqrt(2)/2");
      expect(printNode(simplify("tan(3pi/4)"))).toBe("-1");

      expect(printNode(simplify("sin(5pi/6)"))).toBe("1/2");
      expect(printNode(simplify("cos(5pi/6)"))).toBe("-sqrt(3)/2");
      expect(printNode(simplify("tan(5pi/6)"))).toBe("-sqrt(3)/3");

      expect(printNode(simplify("sin(pi/7)"))).toBe("sin(pi/7)");
      expect(printNode(simplify("cos(pi/7)"))).toBe("cos(pi/7)");
      expect(printNode(simplify("tan(pi/7)"))).toBe("tan(pi/7)");

      expect(printNode(simplify("sin(x)^2 + cos(x)^2"))).toBe("1");
      expect(printNode(simplify("cos(x)^2 + sin(x)^2"))).toBe("1");
      expect(printNode(simplify("sin(x)^2 + 1 + cos(x)^2"))).toBe("2");
      expect(printNode(simplify("cos(x)^2 + 1 + sin(x)^2"))).toBe("2");
      expect(printNode(simplify("3sin(2x)^2 + 3cos(2x)^2"))).toBe("3");

      expect(printNode(simplify("sin(x) / cos(x)"))).toBe("tan(x)");
      expect(printNode(simplify("cos(x) * tan(x)"))).toBe("sin(x)");
      expect(printNode(simplify("tan(x) * cos(x)"))).toBe("sin(x)");
      expect(printNode(simplify("sin(x) / tan(x)"))).toBe("cos(x)");

      expect(printNode(simplify("sin(a) / cos(b)"))).toBe("sin(a) / cos(b)");

      expect(printNode(simplify("sin(-x)"))).toBe("-sin(x)");
      expect(printNode(simplify("cos(-x)"))).toBe("cos(x)");
      expect(printNode(simplify("tan(-x)"))).toBe("-tan(x)");

      expect(printNode(simplify("sin(x) + sin(-x)"))).toBe("0");
      expect(printNode(simplify("cos(x) - cos(-x)"))).toBe("0");
      expect(printNode(simplify("tan(x) + tan(-x)"))).toBe("0");

      expect(printNode(simplify("sin(-a - b)"))).toBe("-sin(a + b)");
      expect(printNode(simplify("cos(-a - b)"))).toBe("cos(a + b)");
      expect(printNode(simplify("tan(-a - b)"))).toBe("-tan(a + b)");

      expect(printNode(simplify("sin(a - b) + sin(b - a)"))).toBe("0");
      expect(printNode(simplify("cos(a - b) - cos(b - a)"))).toBe("0");
      expect(printNode(simplify("tan(a - b) + tan(b - a)"))).toBe("0");

      expect(printNode(simplify("sin(a - b) / cos(b - a)"))).toBe("tan(a - b)");
      expect(printNode(simplify("tan(a - b) * cos(b - a)"))).toBe("sin(a - b)");
      expect(printNode(simplify("sin(a - b) / tan(b - a)"))).toBe(
        "-cos(a - b)",
      );
      expect(printNode(simplify("cos(a - b) * tan(b - a)"))).toBe(
        "-sin(a - b)",
      );

      expect(printNode(simplify("sqrt(sin(x)^2)"))).toBe("abs(sin(x))");
      expect(printNode(simplify("sqrt(cos(x)^2)"))).toBe("abs(cos(x))");
      expect(printNode(simplify("sqrt(tan(x)^2)"))).toBe("abs(tan(x))");
    });

    it("handles sin, cos and tan functions with abs function", () => {
      expect(printNode(simplify("abs(sin(a - b)) - abs(sin(b - a))"))).toBe(
        "0",
      );
      expect(printNode(simplify("abs(cos(a - b)) - abs(cos(b - a))"))).toBe(
        "0",
      );
      expect(printNode(simplify("abs(tan(a - b)) - abs(tan(b - a))"))).toBe(
        "0",
      );
    });
  });

  describe("complex domain", () => {
    const options = { complex: true };
    const realXOptions = {
      complex: true,
      constants: new Map([["x", "real" as const]]),
    };

    it("handles i", () => {
      expect(printNode(simplify("i", options))).toBe("i");

      expectUndefined("i").toMatchInlineSnapshot(`"i"`);
      expectUndefined("i^2").toMatchInlineSnapshot(`"i^2"`);
    });

    it("handles exponentiation of i", () => {
      expect(printNode(simplify("i^2", options))).toBe("-1");
      expect(printNode(simplify("i^3", options))).toBe("-i");
      expect(printNode(simplify("i^4", options))).toBe("1");

      expect(printNode(simplify("i^5", options))).toBe("i");
      expect(printNode(simplify("i^6", options))).toBe("-1");
      expect(printNode(simplify("i^7", options))).toBe("-i");
      expect(printNode(simplify("i^8", options))).toBe("1");

      expect(printNode(simplify("i^1e2", options))).toBe("1");

      expect(printNode(simplify("i^-1", options))).toBe("-i");
      expect(printNode(simplify("i^-2", options))).toBe("-1");
      expect(printNode(simplify("i^-3", options))).toBe("i");
      expect(printNode(simplify("i^-4", options))).toBe("1");

      expect(printNode(simplify("i^1e20000", options))).toBe("1");

      expect(printNode(simplify("(2i)^2", options))).toBe("-4");
      expect(printNode(simplify("(2i)^3", options))).toBe("-8i");
      expect(printNode(simplify("(2i)^4", options))).toBe("16");

      expect(printNode(simplify("(-i)^2", options))).toBe("-1");
      expect(printNode(simplify("(-i)^3", options))).toBe("i");
    });

    it("handles exponentiation of i to a fractional power", () => {
      expect(printNode(simplify("i^0.17", options))).toBe("i^0.17");
      expect(printNode(simplify("i^1.7", options))).toBe("i^1.7");
      expect(printNode(simplify("i^(1/7)", options))).toBe("i^(1/7)");
    });

    it("handles division by i", () => {
      expect(printNode(simplify("pi / -i", options))).toBe("pi * i");
      expect(printNode(simplify("-pi / i", options))).toBe("pi * i");
      expect(printNode(simplify("pi / i", options))).toBe("-pi * i");
      expect(printNode(simplify("-pi / -i", options))).toBe("-pi * i");
      expect(printNode(simplify("pi / 2i", options))).toBe("-pi/2 * i");
    });

    it("handles multiplication of complex numbers", () => {
      expect(printNode(simplify("2(1 + i)", options))).toBe("2 + 2i");
      expect(printNode(simplify("i(2 - 2i)", options))).toBe("2 + 2i");
      expect(printNode(simplify("(1 + 2i)(3 + i)", options))).toBe("1 + 7i");
      expect(printNode(simplify("(1 + i)(1 - i)", options))).toBe("2");
      expect(printNode(simplify("(1 + i)(1 + i)", options))).toBe("2i");
      expect(printNode(simplify("(3 + 2i)(2 + 3i)", options))).toBe("13i");

      expect(
        printNode(simplify("sqrt(2) * (sqrt(2) + sqrt(-2))", options)),
      ).toBe("2 + 2i");
    });

    it("handles division of complex numbers", () => {
      expect(printNode(simplify("(2 + 2i) / 2", options))).toBe("1 + i");
      expect(printNode(simplify("2 / (1 + i)", options))).toBe("1 - i");
    });

    it("handles exponentiation in complex domain", () => {
      expect(printNode(simplify("(-z)^2", options))).toBe("z^2");
      expect(printNode(simplify("(-z)^3", options))).toBe("-z^3");

      expect(printNode(simplify("0^z * 0^-z", options))).not.toBe("1");
    });

    it("handles fractional exponents in complex domain", () => {
      expect(printNode(simplify("(z^(1/2))^2", options))).toBe("z");
      expect(printNode(simplify("(z^2)^(1/2)", options))).toBe("sqrt(z^2)");
      expect(printNode(simplify("(z^3)^(1/3)", options))).toBe("(z^3)^(1/3)");

      expect(printNode(simplify("216^(4/3)", options))).toBe("1296");
      expect(printNode(simplify("32^-0.2", options))).toBe("1/2");

      expect(printNode(simplify("(-4)^(3/2)", options))).toBe("-8i");

      expect(printNode(simplify("(-8)^(1/3)", options))).toBe("2 * (-1)^(1/3)");

      expect(printNode(simplify("(-1/2)^(-5/2)", options))).toBe(
        "-4sqrt(2) * i",
      );
      expect(printNode(simplify("(-0.5)^-2.5", options))).toBe("-4sqrt(2) * i");
    });

    it("handles sqrt function in complex domain", () => {
      expect(printNode(simplify("sqrt(-1) * sqrt(-1)", options))).toBe("-1");
      expect(printNode(simplify("sqrt(-1) * -sqrt(-1)", options))).toBe("1");
      expect(printNode(simplify("sqrt(-1)^4", options))).toBe("1");

      expect(printNode(simplify("sqrt(pi^2)", options))).toBe("pi");

      expect(printNode(simplify("sqrt(z)^2", options))).toBe("z");
      expect(printNode(simplify("sqrt(sqrt(z)^2)"))).toBe("sqrt(z)");
      expect(printNode(simplify("sqrt(z^2)", options))).toBe("sqrt(z^2)");
      expect(printNode(simplify("sqrt(z^4)", options))).toBe("sqrt(z^4)");

      expect(printNode(simplify("sqrt(-1)", options))).toBe("i");
      expect(printNode(simplify("sqrt(-4)", options))).toBe("2i");
      expect(printNode(simplify("sqrt(-16)", options))).toBe("4i");

      expect(printNode(simplify("sqrt(x^2)", realXOptions))).toBe("abs(x)");
      expect(
        printNode(
          simplify("sqrt(x^2)", {
            complex: true,
            constants: new Map([["x", "positive"]]),
          }),
        ),
      ).toBe("x");
      expect(
        printNode(
          simplify("sqrt(x^2)", {
            complex: true,
            constants: new Map([["x", "negative"]]),
          }),
        ),
      ).toBe("-x");

      expect(printNode(simplify("sqrt(2sqrt(2) - 3)", options))).toBe(
        "sqrt(2) * i - i",
      );
    });

    it("handles abs function in complex domain", () => {
      expect(printNode(simplify("abs(pi)", options))).toBe("pi");
      expect(printNode(simplify("abs(e^pi)", options))).toBe("e^pi");

      expect(printNode(simplify("abs(z)^2", options))).toBe("abs(z)^2");
      expect(printNode(simplify("abs(z^2)", options))).toBe("abs(z)^2");
      expect(printNode(simplify("abs(z) * abs(z)", options))).toBe("abs(z)^2");
      expect(printNode(simplify("abs(2^z)", options))).toBe("abs(2^z)");
      expect(printNode(simplify("abs(e^z)", options))).toBe("abs(e^z)");
      expect(printNode(simplify("abs(z^z)", options))).toBe("abs(z^z)");
      expect(printNode(simplify("abs(abs(z))", options))).toBe("abs(z)");
      expect(printNode(simplify("abs(-abs(z))", options))).toBe("abs(z)");
      expect(printNode(simplify("abs(abs(z) + 1)", options))).toBe(
        "abs(z) + 1",
      );
      expect(printNode(simplify("abs(2z)", options))).toBe("2abs(z)");
      expect(printNode(simplify("abs(pi * z)", options))).toBe("pi * abs(z)");
      expect(printNode(simplify("z^2 / abs(z)", options))).toBe("z^2 / abs(z)");
      expect(printNode(simplify("z^3 / abs(z)", options))).toBe("z^3 / abs(z)");
      expect(printNode(simplify("abs(z / abs(z))", options))).toBe("1");
      expect(printNode(simplify("abs(abs(z) / z)", options))).toBe("1");

      expect(printNode(simplify("abs(i)", options))).toBe("1");
      expect(printNode(simplify("abs(-i)", options))).toBe("1");
      expect(printNode(simplify("abs(2i)", options))).toBe("2");
      expect(printNode(simplify("abs(-2i)", options))).toBe("2");

      expect(printNode(simplify("abs(3 + 4i)", options))).toBe("5");
      expect(printNode(simplify("abs(3 - 4i)", options))).toBe("5");
      expect(printNode(simplify("abs(4i - 3)", options))).toBe("5");

      expect(printNode(simplify("abs(sqrt(3) + i)", options))).toBe("2");
      expect(printNode(simplify("abs(sqrt(3) - i)", options))).toBe("2");
      expect(printNode(simplify("abs(i - sqrt(3))", options))).toBe("2");

      expect(printNode(simplify("abs(1 + i)", options))).toBe("sqrt(2)");

      expect(printNode(simplify("abs((1 + 2i)^2)", options))).toBe("5");

      expect(printNode(simplify("abs(x + 1)", realXOptions))).toBe(
        "abs(x + 1)",
      );

      expect(printNode(simplify("abs(a - b) / abs(b - a)", options))).toBe("1");
    });

    it("handles sqrt function with abs function in complex domain", () => {
      expect(printNode(simplify("abs(sqrt(z))", options))).toBe("sqrt(abs(z))");
      expect(printNode(simplify("abs(sqrt(x))", realXOptions))).toBe("sqrt(x)");
    });

    it("handles ln, log and exp functions in complex domain", () => {
      expect(printNode(simplify("exp(ln(z))", options))).toBe("z");
      expect(printNode(simplify("ln(exp(z))", options))).toBe("log(e^z)");

      expect(printNode(simplify("pi^log(z, pi)", options))).toBe("z");

      expect(printNode(simplify("ln(exp(abs(z)))", options))).toBe("abs(z)");

      expect(printNode(simplify("ln(exp(-1))", options))).toBe("-1");
      expect(printNode(simplify("ln(exp(-2))", options))).toBe("-2");

      expect(printNode(simplify("e^(ln(2) * z)", options))).toBe("2^z");

      expect(printNode(simplify("-2 * ln(-2e1000000)", options))).toBe(
        "-log(4e2000000)",
      );

      expect(printNode(simplify("exp(i * pi)", options))).toBe("-1");
      expect(printNode(simplify("exp(2i * pi)", options))).toBe("1");

      expect(printNode(simplify("exp(i/2 * pi)", options))).toBe("i");
    });

    it("handles re, im and conj functions in complex domain", () => {
      expect(printNode(simplify("re(3)", options))).toBe("3");
      expect(printNode(simplify("re(4i)", options))).toBe("0");
      expect(printNode(simplify("re(3 + 4i)", options))).toBe("3");
      expect(printNode(simplify("re(z)", options))).toBe("re(z)");
      expect(printNode(simplify("re(-z)", options))).toBe("-re(z)");
      expect(printNode(simplify("re(2z)", options))).toBe("2re(z)");
      expect(printNode(simplify("re(z * i)", options))).toBe("-im(z)");
      expect(printNode(simplify("re(z + 2)", options))).toBe("re(z) + 2");
      expect(printNode(simplify("re(z + 2i)", options))).toBe("re(z)");
      expect(printNode(simplify("re(a + b)", options))).toBe("re(a) + re(b)");

      expect(printNode(simplify("im(3)", options))).toBe("0");
      expect(printNode(simplify("im(4i)", options))).toBe("4");
      expect(printNode(simplify("im(3 + 4i)", options))).toBe("4");
      expect(printNode(simplify("im(z)", options))).toBe("im(z)");
      expect(printNode(simplify("im(-z)", options))).toBe("-im(z)");
      expect(printNode(simplify("im(2z)", options))).toBe("2im(z)");
      expect(printNode(simplify("im(z * i)", options))).toBe("re(z)");
      expect(printNode(simplify("im(z + 2)", options))).toBe("im(z)");
      expect(printNode(simplify("im(z + 2i)", options))).toBe("im(z) + 2");
      expect(printNode(simplify("im(a + b)", options))).toBe("im(a) + im(b)");

      expect(printNode(simplify("conj(3)", options))).toBe("3");
      expect(printNode(simplify("conj(4i)", options))).toBe("-4i");
      expect(printNode(simplify("conj(3 + 4i)", options))).toBe("3 - 4i");
      expect(printNode(simplify("conj(z)", options))).toBe("conj(z)");
      expect(printNode(simplify("conj(-z)", options))).toBe("-conj(z)");
      expect(printNode(simplify("conj(2z)", options))).toBe("2conj(z)");
      expect(printNode(simplify("conj(z + 2)", options))).toBe("conj(z) + 2");
      expect(printNode(simplify("conj(z + 2i)", options))).toBe("conj(z) - 2i");
      expect(printNode(simplify("conj(a * b)", options))).toBe(
        "conj(a) * conj(b)",
      );
      expect(printNode(simplify("conj(a + b)", options))).toBe(
        "conj(a) + conj(b)",
      );

      expect(printNode(simplify("re(re(z))", options))).toBe("re(z)");
      expect(printNode(simplify("re(im(z))", options))).toBe("im(z)");
      expect(printNode(simplify("re(conj(z))", options))).toBe("re(z)");

      expect(printNode(simplify("im(re(z))", options))).toBe("0");
      expect(printNode(simplify("im(im(z))", options))).toBe("0");
      expect(printNode(simplify("im(conj(z))", options))).toBe("-im(z)");

      expect(printNode(simplify("conj(re(z))", options))).toBe("re(z)");
      expect(printNode(simplify("conj(im(z))", options))).toBe("im(z)");
      expect(printNode(simplify("conj(conj(z))", options))).toBe("z");

      expect(printNode(simplify("im(-conj(z))", options))).toBe("im(z)");
      expect(printNode(simplify("conj(-conj(z))", options))).toBe("-z");

      expect(printNode(simplify("(re(z)^2)^(1/3)", options))).toBe(
        "(re(z)^2)^(1/3)",
      );
    });

    it("handles re, im and conj functions with abs function in complex domain", () => {
      expect(printNode(simplify("re(abs(z))", options))).toBe("abs(z)");
      expect(printNode(simplify("im(abs(z))", options))).toBe("0");
      expect(printNode(simplify("conj(abs(z))", options))).toBe("abs(z)");

      expect(printNode(simplify("abs(re(z))", options))).toBe("abs(re(z))");
      expect(printNode(simplify("abs(im(z))", options))).toBe("abs(im(z))");
      expect(printNode(simplify("abs(conj(z))", options))).toBe("abs(z)");
    });
  });
});
