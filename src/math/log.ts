import { gcd } from "./gcd";
import { extractPerfectPower } from "./iroot";

export type Rational = {
  readonly numerator: bigint;
  readonly denominator: bigint;
};

export function log(x: Rational, base: Rational): Rational | null {
  const [xn, xd] = [x.numerator, x.denominator];
  const [bn, bd] = [base.numerator, base.denominator];

  const nPow = extractPerfectPower(bn);
  const dPow = bd === 1n ? { base: 1n, exp: 0n } : extractPerfectPower(bd);
  const q = gcd(nPow.exp, dPow.exp);
  const rn = nPow.base ** (nPow.exp / q);
  const rd = dPow.base ** (dPow.exp / q);

  let p = 0n;
  let curN = xn;
  let curD = xd;
  while (curN > 1n || curD > 1n) {
    if (curN % rn !== 0n || curD % rd !== 0n) return null;
    curN /= rn;
    curD /= rd;
    p++;
  }

  return { numerator: p, denominator: q };
}
