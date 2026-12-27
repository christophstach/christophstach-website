// Fails when web offers or calls an operation the contract doesn't have
// (`pnpm check:operations`); `--list` prints the inventory instead.
import * as endpoints from "../src/data/endpoints.ts";
import { OPERATIONS } from "../src/operations.ts";
import { checkOperations, findOperations } from "./operations.ts";
import { SERVER_FUNCTIONS } from "./server-functions.ts";
import { readWebSources } from "./web-sources.ts";

const found = findOperations(readWebSources(), endpoints);
const problems = checkOperations(found, SERVER_FUNCTIONS, OPERATIONS);

if (process.argv.includes("--list")) {
  const lines = OPERATIONS.map(({ id, method, path, worker, caller, setsCookies }) =>
    [method.padEnd(6), path, id, worker, caller, ...(setsCookies ? ["cookies"] : [])].join("  "),
  );

  process.stdout.write(`${lines.join("\n")}\n`);
}

if (problems.length > 0) {
  const lines = problems.map(({ at, message }) => `  ${at}\n    ${message}`);

  process.stderr.write(
    `${problems.length} operations don't match the contract (packages/contracts):\n${lines.join("\n")}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `${found.length} operations in apps/web, all in the contract's ${OPERATIONS.length}.\n`,
  );
}
