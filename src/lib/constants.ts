import { Fraction, Integer, Power, SymbolNode } from "./nodes";

export const ZERO: Integer = new Integer(0);
export const ONE: Integer = new Integer(1);
export const TWO: Integer = new Integer(2);
export const THREE: Integer = new Integer(3);
export const MINUS_ONE: Integer = new Integer(-1);

export const HALF: Fraction = new Fraction(1n, 2n);

export const SQRT_THREE: Power = new Power(THREE, HALF);

export const I: SymbolNode<"i"> = new SymbolNode("i");
export const E: SymbolNode<"e"> = new SymbolNode("e");
