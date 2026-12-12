import { fraction, int } from "./convert";
import { NumericalNode, Power, SymbolNode } from "./nodes";

export const ZERO: NumericalNode = int(0n);
export const ONE: NumericalNode = int(1n);
export const TWO: NumericalNode = int(2n);
export const THREE: NumericalNode = int(3n);
export const MINUS_ONE: NumericalNode = int(-1n);

export const HALF: NumericalNode = fraction(1n, 2n);

export const SQRT_THREE: Power = new Power(THREE, HALF);

export const I: SymbolNode<"i"> = new SymbolNode("i");
export const E: SymbolNode<"e"> = new SymbolNode("e");
