import { isEqual } from "#lib/equality";
import { isZero } from "#lib/shared";

import type { Term } from "./ast";
import { evaluateNumericBinary } from "./numeric";

export function addTerms(terms: Term[]): Term[] {
  const output: Term[] = [];

  for (const term of terms) {
    if (isZero(term.coeff)) continue;
    let mergedWithExisting = false;

    for (let i = 0; i < output.length; i++) {
      const existing = output[i]!;

      if (isEqual(existing.body, term.body)) {
        const merged = evaluateNumericBinary(existing.coeff, term.coeff, "ADD");
        if (!merged) continue;
        if (isZero(merged)) output.splice(i, 1);
        else existing.coeff = merged;
        mergedWithExisting = true;
        break;
      }
    }

    if (!mergedWithExisting) output.push(term);
  }

  return output;
}
