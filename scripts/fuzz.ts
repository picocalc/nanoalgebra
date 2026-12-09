import { parseArgs } from "node:util";

import { isEqual } from "#lib/equality";
import type { TreeNode } from "#lib/nodes";
import { simplify, functions, printNode } from "#src";

const OPS = ["+", "-", "*", "/", "^", "%"];
const CONSTS = ["pi", "e"];
const SEMANTIC_VAR = "var";
const MULTI_VARS = ["x", "y"];
const NUMS = [
  "0",
  "0.5",
  "1",
  "1.5",
  "2",
  "2.5",
  "5",
  "7",
  "10",
  "(-0.5)",
  "(-1)",
  "(-2)",
  "(-2.5)",
  "(-5)",
  "1e2",
  "1e200000",
];
const FUNCS = Array.from(functions);

function getRandomItem<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

function generateRandomExpr(depth: number, vars: string[]): string {
  if (depth <= 0 || Math.random() < 0.35) {
    if (Math.random() < 0.5) return getRandomItem(vars);
    return getRandomItem(NUMS);
  }

  if (Math.random() < 0.15) return `(-${generateRandomExpr(depth - 1, vars)})`;

  if (Math.random() < 0.2) {
    const func = getRandomItem(FUNCS);
    return `${func}(${generateRandomExpr(depth - 1, vars)})`;
  }

  const left = generateRandomExpr(depth - 1, vars);
  const right = generateRandomExpr(depth - 1, vars);
  const op = getRandomItem(OPS);

  return `(${left} ${op} ${right})`;
}

function substituteVar(exprStr: string, varName: string, replacement: string) {
  const formatted = `(${replacement})`;
  return exprStr.replaceAll(varName, formatted);
}

function fuzz(
  options: { iterations: number; depth: number; checkSemantic: boolean },
  method: (input: string) => TreeNode,
) {
  const { iterations, depth, checkSemantic } = options;
  const vars = checkSemantic
    ? [...CONSTS, SEMANTIC_VAR]
    : [...CONSTS, ...MULTI_VARS];
  let passed = 0;
  const failures = [];

  console.log(`Starting fuzz test (depth ${depth}, ${iterations} runs)...`);

  for (let i = 0; i < iterations; i++) {
    const input = generateRandomExpr(depth, vars);
    const iteration = i + 1;

    let pass = 0;
    const start = performance.now();
    try {
      pass++;
      const pass1 = printNode(method(input));
      const middle = performance.now();
      if (middle - start > 300) {
        const diff = middle - start;
        console.log({
          iteration,
          diff,
          start,
          middle,
          input,
        });
      }
      pass++;
      const pass2 = printNode(method(pass1));
      const end = performance.now();
      const diff = end - start;
      if (diff > 700) {
        console.log({
          iteration,
          diff,
          start,
          middle,
          end,
          input,
        });
      }

      if (pass1 !== pass2) {
        failures.push({
          iteration,
          type: "NON_IDEMPOTENT",
          input,
          pass1,
          pass2,
        });
      } else if (checkSemantic && input.includes(SEMANTIC_VAR)) {
        const val = getRandomItem(NUMS);

        pass++;
        const rawSubst = substituteVar(input, SEMANTIC_VAR, val);
        const simplifiedSubst = substituteVar(pass1, SEMANTIC_VAR, val);

        const expectedRaw = method(rawSubst);
        const expected = printNode(expectedRaw);
        const actualRaw = method(simplifiedSubst);
        const actual = printNode(actualRaw);

        // Ignore removable singularities (e.g., var/var -> 1 evaluated at var = 0)
        const hasSingularity = expectedRaw.type === "UNDEFINED";

        if (!hasSingularity && !isEqual(expectedRaw, actualRaw)) {
          failures.push({
            iteration,
            type: "SEMANTIC_MISMATCH",
            substitution: val,
            input,
            pass1,
            expected,
            actual,
          });
          continue;
        }

        passed++;
      } else {
        passed++;
      }
    } catch (err) {
      const end = performance.now();
      const diff = end - start;
      failures.push({
        iteration,
        type: "CRASH",
        pass,
        input,
        diff,
        error: String(err),
      });
    }
  }

  console.log(`\n--- Fuzz Results ---`);
  console.log(`Passed: ${passed}/${iterations}`);
  console.log(`Failures: ${failures.length}`);

  return failures;
}

const { values } = parseArgs({
  options: {
    iterations: { type: "string", short: "n", default: "5000000" },
    depth: { type: "string", short: "d", default: "4" },
    semantic: { type: "boolean", short: "s", default: false },
    complex: { type: "boolean", short: "c", default: false },
    limit: { type: "string", short: "l", default: "10" },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (values.help) {
  console.log(`Usage: bun scripts/fuzz [options]
  -n, --iterations <num>  Number of fuzz runs (default: 5000000)
  -d, --depth <num>       Max expression depth (default: 4)
  -s, --semantic          Enable "var" semantic checks
  -c, --complex           Enable complex mode in simplify()
  -l, --limit <num>       Max failures to print (default: 10)`);
  process.exit(0);
}

const options = {
  iterations: Number(values.iterations),
  depth: Number(values.depth),
  checkSemantic: values.semantic,
};

const failures = fuzz(options, (expression) =>
  simplify(expression, { complex: values.complex }),
);

console.log(failures.slice(0, Number(values.limit)));
