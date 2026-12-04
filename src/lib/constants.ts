import { Fraction, Integer, SymbolNode } from "./nodes";

export const ZERO: Integer = new Integer(0);
export const ONE: Integer = new Integer(1);
export const TWO: Integer = new Integer(2n);
export const MINUS_ONE: Integer = new Integer(-1);
export const HALF: Fraction = new Fraction(1n, 2n);
export const I: SymbolNode<"i"> = new SymbolNode("i");
export const E: SymbolNode<"e"> = new SymbolNode("e");
