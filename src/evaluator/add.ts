import { isZero } from "#lib/assertions";
import { isEqual, isNegateEqual } from "#lib/equality";

import type { Term } from "./ast";
import { extractFactors } from "./ast";
import { evaluateNumericBinary, evaluateNumericMultiply } from "./numeric";

export function addTerms(terms: Term[]): Term[] {
  const output: Term[] = [];

  for (const term of terms) {
    if (isZero(term.coeff)) continue;
    let mergedWithExisting = false;

    for (let i = 0; i < output.length; i++) {
      const existing = output[i]!;

      const sameBody = isEqual(existing.body, term.body);
      const negBody = !sameBody && isNegateEqual(existing.body, term.body);

      if (sameBody || negBody) {
        const merged = evaluateNumericBinary(
          existing.coeff,
          term.coeff,
          sameBody ? "ADD" : "SUBTRACT",
        );
        if (!merged) continue;
        if (isZero(merged)) output.splice(i, 1);
        else existing.coeff = merged;
        mergedWithExisting = true;
        break;
      }

      if (existing.body.type === "DECIMAL" && term.body.type === "DECIMAL") {
        const a = evaluateNumericMultiply(existing.coeff, existing.body);
        const b = evaluateNumericMultiply(term.coeff, term.body);
        const merged = a && b ? evaluateNumericBinary(a, b, "ADD") : null;
        if (!merged) continue;
        output.splice(i, 1);
        if (!isZero(merged)) terms.push(extractFactors(merged));
        mergedWithExisting = true;
        break;
      }
    }

    if (!mergedWithExisting) output.push(term);
  }

  return output;
}
